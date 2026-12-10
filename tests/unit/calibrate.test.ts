import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { beforeAll, describe, expect, it } from "vitest";
import { calibrateThresholds, worstValues } from "../../src/analyze/calibrate.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import type { Check, Result } from "../../src/analyze/types.ts";
import { runScenario } from "../../src/cli/run-scenario.ts";
import { defineScenario } from "../../src/config/schema.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-302: baseline:update と calibrate。ここは `file` ターゲット (ネット不要)。web での 5 回は T-303 の完了条件で確かめる。
// pnpm を通さず、Node (24 は TypeScript を直接実行する) で CLI のファイルを起動する。

const CLI = (name: string) => resolve(import.meta.dirname, `../../src/cli/${name}.ts`);

type Dirs = { scenarios: string; baselines: string; artifacts: string };
const makeDirs = (): Dirs => ({
  scenarios: makeTmpDir("cutaway-scenarios-"),
  baselines: makeTmpDir("cutaway-baselines-"),
  artifacts: makeTmpDir("cutaway-artifacts-"),
});

const writeScenario = (dirs: Dirs, fileId: string, body: unknown): void => {
  writeFileSync(join(dirs.scenarios, `${fileId}.ts`), `export default ${JSON.stringify(body)};\n`);
};

const fileScenario = (id: string, target: string, golden: string, extra: object = {}) => ({
  id,
  target: { kind: "file", path: target },
  baseline: { golden },
  video: { timestamps: [1, 3, 5, 7] }, // 校正で何度も回すので、サンプルは少なくする
  ...extra,
});

const cli = (name: string, dirs: Dirs, id: string, extra: string[] = []) => {
  const r = spawnSync(
    process.execPath,
    [CLI(name), id, "--scenarios", dirs.scenarios, "--baselines", dirs.baselines, "--artifacts", dirs.artifacts, ...extra],
    { encoding: "utf8" },
  );
  return { status: r.status, stdout: r.stdout, stderr: r.stderr };
};

const sha256 = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex");
const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;

type Meta = {
  schemaVersion: number;
  scenarioId: string;
  kind: string;
  createdAt: string;
  capture: { mode: string };
  env: { ffmpeg: string; node: string; chrome?: string };
  calibration?: { runs: number; thresholds: Record<string, number> };
};

describe("T-302 baseline-update", () => {
  it("TC-302-01 baseline:update だけが golden を書き換える", () => {
    const dirs = makeDirs();
    const id = "update-file";
    const golden = join(dirs.baselines, id, "golden", "video.mp4");

    writeScenario(dirs, id, fileScenario(id, FIX.master, "golden/video.mp4"));
    const up = cli("baseline-update", dirs, id);
    expect(up.status, up.stderr).toBe(0);
    expect(sha256(golden)).toBe(sha256(FIX.master));
    const meta = readJson<Meta>(join(dirs.baselines, id, "baseline.json"));
    expect(meta).toMatchObject({ schemaVersion: 1, scenarioId: id, kind: "golden", capture: { mode: "file" } });
    expect(Number.isNaN(Date.parse(meta.createdAt))).toBe(false);
    expect(meta.env.ffmpeg.length).toBeGreaterThan(0);

    // 対象を mut_a に変えて run:scenario: 不合格 (1) になるが、golden は変わらない
    writeScenario(dirs, id, fileScenario(id, FIX.mutA, "golden/video.mp4"));
    const before = { sha: sha256(golden), mtime: statSync(golden).mtimeMs };
    expect(cli("run-scenario", dirs, id).status).toBe(1);
    expect({ sha: sha256(golden), mtime: statSync(golden).mtimeMs }).toEqual(before);

    // 校正を入れてから baseline:update すると、golden が変わり、古い校正は消える
    writeFileSync(
      join(dirs.baselines, id, "baseline.json"),
      `${JSON.stringify({ ...meta, calibration: { runs: 5, calibratedAt: meta.createdAt, worst: {}, thresholds: { ssimMin: 0.5 } } })}\n`,
    );
    expect(cli("baseline-update", dirs, id).status).toBe(0);
    expect(sha256(golden)).toBe(sha256(FIX.mutA));
    expect(readJson<Meta>(join(dirs.baselines, id, "baseline.json")).calibration).toBeUndefined();

    // golden が baselines/<id>/ の外、または別のシナリオの golden を共有するものは、拒否して何も書き換えない
    const outside = join(makeTmpDir("cutaway-outside-"), "golden.mp4");
    writeFileSync(outside, readFileSync(FIX.master));
    writeScenario(dirs, "outside", fileScenario("outside", FIX.mutA, outside));
    writeScenario(dirs, "shared", fileScenario("shared", FIX.master, `../${id}/golden/video.mp4`));
    const keep = { outside: sha256(outside), shared: sha256(golden) };
    for (const refused of ["outside", "shared"]) {
      const r = cli("baseline-update", dirs, refused);
      expect(r.status, refused).toBe(2);
      expect(r.stderr.trim().length, refused).toBeGreaterThan(0);
    }
    expect(sha256(outside)).toBe(keep.outside);
    expect(sha256(golden)).toBe(keep.shared);
  });
});

