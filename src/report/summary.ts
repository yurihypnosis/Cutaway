import type { Check } from "../analyze/types.ts";

// T-306: 失敗したチェックを、日本語の文にする。run の report.html の先頭と、一覧の行で同じ文を使う。
// 合否の判定は変えない (analysis-spec 5)。ここは「結果を読んで見せる」だけ。

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);
/** 小数 3 桁までで、末尾の 0 を落とす (80 → "80"、0.6681 → "0.668") */
const fmt = (x: number | undefined): string => (x === undefined ? "?" : String(Number(x.toFixed(3))));
const signed = (x: number | undefined): string => (x === undefined ? "?" : `${x > 0 ? "+" : ""}${fmt(x)}`);
const limitOf = (c: Check, key: string): number | undefined => (isObj(c.limit) ? num(c.limit[key]) : undefined);

const SSIM_AT = /^video\.ssim@(.+)$/;

/** 失敗したチェックだけを、1 件 1 文にする (映像の `video.ssim@t` は 1 文にまとめる)。失敗が無ければ空の配列。 */
export const summarizeChecks = (checks: Check[]): string[] => {
  const failed = checks.filter((c) => !c.pass);
  const lines: string[] = [];
  let videoDone = false;

  for (const c of failed) {
    const at = c.id.match(SSIM_AT);
    if (at) {
      if (videoDone) continue;
      videoDone = true;
      const ssims = failed.filter((f) => SSIM_AT.test(f.id));
      const times = ssims.map((f) => Number(f.id.match(SSIM_AT)![1])).sort((a, b) => a - b);
      const min = Math.min(...ssims.map((f) => num(f.actual) ?? Infinity));
      lines.push(`映像: ${times.map(fmt).join("・")} 秒が基準と違う (SSIM 最小 ${fmt(min)}、閾値 ${fmt(limitOf(c, "min"))})`);
      continue;
    }
    switch (c.id) {
      case "video.scan": {
        const a = isObj(c.actual) ? c.actual : {};
        const n = Array.isArray(a.intervals) ? a.intervals.length : 0;
        lines.push(`映像: 全フレーム走査で、SSIM が閾値を割った区間が ${n} 件 (最小 ${fmt(num(a.minSsim))}、t=${fmt(num(a.minAtSec))} 秒)`);
        break;
      }
      case "audio.lufsDelta":
        lines.push(`音量 (LUFS) が基準から ${signed(num(c.actual))} LU 変わった (許容 ±${fmt(limitOf(c, "max"))})`);
        break;
      case "audio.truePeakDelta":
        lines.push(`ピーク音量 (true peak) が基準から ${signed(num(c.actual))} dB 変わった (許容 ±${fmt(limitOf(c, "max"))})`);
        break;
      case "audio.duration":
        lines.push(`音声の長さが基準から ${signed(num(c.actual))} 秒ずれた (許容 ±${fmt(limitOf(c, "max"))})`);
        break;
      case "audio.silence": {
        const a = isObj(c.actual) ? c.actual : {};
        const start = num(a.startDeltaMs);
        const end = num(a.endDeltaMs);
        lines.push(
          start === undefined || end === undefined
            ? `無音区間の数が基準と違う (基準 ${fmt(num(a.baselineCount))}、対象 ${fmt(num(a.targetCount))})`
            : `無音区間の位置が最大 ${fmt(Math.max(Math.abs(start), Math.abs(end)))} ms ずれた (許容 ${fmt(limitOf(c, "maxMs"))} ms)`,
        );
        break;
      }
      case "audio.offset": {
        const v = num(c.actual);
        lines.push(`音声が ${fmt(v === undefined ? undefined : Math.abs(v))} ms ${(v ?? 0) >= 0 ? "遅れている" : "進んでいる"} (許容 ±${fmt(limitOf(c, "maxAbs"))} ms)`);
        break;
      }
      case "audio.corr":
        lines.push(`音声の波形が基準と違う (相関 ${fmt(num(c.actual))}、下限 ${fmt(limitOf(c, "min"))})`);
        break;
      case "avSync.skew": {
        const v = num(c.actual);
        lines.push(`映像と音声の同期が ${fmt(v === undefined ? undefined : Math.abs(v))} ms ずれた (許容 ±${fmt(limitOf(c, "maxAbs"))} ms)`);
        break;
      }
      case "avSync.marker":
        lines.push("同期の目印 (閃光とビープ) が見つからない");
        break;
      default:
        lines.push(`${c.id}: ${c.reason ?? "失敗"}`);
    }
  }
  return lines;
};
