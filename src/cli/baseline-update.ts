import { existsSync } from "node:fs";
import { copyFile, mkdir, rename, rm } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { parseArgs } from "node:util";
import { AnalysisError } from "../analyze/ffmpeg.ts";
import type { BaselineMeta, Scenario } from "../config/schema.ts";
import { currentEnv, ownerOf, readBaselineMeta, writeBaselineMeta } from "./baseline-store.ts";
import { log, reportError } from "./common.ts";
import { baselineModeOf, captureTarget, goldenPathOf, loadScenario } from "./run-scenario.ts";

// `baseline:update <id>`: golden を取り直す。**golden を書き換えるのは、このコマンドだけ** (`run:scenario` は書き換えない。FR-14)。
// - file: 対象のファイル (`target.path`) を golden としてコピーする。
// - web: `run:scenario` と同じ捕捉 (`captureTarget`) で取る (baseline は、比べる側と同じ経路で取る。ADR-0008・ADR-0009)。
// golden を取り直すと、古い校正は使えないので baseline.json から消える (`calibrate` をやり直す)。
// 終了コード: 0 = 更新した、2 = エラー。

/** golden を書いてよいのは、このシナリオ自身のフォルダ (`baselines/<id>/`) の中だけ。 */
const assertOwnGolden = (scenario: Scenario, golden: string, baselines: string): void => {
  if (ownerOf(golden, baselines)?.id !== scenario.id) {
    throw new AnalysisError(
      "INPUT",
      `golden は baselines/${scenario.id}/ の中にする (今は ${golden})。baselines/ の外のファイルや、別のシナリオと共有している golden は、持ち主のシナリオで更新する`,
    );
  }
};

export const updateBaseline = async (
  scenario: Scenario,
  dirs: { baselines: string },
): Promise<{ golden: string; hadCalibration: boolean }> => {
  const golden = goldenPathOf(scenario, dirs.baselines);
  assertOwnGolden(scenario, golden, dirs.baselines);
  const mode = baselineModeOf(scenario);
  const before = await readBaselineMeta(resolve(dirs.baselines, scenario.id));

  let chrome: string | undefined;
  if (scenario.target.kind === "file") {
    const target = resolve(scenario.target.path);
    if (!existsSync(target)) throw new AnalysisError("INPUT", `対象のファイルがない: ${target}`);
    await mkdir(dirname(golden), { recursive: true });
    await copyFile(target, golden);
  } else {
    // 途中で失敗しても、今の golden を壊さないよう、別の場所に取ってから入れ替える
    const staging = `${golden}.new`;
    await rm(staging, { recursive: true, force: true });
    try {
      chrome = (await captureTarget(scenario, staging)).browserVersion;
      await rm(golden, { recursive: true, force: true });
      await rename(staging, golden);
    } finally {
      await rm(staging, { recursive: true, force: true });
    }
  }

  const meta: BaselineMeta = {
    schemaVersion: 1,
    scenarioId: scenario.id,
    kind: "golden",
    createdAt: new Date().toISOString(),
    capture: { mode },
    env: await currentEnv(chrome),
  };
  await writeBaselineMeta(resolve(dirs.baselines, scenario.id), meta);
  return { golden, hadCalibration: before?.calibration !== undefined };
};

const USAGE = `usage: baseline-update <id> [--scenarios <dir>] [--baselines <dir>]
  <id>         シナリオ ID (scenarios/<id>.ts)。golden は baselines/<id>/ の中にあるものだけ更新できる
  --scenarios  シナリオの置き場 (既定: scenarios)
  --baselines  baseline の置き場 (既定: baselines)
exit code: 0 = 更新した、2 = エラー
`;

const OPTIONS = {
  scenarios: { type: "string" },
  baselines: { type: "string" },
  artifacts: { type: "string" }, // run-scenario と同じオプションを受け付ける (使わない)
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
  if (parsed.values.help) {
    log(USAGE);
    return 0;
  }
  if (parsed.positionals.length !== 1) {
    log(`error: <id> を 1 つ指定する\n${USAGE}`);
    return 2;
  }
  try {
    const scenario = await loadScenario(parsed.positionals[0]!, parsed.values.scenarios ?? "scenarios");
    const { golden, hadCalibration } = await updateBaseline(scenario, { baselines: parsed.values.baselines ?? "baselines" });
    log(`baseline:update ${scenario.id}: golden を更新した (${golden})`);
    if (hadCalibration) log(`  ! 校正した閾値は消えた。\`pnpm calibrate ${scenario.id} --runs 5\` でやり直す`);
    return 0;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
