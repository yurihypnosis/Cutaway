import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { compare } from "../../src/analyze/compare.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { Check, CompareOptions } from "../../src/analyze/types.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-compare.md

const SEC_1_9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const ENC = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-an"];

const options = (over: Partial<CompareOptions> = {}): CompareOptions => ({
  profile: "golden",
  thresholds: DEFAULT_THRESHOLDS.golden,
  video: { times: SEC_1_9, masks: [], frameScan: false },
  audio: { enabled: true },
  marker: { enabled: false },
  ...over,
});

const failedIds = (checks: Check[]) => checks.filter((c) => !c.pass).map((c) => c.id);
const byId = (checks: Check[], id: string) => checks.find((c) => c.id === id)!;

let dir: string;
let fps25: string;
let noFlash: string;

beforeAll(() => {
  dir = makeTmpDir("cutaway-compare-");
  fps25 = join(dir, "fps25.mp4");
  ff(["-i", FIX.master, "-vf", "fps=25", ...ENC, fps25]);
  noFlash = join(dir, "noflash.mp4");
  ff(["-f", "lavfi", "-i", "testsrc2=size=640x360:rate=30:duration=10", ...ENC, noFlash]);
});

describe("T-110 compare", () => {
  it("TC-110-13 clean は全チェック合格", async () => {
    const { result } = await compare(FIX.master, FIX.clean, options());
    expect(failedIds(result.checks)).toEqual([]);
    expect(result.pass).toBe(true);
  });

  it("TC-110-14 mut_a は video だけ失敗", async () => {
    const { result } = await compare(FIX.master, FIX.mutA, options({ video: { times: SEC_1_9, masks: [], frameScan: true } }));
    expect(result.pass).toBe(false);
    expect(failedIds(result.checks).sort()).toEqual(["video.scan", "video.ssim@3.000"]);
    expect(result.checks.filter((c) => c.id.startsWith("audio.")).every((c) => c.pass)).toBe(true);
  });

  it("TC-110-15 mut_b は音量の 2 チェックだけ失敗", async () => {
    const { result } = await compare(FIX.master, FIX.mutB, options());
    expect(failedIds(result.checks).sort()).toEqual(["audio.lufsDelta", "audio.truePeakDelta"]);
  });

  it("TC-110-16 mut_c は offset と silence だけ失敗", async () => {
    const { result } = await compare(FIX.master, FIX.mutC, options());
    expect(failedIds(result.checks).sort()).toEqual(["audio.offset", "audio.silence"]);
    expect(result.checks.filter((c) => c.id.startsWith("video.")).every((c) => c.pass)).toBe(true);
  });

  it("TC-110-17 mut_d は video と corr が失敗し音量は合格", async () => {
    const { result } = await compare(FIX.master, FIX.mutD, options());
    const failed = failedIds(result.checks);
    expect(failed.some((id) => id.startsWith("video.ssim@"))).toBe(true);
    expect(failed).toContain("audio.corr");
    expect(byId(result.checks, "audio.lufsDelta").pass).toBe(true);
    expect(byId(result.checks, "audio.truePeakDelta").pass).toBe(true);
    expect(result.pass).toBe(false);
  });

  it("TC-110-18 結果の形", async () => {
    const opts = options({ video: { times: SEC_1_9, masks: [], frameScan: true }, marker: { enabled: true } });
    const { metrics, result } = await compare(FIX.master, FIX.mutC, opts);
    expect(metrics.schemaVersion).toBe(1);
    expect(result.schemaVersion).toBe(1);
    expect(result.profile).toBe("golden");
    expect(result.pass).toBe(result.checks.every((c) => c.pass));
    const allowed = /^(video\.ssim@\d+\.\d{3}|video\.scan|audio\.(lufsDelta|truePeakDelta|duration|silence|offset|corr)|avSync\.(skew|marker))$/;
    for (const c of result.checks) expect(c.id, c.id).toMatch(allowed);
    expect(metrics.video.samples).toHaveLength(9);
    expect(metrics.video.width).toBe(640);
    expect(metrics.tool.ffmpeg).toMatch(/^\d+\.\d+/);
    expect(metrics.audio?.offsetMs).toBeCloseTo(80, -1);
    expect(metrics.baseline).toEqual({ kind: "golden", file: FIX.master });
    expect(metrics.target).toEqual({ file: FIX.mutC });
  });

  it("TC-110-19 fps が違うと scan を警告にしてスキップ", async () => {
    const opts = options({ video: { times: SEC_1_9, masks: [], frameScan: true }, audio: { enabled: false } });
    const { result, metrics } = await compare(FIX.master, fps25, opts);
    expect(result.warnings).toContain("frameScan.skipped");
    expect(metrics.warnings).toContain("frameScan.skipped");
    expect(result.checks.some((c) => c.id === "video.scan")).toBe(false);
    expect(metrics.video.frameScan).toBeUndefined();
  });

  it("TC-110-20 marker: mut_c は avSync.skew が失敗、clean は合格", async () => {
    const opts = options({ marker: { enabled: true } });
    const c = await compare(FIX.master, FIX.mutC, opts);
    const skew = byId(c.result.checks, "avSync.skew");
    expect(skew.pass).toBe(false);
    expect(Math.abs((skew.actual as number) - 80)).toBeLessThanOrEqual(10);
    expect(c.metrics.video.markerTimeSec).toBeCloseTo(0.5, 1);

    const k = await compare(FIX.master, FIX.clean, opts);
    const cleanSkew = byId(k.result.checks, "avSync.skew");
    expect(cleanSkew.pass).toBe(true);
    expect(Math.abs(cleanSkew.actual as number)).toBeLessThanOrEqual(10);
    expect(byId(k.result.checks, "avSync.marker").pass).toBe(true);
  });

  it("TC-110-21 マーカーがなければ avSync.marker が失敗", async () => {
    const opts = options({ marker: { enabled: true }, audio: { enabled: false } });
    const { result, metrics } = await compare(FIX.master, noFlash, opts);
    const marker = byId(result.checks, "avSync.marker");
    expect(marker.pass).toBe(false);
    expect(marker.reason).toBe("marker-missing");
    expect(metrics.video.markerTimeSec).toBeNull();
    expect(result.checks.some((c) => c.id === "avSync.skew")).toBe(false);
  });

  it("TC-110-22 audio を無効にすると audio.* が出ない", async () => {
    const { result, metrics } = await compare(FIX.master, FIX.clean, options({ audio: { enabled: false } }));
    expect(result.checks.some((c) => c.id.startsWith("audio."))).toBe(false);
    expect(metrics.audio).toBeUndefined();
    expect(result.pass).toBe(true);
  });

  it("TC-110-23 同じ入力で 2 回実行すると metrics が一致", async () => {
    const opts = options({ video: { times: SEC_1_9, masks: [], frameScan: true }, marker: { enabled: true } });
    const a = await compare(FIX.master, FIX.mutC, opts);
    const b = await compare(FIX.master, FIX.mutC, opts);
    expect(b.metrics).toEqual(a.metrics);
    expect(b.result).toEqual(a.result);
  });

  it("TC-110-24 全チェックと scan で 10 秒以内", async () => {
    const opts = options({ video: { times: SEC_1_9, masks: [], frameScan: true }, marker: { enabled: true } });
    const t0 = performance.now();
    await compare(FIX.master, FIX.clean, opts);
    expect(performance.now() - t0).toBeLessThan(10_000);
  });

  it("TC-110-25 master プロファイルでは mut_d の corr が合格", async () => {
    const opts = options({ profile: "master", thresholds: DEFAULT_THRESHOLDS.master });
    const { result } = await compare(FIX.master, FIX.mutD, opts);
    expect(result.profile).toBe("master");
    expect(failedIds(result.checks).some((id) => id.startsWith("video.ssim@"))).toBe(true);
    expect(byId(result.checks, "audio.corr").pass).toBe(true);
  });
});
