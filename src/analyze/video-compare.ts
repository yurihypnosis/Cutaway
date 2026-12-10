import { existsSync } from "node:fs";
import { copyFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AnalysisError, probe, run } from "./ffmpeg.ts";
import { DEFAULT_THRESHOLDS } from "./thresholds.ts";
import type { FrameSample, FrameScan, Mask, SsimInterval, VideoOptions } from "./types.ts";

/**
 * 時刻 t (秒) に最も近いフレームを PNG で取り出す (analysis-spec 1.2)。
 *
 * `-ss` は「pts が指定値以上の最初のフレーム」を返す (実測 E4)。そのまま t を渡すと、
 * フレームの pts が t とわずかにずれたとき 1 つ後のフレームになる。半フレーム引いて、t に最も近いフレームにする。
 * t が最後のフレームより後ろのときは、最後のフレームに丸める (そのまま渡すと出力が空になる)。
 */
export const extractFrame = async (file: string, t: number, outPng: string): Promise<void> => {
  if (!Number.isFinite(t) || t < 0) {
    throw new AnalysisError("INPUT", `t は 0 以上の有限の秒数にする: ${t}`);
  }
  const { durationSec, video } = await probe(file);
  if (!video) throw new AnalysisError("INPUT", `映像のストリームがない: ${file}`);

  const frameSec = 1 / video.fps;
  const lastFrameSec = Math.max(0, durationSec - frameSec);
  const seek = Math.max(0, Math.min(t, lastFrameSec) - 0.5 * frameSec);

  await mkdir(dirname(outPng), { recursive: true });
  await run(["-v", "error", "-y", "-ss", seek.toFixed(6), "-i", file, "-frames:v", "1", outPng]);
};

// --- SSIM (analysis-spec 2.2〜2.4) ---

/** 対象 ([0:v]) を基準の解像度に合わせ、両方を yuv420p に揃えて、同じ黒塗りでマスクする。 */
const pairGraph = (width: number, height: number, masks: Mask[]): string => {
  const boxes = masks
    .map((m) => `,drawbox=x=${m.x}:y=${m.y}:w=${m.w}:h=${m.h}:color=black:t=fill`)
    .join("");
  // SSIM は yuv420p に揃えて測る (ADR-0007、E5)。RGB のままだと値が変わる。
  return `[0:v]scale=${width}:${height}:flags=bicubic,format=yuv420p${boxes}[a];[1:v]format=yuv420p${boxes}[b]`;
};

const pngSize = async (png: string): Promise<{ width: number; height: number }> => {
  const { video } = await probe(png);
  if (!video) throw new AnalysisError("INPUT", `画像として読めない: ${png}`);
  return { width: video.width, height: video.height };
};

/** 2 枚の PNG の SSIM (`All`)。対象は基準の解像度に合わせる。 */
export const frameSsim = async (
  baselinePng: string,
  targetPng: string,
  opts: { masks?: Mask[] } = {},
): Promise<number> => {
  const { width, height } = await pngSize(baselinePng);
  const graph = `${pairGraph(width, height, opts.masks ?? [])};[a][b]ssim`;
  const { stderr } = await run(["-hide_banner", "-nostats", "-i", targetPng, "-i", baselinePng, "-lavfi", graph, "-f", "null", "-"]);
  const m = stderr.match(/SSIM Y:\S+ .*All:([0-9.]+)/);
  if (!m) throw new AnalysisError("EXEC", "ssim の結果を読めない", { stderr });
  return Number(m[1]);
};

const writeDiff = async (
  baselinePng: string,
  targetPng: string,
  outPng: string,
  masks: Mask[],
): Promise<void> => {
  const { width, height } = await pngSize(baselinePng);
  const graph = `${pairGraph(width, height, masks)};[a][b]blend=all_mode=difference,eq=contrast=4`;
  await mkdir(dirname(outPng), { recursive: true });
  await run(["-v", "error", "-y", "-i", targetPng, "-i", baselinePng, "-lavfi", graph, "-frames:v", "1", outPng]);
};

