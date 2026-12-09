import { AnalysisError, probe, run, runBinary } from "./ffmpeg.ts";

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
