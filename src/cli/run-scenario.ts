import { existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { compare, compareFrameDirs } from "../analyze/compare.ts";
import { AnalysisError, probe } from "../analyze/ffmpeg.ts";
import type { CompareResult, Metrics, Result } from "../analyze/types.ts";
import { recordStream } from "../capture/record-stream.ts";
import { sampleFrames } from "../capture/seek-sample.ts";
import { defineScenario, toCompareOptions, type BaselineMode, type Scenario } from "../config/schema.ts";
import { renderReport } from "../report/html-report.ts";
import { withPlayer } from "../targets/web-player/player.ts";
import { currentEnv, envWarnings, ownerOf, readBaselineMeta } from "./baseline-store.ts";
import { allocateRunDir, log, reportError, summarize, writeRunFiles } from "./common.ts";
import { buildOverview } from "./report-overview.ts";

// `run-scenario <id>`: シナリオを読み、捕捉 → 解析 → 比較を通しで実行する (FR-13)。
// ここは順番につなぐだけで、計算は analyze、捕捉は capture、サイト固有の操作は targets が持つ。
// ランナーは baselines/ を書き換えない (golden を書くのは baseline:update だけ。T-302)。
// 終了コード: 0 = 全チェック合格、1 = 1 つ以上失敗、2 = エラー (ENV / INPUT / EXEC / シナリオの不正)。

export type RunDirs = { baselines: string; artifacts: string };

const captureMode = (s: Scenario): "seek-sample" | "record-stream" => s.capture?.mode ?? "seek-sample";

/** golden の置き場。`baseline.golden` は `baselines/<id>/` からの相対パス (絶対パスも可。`file` ターゲットでは基準のファイル)。 */
export const goldenPathOf = (s: Scenario, baselines: string): string => resolve(baselines, s.id, s.baseline.golden);

/**
 * `web` ターゲットを開いて、シナリオの捕捉方式で `outDir` に取る。baseline:update と run:scenario が同じ関数を使う (ADR-0008:
 * baseline は、比べる側と同じ経路で取る)。
 * - seek-sample: `outDir/frames/t-<時刻>.png` (`video.timestamps` の全時刻)
 * - record-stream: `outDir/recording.webm` と `outDir/audio.wav` (`capture.durationSec` 秒)
 * 返す `durationSec` は、時刻の展開に使う長さ (seek-sample は動画の長さ、record-stream は録る秒数)。
 * `browserVersion` は、使った Chrome のバージョン (baseline.json の環境の記録・確認に使う)。
 */
export const captureTarget = async (
  scenario: Scenario,
  outDir: string,
): Promise<{ durationSec: number; browserVersion: string }> => {
  if (scenario.target.kind !== "web") throw new AnalysisError("INPUT", "captureTarget は web ターゲットだけ");
  const mode = captureMode(scenario);
  return withPlayer(scenario.target.url, async (page, info) => {
    if (mode === "seek-sample") {
      await sampleFrames(page, toCompareOptions(scenario, info.durationSec).video.times, outDir);
      return { durationSec: info.durationSec, browserVersion: info.browserVersion };
    }
    const sec = scenario.capture?.durationSec;
    if (sec === undefined) throw new AnalysisError("INPUT", "record-stream には capture.durationSec が要る");
    await recordStream(page, sec, outDir);
    return { durationSec: sec, browserVersion: info.browserVersion };
  });
};

/** baseline の方式 (baseline.json の `capture.mode` と同じ語) */
export const baselineModeOf = (s: Scenario): BaselineMode => (s.target.kind === "file" ? "file" : captureMode(s));

/** シナリオを 1 回実行し、成果物を `artifacts/<id>/<run-id>/` に書く。 */
export const runScenario = async (
  scenario: Scenario,
  dirs: RunDirs,
): Promise<{ exitCode: 0 | 1; runDir: string; result: Result; metrics: Metrics }> => {
  const golden = goldenPathOf(scenario, dirs.baselines);
  const mode = baselineModeOf(scenario);
  const owner = ownerOf(golden, dirs.baselines);
  const meta = owner ? await readBaselineMeta(owner.dir) : undefined;
  // 校正した閾値は、捕捉方式ごとのもの (ADR-0008)。方式が違うときは使わない (警告は envWarnings)
  const calibrated = meta && meta.capture.mode === mode ? meta.calibration?.thresholds : undefined;

  let outcome: CompareResult;
  let runDir: string;
  let runId: string;
  let chrome: string | undefined;

  if (scenario.target.kind === "file") {
    const { durationSec } = await probe(golden); // golden のファイルが無ければ INPUT
    ({ runDir, runId } = await allocateRunDir(join(dirs.artifacts, scenario.id)));
    const options = { ...toCompareOptions(scenario, durationSec, calibrated), outDir: runDir };
    outcome = await compare(golden, resolve(scenario.target.path), options);
  } else if (mode === "seek-sample") {
    if (!existsSync(join(golden, "frames"))) {
      throw new AnalysisError("INPUT", `golden がない (baseline:update で作る): ${golden}`);
    }
    ({ runDir, runId } = await allocateRunDir(join(dirs.artifacts, scenario.id)));
    const captured = await captureTarget(scenario, runDir); // 対象のフレームは runDir/frames/ に全時刻ぶん残る
    chrome = captured.browserVersion;
    const options = { ...toCompareOptions(scenario, captured.durationSec, calibrated), outDir: runDir };
    outcome = await compareFrameDirs(golden, runDir, options);
  } else {
    const goldenWebm = join(golden, "recording.webm");
    if (!existsSync(goldenWebm)) throw new AnalysisError("INPUT", `golden がない (baseline:update で作る): ${goldenWebm}`);
    ({ runDir, runId } = await allocateRunDir(join(dirs.artifacts, scenario.id)));
    chrome = (await captureTarget(scenario, runDir)).browserVersion;
    const { durationSec } = await probe(goldenWebm); // 録画どうしの長さで時刻を展開する (golden と同じ経路。ADR-0009)
    const options = { ...toCompareOptions(scenario, durationSec, calibrated), outDir: runDir };
    outcome = await compare(goldenWebm, join(runDir, "recording.webm"), options);
  }

  // baseline.json の環境・方式が今と違うときの警告 (合否は変えない)
  const extra = meta ? envWarnings(meta, mode, await currentEnv(chrome)) : [];
  const result: Result = { ...outcome.result, warnings: [...outcome.result.warnings, ...extra] };
  const metrics: Metrics = { ...outcome.metrics, scenarioId: scenario.id, runId, warnings: [...outcome.metrics.warnings, ...extra] };

  await writeRunFiles(runDir, metrics, result, { scenarioId: scenario.id, runId });
  await renderReport(runDir);
  return { exitCode: result.pass ? 0 : 1, runDir, result, metrics };
};

const USAGE = `usage: run-scenario <id> [--scenarios <dir>] [--baselines <dir>] [--artifacts <dir>] [--json]
  <id>         シナリオ ID (scenarios/<id>.ts)
  --scenarios  シナリオの置き場 (既定: scenarios)
  --baselines  baseline の置き場 (既定: baselines)。ランナーは書き換えない
  --artifacts  成果物の出力先の親 (既定: artifacts)。artifacts/<id>/<run-id>/ に出る
  --json       result.json と同じ形を標準出力に出す
exit code: 0 = 合格、1 = 失敗 (回帰を検知)、2 = エラー
`;

const OPTIONS = {
  scenarios: { type: "string" },
  baselines: { type: "string" },
  artifacts: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
} as const;

/** `scenarios/<id>.ts` の default export を読み、`defineScenario` で検証する。 */
export const loadScenario = async (id: string, scenariosDir: string): Promise<Scenario> => {
  const file = resolve(scenariosDir, `${id}.ts`);
  if (!existsSync(file)) throw new AnalysisError("INPUT", `シナリオがない: ${file}`);
  const mod = (await import(pathToFileURL(file).href)) as { default?: unknown };
  if (mod.default === undefined) throw new AnalysisError("INPUT", `シナリオが default export していない: ${file}`);
  const scenario = defineScenario(mod.default as Parameters<typeof defineScenario>[0]);
  if (scenario.id !== id) throw new AnalysisError("INPUT", `シナリオの id (${scenario.id}) がファイル名 (${id}) と違う`);
  return scenario;
};

export const main = async (argv: string[]): Promise<number> => {
  const args = argv[0] === "--" ? argv.slice(1) : argv; // `pnpm run:scenario -- id` で "--" が渡ることがある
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
  if (positionals.length !== 1) {
    log(`error: <id> を 1 つ指定する\n${USAGE}`);
    return 2;
  }

  try {
    const scenario = await loadScenario(positionals[0]!, values.scenarios ?? "scenarios");
    const artifacts = values.artifacts ?? "artifacts";
    const { exitCode, runDir, result } = await runScenario(scenario, { baselines: values.baselines ?? "baselines", artifacts });
    log(summarize(`run-scenario ${scenario.id}`, result, runDir));
    // 全シナリオの一覧 (T-306) も更新する。一覧の失敗は、この run の結果 (終了コード) には影響させない
    try {
      log(`overview: ${await buildOverview(artifacts)}`);
    } catch (e) {
      log(`warning: 一覧を更新できなかった: ${e instanceof Error ? e.message : String(e)}`);
    }
    if (values.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return exitCode;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
