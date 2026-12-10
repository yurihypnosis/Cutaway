import { writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { renderOverview } from "../report/overview.ts";
import { log, reportError } from "./common.ts";

// `pnpm report:overview [--artifacts <dir>]` (T-306)。artifacts/ の全シナリオの最新 run を `artifacts/index.html` にまとめる。
// 終了コード: 0 作れた / 2 run が無い・読めない。判定 (合否) は run:scenario の終了コードが持つ。

/** `artifactsDir/index.html` を書き、そのパスを返す。run が 1 つも無ければ AnalysisError (INPUT)。 */
export const buildOverview = async (artifactsDir: string): Promise<string> => {
  const html = await renderOverview(artifactsDir);
  const file = join(artifactsDir, "index.html");
  await writeFile(file, html);
  return file;
};

export const main = async (argv: string[]): Promise<number> => {
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  const i = args.indexOf("--artifacts");
  const dir = resolve(i >= 0 ? (args[i + 1] ?? "") : "artifacts");
  try {
    log(`overview: ${await buildOverview(dir)}`);
    return 0;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
