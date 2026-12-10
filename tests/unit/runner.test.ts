import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { compareFrameDirs } from "../../src/analyze/compare.ts";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { CompareOptions } from "../../src/analyze/types.ts";
import { compareFramePairs } from "../../src/analyze/video-compare.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";
import { framePng } from "./helpers/media.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-301: シナリオを読み、捕捉 → 解析 → 比較を通しで実行する。ここは `file` ターゲット (ネット不要)。
// `web` ターゲットは tests/web/scenario.spec.ts。ADR-0009。
// pnpm を通さず、Node (24 は TypeScript を直接実行する) で CLI のファイルを起動する。

const RUNNER = resolve(import.meta.dirname, "../../src/cli/run-scenario.ts");

type Dirs = { scenarios: string; baselines: string; artifacts: string };
const makeDirs = (): Dirs => ({
  scenarios: makeTmpDir("cutaway-scenarios-"),
  baselines: makeTmpDir("cutaway-baselines-"),
  artifacts: makeTmpDir("cutaway-artifacts-"),
});

/** `scenarios/<id>.ts` を素のオブジェクトで書く (ランナーが defineScenario で検証する)。 */
const writeScenario = (dirs: Dirs, fileId: string, body: unknown): void => {
  writeFileSync(join(dirs.scenarios, `${fileId}.ts`), `export default ${JSON.stringify(body)};\n`);
};

const fileScenario = (id: string, target: string, golden = FIX.master) => ({
  id,
  target: { kind: "file", path: target },
  baseline: { golden },
});

const runScenarioCli = (dirs: Dirs, id: string, extra: string[] = []) => {
  const r = spawnSync(
    process.execPath,
    [RUNNER, id, "--scenarios", dirs.scenarios, "--baselines", dirs.baselines, "--artifacts", dirs.artifacts, ...extra],
    { encoding: "utf8" },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};

/** 1 回の実行の出力先 (`artifacts/<id>/<run-id>/`)。ちょうど 1 つあることも確かめる。 */
const onlyRunDir = (dirs: Dirs, id: string): string => {
  const runs = readdirSync(join(dirs.artifacts, id));
  expect(runs).toHaveLength(1);
  expect(runs[0]).toMatch(/^\d{8}T\d{6}Z$/);
  return join(dirs.artifacts, id, runs[0]!);
};

/** ディレクトリのファイル一覧と更新時刻 (書き換えられていないことの確認用)。 */
const snapshot = (dir: string): Record<string, number> => {
  const out: Record<string, number> = {};
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else out[p.slice(dir.length)] = statSync(p).mtimeMs;
    }
  };
  walk(dir);
  return out;
};

describe("T-301 scenario-runner", () => {
  it("TC-301-01 run:scenario が通しで動く", () => {
    const dirs = makeDirs();
    writeScenario(dirs, "file-clean", fileScenario("file-clean", FIX.clean));
    const r = runScenarioCli(dirs, "file-clean");
    expect(r.status, r.stderr).toBe(0);
    expect(r.stderr).toContain("PASS");
    const result = JSON.parse(readFileSync(join(onlyRunDir(dirs, "file-clean"), "result.json"), "utf8")) as { pass: boolean };
    expect(result.pass).toBe(true);
  });

  it("TC-301-02 成果物が artifacts/<id>/<run-id>/ に揃う", () => {
    const dirs = makeDirs();
    writeScenario(dirs, "file-mut-a", fileScenario("file-mut-a", FIX.mutA));
    const r = runScenarioCli(dirs, "file-mut-a");
    expect(r.status, r.stderr).toBe(1);

    const runDir = onlyRunDir(dirs, "file-mut-a");
    const runId = runDir.split("/").pop()!;
    const metrics = JSON.parse(readFileSync(join(runDir, "metrics.json"), "utf8")) as {
      schemaVersion: number;
      scenarioId: string;
      runId: string;
    };
    expect(metrics.schemaVersion).toBe(1);
    expect(metrics.scenarioId).toBe("file-mut-a");
    expect(metrics.runId).toBe(runId);

    const result = JSON.parse(readFileSync(join(runDir, "result.json"), "utf8")) as {
      pass: boolean;
      checks: { id: string; pass: boolean }[];
    };
    expect(result.pass).toBe(false);
    expect(result.checks.find((c) => c.id === "video.ssim@3.000")?.pass).toBe(false);

    for (const sub of ["frames", "baseline-frames", "diff"]) {
      expect(existsSync(join(runDir, sub, "t-0003.000.png")), `${sub}/t-0003.000.png`).toBe(true);
    }
  });

  it("TC-301-03 終了コードが 0 / 1 / 2", () => {
    const dirs = makeDirs();
    writeScenario(dirs, "file-clean", fileScenario("file-clean", FIX.clean));
    writeScenario(dirs, "file-mut-a", fileScenario("file-mut-a", FIX.mutA));
    // エラー 3 種: 検証エラー (id が不正)、基準のファイルがない。存在しない ID は実行時に渡すだけ
    writeScenario(dirs, "invalid-id", { ...fileScenario("Bad ID", FIX.clean) });
    writeScenario(dirs, "no-golden", fileScenario("no-golden", FIX.clean, join(makeTmpDir(), "nothing.mp4")));

    // ランナーは baselines/ を書き換えない
    const goldenDir = join(dirs.baselines, "file-clean");
    mkdirSync(join(goldenDir, "golden"), { recursive: true });
    writeFileSync(join(goldenDir, "baseline.json"), "{}\n");
    const before = snapshot(dirs.baselines);

    expect(runScenarioCli(dirs, "file-clean").status).toBe(0);
    expect(runScenarioCli(dirs, "file-mut-a").status).toBe(1);
    for (const id of ["nothing-here", "invalid-id", "no-golden"]) {
      const r = runScenarioCli(dirs, id);
      expect(r.status, id).toBe(2);
      expect(r.stderr.trim().length, id).toBeGreaterThan(0);
    }

    expect(snapshot(dirs.baselines)).toEqual(before);
  });
});

