import type { Check, FrameSample, FrameScan, Thresholds } from "./types.ts";

/**
 * 測った SSIM から、映像のチェックを組み立てる純関数 (analysis-spec 2.3・5.1)。ffmpeg は呼ばない。
 * - `video.ssim@<t>`: サンプルごと。`ssim ≥ ssimMin` で合格 (ちょうどは合格)。時刻は小数 3 桁。
 * - `video.scan`: 全フレームスキャンの結果があるときだけ。閾値割れの区間が 1 つでもあれば失敗。
 */
export const videoChecks = (
  samples: FrameSample[],
  scan: FrameScan | undefined,
  t: Thresholds,
): Check[] => {
  const checks: Check[] = samples.map((s) => {
    const pass = s.ssim >= t.ssimMin;
    return {
      id: `video.ssim@${s.t.toFixed(3)}`,
      pass,
      actual: s.ssim,
      limit: { min: t.ssimMin },
      ...(pass ? {} : { reason: "ssim below min" }),
    };
  });

  if (scan) {
    const pass = scan.belowThreshold.length === 0;
    checks.push({
      id: "video.scan",
      pass,
      actual: { minSsim: scan.minSsim, minAtSec: scan.minAtSec, intervals: scan.belowThreshold },
      limit: { min: t.ssimMin },
      ...(pass ? {} : { reason: "frames below ssim min" }),
    });
  }
  return checks;
};
