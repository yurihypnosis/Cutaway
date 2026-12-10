import { parseArgs } from "node:util";
import { calibrateThresholds, worstValues } from "../analyze/calibrate.ts";
import { AnalysisError } from "../analyze/ffmpeg.ts";
import { DEFAULT_THRESHOLDS } from "../analyze/thresholds.ts";
import type { Result, Thresholds } from "../analyze/types.ts";
import type { BaselineMeta, Scenario } from "../config/schema.ts";
import { currentEnv, ownerOf, readBaselineMeta, writeBaselineMeta } from "./baseline-store.ts";
import { log, reportError } from "./common.ts";
import { baselineModeOf, goldenPathOf, loadScenario, runScenario, type RunDirs } from "./run-scenario.ts";

// `calibrate <id> --runs 5`: 同じ条件で N 回実行し、golden と比べた最悪値から閾値を決めて baseline.json に保存する
// (analysis-spec 5.3)。**golden は書き換えない** (書くのは baseline:update だけ)。校正は、捕捉方式ごとに行う (ADR-0008)。
// 実行は 1 つずつ順番に行う (実ブラウザの録画は、並列だと負荷でずれる)。N 回ぶんの成果物は artifacts/<id>/<run-id>/ に残る。
// 終了コード: 0 = 保存した、2 = エラー。

export const calibrateScenario = async (
  scenario: Scenario,
  dirs: RunDirs,
  runs: number,
): Promise<{ worst: Partial<Thresholds>; thresholds: Partial<Thresholds> }> => {
  const golden = goldenPathOf(scenario, dirs.baselines);
  const owner = ownerOf(golden, dirs.baselines);
  if (owner?.id !== scenario.id) {
    throw new AnalysisError(
      "INPUT",
      `校正は、golden の持ち主のシナリオで行う (golden は baselines/${scenario.id}/ の中にする。今は ${golden})`,
    );
  }
  const mode = baselineModeOf(scenario);
  const meta = await readBaselineMeta(owner.dir);
  if (meta && meta.capture.mode !== mode) {
    throw new AnalysisError("INPUT", `golden は ${meta.capture.mode} で取ったが、シナリオは ${mode}。baseline:update で取り直してから校正する`);
  }

  const results: Result[] = [];
  for (let i = 0; i < runs; i++) {
    const r = await runScenario(scenario, dirs);
    results.push(r.result);
    log(`  run ${i + 1}/${runs}: ${r.result.pass ? "pass" : "fail"} (${r.runDir})`);
  }

  const worst = worstValues(results);
  const thresholds = calibrateThresholds(worst, DEFAULT_THRESHOLDS.master);
  const base: BaselineMeta = meta ?? {
    schemaVersion: 1,
    scenarioId: scenario.id,
    kind: "golden",
    createdAt: new Date().toISOString(),
    capture: { mode },
    env: await currentEnv(), // baseline:update を通していない golden (手で置いた) のとき。Chrome のバージョンは分からない
  };
  await writeBaselineMeta(owner.dir, {
    ...base,
    calibration: { runs, calibratedAt: new Date().toISOString(), worst, thresholds },
  });
  return { worst, thresholds };
};

const USAGE = `usage: calibrate <id> [--runs 5] [--scenarios <dir>] [--baselines <dir>] [--artifacts <dir>]
  <id>         シナリオ ID (scenarios/<id>.ts)。golden の持ち主のシナリオで行う
  --runs       実行の回数 (既定: 5)
  --scenarios  シナリオの置き場 (既定: scenarios)
  --baselines  baseline の置き場 (既定: baselines)。baseline.json だけ書き換える (golden は変えない)
  --artifacts  成果物の出力先の親 (既定: artifacts)
exit code: 0 = 保存した、2 = エラー
`;

const OPTIONS = {
  runs: { type: "string" },
  scenarios: { type: "string" },
  baselines: { type: "string" },
  artifacts: { type: "string" },
  help: { type: "boolean", short: "h" },
} as const;

export const main = async (argv: string[]): Promise<number> => {
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  let parsed: ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>;
  try {
    parsed = parseArgs({ args, allowPositionals: true, options: OPTIONS });
  } catch (e) {
    log(`error: ${(e as Error).message}\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  if (values.help) {
    log(USAGE);
    return 0;
  }
  const runs = values.runs === undefined ? 5 : Number(values.runs);
  if (positionals.length !== 1 || !Number.isInteger(runs) || runs < 1) {
    log(`error: <id> を 1 つと、--runs に 1 以上の整数を指定する\n${USAGE}`);
    return 2;
  }
  try {
    const scenario = await loadScenario(positionals[0]!, values.scenarios ?? "scenarios");
    log(`calibrate ${scenario.id}: ${runs} 回実行する`);
    const { worst, thresholds } = await calibrateScenario(
      scenario,
      { baselines: values.baselines ?? "baselines", artifacts: values.artifacts ?? "artifacts" },
      runs,
    );
    const keys = Object.keys(thresholds) as (keyof Thresholds)[];
    log(`calibrate ${scenario.id}: baseline.json に保存した`);
    for (const k of keys) log(`  ${k}: 最悪値 ${worst[k]} → 閾値 ${thresholds[k]}`);
    return 0;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