/** 対象のフレームを基準の解像度にそろえて保存する (同じ解像度ならコピー)。 */
const saveTargetFrame = async (baselinePng: string, targetPng: string, outPng: string): Promise<void> => {
  await mkdir(dirname(outPng), { recursive: true });
  const [b, t] = await Promise.all([pngSize(baselinePng), pngSize(targetPng)]);
  if (b.width === t.width && b.height === t.height) {
    await copyUnlessSame(targetPng, outPng);
    return;
  }
  await run(["-v", "error", "-y", "-i", targetPng, "-vf", `scale=${b.width}:${b.height}:flags=bicubic`, "-frames:v", "1", outPng]);
};

/** ファイル名に使う時刻。小数 3 桁、整数部 4 桁 (`0003.000`) */
const timeLabel = (t: number) => `t-${t.toFixed(3).padStart(8, "0")}.png`;

/** `<dir>/frames/t-<時刻>.png`。`sampleFrames` の出力と同じ置き場所・名前 (data-model 4)。 */
export const framePath = (dir: string, t: number): string => join(dir, "frames", timeLabel(t));

/** 同じファイルへのコピーは、中身を壊すので飛ばす (出力先が対象のフレームの置き場と同じとき) */
const copyUnlessSame = async (src: string, dest: string): Promise<void> => {
  await mkdir(dirname(dest), { recursive: true });
  if (resolve(src) !== resolve(dest)) await copyFile(src, dest);
};

/**
 * 1 組の PNG (基準と対象) の SSIM を測る。`outDir` を指定すると、SSIM が `ssimMin` を下回ったときだけ
 * `frames/` (対象)、`baseline-frames/` (基準)、`diff/` (差分) を保存する (data-model 2)。
 */
const measurePair = async (
  basePng: string,
  targetPng: string,
  t: number,
  opts: { ssimMin: number; masks: Mask[]; outDir?: string | undefined },
): Promise<{ ssim: number; diffPng?: string }> => {
  const ssim = await frameSsim(basePng, targetPng, { masks: opts.masks });
  if (!opts.outDir || ssim >= opts.ssimMin) return { ssim };
  const name = timeLabel(t);
  const diffPng = join(opts.outDir, "diff", name);
  await writeDiff(basePng, targetPng, diffPng, opts.masks);
  await copyUnlessSame(basePng, join(opts.outDir, "baseline-frames", name));
  await saveTargetFrame(basePng, targetPng, join(opts.outDir, "frames", name));
  return { ssim, diffPng };
};

/**
 * 各時刻のフレームを別々に抽出して比べる (フレームペア方式。fps 変換はしない、ADR-0007)。
 * `outDir` を指定すると、SSIM が `ssimMin` を下回った時刻だけ、次を保存する (data-model 2)。
 * `frames/` (対象)、`baseline-frames/` (基準)、`diff/` (差分)。
 */
