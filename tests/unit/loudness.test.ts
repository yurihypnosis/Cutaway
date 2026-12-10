import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { measureLoudness } from "../../src/analyze/audio-compare.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-audio.md

type Loud = Awaited<ReturnType<typeof measureLoudness>>;
let dir: string;
let master: Loud;
let gain: Loud;
let delay: Loud;
let lowbr: Loud;

beforeAll(async () => {
  dir = makeTmpDir("cutaway-loud-");
  [master, gain, delay, lowbr] = await Promise.all([
    measureLoudness(FIX.master),
    measureLoudness(FIX.mutB),
    measureLoudness(FIX.mutC),
    measureLoudness(FIX.mutD),
  ]);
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

describe("T-106 audio-loudness", () => {
  it("TC-106-01 master の LUFS と true peak", () => {
    near(master.integratedLufs, -21.7, 0.3);
    near(master.truePeakDbtp, -13.9, 0.3);
  });

  it("TC-106-02 mut_b の LUFS が +6.0 上がる", () => {
    near(gain.integratedLufs - master.integratedLufs, 6.0, 0.3);
  });

  it("TC-106-03 mut_b の true peak が +5.9 上がる", () => {
    near(gain.truePeakDbtp - master.truePeakDbtp, 5.9, 0.3);
  });

  it("TC-106-04 mut_d の LUFS はほとんど動かない (音量では検知できない)", () => {
    const d = lowbr.integratedLufs - master.integratedLufs;
    // 向きは ffmpeg のバージョンで変わる (8.0.1 は +0.4、9.1 は −0.455。E22)。大きさで見る
    expect(Math.abs(d)).toBeGreaterThanOrEqual(0.2);
    expect(Math.abs(d)).toBeLessThanOrEqual(0.6);
  });

  it("TC-106-05 mut_c (遅延) は音量が変わらない", () => {
    near(delay.integratedLufs - master.integratedLufs, 0, 0.2);
  });

  it("TC-106-06 音声のない動画は INPUT エラー", async () => {
    const noAudio = join(dir, "noaudio.mp4");
    ff(["-i", FIX.master, "-an", "-c:v", "copy", noAudio]);
    const e = await catchError(measureLoudness(noAudio));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-106-07 存在しないファイルは INPUT エラー", async () => {
    const e = await catchError(measureLoudness(join(dir, "nothing.mp4")));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-106-08 全無音の素材でも例外にならない", async () => {
    const silent = join(dir, "silent.m4a");
    ff(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10", "-c:a", "aac", silent]);
    const r = await measureLoudness(silent);
    // ebur128 は LUFS を −70.0 で止め、true peak は −inf を返す。JSON に書けて差も取れるよう、有限の下限値にする
    near(r.integratedLufs, -70, 0.1);
    expect(Number.isFinite(r.truePeakDbtp)).toBe(true);
    expect(r.truePeakDbtp).toBeLessThan(-100);
  });
});
