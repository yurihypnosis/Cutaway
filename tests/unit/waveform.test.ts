import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { alignWaveform, decodePcm, estimateOffset } from "../../src/analyze/align.ts";
import { audioChecks } from "../../src/analyze/audio-checks.ts";
import { calibrateThresholds, worstValues } from "../../src/analyze/calibrate.ts";
import { compare } from "../../src/analyze/compare.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { AudioMetrics, Check, CompareOptions, Result, TargetAudioMetrics } from "../../src/analyze/types.ts";
import { defineScenario, toCompareOptions } from "../../src/config/schema.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { ff } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md の T-310
// 期待値の根拠: docs/03-research/experiments.md の E23

const SR = 48000;
const CLI = resolve(import.meta.dirname, "../../src/cli/compare.ts");

let dir: string;
let dropout30: string; // 3.0〜3.03 秒を無音にした素材 (AAC)
let delay37: string; // PCM で 37 ms 遅らせた素材
let half: string; // 0.5 サンプル遅らせた素材
let cut5: string; // 5 秒に切った素材 (AAC)

type Aligned = { lagMs: number; residualDb: number; overlapSec: number; silent?: boolean };

/** 8 kHz で粗いラグを求め、48 kHz で整列する (compare と同じ手順)。 */
const align = async (baseline: string, target: string): Promise<{ w: Aligned; corr: number }> => {
  const [b8, t8] = await Promise.all([decodePcm(baseline), decodePcm(target)]);
  const { offsetMs, corr } = estimateOffset(b8, t8);
  const [b48, t48] = await Promise.all([
    decodePcm(baseline, { sampleRate: SR }),
    decodePcm(target, { sampleRate: SR }),
  ]);
  return { w: alignWaveform(b48, t48, offsetMs), corr };
};

const inRange = (v: number, lo: number, hi: number) => {
  expect(v, `${v} が ${lo}〜${hi} の範囲`).toBeGreaterThanOrEqual(lo);
  expect(v, `${v} が ${lo}〜${hi} の範囲`).toBeLessThanOrEqual(hi);
};

const near = (actual: number, expected: number, tol: number) =>
  expect(Math.abs(actual - expected), `${actual} vs ${expected}`).toBeLessThanOrEqual(tol);

const AAC = ["-c:a", "aac", "-b:a", "128k", "-ar", "48000"];

beforeAll(() => {
  dir = makeTmpDir("cutaway-waveform-");
  dropout30 = join(dir, "dropout30.mp4"); // compare に渡すので映像は付ける (コピー)
  ff(["-i", FIX.master, "-c:v", "copy", "-af", "volume=0:enable='between(t,3,3.03)'", ...AAC, dropout30]);
  delay37 = join(dir, "delay37.wav");
  ff(["-i", FIX.master, "-vn", "-af", "adelay=37:all=1", "-c:a", "pcm_f32le", delay37]);
  half = join(dir, "half.wav");
  ff(["-i", FIX.master, "-vn", "-af", "aresample=96000,adelay=1S:all=1,aresample=48000", "-c:a", "pcm_f32le", half]);
  cut5 = join(dir, "cut5.m4a");
  ff(["-i", FIX.master, "-vn", "-t", "5", ...AAC, cut5]);
});

