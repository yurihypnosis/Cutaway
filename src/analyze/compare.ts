import { alignWaveform, decodePcm, estimateOffset, findMarker } from "./align.ts";
import { audioChecks } from "./audio-checks.ts";
import { detectSilence, measureLoudness } from "./audio-compare.ts";
import { AnalysisError, ffmpegVersion, probe } from "./ffmpeg.ts";
import type {
  AudioMetrics,
  Check,
  CompareOptions,
  CompareResult,
  FrameSample,
  FrameScan,
  Metrics,
  TargetAudioMetrics,
} from "./types.ts";
import { videoChecks } from "./video-checks.ts";
import { compareFramePairs, compareFramesAt, framePath, scanAllFrames } from "./video-compare.ts";

// 映像・音声・同期の比較をまとめる入口。`analyze` は capture・ブラウザ・シナリオを知らない (NFR-2)。
// 結果から metrics.json / result.json を書くのは呼び出し側。ここは値を返すだけ。

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

const measureAudio = async (file: string, durationSec: number): Promise<AudioMetrics> => {
  const [loudness, silences] = await Promise.all([measureLoudness(file), detectSilence(file)]);
  return { ...loudness, durationSec, silences };
};

/** 基準 (golden / master) と対象 (録画) のファイルを比べる。 */
export const compare = async (
  baseline: string,
  target: string,
  options: CompareOptions,
): Promise<CompareResult> => {
  const [bInfo, tInfo] = await Promise.all([probe(baseline), probe(target)]); // ファイルが無ければ INPUT
  if (!bInfo.video || !tInfo.video) {
    throw new AnalysisError("INPUT", "映像のストリームがない (基準と対象の両方に必要)");
  }
  const { thresholds: t } = options;
  const warnings: string[] = [];

  // --- 映像 (サンプル時刻ごとの SSIM と、任意の全フレームスキャン) ---
  const videoPart = async (): Promise<{ samples: FrameSample[]; scan?: FrameScan }> => {
    const samples = await compareFramesAt(baseline, target, options.video.times, {
      ssimMin: t.ssimMin,
      masks: options.video.masks,
      ...(options.outDir === undefined ? {} : { outDir: options.outDir }),
    });
    if (!options.video.frameScan) return { samples };
    try {
      return { samples, scan: await scanAllFrames(baseline, target, t.ssimMin) };
    } catch (e) {
      // 解像度か fps が違うと、ずれたフレームどうしを比べてしまう (E6)。エラーにせず、警告にしてスキップする
      if (e instanceof AnalysisError && e.kind === "INPUT") {
        warnings.push("frameScan.skipped");
        return { samples };
      }
      throw e;
    }
  };

  // --- 音声 (音量・長さ・無音・オフセット・相関) ---
  const audioPart = async (): Promise<{ base: AudioMetrics; target: TargetAudioMetrics } | undefined> => {
    if (!options.audio.enabled) return undefined;
    const [base, tgt, basePcm, targetPcm] = await Promise.all([
      measureAudio(baseline, bInfo.durationSec),
      measureAudio(target, tInfo.durationSec),
      decodePcm(baseline),
      decodePcm(target),
    ]);
    const { offsetMs, corr, silent } = estimateOffset(basePcm, targetPcm);
    // 開始位置のずれを引いた波形の残差 (オプトイン。48 kHz で読み直す。analysis-spec 3.5)
    const waveform = options.audio.align
      ? alignWaveform(...(await Promise.all([decodePcm(baseline, { sampleRate: 48000 }), decodePcm(target, { sampleRate: 48000 })])), offsetMs)
      : undefined;
    return { base, target: { ...tgt, offsetMs, corr, ...(silent ? { silent } : {}), ...(waveform ? { waveform } : {}) } };
  };

  // --- 同期マーカー (閃光フレームの時刻) ---
  const markerPart = async (): Promise<{ base: number | null; target: number | null } | undefined> => {
    if (!options.marker.enabled) return undefined;
    const [base, tgt] = await Promise.all([findMarker(baseline), findMarker(target)]);
    return { base, target: tgt };
  };

  const [version, video, audio, marker] = await Promise.all([
    ffmpegVersion(),
    videoPart(),
    audioPart(),
    markerPart(),
  ]);

  const checks: Check[] = videoChecks(video.samples, video.scan, t);
  if (audio) checks.push(...audioChecks(audio.base, audio.target, t));
  if (marker) {
    const found = marker.base !== null && marker.target !== null;
    checks.push({
      id: "avSync.marker",
      pass: found,
      actual: { baselineSec: marker.base, targetSec: marker.target },
      limit: { required: true },
      ...(found ? {} : { reason: "marker-missing" }),
    });
    // A/V スキュー = 音声のずれ − 映像のずれ。音声が無音なら offset を測れていないので見ない
    if (found && audio && audio.target.silent !== true) {
      const videoOffsetMs = round6((marker.target! - marker.base!) * 1000);
      const skewMs = round6(audio.target.offsetMs - videoOffsetMs);
      const pass = Math.abs(skewMs) <= t.avSkewMsMax;
      checks.push({
        id: "avSync.skew",
        pass,
        actual: skewMs,
        limit: { maxAbs: t.avSkewMsMax },
        ...(pass ? {} : { reason: "audio and video out of sync" }),
      });
    }
  }

  const metrics: Metrics = {
    schemaVersion: 1,
    tool: { ffmpeg: version, node: process.versions.node },
    baseline: { kind: options.profile, file: baseline },
    target: { file: target },
    video: {
      width: tInfo.video.width,
      height: tInfo.video.height,
      fps: tInfo.video.fps,
      durationSec: tInfo.durationSec,
      samples: video.samples,
      ...(video.scan ? { frameScan: video.scan } : {}),
      ...(marker ? { markerTimeSec: marker.target } : {}),
    },
    ...(audio ? { audio: audio.target } : {}),
    warnings,
  };

  return {
    metrics,
    result: {
      schemaVersion: 1,
      pass: checks.every((c) => c.pass),
      profile: options.profile,
      checks,
      warnings,
    },
  };
};

