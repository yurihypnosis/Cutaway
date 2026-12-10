import { readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { compareFramesAt, frameSsim, scanAllFrames } from "../../src/analyze/video-compare.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff, framePng, probeRaw } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-video.md

const SEC_1_9 = [1, 2, 3, 4, 5, 6, 7, 8, 9];
const FULL = { x: 0, y: 0, w: 640, h: 360 };
const LEFT_HALF = { x: 0, y: 0, w: 320, h: 360 };
const RED = (enable: string) => `drawbox=x=0:y=0:w=iw:h=ih:color=red@1:t=fill:enable='${enable}'`;

let dir: string;
let small: string; // 320x180 に縮小
let fps25: string; // 25fps に変換
let redTwo: string; // t=3.0 の 2 フレームを赤に
let redThree: string; // t=3.0 の 2 フレームと t=6.0 の 1 フレームを赤に

beforeAll(() => {
  dir = makeTmpDir("cutaway-vcmp-");
  const enc = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-g", "30", "-an"];
  small = join(dir, "small.mp4");
  ff(["-i", FIX.master, "-vf", "scale=320:180", ...enc, small]);
  fps25 = join(dir, "fps25.mp4");
  ff(["-i", FIX.master, "-vf", "fps=25", ...enc, fps25]);
  redTwo = join(dir, "red2.mp4");
  ff(["-i", FIX.master, "-vf", RED("between(t,3.0,3.0666)"), ...enc, redTwo]);
  redThree = join(dir, "red3.mp4");
  ff(["-i", FIX.master, "-vf", RED("between(t,3.0,3.0666)+between(t,6.0,6.0333)"), ...enc, redThree]);
});

const dims = (png: string) => {
  const v = probeRaw(png).streams.find((s) => s.codec_type === "video")!;
  return [v.width, v.height];
};

const catchError = async (p: Promise<unknown>): Promise<AnalysisError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AnalysisError);
    return e as AnalysisError;
  }
  throw new Error("エラーが投げられなかった");
};

