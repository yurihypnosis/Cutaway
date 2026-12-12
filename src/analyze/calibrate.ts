import type { Check, Result, Thresholds } from "./types.ts";

// 閾値の校正 (analysis-spec 5.3)。同じ動画を同条件で複数回録り、golden どうしを比べた結果の「最悪値」から閾値を決める。
// 純関数だけ (ffmpeg もファイルも触らない)。`analyze` は他の層を import しない (NFR-2)。

/** 指標ごとの最悪値。キーは、対応する閾値の名前。下限 (`ssimMin` `corrMin`) は最小、上限は絶対値の最大。測っていない指標は無い。 */
export type WorstValues = Partial<Thresholds>;

/** 上限の閾値の下限値 (最悪値がほぼ 0 でも、これより厳しくしない。analysis-spec 5.3) */
const UPPER_FLOORS = {
  lufsDeltaMax: 0.3,
  truePeakDeltaMax: 0.5,
  durationTolSec: 0.05,
  silenceTolMs: 30,
  offsetMsMax: 10,
  avSkewMsMax: 20,
} as const;
type UpperKey = keyof typeof UPPER_FLOORS;

const LOWER_MARGIN = 0.005;

/** 整列後の残差 (dB) の閾値は、`max(最悪値 + 余裕, 下限)` (analysis-spec 5.3)。負の値で、小さいほど厳しいので、「下限」は緩い側の値 */
const RESIDUAL_MARGIN_DB = 6;
const RESIDUAL_FLOOR_DB = -20;

const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;
/** 小数 3 桁に切り下げる。0.985 が 984.9999999999999 になる浮動小数の誤差で 0.984 に落ちないよう、先に丸める */
const floor3 = (v: number): number => Math.floor(Math.round(v * 1e9) / 1e6) / 1000;
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);

/** 複数回の実行結果 (golden どうしの比較) の checks から、指標ごとの最悪値を取り出す。 */
export const worstValues = (results: Result[]): WorstValues => {
  const worst: WorstValues = {};
  const lower = (key: "ssimMin" | "corrMin", v: number) => {
    worst[key] = worst[key] === undefined ? v : Math.min(worst[key], v);
  };
  const upper = (key: UpperKey, v: number) => {
    const a = Math.abs(v);
    worst[key] = worst[key] === undefined ? a : Math.max(worst[key], a);
  };

  const take = (c: Check) => {
    if (c.id.startsWith("video.ssim@")) {
      if (num(c.actual)) lower("ssimMin", c.actual);
    } else if (c.id === "audio.corr") {
      if (num(c.actual) && c.reason !== "silent-input") lower("corrMin", c.actual); // 無音は測れていない
    } else if (c.id === "audio.lufsDelta") {
      if (num(c.actual)) upper("lufsDeltaMax", c.actual);
    } else if (c.id === "audio.truePeakDelta") {
      if (num(c.actual)) upper("truePeakDeltaMax", c.actual);
    } else if (c.id === "audio.duration") {
      if (num(c.actual)) upper("durationTolSec", c.actual);
    } else if (c.id === "audio.silence") {
      const a = c.actual as { startDeltaMs?: unknown; endDeltaMs?: unknown } | null;
      // 無音区間の数が合わないとき (baselineCount / targetCount) は、ずれを測れていない
      if (a && num(a.startDeltaMs) && num(a.endDeltaMs)) upper("silenceTolMs", Math.max(Math.abs(a.startDeltaMs), Math.abs(a.endDeltaMs)));
    } else if (c.id === "audio.offset") {
      if (num(c.actual)) upper("offsetMsMax", c.actual);
    } else if (c.id === "avSync.skew") {
      if (num(c.actual)) upper("avSkewMsMax", c.actual);
    } else if (c.id === "audio.waveform") {
      // 残差 (dB) は絶対値でなく、一番大きい (一番一致しない) 値が最悪。無音は測れていない
      if (num(c.actual) && c.reason !== "silent-input") {
        worst.residualDbMax = worst.residualDbMax === undefined ? c.actual : Math.max(worst.residualDbMax, c.actual);
      }
    }
  };
  for (const r of results) r.checks.forEach(take);
  return worst;
};

/**
 * 最悪値から閾値を決める。
 * - 下限 (`ssimMin` `corrMin`): `最悪値 − 0.005` を小数 3 桁に切り下げ。
 * - 上限: `max(最悪値 × 2, 下限値)`。
 * - どちらも、`master` の既定値より緩くなるときは `master` の値にする (golden が master より緩いのは矛盾するため)。
 * - `residualDbMax` (整列後の残差、dB): `max(最悪値 + 6, −20)`。−20 より厳しくしない。`master` への丸めは掛けない (下限が `master` と同じ −20 なので、丸めると常に −20 になる)。
 * 測っていない指標 (`worst` に無いキー) は、結果にも入れない (既定値のまま使う)。
 */
export const calibrateThresholds = (worst: WorstValues, master: Thresholds): Partial<Thresholds> => {
  const out: Partial<Thresholds> = {};
  for (const key of ["ssimMin", "corrMin"] as const) {
    const w = worst[key];
    if (w !== undefined) out[key] = Math.max(floor3(w - LOWER_MARGIN), master[key]);
  }
  for (const key of Object.keys(UPPER_FLOORS) as UpperKey[]) {
    const w = worst[key];
    if (w !== undefined) out[key] = Math.min(Math.max(round6(w * 2), UPPER_FLOORS[key]), master[key]);
  }
  if (worst.residualDbMax !== undefined) {
    out.residualDbMax = Math.max(round6(worst.residualDbMax + RESIDUAL_MARGIN_DB), RESIDUAL_FLOOR_DB);
  }
  return out;
};
