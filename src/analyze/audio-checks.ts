import type { AudioMetrics, Check, TargetAudioMetrics, Thresholds } from "./types.ts";

// 浮動小数の誤差 (例: (6.06 − 6.0) × 1000 = 60.00000000000007) で、閾値ちょうどの値が落ちないようにする
const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

const pick = (pass: boolean, reason: string): { reason?: string } => (pass ? {} : { reason });

/** 絶対値が最大の差 (符号は残す)。空なら 0 */
const maxAbs = (xs: number[]): number => xs.reduce((m, x) => (Math.abs(x) > Math.abs(m) ? x : m), 0);

/**
 * 測った値から、音声のチェックを組み立てる純関数 (analysis-spec 3・5.1)。ffmpeg は呼ばない。
 * 下限は ≥、上限は ≤ で合格 (閾値ちょうどは合格)。
 * ID と順序: audio.lufsDelta / truePeakDelta / duration / silence / offset / corr、`target.waveform` があれば最後に audio.waveform (analysis-spec 3.5)。
 */
export const audioChecks = (
  baseline: AudioMetrics,
  target: TargetAudioMetrics,
  t: Thresholds,
): Check[] => {
  const lufsDelta = round6(Math.abs(target.integratedLufs - baseline.integratedLufs));
  const truePeakDelta = round6(Math.abs(target.truePeakDbtp - baseline.truePeakDbtp));
  const durationDelta = round6(Math.abs(target.durationSec - baseline.durationSec));

  const lufsPass = lufsDelta <= t.lufsDeltaMax;
  const peakPass = truePeakDelta <= t.truePeakDeltaMax;
  const durationPass = durationDelta <= t.durationTolSec;

  // 無音区間: 数が同じで、各区間の開始・終了のずれが silenceTolMs 以内
  const countMatch = baseline.silences.length === target.silences.length;
  const startDeltas = countMatch
    ? baseline.silences.map((b, i) => round6((target.silences[i]!.startSec - b.startSec) * 1000))
    : [];
  const endDeltas = countMatch
    ? baseline.silences.map((b, i) => round6((target.silences[i]!.endSec - b.endSec) * 1000))
    : [];
  const silencePass =
    countMatch && [...startDeltas, ...endDeltas].every((d) => Math.abs(d) <= t.silenceTolMs);
  const silenceActual = countMatch
    ? { startDeltaMs: maxAbs(startDeltas), endDeltaMs: maxAbs(endDeltas) }
    : { baselineCount: baseline.silences.length, targetCount: target.silences.length };

  const offsetPass = Math.abs(target.offsetMs) <= t.offsetMsMax;

  const silentInput = target.silent === true;
  const corrPass = !silentInput && target.corr >= t.corrMin;

  const checks: Check[] = [
    { id: "audio.lufsDelta", pass: lufsPass, actual: lufsDelta, limit: { max: t.lufsDeltaMax }, ...pick(lufsPass, "loudness changed") },
    { id: "audio.truePeakDelta", pass: peakPass, actual: truePeakDelta, limit: { max: t.truePeakDeltaMax }, ...pick(peakPass, "true peak changed") },
    { id: "audio.duration", pass: durationPass, actual: durationDelta, limit: { max: t.durationTolSec }, ...pick(durationPass, "duration changed") },
    {
      id: "audio.silence",
      pass: silencePass,
      actual: silenceActual,
      limit: { maxMs: t.silenceTolMs },
      ...pick(silencePass, countMatch ? "silence boundary shifted" : "silence count mismatch"),
    },
    { id: "audio.offset", pass: offsetPass, actual: target.offsetMs, limit: { maxAbs: t.offsetMsMax }, ...pick(offsetPass, "audio offset") },
    {
      id: "audio.corr",
      pass: corrPass,
      actual: target.corr,
      limit: { min: t.corrMin },
      ...pick(corrPass, silentInput ? "silent-input" : "waveform differs"),
    },
  ];

  // 整列後の波形の残差 (audio.align のときだけ。残差 (dB) は小さい (負に大きい) ほど一致している)
  const w = target.waveform;
  if (w) {
    const waveformPass = w.silent !== true && round6(w.residualDb) <= t.residualDbMax;
    checks.push({
      id: "audio.waveform",
      pass: waveformPass,
      actual: round6(w.residualDb),
      limit: { max: t.residualDbMax },
      ...pick(waveformPass, w.silent === true ? "silent-input" : "waveform differs"),
    });
  }
  return checks;
};
