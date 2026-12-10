import { join } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { audioChecks } from "../../src/analyze/audio-checks.ts";
import { detectSilence, measureLoudness } from "../../src/analyze/audio-compare.ts";
import { decodePcm, estimateOffset } from "../../src/analyze/align.ts";
import { probe } from "../../src/analyze/ffmpeg.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { AudioMetrics, Check, TargetAudioMetrics } from "../../src/analyze/types.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p1-audio.md

const GOLDEN = DEFAULT_THRESHOLDS.golden;
const MASTER_T = DEFAULT_THRESHOLDS.master;
const AUDIO_IDS = ["audio.lufsDelta", "audio.truePeakDelta", "audio.duration", "audio.silence", "audio.offset", "audio.corr"];

const failedIds = (checks: Check[]) => checks.filter((c) => !c.pass).map((c) => c.id);
const byId = (checks: Check[], id: string) => checks.find((c) => c.id === id)!;

const measure = async (file: string): Promise<AudioMetrics> => ({
  ...(await measureLoudness(file)),
  durationSec: (await probe(file)).durationSec,
  silences: await detectSilence(file),
});

let base: AudioMetrics;
let basePcm: Float32Array;
const measureTarget = async (file: string): Promise<TargetAudioMetrics> => {
  const m = await measure(file);
  const { offsetMs, corr, silent } = estimateOffset(basePcm, await decodePcm(file));
  return { ...m, offsetMs, corr, ...(silent ? { silent } : {}) };
};

let clean: TargetAudioMetrics;
let gain: TargetAudioMetrics;
let delay: TargetAudioMetrics;
let lowbr: TargetAudioMetrics;

beforeAll(async () => {
  base = await measure(FIX.master);
  basePcm = await decodePcm(FIX.master);
  [clean, gain, delay, lowbr] = await Promise.all([
    measureTarget(FIX.clean),
    measureTarget(FIX.mutB),
    measureTarget(FIX.mutC),
    measureTarget(FIX.mutD),
  ]);
});

// 合成の metrics (ffmpeg 不要)
const synthBase: AudioMetrics = {
  integratedLufs: -20,
  truePeakDbtp: -10,
  durationSec: 10,
  silences: [{ startSec: 6, endSec: 7 }],
};
const synthTarget = (over: Partial<TargetAudioMetrics> = {}): TargetAudioMetrics => ({
  ...synthBase,
  offsetMs: 0,
  corr: 1,
  ...over,
});

describe("T-109 audio-mutations", () => {
  it("TC-109-01 clean は音声チェックが全て合格", () => {
    expect(failedIds(audioChecks(base, clean, GOLDEN))).toEqual([]);
  });

  it("TC-109-02 mut_b は音量の 2 チェックだけ失敗", () => {
    expect(failedIds(audioChecks(base, gain, GOLDEN)).sort()).toEqual(["audio.lufsDelta", "audio.truePeakDelta"]);
  });

  it("TC-109-03 mut_c は offset と silence が失敗、corr は合格", () => {
    const checks = audioChecks(base, delay, GOLDEN);
    expect(failedIds(checks).sort()).toEqual(["audio.offset", "audio.silence"]);
    expect(byId(checks, "audio.corr").pass).toBe(true);
    expect(byId(checks, "audio.lufsDelta").pass).toBe(true);
    expect(Math.abs((byId(checks, "audio.offset").actual as number) - 80)).toBeLessThanOrEqual(10);
    const sil = byId(checks, "audio.silence").actual as { startDeltaMs: number; endDeltaMs: number };
    expect(Math.abs(sil.startDeltaMs - 80)).toBeLessThanOrEqual(20);
  });

  it("TC-109-04 mut_d は corr だけ失敗し、音量は合格", () => {
    const checks = audioChecks(base, lowbr, GOLDEN);
    expect(failedIds(checks)).toEqual(["audio.corr"]);
    expect(byId(checks, "audio.lufsDelta").pass).toBe(true);
    expect(byId(checks, "audio.truePeakDelta").pass).toBe(true);
    expect(Math.abs((byId(checks, "audio.corr").actual as number) - 0.979)).toBeLessThanOrEqual(0.02);
  });

  it("TC-109-05 チェックの形と ID", () => {
    for (const target of [clean, gain, delay, lowbr]) {
      const checks = audioChecks(base, target, GOLDEN);
      expect(checks.map((c) => c.id)).toEqual(AUDIO_IDS);
      for (const c of checks) {
        expect(Object.keys(c).sort()).toEqual(expect.arrayContaining(["actual", "id", "limit", "pass"]));
        expect(c.pass).toBeTypeOf("boolean");
        if (c.pass) expect(c.reason).toBeUndefined();
        else expect(c.reason).toBeTypeOf("string");
      }
    }
  });

  it("TC-109-06 無音の入力は audio.corr が silent-input で失敗", async () => {
    const silentFile = join(makeTmpDir("cutaway-amut-"), "silent.m4a");
    ff(["-f", "lavfi", "-i", "anullsrc=r=48000:cl=stereo", "-t", "10", "-c:a", "aac", silentFile]);
    const target = await measureTarget(silentFile);
    expect(target.silent).toBe(true);
    const corr = byId(audioChecks(base, target, GOLDEN), "audio.corr");
    expect(corr.pass).toBe(false);
    expect(corr.reason).toBe("silent-input");
  });

  it("TC-109-07 master プロファイルでは mut_d の corr が合格", () => {
    const checks = audioChecks(base, lowbr, MASTER_T);
    expect(byId(checks, "audio.corr").pass).toBe(true);
    expect(failedIds(checks)).toEqual([]);
  });

  it("TC-109-08 値が閾値ちょうどなら合格", () => {
    for (const sign of [1, -1]) {
      const target = synthTarget({
        integratedLufs: synthBase.integratedLufs + sign * GOLDEN.lufsDeltaMax,
        truePeakDbtp: synthBase.truePeakDbtp + sign * GOLDEN.truePeakDeltaMax,
        durationSec: synthBase.durationSec + sign * GOLDEN.durationTolSec,
        silences: [{ startSec: 6 + (sign * GOLDEN.silenceTolMs) / 1000, endSec: 7 + (sign * GOLDEN.silenceTolMs) / 1000 }],
        offsetMs: sign * GOLDEN.offsetMsMax,
        corr: GOLDEN.corrMin,
      });
      const checks = audioChecks(synthBase, target, GOLDEN);
      expect(failedIds(checks), `sign=${sign}`).toEqual([]);
    }
  });

  it("TC-109-09 無音区間の数が違えば audio.silence が失敗", () => {
    const checks = audioChecks(synthBase, synthTarget({ silences: [] }), GOLDEN);
    expect(failedIds(checks)).toEqual(["audio.silence"]);
    expect(byId(checks, "audio.silence").reason).toBe("silence count mismatch");
  });

  it("TC-109-10 長さの差が許容幅を超えたら失敗", () => {
    const exact = audioChecks(synthBase, synthTarget({ durationSec: 10 + GOLDEN.durationTolSec }), GOLDEN);
    expect(byId(exact, "audio.duration").pass).toBe(true);
    const over = audioChecks(synthBase, synthTarget({ durationSec: 10 + GOLDEN.durationTolSec + 0.001 }), GOLDEN);
    expect(failedIds(over)).toEqual(["audio.duration"]);
  });
});