describe("T-310 audio-waveform-align", () => {
  it("TC-310-01 master vs master は、ラグ 0、残差 −100 dB 以下 (完全一致)", async () => {
    const { w } = await align(FIX.master, FIX.master);
    expect(w.lagMs).toBe(0);
    expect(w.residualDb).toBeLessThanOrEqual(-100);
    near(w.overlapSec, 10, 0.1);
    expect(w.silent).toBeUndefined();
  });

  it("TC-310-02 PCM で 37 ms 遅らせた素材は、ラグ 37 ms を復元し、残差 −100 dB 以下", async () => {
    const { w } = await align(FIX.master, delay37);
    near(w.lagMs, 37, 0.1);
    expect(w.residualDb).toBeLessThanOrEqual(-100);
  });

  it("TC-310-03 clean は、ラグ 0、残差 −55〜−40 dB", async () => {
    const { w } = await align(FIX.master, FIX.clean);
    expect(w.lagMs).toBe(0);
    inRange(w.residualDb, -55, -40);
  });

  it("TC-310-04 mut_b (+6 dB) は、ラグ 0、残差 −55〜−40 dB で、clean と ±5 dB (音量に依存しない)", async () => {
    const [{ w }, clean] = await Promise.all([align(FIX.master, FIX.mutB), align(FIX.master, FIX.clean)]);
    expect(w.lagMs).toBe(0);
    inRange(w.residualDb, -55, -40);
    near(w.residualDb, clean.w.residualDb, 5);
  });

  it("TC-310-05 mut_c (+80 ms) は、ラグ +80 ms を復元し、残差 −40〜−30 dB", async () => {
    const { w } = await align(FIX.master, FIX.mutC);
    near(w.lagMs, 80, 0.1);
    inRange(w.residualDb, -40, -30);
  });

  it("TC-310-06 mut_d (低ビットレート) は、残差が −20 dB より大きい", async () => {
    const { w } = await align(FIX.master, FIX.mutD);
    expect(w.residualDb).toBeGreaterThan(-20);
  });

  it("TC-310-07 30 ms の欠落は、残差 −27〜−20 dB (corr は 0.99 以上で見逃す差)", async () => {
    const { w, corr } = await align(FIX.master, dropout30);
    inRange(w.residualDb, -27, -20);
    expect(corr).toBeGreaterThanOrEqual(0.99);
  });

  it("TC-310-08 0.5 サンプル遅れは、ラグ 0、残差 −30〜−20 dB (整数サンプル整列の限界)", async () => {
    const { w } = await align(FIX.master, half);
    expect(w.lagMs).toBe(0);
    inRange(w.residualDb, -30, -20);
  });

  it("TC-310-09 片方が無音なら silent: true で、audio.waveform は silent-input で落ちる", async () => {
    const master = await decodePcm(FIX.master, { sampleRate: SR });
    const w = alignWaveform(master, new Float32Array(480000), 0);
    expect(w.silent).toBe(true);
    expect(w.residualDb).toBe(0);

    const base: AudioMetrics = { integratedLufs: -21.7, truePeakDbtp: -13.8, durationSec: 10, silences: [] };
    const target: TargetAudioMetrics = { ...base, offsetMs: 0, corr: 0, silent: true, waveform: w };
    const check = audioChecks(base, target, DEFAULT_THRESHOLDS.golden).find((c) => c.id === "audio.waveform");
    expect(check?.pass).toBe(false);
    expect(check?.reason).toBe("silent-input");
  });

  it("TC-310-10 長さが違うときは、重なる区間 (5 秒) だけで測る", async () => {
    const { w } = await align(FIX.master, cut5);
    inRange(w.overlapSec, 4.9, 5.1);
    inRange(w.residualDb, -55, -40);
  });

  it("TC-310-11 audio.align が無いと、従来の 16 チェックで audio.waveform が無い", async () => {
    const { metrics, result } = await compare(FIX.master, FIX.clean, options({ align: undefined }));
    expect(result.checks).toHaveLength(16);
    expect(result.checks.map((c) => c.id)).not.toContain("audio.waveform");
    expect(metrics.audio?.waveform).toBeUndefined();
  });

  it("TC-310-12 audio.align で mut_c は、17 チェック。audio.offset は落ち、audio.waveform は通る", async () => {
    const { metrics, result } = await compare(FIX.master, FIX.mutC, options({ align: true }));
    expect(result.checks).toHaveLength(17);
    const ids = result.checks.map((c) => c.id);
    expect(ids[ids.indexOf("audio.corr") + 1]).toBe("audio.waveform");
    expect(byId(result.checks, "audio.offset").pass).toBe(false);
    expect(byId(result.checks, "audio.waveform").pass).toBe(true);
    near(metrics.audio!.waveform!.lagMs, 80, 0.1);
  });

  it("TC-310-13 audio.align で 30 ms の欠落は、audio.waveform が落ち、audio.corr は通る", async () => {
    const { result } = await compare(FIX.master, dropout30, options({ align: true }));
    const w = byId(result.checks, "audio.waveform");
    expect(w.pass).toBe(false);
    expect(w.reason).toBe("waveform differs");
    expect(byId(result.checks, "audio.corr").pass).toBe(true);
  });

  it("TC-310-14 シナリオの audio.align は既定 false で、true なら compare に渡り、residualDbMax を上書きできる", () => {
    const base = { id: "s", target: { kind: "file", path: "x.mp4" }, baseline: { golden: "g.mp4" } } as const;
    expect(toCompareOptions(defineScenario(base), 10).audio.align).toBe(false);
    expect(toCompareOptions(defineScenario({ ...base, audio: { align: true } }), 10).audio.align).toBe(true);
    const o = toCompareOptions(defineScenario({ ...base, thresholds: { residualDbMax: -25 } }), 10);
    expect(o.thresholds.residualDbMax).toBe(-25);
    expect(() => defineScenario({ ...base, thresholds: { residualDb: -25 } } as never)).toThrow();
  });

  it("TC-310-15 compare --align は audio.waveform を含む result.json を書き、mut_c で終了コード 1", () => {
    const run = (extra: string[]) => {
      const out = makeTmpDir("cutaway-cli-");
      const r = spawnSync(process.execPath, [CLI, FIX.master, FIX.mutC, ...extra, "--out", out], { encoding: "utf8" });
      const file = join(out, "result.json");
      const ids = existsSync(file) ? (JSON.parse(readFileSync(file, "utf8")) as Result).checks.map((c) => c.id) : [];
      return { status: r.status, ids, stderr: r.stderr };
    };
    const withAlign = run(["--align"]);
    expect(withAlign.status, withAlign.stderr).toBe(1);
    expect(withAlign.ids).toContain("audio.waveform");
    expect(run([]).ids).not.toContain("audio.waveform");
  });

  it("TC-310-16 校正は residualDbMax を max(最悪値 + 6, −20) で決める", () => {
    const resultWith = (db: number): Result => ({
      schemaVersion: 1,
      pass: true,
      profile: "golden",
      checks: [{ id: "audio.waveform", pass: true, actual: db, limit: { max: -30 } }],
      warnings: [],
    });
    const thresholdFor = (...dbs: number[]) =>
      calibrateThresholds(worstValues(dbs.map(resultWith)), DEFAULT_THRESHOLDS.master).residualDbMax;
    expect(thresholdFor(-120)).toBe(-20);
    expect(thresholdFor(-120, -120, -120, -120, -26.1)).toBe(-20);
    expect(thresholdFor(-10)).toBe(-4); // master の既定値 (−20) への丸めは掛からない
  });

  it("TC-310-17 10 秒の素材 1 組で、デコードを含めて 10 秒以内", async () => {
    const t0 = performance.now();
    await align(FIX.master, FIX.mutC);
    expect((performance.now() - t0) / 1000).toBeLessThan(10);
  });
});

// --- compare の呼び出し ---
const options = ({ align }: { align: boolean | undefined }): CompareOptions => ({
  profile: "golden",
  thresholds: DEFAULT_THRESHOLDS.golden,
  video: { times: Array.from({ length: 10 }, (_, i) => i), masks: [], frameScan: false },
  audio: align === undefined ? { enabled: true } : { enabled: true, align },
  marker: { enabled: false },
});

const byId = (checks: Check[], id: string): Check => {
  const c = checks.find((x) => x.id === id);
  expect(c, `${id} がある`).toBeDefined();
  return c!;
};
