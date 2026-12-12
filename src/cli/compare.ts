import { join } from "node:path";
import { parseArgs } from "node:util";
import { compare } from "../analyze/compare.ts";
import { probe } from "../analyze/ffmpeg.ts";
import { defineScenario, toCompareOptions } from "../config/schema.ts";
import { formatRunId, log, reportError, summarize, writeRunFiles } from "./common.ts";

// `compare <baseline> <target>`: 2 つのファイルを比べる (シナリオ不要)。ロジックは持たず、config / analyze を呼ぶだけ。
// 終了コード: 0 = 全チェック合格、1 = 1 つ以上失敗、2 = エラー (ENV / INPUT / EXEC)。
// `--json` は result.json と同じ形を stdout に出す。人向けの出力は stderr に出し、stdout を汚さない。

const USAGE = `usage: compare <baseline> <target> [--profile golden|master] [--timestamps 1,2,3] [--scan] [--align] [--out <dir>] [--json]
  --profile     既定閾値の組 (既定: golden)
  --timestamps  サンプルする時刻 (秒、カンマ区切り。既定: 0 から 1 秒刻み)
  --scan        全フレームスキャンもする
  --align       開始位置を揃えた波形の残差 (audio.waveform) も測る
  --out         成果物の出力先 (既定: artifacts/compare-<run-id>)
  --json        result.json と同じ形を標準出力に出す
exit code: 0 = 合格、1 = 失敗 (回帰を検知)、2 = エラー
`;

const OPTIONS = {
  profile: { type: "string" },
  timestamps: { type: "string" },
  scan: { type: "boolean" },
  align: { type: "boolean" },
  out: { type: "string" },
  json: { type: "boolean" },
  help: { type: "boolean", short: "h" },
} as const;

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
      ...(values.align ? { audio: { align: true } } : {}),
    });
    // 時刻の展開に基準の長さが要る。ファイルが無ければ INPUT、ffmpeg が無ければ ENV
    const { durationSec } = await probe(baseline);

    const id = formatRunId();
    const outDir = values.out ?? join("artifacts", `compare-${id}`);
    const { metrics, result } = await compare(baseline, target, { ...toCompareOptions(scenario, durationSec), outDir });

    await writeRunFiles(outDir, metrics, result, { scenarioId: "compare", runId: id });
    const resultJson = `${JSON.stringify(result, null, 2)}\n`;
    log(summarize("compare", result, outDir));
    if (values.json) process.stdout.write(resultJson);
    return result.pass ? 0 : 1;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
