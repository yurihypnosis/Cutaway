import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { AnalysisError } from "../analyze/ffmpeg.ts";
import type { Check, Metrics, Result } from "../analyze/types.ts";

// CLI (compare / run-scenario / baseline-update / calibrate) の共通部品。ロジックは持たない。

/** 人向けの出力は stderr に出し、stdout を汚さない (`--json` のため)。 */
export const log = (msg: string): void => {
  process.stderr.write(`${msg}\n`);
};

/** `20261209T031500Z` (UTC、秒まで)。 */
export const formatRunId = (d: Date = new Date()): string =>
  d.toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

/**
 * `<base>/<run-id>/` を新しく作る。同じ秒に重なったら、run-id を 1 秒ずつ進めて空いているものを使う。
 * (同じシナリオを続けて実行しても、前の成果物を上書きしない。)
 */
export const allocateRunDir = async (base: string): Promise<{ runId: string; runDir: string }> => {
  await mkdir(base, { recursive: true });
  for (let k = 0; ; k++) {
    const runId = formatRunId(new Date(Date.now() + k * 1000));
    const runDir = join(base, runId);
    try {
      await mkdir(runDir); // recursive にしない: 既にあれば EEXIST
      return { runId, runDir };
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e;
    }
  }
};

export const describeCheck = (c: Check): string =>
  `  ${c.pass ? "✓" : "✗"} ${c.id}  actual=${JSON.stringify(c.actual)} limit=${JSON.stringify(c.limit)}${c.reason ? `  (${c.reason})` : ""}`;

export const summarize = (label: string, result: Result, outDir: string): string => {
  const failed = result.checks.filter((c) => !c.pass);
  return [
    `${label}: ${result.pass ? "PASS" : "FAIL"} (profile ${result.profile}、${result.checks.length - failed.length}/${result.checks.length} 合格)`,
    ...failed.map(describeCheck),
    ...result.warnings.map((w) => `  ! warning: ${w}`),
    `  artifacts: ${outDir}`,
  ].join("\n");
};

/** `metrics.json` と `result.json` を書く。`metrics.json` には、シナリオ ID と run-id を足す。 */
export const writeRunFiles = async (
  outDir: string,
  metrics: Metrics,
  result: Result,
  ids: { scenarioId: string; runId: string },
): Promise<void> => {
  await mkdir(outDir, { recursive: true });
  await writeFile(join(outDir, "metrics.json"), `${JSON.stringify({ ...metrics, ...ids }, null, 2)}\n`);
  await writeFile(join(outDir, "result.json"), `${JSON.stringify(result, null, 2)}\n`);
};

/** エラーを stderr に出す (終了コード 2 の側)。 */
export const reportError = (e: unknown): void => {
  if (e instanceof AnalysisError) {
    const tail = e.stderr ? `\n${e.stderr.trim().split("\n").slice(-5).join("\n")}` : "";
    log(`error[${e.kind}]: ${e.message}${tail}`);
  } else {
    log(`error: ${e instanceof Error ? e.message : String(e)}`);
  }
};
