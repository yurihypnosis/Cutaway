import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { decodePcm, estimateOffset } from "../../src/analyze/align.ts";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-audio.md

let dir: string;
let master: Float32Array;
let clean: Float32Array;
let gain: Float32Array;
let delay: Float32Array;
let lowbr: Float32Array;
let delay600: Float32Array;
let early80: Float32Array;
let cut9: Float32Array;
let sr441: Float32Array;

// テスト内で作る素材 (docs/02-architecture/test-cases/README.md の表)
const audioOnly = (name: string, af: string[], extra: string[] = []): string => {
  const out = join(dir, name);
  ff(["-i", FIX.master, "-vn", ...(af.length ? ["-af", ...af] : []), ...extra, "-c:a", "aac", "-b:a", "128k", out]);
  return out;
};

beforeAll(async () => {
  dir = makeTmpDir("cutaway-align-");
  [master, clean, gain, delay, lowbr] = await Promise.all([
    decodePcm(FIX.master),
    decodePcm(FIX.clean),
    decodePcm(FIX.mutB),
    decodePcm(FIX.mutC),
    decodePcm(FIX.mutD),
  ]);
  delay600 = await decodePcm(audioOnly("d600.m4a", ["adelay=600:all=1,atrim=0:10"]));
  early80 = await decodePcm(audioOnly("early80.m4a", ["atrim=start=0.08,asetpts=PTS-STARTPTS"]));
  cut9 = await decodePcm(audioOnly("cut9.m4a", [], ["-t", "9"]));
  sr441 = await decodePcm(audioOnly("sr441.m4a", [], ["-ar", "44100"]));
});

const near = (actual: number, expected: number, tol: number) =>
  expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(tol);

const catchError = async (p: Promise<unknown>): Promise<AnalysisError> => {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(AnalysisError);
    return e as AnalysisError;
  }
  throw new Error("エラーが投げられなかった");
};

describe("T-108 audio-offset", () => {
  it("TC-108-01 master 同士は offset=0 で corr≥0.9999", () => {
    const r = estimateOffset(master, master);
    expect(r.offsetMs).toBe(0);
    expect(r.corr).toBeGreaterThanOrEqual(0.9999);
    expect(r.silent).toBe(false);
  });

  it("TC-108-02 mut_c は +80ms と推定される", () => {
    near(estimateOffset(master, delay).offsetMs, 80, 10);
  });

  it("TC-108-03 引数を入れ替えると −80ms (符号の確認)", () => {
    near(estimateOffset(delay, master).offsetMs, -80, 10);
  });

  it("TC-108-04 clean は offset 0・corr≥0.99", () => {
    const r = estimateOffset(master, clean);
    near(r.offsetMs, 0, 10);
    expect(r.corr).toBeGreaterThanOrEqual(0.99);
  });

  it("TC-108-05 mut_b は音量が違っても corr≥0.99", () => {
    const r = estimateOffset(master, gain);
    expect(r.offsetMs).toBe(0);
    expect(r.corr).toBeGreaterThanOrEqual(0.99);
  });

  it("TC-108-06 mut_d は corr が 0.99 を下回る", () => {
    const r = estimateOffset(master, lowbr);
    expect(r.offsetMs).toBe(0);
    near(r.corr, 0.979, 0.02);
    expect(r.corr).toBeLessThan(0.99);
  });

  it("TC-108-07 どちらかが無音なら silent=true", () => {
    const zeros = new Float32Array(master.length);
    for (const [a, b] of [[master, zeros], [zeros, master], [zeros, zeros]] as const) {
      expect(estimateOffset(a, b)).toEqual({ offsetMs: 0, corr: 0, silent: true });
    }
  });

  it("TC-108-08 10 秒の 1 組が 10 秒以内", () => {
    // 単独では約 0.7 秒。`pnpm test` の中では、ffmpeg を使うほかのテストと CPU を取り合って 1.3〜4 秒に伸びる (E9)
    const t0 = performance.now();
    estimateOffset(master, delay);
    expect(performance.now() - t0).toBeLessThan(10_000);
  });

  it("TC-108-09 maxLag を超えるずれは検出できず corr が低い", () => {
    // 600ms 遅れは maxLagMs=500 の外。探索範囲の端 (500) に張り付く。
    // master の音声は 440Hz のサイン波が優勢で、500ms はちょうど 220 周期なので、corr は 0.935 と高めに出る (実測 E13)。
    // それでも offsetMsMax (50) を超え、corr も golden の corrMin (0.99) を下回るので、判定では落ちる。
    const r = estimateOffset(master, delay600);
    expect(Math.abs(r.offsetMs)).toBeLessThanOrEqual(500);
    expect(Math.abs(r.offsetMs)).toBeGreaterThan(50);
    expect(r.corr).toBeLessThan(0.99);
  });

  it("TC-108-10 対象が 80ms 早い場合は −80ms", () => {
    near(estimateOffset(master, early80).offsetMs, -80, 10);
  });

  it("TC-108-11 長さが 1 秒違っても動く", () => {
    for (const r of [estimateOffset(master, cut9), estimateOffset(cut9, master)]) {
      near(r.offsetMs, 0, 10);
      expect(r.corr).toBeGreaterThanOrEqual(0.99);
      expect(r.silent).toBe(false);
    }
  });

  it("TC-108-12 decodePcm の長さが duration × 8000", () => {
    expect(master).toBeInstanceOf(Float32Array);
    near(master.length, 80000, 171); // AAC の 1 フレーム (1024 サンプル @48kHz) 分
  });

  it("TC-108-13 decodePcm のサンプルレートを変えられる", async () => {
    const pcm16k = await decodePcm(FIX.master, { sampleRate: 16000 });
    near(pcm16k.length, 160000, 342);
  });

  it("TC-108-14 存在しないファイルは INPUT エラー", async () => {
    const e = await catchError(decodePcm(join(dir, "nothing.mp4")));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-108-15 44.1kHz と 48kHz の 2 ファイルを比べられる", () => {
    const r = estimateOffset(master, sr441);
    near(r.offsetMs, 0, 10);
    expect(r.corr).toBeGreaterThanOrEqual(0.99);
  });
});
