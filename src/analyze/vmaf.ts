import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AnalysisError, probe, run } from "./ffmpeg.ts";

// VMAF (FR-16、ADR-0002): master と配信後の動画の知覚品質を測る。判定 (pass / fail) には使わず、`metrics.video.vmaf` に値を残す。
// libvmaf 対応の ffmpeg (brew の ffmpeg-full。keg-only で PATH に入らない) が要る。既定の ffmpeg (8.0.1) は変えない。
// 他のチェックと同じ ffmpeg で測ると数値の出どころが混ざるので、VMAF だけ別の実行ファイルを `bin` で指定して呼ぶ。

export type VmafSupport = { available: true; bin: string } | { available: false; reason: string };

/** 探す順。`CUTAWAY_FFMPEG_VMAF` を指定したときは、それだけを使う (明示した指定を黙って別のものにしない)。 */
export const defaultVmafCandidates = (): string[] => {
  const explicit = process.env.CUTAWAY_FFMPEG_VMAF;
  if (explicit) return [explicit];
  return ["ffmpeg", "/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg", "/usr/local/opt/ffmpeg-full/bin/ffmpeg"];
};

/** `ffmpeg -filters` に `libvmaf` がある実行ファイルを、候補から最初に 1 つ選ぶ。無ければ、理由を返す (呼び出し側はスキップする)。 */
export const detectVmaf = async (candidates: string[] = defaultVmafCandidates()): Promise<VmafSupport> => {
  const tried: string[] = [];
  for (const bin of candidates) {
    // 絶対パスは、無ければ起動を試さない (ENOENT の理由を読みやすくする)
    if (bin.includes("/") && !existsSync(bin)) {
      tried.push(`${bin} (ない)`);
      continue;
    }
    try {
      const { stdout } = await run(["-hide_banner", "-filters"], { bin, timeoutMs: 20_000 });
      if (/\slibvmaf\s/.test(stdout)) return { available: true, bin };
      tried.push(`${bin} (libvmaf がない)`);
    } catch {
      tried.push(`${bin} (起動できない)`);
    }
  }
  return {
    available: false,
    reason: `libvmaf 対応の ffmpeg がない: ${tried.join("、")}。\`brew install ffmpeg-full\` で入れる (README の VMAF の節)`,
  };
};

export type VmafScore = { mean: number; min: number };

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

/**
 * 基準 (`baseline`) と対象 (`target`) の全フレームを、フレームどうしで VMAF にかける (fps 変換はしない、ADR-0007)。
 * 対象は基準の解像度に `scale` で合わせ、両方を yuv420p に揃える。解像度・fps が違う場合の fps は、
 * ずれたフレームどうしを比べてしまうので INPUT エラーにする (`compare` が警告 `vmaf.skipped` に変える)。
 * `bin` は `detectVmaf` が返した実行ファイル。
 */
export const vmafScore = async (baseline: string, target: string, bin: string): Promise<VmafScore> => {
  const [b, t] = await Promise.all([probe(baseline), probe(target)]);
  if (!b.video || !t.video) throw new AnalysisError("INPUT", "映像のストリームがない (基準と対象の両方に必要)");
  if (Math.abs(b.video.fps - t.video.fps) > 1e-3) {
    throw new AnalysisError("INPUT", `video fps mismatch: baseline ${b.video.fps} / target ${t.video.fps}`);
  }

  const tmp = await mkdtemp(join(tmpdir(), "cutaway-vmaf-"));
  try {
    const log = join(tmp, "vmaf.json");
    // libvmaf は、1 つ目の入力を「評価する側 (distorted)」、2 つ目を「基準 (reference)」として読む。PTS は 0 から揃える
    const graph =
      `[0:v]scale=${b.video.width}:${b.video.height}:flags=bicubic,format=yuv420p,setpts=PTS-STARTPTS[d];` +
      `[1:v]format=yuv420p,setpts=PTS-STARTPTS[r];` +
      `[d][r]libvmaf=log_fmt=json:log_path=${log}:n_threads=4`;
    await run(["-hide_banner", "-nostats", "-i", target, "-i", baseline, "-lavfi", graph, "-f", "null", "-"], { bin });
    const json = JSON.parse(await readFile(log, "utf8")) as {
      pooled_metrics?: { vmaf?: { mean?: number; min?: number } };
    };
    const vmaf = json.pooled_metrics?.vmaf;
    if (vmaf?.mean === undefined || vmaf.min === undefined) {
      throw new AnalysisError("EXEC", "libvmaf の結果 (pooled_metrics.vmaf) を読めない");
    }
    return { mean: round6(vmaf.mean), min: round6(vmaf.min) };
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
};