// --- 校正 (analysis-spec 5.3) ---

const M = DEFAULT_THRESHOLDS.master;

describe("T-302 calibrate (pure)", () => {
  it("TC-302-03 校正値が master より緩ければ master に丸める", () => {
    const t = calibrateThresholds({ ssimMin: 0.9, offsetMsMax: 40, corrMin: 0.8 }, M);
    expect(t.ssimMin).toBe(M.ssimMin); // 0.895 < 0.95
    expect(t.offsetMsMax).toBe(M.offsetMsMax); // 80 > 50
    expect(t.corrMin).toBe(M.corrMin); // 0.795 < 0.95
    // 境界: 校正値がちょうど master と同じ (0.955 − 0.005 = 0.95)
    expect(calibrateThresholds({ ssimMin: 0.955 }, M).ssimMin).toBe(0.95);
    // master より厳しいときは、校正値のまま
    expect(calibrateThresholds({ ssimMin: 1.0 }, M).ssimMin).toBe(0.995);
  });
});

describe("T-302 calibrate (file)", () => {
  const id = "calib-file";
  let dirs: Dirs;
  let calibrate: { status: number | null; stderr: string };
  let meta: Meta;
  const scenarioBody = () => fileScenario(id, FIX.clean, "golden/video.mp4");

  // 純関数の規則 (校正の規則どおりに閾値を保存する、の前半)
  const checkRules = () => {
    const t = calibrateThresholds(
      { ssimMin: 0.9973, corrMin: 0.9907, offsetMsMax: 21.375, lufsDeltaMax: 0.1, silenceTolMs: 7, avSkewMsMax: 20.375 },
      M,
    );
    expect(t.ssimMin).toBe(0.992); // 0.9973 − 0.005 = 0.9923 を小数 3 桁に切り下げ
    expect(t.corrMin).toBe(0.985); // 0.9907 − 0.005 = 0.9857
    expect(t.offsetMsMax).toBe(42.75); // 21.375 × 2 (下限値 10 より大きい)
    expect(t.lufsDeltaMax).toBe(0.3); // 0.1 × 2 = 0.2 < 下限値 0.3
    expect(t.silenceTolMs).toBe(30); // 7 × 2 = 14 < 下限値 30
    expect(t.avSkewMsMax).toBe(40.75);
    // 測っていない指標 (音声のない seek-sample など) は入らない
    expect("truePeakDeltaMax" in t).toBe(false);
    expect("durationTolSec" in t).toBe(false);

    // 下限値は指標ごとに違う (true peak 0.5、duration 0.05)
    const small = calibrateThresholds({ truePeakDeltaMax: 0.01, durationTolSec: 0.005 }, M);
    expect(small).toEqual({ truePeakDeltaMax: 0.5, durationTolSec: 0.05 });
  };

  const checkWorstValues = () => {
    const result = (checks: Check[]): Result => ({ schemaVersion: 1, pass: true, profile: "golden", checks, warnings: [] });
    const run = (ssim: number, corr: number, offset: number, skew: number, silence: number): Result =>
      result([
        { id: "video.ssim@1.000", pass: true, actual: ssim, limit: { min: 0.99 } },
        { id: "video.ssim@2.000", pass: true, actual: ssim + 0.001, limit: { min: 0.99 } },
        { id: "audio.corr", pass: true, actual: corr, limit: { min: 0.99 } },
        { id: "audio.offset", pass: true, actual: offset, limit: { maxAbs: 20 } },
        { id: "avSync.skew", pass: true, actual: skew, limit: { maxAbs: 40 } },
        { id: "audio.silence", pass: true, actual: { startDeltaMs: silence, endDeltaMs: -silence * 2 }, limit: { maxMs: 60 } },
      ]);
    const worst = worstValues([run(1, 1, 0, -1, 0), run(0.9973, 0.9907, -21.375, 20, 5), run(0.999, 1, 21.375, -8, 3)]);
    expect(worst.ssimMin).toBe(0.9973); // 下限は最小
    expect(worst.corrMin).toBe(0.9907);
    expect(worst.offsetMsMax).toBe(21.375); // 上限は絶対値の最大 (符号は問わない)
    expect(worst.avSkewMsMax).toBe(20);
    expect(worst.silenceTolMs).toBe(10); // 開始・終了のずれのうち大きい方 (5 × 2)
    expect("lufsDeltaMax" in worst).toBe(false); // その check が無い (測っていない)
  };


  beforeAll(() => {
    dirs = makeDirs();
    // golden は master から作り、clean (再エンコードした正常) を対象にして 5 回校正する
    writeScenario(dirs, id, fileScenario(id, FIX.master, "golden/video.mp4"));
    expect(cli("baseline-update", dirs, id).status).toBe(0);
    writeScenario(dirs, id, scenarioBody());
    calibrate = cli("calibrate", dirs, id, ["--runs", "5"]);
    meta = readJson<Meta>(join(dirs.baselines, id, "baseline.json"));
  }, 180_000);

  it("TC-302-02 校正の規則どおりに閾値を保存する", () => {
    checkRules();
    checkWorstValues();
    // calibrate <id> --runs 5 が、規則どおりの閾値を baseline.json に保存する
    expect(calibrate.status, calibrate.stderr).toBe(0);
    expect(meta.calibration?.runs).toBe(5);
    const t = meta.calibration!.thresholds;
    // clean vs master の最悪値から、規則どおり (E2: clean は ssim 最小 0.9973、corr 0.9997、offset 0、silence +7 ms)
    expect(t.ssimMin).toBeGreaterThanOrEqual(0.99);
    expect(t.ssimMin).toBeLessThanOrEqual(0.995);
    expect(t.offsetMsMax).toBe(10); // 最悪値 0 → 下限値
    expect(t.silenceTolMs).toBe(30); // 最悪値 +7 ms × 2 = 14 → 下限値
    expect(t.corrMin).toBeGreaterThanOrEqual(0.985);
    // 規則: 全て master の既定値より緩くない
    expect(t.ssimMin).toBeGreaterThanOrEqual(M.ssimMin);
    expect(t.offsetMsMax).toBeLessThanOrEqual(M.offsetMsMax);
    // golden は変わらない
    expect(sha256(join(dirs.baselines, id, "golden", "video.mp4"))).toBe(sha256(FIX.master));
    // 5 回ぶんの成果物が残る
    expect(readdirSync(join(dirs.artifacts, id))).toHaveLength(5);
  });

  it("TC-302-04 校正後に同条件 5 回が全て合格する", async () => {
    const calibrated = meta.calibration!.thresholds;
    const scenario = defineScenario(scenarioBody() as Parameters<typeof defineScenario>[0]);
    // 順番に実行する (並行にすると、ffmpeg が CPU を取り合って、ほかのテストの時間制限を巻き込む)
    const runs: Awaited<ReturnType<typeof runScenario>>[] = [];
    for (let i = 0; i < 5; i++) runs.push(await runScenario(scenario, dirs));
    for (const r of runs) {
      expect(r.exitCode, JSON.stringify(r.result.checks.filter((c) => !c.pass))).toBe(0);
      // 校正した閾値が使われている (baseline.json → 既定値の上書き)
      const ssim = r.result.checks.find((c) => c.id === "video.ssim@1.000")!;
      expect(ssim.limit).toEqual({ min: calibrated.ssimMin });
    }
    // シナリオの thresholds が、校正値より優先される
    const overridden = defineScenario({ ...scenarioBody(), thresholds: { ssimMin: 0.5 } } as Parameters<typeof defineScenario>[0]);
    const r = await runScenario(overridden, dirs);
    expect(r.result.checks.find((c) => c.id === "video.ssim@1.000")!.limit).toEqual({ min: 0.5 });
  }, 180_000);

  it("TC-302-05 baseline.json の環境が今と違うと警告して baseline:update を促す", () => {
    const dir = makeDirs();
    const sid = "env-file";
    writeScenario(dir, sid, fileScenario(sid, FIX.master, "golden/video.mp4"));
    expect(cli("baseline-update", dir, sid).status).toBe(0);

    const same = cli("run-scenario", dir, sid, ["--json"]);
    expect(same.status, same.stderr).toBe(0);
    expect((JSON.parse(same.stdout) as Result).warnings).toEqual([]); // 環境が同じなら警告なし

    const file = join(dir.baselines, sid, "baseline.json");
    const old = readJson<Meta>(file);
    writeFileSync(file, `${JSON.stringify({ ...old, env: { ...old.env, ffmpeg: "0.0.0" } })}\n`);
    const r = cli("run-scenario", dir, sid, ["--json"]);
    expect(r.status, r.stderr).toBe(0); // 警告だけで、合否は変えない
    const warnings = (JSON.parse(r.stdout) as Result).warnings;
    expect(warnings.some((w) => w.includes("baseline:update"))).toBe(true);
    expect(r.stderr).toContain("baseline:update");

    // 捕捉方式が違うときも警告し、校正した閾値は使わない
    writeFileSync(
      file,
      `${JSON.stringify({
        ...old,
        capture: { mode: "seek-sample" },
        calibration: { runs: 5, calibratedAt: old.createdAt, worst: {}, thresholds: { ssimMin: 0.5 } },
      })}\n`,
    );
    const m = cli("run-scenario", dir, sid, ["--json"]);
    const result = JSON.parse(m.stdout) as Result;
    expect(result.warnings.some((w) => w.includes("baseline:update"))).toBe(true);
    expect(result.checks.find((c) => c.id === "video.ssim@1.000")?.limit).toEqual({ min: DEFAULT_THRESHOLDS.golden.ssimMin });
  });
});