/**
 * 保存済みの PNG のペア (seek-sample) を比べる、映像だけの入口 (ADR-0009)。
 * 基準と対象の `<dir>/frames/t-<時刻>.png` どうしを `compareFramePairs` で比べ、`videoChecks` で判定する。
 * 音声・マーカー・全フレームスキャンは見ない (PNG には音声がなく、フレームの列でもない)。`metrics.audio` は付かない。
 */
export const compareFrameDirs = async (
  baselineDir: string,
  targetDir: string,
  options: CompareOptions,
): Promise<CompareResult> => {
  const { times, masks } = options.video;
  if (times.length === 0) throw new AnalysisError("INPUT", "比べる時刻が 0 件 (video.times が空)");
  const { thresholds: t } = options;

  const samples = await compareFramePairs(baselineDir, targetDir, times, {
    ssimMin: t.ssimMin,
    masks,
    ...(options.outDir === undefined ? {} : { outDir: options.outDir }),
  });
  const { video } = await probe(framePath(targetDir, times[0]!)); // 解像度 (PNG の寸法)
  if (!video) throw new AnalysisError("INPUT", `画像として読めない: ${framePath(targetDir, times[0]!)}`);
  const checks: Check[] = videoChecks(samples, undefined, t);

  return {
    metrics: {
      schemaVersion: 1,
      tool: { ffmpeg: await ffmpegVersion(), node: process.versions.node },
      baseline: { kind: options.profile, file: baselineDir },
      target: { file: targetDir },
      video: { width: video.width, height: video.height, samples },
      warnings: [],
    },
    result: {
      schemaVersion: 1,
      pass: checks.every((c) => c.pass),
      profile: options.profile,
      checks,
      warnings: [],
    },
  };
};
