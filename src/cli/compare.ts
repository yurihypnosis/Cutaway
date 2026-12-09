import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { compare } from "../analyze/compare.ts";
import { AnalysisError, probe } from "../analyze/ffmpeg.ts";
import type { Check, Result } from "../analyze/types.ts";
import { defineScenario, toCompareOptions } from "../config/schema.ts";

// `compare <baseline> <target>`: 2 つのファイルを比べる (シナリオ不要)。ロジックは持たず、config / analyze を呼ぶだけ。
// 終了コード: 0 = 全チェック合格、1 = 1 つ以上失敗、2 = エラー (ENV / INPUT / EXEC)。
// `--json` は result.json と同じ形を stdout に出す。人向けの出力は stderr に出し、stdout を汚さない。

const USAGE = `usage: compare <baseline> <target> [--profile golden|master] [--timestamps 1,2,3] [--scan] [--out <dir>] [--json]
  --profile     既定閾値の組 (既定: golden)
  --timestamps  サンプルする時刻 (秒、カンマ区切り。既定: 0 から 1 秒刻み)
  --scan        全フレームスキャンもする
  --out         成果物の出力先 (既定: artifacts/compare-<run-id>)
  --json        result.json と同じ形を標準出力に出す
exit code: 0 = 合格、1 = 失敗 (回帰を検知)、2 = エラー
`;

const OPTIONS = {
  profile: { type: "string" },
  timestamps: { type: "string" },
  scan: { type: "boolean" },
  out: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
} as const;

const log = (msg: string) => process.stderr.write(`${msg}\n`);

const runId = (): string => new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");

const describeCheck = (c: Check): string =>
  `  ${c.pass ? "✓" : "✗"} ${c.id}  actual=${JSON.stringify(c.actual)} limit=${JSON.stringify(c.limit)}${c.reason ? `  (${c.reason})` : ""}`;

const summarize = (result: Result, outDir: string): string => {
  const failed = result.checks.filter((c) => !c.pass);
  return [
    `compare: ${result.pass ? "PASS" : "FAIL"} (profile ${result.profile}、${result.checks.length - failed.length}/${result.checks.length} 合格)`,
    ...failed.map(describeCheck),
    ...result.warnings.map((w) => `  ! warning: ${w}`),
    `  artifacts: ${outDir}`,
  ].join("\n");
};

export const main = async (argv: string[]): Promise<number> => {
  // `pnpm compare -- a b` で、pnpm が "--" をそのまま渡すことがある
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
  if (positionals.length !== 2) {
    log(`error: <baseline> と <target> の 2 つのファイルが要る\n${USAGE}`);
    return 2;
  }
  const [baseline, target] = positionals as [string, string];

  try {
    const timestamps = values.timestamps?.split(",").map((s) => Number(s.trim()));
    const scenario = defineScenario({
      id: "compare",
      target: { kind: "file", path: target },
      baseline: { golden: baseline },
      ...(values.profile === undefined ? {} : { profile: values.profile as "golden" | "master" }),
      video: { ...(timestamps ? { timestamps } : {}), frameScan: values.scan === true },
    });
    // 時刻の展開に基準の長さが要る。ファイルが無ければ INPUT、ffmpeg が無ければ ENV
    const { durationSec } = await probe(baseline);

    const id = runId();
    const outDir = values.out ?? join("artifacts", `compare-${id}`);
    const { metrics, result } = await compare(baseline, target, { ...toCompareOptions(scenario, durationSec), outDir });

    await mkdir(outDir, { recursive: true });
    const resultJson = `${JSON.stringify(result, null, 2)}\n`;
    await writeFile(join(outDir, "metrics.json"), `${JSON.stringify({ ...metrics, scenarioId: "compare", runId: id }, null, 2)}\n`);
    await writeFile(join(outDir, "result.json"), resultJson);

    log(summarize(result, outDir));
    if (values.json) process.stdout.write(resultJson);
    return result.pass ? 0 : 1;
  } catch (e) {
    if (e instanceof AnalysisError) {
      const tail = e.stderr ? `\n${e.stderr.trim().split("\n").slice(-5).join("\n")}` : "";
      log(`error[${e.kind}]: ${e.message}${tail}`);
    } else {
      log(`error: ${e instanceof Error ? e.message : String(e)}`);
    }
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
