import { AnalysisError, probe, run, runBinary } from "./ffmpeg.ts";
import type { WaveformMetrics } from "./types.ts";

const DEFAULT_SAMPLE_RATE = 8000;
const DEFAULT_MAX_LAG_MS = 500;
// 全体の RMS がこれ未満なら無音とみなす (−80 dBFS)。無音どうしの相関は意味がない
const SILENT_RMS = 1e-4;

/** 音声を PCM (f32, mono) にして返す。既定は 8000Hz (analysis-spec 3.4 の 1)。 */
export const decodePcm = async (file: string, opts: { sampleRate?: number } = {}): Promise<Float32Array> => {
  const sampleRate = opts.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const info = await probe(file); // ファイルが無ければ INPUT
  if (!info.audio) throw new AnalysisError("INPUT", `音声のストリームがない: ${file}`);

  const { stdout } = await runBinary([
    "-v", "error", "-i", file, "-vn", "-ac", "1", "-ar", String(sampleRate), "-f", "f32le", "-",
  ]);
  // Buffer は小さいとプールの途中から始まり、byteOffset が 4 の倍数でないと Float32Array を作れない。コピーして作る。
  const bytes = stdout.byteLength - (stdout.byteLength % 4);
  return new Float32Array(stdout.buffer.slice(stdout.byteOffset, stdout.byteOffset + bytes));
};

const rms = (x: Float32Array): number => {
  if (x.length === 0) return 0;
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i]! * x[i]!;
  return Math.sqrt(s / x.length);
};

/**
 * 対象が基準より何 ms 遅れているか (正 = 遅れている) と、そのときの正規化相関を返す (analysis-spec 3.4)。
 * ラグ ±maxLagMs を総当たりする。10 秒の素材 1 組で約 0.7 秒 (E9)。60 秒を超えるなら FFT 化を検討する (ADR-0006)。
 * どちらかが無音なら `silent: true`、`corr: 0`、`offsetMs: 0`。
 */
export const estimateOffset = (
  baseline: Float32Array,
  target: Float32Array,
  opts: { sampleRate?: number; maxLagMs?: number } = {},
): { offsetMs: number; corr: number; silent: boolean } => {
  const sampleRate = opts.sampleRate ?? DEFAULT_SAMPLE_RATE;
  const n = Math.min(baseline.length, target.length);
  if (n === 0 || rms(baseline) < SILENT_RMS || rms(target) < SILENT_RMS) {
    return { offsetMs: 0, corr: 0, silent: true };
  }
  const maxLag = Math.min(Math.round((sampleRate * (opts.maxLagMs ?? DEFAULT_MAX_LAG_MS)) / 1000), n - 1);

  let bestLag = 0;
  let bestCorr = -2;
  for (let lag = -maxLag; lag <= maxLag; lag++) {
    // target[i] と baseline[i − lag] を、重なる区間で比べる
    const from = Math.max(0, lag);
    const to = Math.min(n, n + lag);
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (let i = from; i < to; i++) {
      const x = target[i]!;
      const y = baseline[i - lag]!;
      sxy += x * y;
      sxx += x * x;
      syy += y * y;
    }
    const r = sxy / Math.sqrt(sxx * syy + 1e-30);
    if (r > bestCorr) {
      bestCorr = r;
      bestLag = lag;
    }
  }
  return { offsetMs: (bestLag * 1000) / sampleRate, corr: bestCorr, silent: false };
};

// 閃光フレームの YAVG は 235、通常フレームは 122.8〜125.5 (E7)
const DEFAULT_YAVG_MIN = 200;

/**
 * 閃光マーカー (YAVG ≥ yavgMin の最初のフレーム) の pts_time (秒) を返す。見つからなければ null (analysis-spec 4)。
 * A/V スキューの判定は compare (T-110) が行う。
 */
export const findMarker = async (file: string, opts: { yavgMin?: number } = {}): Promise<number | null> => {
  const yavgMin = opts.yavgMin ?? DEFAULT_YAVG_MIN;
  const info = await probe(file); // ファイルが無ければ INPUT
  if (!info.video) throw new AnalysisError("INPUT", `映像のストリームがない: ${file}`);

  const { stdout } = await run([
    "-hide_banner",
    "-nostats",
    "-i",
    file,
    "-vf",
    "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-",
    "-an",
    "-f",
    "null",
    "-",
  ]);

  let ptsTime = Number.NaN;
  for (const line of stdout.split("\n")) {
    const pts = line.match(/pts_time:([0-9.]+)/);
    if (pts) ptsTime = Number(pts[1]);
    const y = line.match(/lavfi\.signalstats\.YAVG=([0-9.]+)/);
    if (y && Number(y[1]) >= yavgMin) return ptsTime;
  }
  return null;
};

