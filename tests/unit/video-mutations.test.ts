import { beforeAll, describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { Check, FrameSample, FrameScan } from "../../src/analyze/types.ts";
import { videoChecks } from "../../src/analyze/video-checks.ts";
import { compareFramesAt, scanAllFrames } from "../../src/analyze/video-compare.ts";
import { FIX } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p1-video.md

const GOLDEN = DEFAULT_THRESHOLDS.golden;
const SEC_1_9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];

const at = (samples: FrameSample[], t: number) => samples.find((s) => s.t === t)!;
const failedIds = (checks: Check[]) => checks.filter((c) => !c.pass).map((c) => c.id);

// 実素材の測定は 1 回だけ (並列)
let clean: FrameSample[];
let cleanScan: FrameScan;
let mutA: FrameSample[];
let mutAScan: FrameScan;
let mutAOutside: FrameSample[];
let mutD: FrameSample[];
let mutDFlash: FrameSample[];
let mutB: FrameSample[];
let mutC: FrameSample[];

beforeAll(async () => {
  const sample = (target: string, times: number[]) => compareFramesAt(FIX.master, target, times);
  [clean, cleanScan, mutA, mutAScan, mutAOutside, mutD, mutDFlash, mutB, mutC] = await Promise.all([
    sample(FIX.clean, SEC_1_9),
    scanAllFrames(FIX.master, FIX.clean, GOLDEN.ssimMin),
    sample(FIX.mutA, SEC_1_9),
    scanAllFrames(FIX.master, FIX.mutA, GOLDEN.ssimMin),
    sample(FIX.mutA, [1, 2, 4]),
    sample(FIX.mutD, SEC_1_9),
    sample(FIX.mutD, [0.5]),
    sample(FIX.mutB, SEC_1_9),
    sample(FIX.mutC, SEC_1_9),
  ]);
});

describe("T-105 video-mutations", () => {
  it("TC-105-01 clean は t=1..9 全てで 0.99 以上", () => {
    expect(clean).toHaveLength(9);
    for (const s of clean) expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(GOLDEN.ssimMin);
  });

  it("TC-105-02 clean は全フレームスキャンで区間なし", () => {
    expect(cleanScan.belowThreshold).toEqual([]);
  });

  it("TC-105-03 mut_a は t=3 だけが閾値割れ", () => {
    const checks = videoChecks(mutA, undefined, GOLDEN);
    expect(failedIds(checks)).toEqual(["video.ssim@3.000"]);
  });

  it("TC-105-04 mut_a の全フレームスキャンが t≈3.0 の 1 区間", () => {
    expect(mutAScan.belowThreshold).toHaveLength(1);
    expect(mutAScan.belowThreshold[0]!.fromSec).toBeCloseTo(3.0, 1);
  });

  it("TC-105-05 サンプル外の破壊は scan だけが拾う", () => {
    const checks = videoChecks(mutAOutside, mutAScan, GOLDEN);
    expect(failedIds(checks)).toEqual(["video.scan"]);
    expect(checks.filter((c) => c.id.startsWith("video.ssim@")).every((c) => c.pass)).toBe(true);
  });

  it("TC-105-06 mut_d は t=3 と t=5 が閾値割れ", () => {
    for (const t of [3, 5]) {
      const s = at(mutD, t).ssim;
      expect(Math.abs(s - 0.95), `t=${t} ssim=${s}`).toBeLessThanOrEqual(0.02); // PNG ペアの値 (E15)
      expect(s).toBeLessThan(GOLDEN.ssimMin);
    }
    expect(failedIds(videoChecks(mutD, undefined, GOLDEN))).toEqual(expect.arrayContaining(["video.ssim@3.000", "video.ssim@5.000"]));
  });

  it("TC-105-07 mut_d の t=0.5 は閃光で 0.99 以上 (検知に使えない)", () => {
    expect(mutDFlash[0]!.ssim).toBeGreaterThanOrEqual(GOLDEN.ssimMin);
  });

  it.each([["mut_b_gain"], ["mut_c_delay"]])("TC-105-08 %s は映像が全て通る (映像はコピー)", (name) => {
    const samples = name === "mut_b_gain" ? mutB : mutC;
    expect(samples).toHaveLength(9);
    for (const s of samples) expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(0.9999);
  });

  it("TC-105-09 videoChecks のチェック ID の形", () => {
    const sample: FrameSample = { t: 3.0, frameIndex: 90, ssim: 1.0 };
    const scan: FrameScan = { minSsim: 1.0, minAtSec: 0, belowThreshold: [] };
    const checks = videoChecks([sample], scan, GOLDEN);
    expect(checks.map((c) => c.id)).toEqual(["video.ssim@3.000", "video.scan"]);
    for (const c of checks) {
      expect(Object.keys(c).sort()).toEqual(expect.arrayContaining(["actual", "id", "limit", "pass"]));
      expect(c.pass).toBe(true);
      expect(c.reason).toBeUndefined();
    }
  });

  it("TC-105-10 SSIM が ssimMin ちょうどなら合格", () => {
    const checks = videoChecks([{ t: 1, frameIndex: 30, ssim: 0.99 }], undefined, { ...GOLDEN, ssimMin: 0.99 });
    expect(checks).toHaveLength(1);
    expect(checks[0]!.pass).toBe(true);
    const below = videoChecks([{ t: 1, frameIndex: 30, ssim: 0.9899 }], undefined, GOLDEN);
    expect(below[0]!.pass).toBe(false);
    expect(below[0]!.reason).toBeTypeOf("string");
  });

  it("TC-105-11 video.scan は区間があるときだけ失敗する", () => {
    const withInterval: FrameScan = {
      minSsim: 0.668,
      minAtSec: 3.0,
      belowThreshold: [{ fromSec: 3.0, toSec: 3.0, minSsim: 0.668 }],
    };
    const none: FrameScan = { minSsim: 0.9973, minAtSec: 9.9, belowThreshold: [] };
    const scanCheck = (scan: FrameScan | undefined) => videoChecks([], scan, GOLDEN).find((c) => c.id === "video.scan");
    expect(scanCheck(withInterval)?.pass).toBe(false);
    expect(scanCheck(none)?.pass).toBe(true);
    expect(scanCheck(undefined)).toBeUndefined();
  });
});