describe("T-104 video-ssim", () => {
  it("TC-104-01 master 同士は t=1..9 が全て 0.9999 以上", async () => {
    const samples = await compareFramesAt(FIX.master, FIX.master, SEC_1_9);
    expect(samples).toHaveLength(9);
    for (const s of samples) expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(0.9999);
  });

  it("TC-104-02 frameSsim が mut_a の t=3 を 0.67 前後と測る", async () => {
    const a = join(dir, "m3.png");
    const b = join(dir, "a3.png");
    framePng(FIX.master, 3, a);
    framePng(FIX.mutA, 3, b);
    expect(Math.abs((await frameSsim(a, b)) - 0.67)).toBeLessThanOrEqual(0.02);
  });

  it("TC-104-03 mut_a は t=3 だけが 0.7 未満", async () => {
    const samples = await compareFramesAt(FIX.master, FIX.mutA, SEC_1_9);
    expect(samples).toHaveLength(9);
    for (const s of samples) {
      if (s.t === 3) expect(s.ssim).toBeLessThan(0.7);
      else expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(0.99);
    }
  });

  it("TC-104-04 失敗した時刻だけ diff と両フレームが保存される", async () => {
    const outDir = join(dir, "out04");
    await compareFramesAt(FIX.master, FIX.mutA, SEC_1_9, { ssimMin: 0.99, outDir });
    expect(readdirSync(join(outDir, "diff"))).toEqual(["t-0003.000.png"]);
    expect(readdirSync(join(outDir, "frames"))).toEqual(["t-0003.000.png"]);
    expect(readdirSync(join(outDir, "baseline-frames"))).toEqual(["t-0003.000.png"]);
  });

  it("TC-104-05 diff 画像のサイズが基準と同じ", async () => {
    const outDir = join(dir, "out05");
    await compareFramesAt(FIX.master, FIX.mutA, [3], { ssimMin: 0.99, outDir });
    expect(dims(join(outDir, "diff", "t-0003.000.png"))).toEqual([640, 360]);
  });

  it("TC-104-06 全面マスクで SSIM=1.0", async () => {
    const [s] = await compareFramesAt(FIX.master, FIX.mutA, [3], { masks: [FULL] });
    expect(s!.ssim).toBeGreaterThanOrEqual(0.999999);
  });

  it("TC-104-07 左半分のマスクで SSIM が上がる", async () => {
    const [none] = await compareFramesAt(FIX.master, FIX.mutA, [3]);
    const [half] = await compareFramesAt(FIX.master, FIX.mutA, [3], { masks: [LEFT_HALF] });
    expect(half!.ssim).toBeGreaterThan(none!.ssim);
  });

  it("TC-104-08 解像度の違う対象を基準に合わせて比べる", async () => {
    const outDir = join(dir, "out08");
    const samples = await compareFramesAt(FIX.master, small, SEC_1_9, { ssimMin: 0.9999, outDir });
    expect(samples).toHaveLength(9);
    for (const s of samples) {
      expect(s.ssim).toBeGreaterThan(0);
      expect(s.ssim).toBeLessThanOrEqual(1);
    }
    for (const sub of ["diff", "frames", "baseline-frames"]) {
      expect(dims(join(outDir, sub, "t-0003.000.png")), sub).toEqual([640, 360]);
    }
  });

  it("TC-104-09 scanAllFrames が mut_a の破壊を 1 区間で返す", async () => {
    const scan = await scanAllFrames(FIX.master, FIX.mutA, 0.99);
    expect(scan.belowThreshold).toHaveLength(1);
    const [r] = scan.belowThreshold;
    expect(r!.fromSec).toBeCloseTo(3.0, 1);
    expect(r!.toSec).toBeCloseTo(3.0, 1);
    expect(Math.abs(r!.minSsim - 0.668)).toBeLessThanOrEqual(0.02);
    expect(Math.abs(scan.minSsim - 0.668)).toBeLessThanOrEqual(0.02);
    expect(scan.minAtSec).toBeCloseTo(3.0, 1);
  });

  it("TC-104-10 scanAllFrames は clean で区間なし", async () => {
    const scan = await scanAllFrames(FIX.master, FIX.clean, 0.99);
    expect(scan.belowThreshold).toEqual([]);
    expect(Math.abs(scan.minSsim - 0.9973)).toBeLessThanOrEqual(0.002);
  });

  it("TC-104-11 scanAllFrames は fps が違うと INPUT エラー", async () => {
    const e = await catchError(scanAllFrames(FIX.master, fps25, 0.99));
    expect(e.kind).toBe("INPUT");
    expect(e.message).toMatch(/format/);
  });

  it("TC-104-12 scanAllFrames は解像度が違うと INPUT エラー", async () => {
    const e = await catchError(scanAllFrames(FIX.master, small, 0.99));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-104-13 時刻が空なら空配列", async () => {
    expect(await compareFramesAt(FIX.master, FIX.master, [])).toEqual([]);
  });

  it("TC-104-14 範囲外の t は末尾に丸める", async () => {
    const samples = await compareFramesAt(FIX.master, FIX.master, [99]);
    expect(samples).toHaveLength(1);
    expect(samples[0]).toMatchObject({ t: 99, frameIndex: 299 });
    expect(samples[0]!.ssim).toBeGreaterThanOrEqual(0.9999);
  });

  it("TC-104-15 frameIndex は round(t × fps)", async () => {
    const [s] = await compareFramesAt(FIX.master, FIX.master, [3.0]);
    expect(s!.frameIndex).toBe(90);
  });

  it("TC-104-16 連続する 2 フレームの破壊は 1 区間", async () => {
    const scan = await scanAllFrames(FIX.master, redTwo, 0.99);
    expect(scan.belowThreshold).toHaveLength(1);
    const [r] = scan.belowThreshold;
    expect(r!.fromSec).toBeCloseTo(3.0, 1);
    expect(r!.toSec).toBeCloseTo(3.033, 1);
    expect(r!.toSec).toBeGreaterThan(r!.fromSec);
  });

  it("TC-104-17 離れた 2 か所の破壊は 2 区間", async () => {
    const scan = await scanAllFrames(FIX.master, redThree, 0.99);
    expect(scan.belowThreshold).toHaveLength(2);
    const [a, b] = scan.belowThreshold;
    expect(a!.fromSec).toBeCloseTo(3.0, 1);
    expect(a!.toSec).toBeCloseTo(3.033, 1);
    expect(b!.fromSec).toBeCloseTo(6.0, 1);
    expect(b!.toSec).toBeCloseTo(6.0, 1);
  });
});