const WAVEFORM_SAMPLE_RATE = 48000;
// 粗いラグ (8 kHz の 1 サンプル = 48 kHz の 6 サンプル) の周りを、整数サンプルで詰める幅
const FINE_SEARCH_SAMPLES = 8;
// 残差の下限 (dB)。完全一致 (残差 0) を −∞ にしない
const MIN_RESIDUAL_DB = -120;

const round3 = (v: number): number => Math.round(v * 1e3) / 1e3;

/**
 * 開始位置のずれを引いた後の波形の残差を測る (analysis-spec 3.5)。`baseline` `target` は 48 kHz mono の PCM。
 * 粗いラグ (`estimateOffset` の `offsetMs`。正 = 対象が遅れている) の ±8 サンプルを、正規化相互相関で詰めて、
 * 整数サンプルの最良ラグを決める。対象をそのラグだけずらし、重なる区間で、利得をあてはめた残差を測る:
 * `g = Σ(x·y) / Σx²`、`residualDb = 10·log10(Σ(y − g·x)² / Σy²)` (x = 基準、y = 対象)。利得は引くので、音量の差は含まない。
 * どちらかが (全体か、重なる区間で) 無音なら `silent: true`、`residualDb: 0`。
 */
export const alignWaveform = (
  baseline: Float32Array,
  target: Float32Array,
  coarseOffsetMs: number,
  opts: { sampleRate?: number } = {},
): WaveformMetrics => {
  const sampleRate = opts.sampleRate ?? WAVEFORM_SAMPLE_RATE;
  const silent: WaveformMetrics = { lagMs: 0, residualDb: 0, overlapSec: 0, silent: true };
  if (baseline.length === 0 || target.length === 0 || rms(baseline) < SILENT_RMS || rms(target) < SILENT_RMS) {
    return silent;
  }

  // target[i] と baseline[i − lag] を、重なる区間で比べる (estimateOffset と同じ向き)
  const overlap = (lag: number) => ({ from: Math.max(0, lag), to: Math.min(target.length, baseline.length + lag) });
  const sums = (lag: number) => {
    const { from, to } = overlap(lag);
    let sxy = 0;
    let sxx = 0;
    let syy = 0;
    for (let i = from; i < to; i++) {
      const x = baseline[i - lag]!;
      const y = target[i]!;
      sxy += x * y;
      sxx += x * x;
      syy += y * y;
    }
    return { sxy, sxx, syy, n: Math.max(0, to - from) };
  };

  const coarse = Math.round((coarseOffsetMs * sampleRate) / 1000);
  let bestLag = coarse;
  let bestCorr = -2;
  for (let lag = coarse - FINE_SEARCH_SAMPLES; lag <= coarse + FINE_SEARCH_SAMPLES; lag++) {
    const s = sums(lag);
    if (s.n === 0) continue;
    const r = s.sxy / Math.sqrt(s.sxx * s.syy + 1e-30);
    if (r > bestCorr) {
      bestCorr = r;
      bestLag = lag;
    }
  }

  const { sxy, sxx, syy, n } = sums(bestLag);
  // 重なる区間が無い、または、重なる区間のどちらかが無音のときは、比べられない
  if (n === 0 || sxx / n < SILENT_RMS ** 2 || syy / n < SILENT_RMS ** 2) return silent;

  const g = sxy / sxx;
  const { from, to } = overlap(bestLag);
  let ee = 0;
  for (let i = from; i < to; i++) {
    const e = target[i]! - g * baseline[i - bestLag]!;
    ee += e * e;
  }
  const residualDb = Math.max(MIN_RESIDUAL_DB, 10 * Math.log10(Math.max(ee / syy, 1e-30)));
  return { lagMs: round3((bestLag * 1000) / sampleRate), residualDb: round3(residualDb), overlapSec: round3(n / sampleRate) };
};