// --- analyze の PNG ペアの入口 (ADR-0009) ---
// テスト側の PNG は、本体の extractFrame に頼らず、ffmpeg で作る (helpers/media.ts の framePng)。

const frameName = (t: number) => `t-${t.toFixed(3).padStart(8, "0")}.png`;
const TIMES = [1, 2, 3, 4];

describe("T-301 frame-pairs", () => {
  let masterDir: string;
  let mutADir: string;
  beforeAll(() => {
    masterDir = makeTmpDir("cutaway-pairs-master-");
    mutADir = makeTmpDir("cutaway-pairs-muta-");
    mkdirSync(join(masterDir, "frames"));
    mkdirSync(join(mutADir, "frames"));
    for (const t of TIMES) {
      framePng(FIX.master, t, join(masterDir, "frames", frameName(t)));
      framePng(FIX.mutA, t, join(mutADir, "frames", frameName(t)));
    }
  });

  it("TC-301-04 compareFramePairs が PNG ペアで比べ、閾値割れの差分画像を保存する", async () => {
    const outDir = makeTmpDir("cutaway-pairs-out-");
    const samples = await compareFramePairs(masterDir, mutADir, TIMES, { ssimMin: 0.99, outDir });
    expect(samples.map((s) => s.t)).toEqual(TIMES);
    for (const s of samples) {
      if (s.t === 3) expect(s.ssim).toBeLessThan(0.7);
      else expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(0.99);
    }
    for (const sub of ["frames", "baseline-frames", "diff"]) {
      expect(readdirSync(join(outDir, sub)), sub).toEqual([frameName(3)]);
    }
    expect(samples.find((s) => s.t === 3)?.diffPng).toBe(join(outDir, "diff", frameName(3)));

    // 基準どうし: 全点 ≥ 0.9999 で、outDir には何も書かない
    const quietDir = makeTmpDir("cutaway-pairs-quiet-");
    const same = await compareFramePairs(masterDir, masterDir, TIMES, { ssimMin: 0.99, outDir: quietDir });
    for (const s of same) expect(s.ssim, `t=${s.t}`).toBeGreaterThanOrEqual(0.9999);
    expect(readdirSync(quietDir)).toEqual([]);
  });

  it("TC-301-05 compareFrameDirs が映像だけの結果を返す", async () => {
    const options: CompareOptions = {
      profile: "golden",
      thresholds: DEFAULT_THRESHOLDS.golden,
      video: { times: TIMES, masks: [], frameScan: false },
      audio: { enabled: true },
      marker: { enabled: false },
    };
    const { metrics, result } = await compareFrameDirs(masterDir, mutADir, options);
    expect(result.pass).toBe(false);
    expect(result.checks.filter((c) => !c.pass).map((c) => c.id)).toEqual(["video.ssim@3.000"]);
    expect(result.checks.some((c) => c.id.startsWith("audio."))).toBe(false);
    expect(metrics.audio).toBeUndefined();
    expect(metrics.video.samples).toHaveLength(4);

    const same = await compareFrameDirs(masterDir, masterDir, options);
    expect(same.result.pass).toBe(true);
  });

  it("TC-301-06 PNG が欠けていると INPUT エラー", async () => {
    const partial = makeTmpDir("cutaway-pairs-partial-");
    cpSync(masterDir, partial, { recursive: true });
    rmSync(join(partial, "frames", frameName(3)));
    const err = await compareFramePairs(partial, mutADir, [3], { ssimMin: 0.99 }).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AnalysisError);
    expect((err as AnalysisError).kind).toBe("INPUT");
  });
});
