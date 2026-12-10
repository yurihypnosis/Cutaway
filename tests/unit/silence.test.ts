import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { detectSilence } from "../../src/analyze/audio-compare.ts";
import { AnalysisError, probe } from "../../src/analyze/ffmpeg.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-audio.md

const SINE = ["-f", "lavfi", "-i", "sine=frequency=440:duration=10:sample_rate=48000"];
let dir: string;

// テスト内で作る素材 (docs/02-architecture/test-cases/README.md の表)
const make = (name: string, input: string[], af?: string[]): string => {
  const out = join(dir, name);
  ff([...input, ...(af ? ["-af", ...af] : []), "-c:a", "aac", "-b:a", "128k", out]);
  return out;
};

beforeAll(() => {
  dir = makeTmpDir("cutaway-silence-");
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

describe("T-107 audio-silence", () => {
  it("TC-107-01 master の無音が 6.0〜7.0 の 1 区間", async () => {
    const s = await detectSilence(FIX.master);
    expect(s).toHaveLength(1);
    near(s[0]!.startSec, 6.0, 0.05);
    near(s[0]!.endSec, 7.0, 0.05);
  });

  it("TC-107-02 mut_c の無音開始が master より 80ms 遅い", async () => {
    const [m] = await detectSilence(FIX.master);
    const [c] = await detectSilence(FIX.mutC);
    near((c!.startSec - m!.startSec) * 1000, 80, 20);
  });

  it("TC-107-03 clean の境界は AAC で少しだけずれる", async () => {
    const [m] = await detectSilence(FIX.master);
    const [c] = await detectSilence(FIX.clean);
    near(c!.startSec, m!.startSec, 0.06);
    near(c!.endSec, m!.endSec, 0.06);
  });

  it("TC-107-04 末尾が無音なら最後の end は duration", async () => {
    const tail = join(dir, "tail.mp4");
    ff(["-i", FIX.master, "-af", "volume=0:enable='gte(t,8)'", "-c:v", "copy", "-c:a", "aac", "-b:a", "128k", tail]);
    const s = await detectSilence(tail);
    const { durationSec } = await probe(tail);
    expect(s.length).toBeGreaterThanOrEqual(1);
    near(s.at(-1)!.endSec, durationSec, 0.05);
    near(s.at(-1)!.startSec, 8.0, 0.05);
  });

  it("TC-107-05 無音がなければ空配列", async () => {
    expect(await detectSilence(make("sine.m4a", SINE))).toEqual([]);
  });

  it("TC-107-06 全体が無音なら [0, duration] の 1 区間", async () => {
    const silent = make("silent.m4a", ["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10"]);
    const s = await detectSilence(silent);
    const { durationSec } = await probe(silent);
    expect(s).toHaveLength(1);
    near(s[0]!.startSec, 0, 0.05);
    near(s[0]!.endSec, durationSec, 0.05);
  });

  it("TC-107-07 0.3 秒未満の無音は検出しない", async () => {
    expect(await detectSilence(make("short.m4a", SINE, ["volume=0:enable='between(t,4,4.2)'"]))).toEqual([]);
  });

  it("TC-107-08 音声のない動画は INPUT エラー", async () => {
    const noAudio = join(dir, "noaudio.mp4");
    ff(["-i", FIX.master, "-an", "-c:v", "copy", noAudio]);
    const e = await catchError(detectSilence(noAudio));
    expect(e.kind).toBe("INPUT");
  });

  it("TC-107-09 先頭が無音なら start=0", async () => {
    const s = await detectSilence(make("start.m4a", SINE, ["volume=0:enable='lt(t,1)'"]));
    expect(s.length).toBeGreaterThanOrEqual(1);
    near(s[0]!.startSec, 0, 0.05);
    near(s[0]!.endSec, 1.0, 0.05);
  });
});
