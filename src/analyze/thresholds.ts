import type { Profile, Thresholds } from "./types.ts";

// 既定閾値。docs/02-architecture/analysis-spec.md の 5.2 の表と同じ値 (tests/unit/thresholds.test.ts が比べる)。
export const DEFAULT_THRESHOLDS: Record<Profile, Thresholds> = {
  golden: {
    ssimMin: 0.99,
    lufsDeltaMax: 0.5,
    truePeakDeltaMax: 1.5,
    durationTolSec: 0.1,
    silenceTolMs: 60,
    offsetMsMax: 20,
    corrMin: 0.99,
    avSkewMsMax: 40,
    residualDbMax: -30,
  },
  master: {
    ssimMin: 0.95,
    lufsDeltaMax: 1.0,
    truePeakDeltaMax: 2.0,
    durationTolSec: 0.2,
    silenceTolMs: 100,
    offsetMsMax: 50,
    corrMin: 0.95,
    avSkewMsMax: 80,
    residualDbMax: -20,
  },
};