export const compareFramesAt = async (
  baseline: string,
  target: string,
  times: number[],
  opts: VideoOptions = {},
): Promise<FrameSample[]> => {
  if (times.length === 0) return [];
  const ssimMin = opts.ssimMin ?? DEFAULT_THRESHOLDS.golden.ssimMin;
  const masks = opts.masks ?? [];

  const { durationSec, video } = await probe(baseline);
  if (!video) throw new AnalysisError("INPUT", `映像のストリームがない: ${baseline}`);
  const lastIndex = (video.frames ?? Math.round(durationSec * video.fps)) - 1;

  const tmp = await mkdtemp(join(tmpdir(), "cutaway-pair-"));
  try {
    const samples: FrameSample[] = [];
    for (const t of times) {
      const name = timeLabel(t);
      const basePng = join(tmp, `base-${name}`);
      const targetPng = join(tmp, `target-${name}`);
      await extractFrame(baseline, t, basePng);
      await extractFrame(target, t, targetPng);

      const { ssim, diffPng } = await measurePair(basePng, targetPng, t, { ssimMin, masks, outDir: opts.outDir });
      samples.push({
        t,
        frameIndex: Math.min(Math.round(t * video.fps), lastIndex),
        ssim,
        ...(diffPng === undefined ? {} : { diffPng }),
      });
    }
    return samples;
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
};

/**
 * 保存済みの PNG のペアを比べる (ADR-0009)。基準と対象の `<dir>/frames/t-<時刻>.png` どうしを、
 * ffmpeg で動画から抽出せずに比べる。seek-sample の PNG (Chrome の canvas) は、ffmpeg の抽出と混ぜない (ADR-0008)。
 * `outDir` の扱いは `compareFramesAt` と同じ。`outDir` が対象のディレクトリと同じでもよい (同じファイルは上書きしない)。
 */
export const compareFramePairs = async (
  baselineDir: string,
  targetDir: string,
  times: number[],
  opts: VideoOptions = {},
): Promise<FrameSample[]> => {
  const ssimMin = opts.ssimMin ?? DEFAULT_THRESHOLDS.golden.ssimMin;
  const masks = opts.masks ?? [];
  const samples: FrameSample[] = [];
  for (const t of times) {
    const basePng = framePath(baselineDir, t);
    const targetPng = framePath(targetDir, t);
    for (const png of [basePng, targetPng]) {
      if (!existsSync(png)) throw new AnalysisError("INPUT", `フレームの PNG がない: ${png}`);
    }
    const { ssim, diffPng } = await measurePair(basePng, targetPng, t, { ssimMin, masks, outDir: opts.outDir });
    samples.push({ t, ssim, ...(diffPng === undefined ? {} : { diffPng }) });
  }
  return samples;
};

// --- 全フレームスキャン (analysis-spec 2.5) ---

/**
 * 基準と対象の全フレームを SSIM で比べ、`ssimMin` を下回る連続区間を返す。
 * 解像度か fps が違うと、ずれたフレームどうしを比べてしまう (E6) ので INPUT エラーにする。
 * (T-110 の compare が、これを警告 `frameScan.skipped` に変える。)
 */
export const scanAllFrames = async (baseline: string, target: string, ssimMin: number): Promise<FrameScan> => {
  const [b, t] = await Promise.all([probe(baseline), probe(target)]);
  if (!b.video || !t.video) throw new AnalysisError("INPUT", "映像のストリームがない");
  const describe = (v: { width: number; height: number; fps: number }) => `${v.width}x${v.height}@${v.fps}`;
  if (b.video.width !== t.video.width || b.video.height !== t.video.height || Math.abs(b.video.fps - t.video.fps) > 1e-3) {
    throw new AnalysisError(
      "INPUT",
      `video format mismatch: baseline ${describe(b.video)} / target ${describe(t.video)}`,
    );
  }
  const fps = b.video.fps;

  // stats_file=- で、フレームごとの値を stdout に出す
  const graph = "[0:v]format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]ssim=stats_file=-";
  const { stdout } = await run(["-hide_banner", "-nostats", "-i", target, "-i", baseline, "-lavfi", graph, "-f", "null", "-"]);

  let minSsim = Number.POSITIVE_INFINITY;
  let minAtSec = 0;
  const intervals: SsimInterval[] = [];
  let open: SsimInterval | undefined;
  for (const line of stdout.split("\n")) {
    const m = line.match(/^n:(\d+) .*All:([0-9.]+)/);
    if (!m) continue;
    const sec = (Number(m[1]) - 1) / fps; // n は 1 始まり
    const ssim = Number(m[2]);
    if (ssim < minSsim) {
      minSsim = ssim;
      minAtSec = sec;
    }
    if (ssim < ssimMin) {
      if (open) {
        open.toSec = sec;
        open.minSsim = Math.min(open.minSsim, ssim);
      } else {
        open = { fromSec: sec, toSec: sec, minSsim: ssim };
        intervals.push(open);
      }
    } else {
      open = undefined;
    }
  }
  if (!Number.isFinite(minSsim)) throw new AnalysisError("EXEC", "ssim の stats を読めない", { stderr: stdout.slice(0, 200) });
  return { minSsim, minAtSec, belowThreshold: intervals };
};
