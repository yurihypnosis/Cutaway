import { describe, expect, it } from "vitest";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import { defineScenario, toCompareOptions } from "../../src/config/schema.ts";

// ケース定義: docs/02-architecture/test-cases/p1-compare.md

const base = {
  id: "fixture-clean",
  target: { kind: "file", path: "fixtures/clean.mp4" },
  baseline: { golden: "fixtures/master.mp4" },
} as const;

// 検証に失敗する入力を、型を通さずに渡す
const define = (over: Record<string, unknown>) => defineScenario({ ...base, ...over } as never);

describe("T-110 schema", () => {
  it("TC-110-01 最小のシナリオが通る", () => {
    expect(() => defineScenario(base)).not.toThrow();
  });

  it.each([["Bad ID"], [""], ["A"]])("TC-110-02 id が不正ならエラー: %j", (id) => {
    expect(() => define({ id })).toThrow();
  });

  it("TC-110-03 負の timestamps はエラー", () => {
    expect(() => define({ video: { timestamps: [-1, 2] } })).toThrow();
  });

  it.each([[[[3, 3]]], [[[5, 2]]]])("TC-110-04 ignoreRanges の from≥to はエラー: %j", (ignoreRanges) => {
    expect(() => define({ video: { ignoreRanges } })).toThrow();
  });

  it.each([[{ x: 0, y: 0, w: 0, h: 10 }], [{ x: 0, y: 0, w: 10, h: -1 }]])(
    "TC-110-05 masks の w か h が 0 以下ならエラー: %j",
    (mask) => {
      expect(() => define({ video: { masks: [mask] } })).toThrow();
    },
  );

  it("TC-110-06 未知の thresholds キーはエラー", () => {
    expect(() => define({ thresholds: { ssimMinn: 0.9 } })).toThrow();
  });

  it("TC-110-07 file のターゲットに capture があるとエラー", () => {
    expect(() => define({ capture: { mode: "seek-sample" } })).toThrow();
  });

  it("TC-110-08 既定値が入る", () => {
    const s = defineScenario(base);
    expect(s.profile).toBe("golden");
    expect(s.video.timestamps).toEqual({ everySec: 1 });
    expect(s.video.frameScan).toBe(false);
    expect(s.video.ignoreRanges).toEqual([]);
    expect(s.video.masks).toEqual([]);
    expect(s.audio.enabled).toBe(true);
    expect(s.marker.enabled).toBe(false);
    expect(s.thresholds).toEqual({});
  });

  it("TC-110-09 profile の既定値に thresholds を重ねる", () => {
    const o = toCompareOptions(defineScenario({ ...base, thresholds: { ssimMin: 0.97 } }), 10);
    expect(o.thresholds).toEqual({ ...DEFAULT_THRESHOLDS.golden, ssimMin: 0.97 });
    expect(o.profile).toBe("golden");
    // master プロファイルなら master の既定値に重なる
    const m = toCompareOptions(defineScenario({ ...base, profile: "master" }), 10);
    expect(m.thresholds).toEqual(DEFAULT_THRESHOLDS.master);
  });

  it("TC-110-10 everySec を時刻に展開する", () => {
    const o = toCompareOptions(defineScenario(base), 10);
    expect(o.video.times).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    // 小数の刻みでも浮動小数の誤差が出ない
    const half = toCompareOptions(defineScenario({ ...base, video: { timestamps: { everySec: 0.1 } } }), 1);
    expect(half.video.times).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]);
  });

  it("TC-110-11 ignoreRanges の時刻を除く (両端を含む)", () => {
    const o = toCompareOptions(defineScenario({ ...base, video: { ignoreRanges: [[0, 2]] } }), 10);
    expect(o.video.times).toEqual([3, 4, 5, 6, 7, 8, 9]);
  });

  it("TC-110-12 明示した timestamps は昇順・重複なし", () => {
    const o = toCompareOptions(defineScenario({ ...base, video: { timestamps: [5, 1, 5, 3] } }), 10);
    expect(o.video.times).toEqual([1, 3, 5]);
  });
});
