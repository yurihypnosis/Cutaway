import { execFile, spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile, writeFile } from "node:fs/promises";
import { availableParallelism, loadavg } from "node:os";
import { join, resolve } from "node:path";
import { AnalysisError, ffmpegVersion } from "../analyze/ffmpeg.ts";
import {
  parsePlaywrightJson,
  parseVitestJson,
  renderTestReport,
  type TestReportEnv,
  type TestReportInput,
} from "../report/test-report.ts";
import { allocateRunDir, log, reportError } from "./common.ts";

// `pnpm test:report [--web] [--from <dir>]` (T-305)。
//   既定:   vitest (`pnpm test` と同じ) を回し、reports/<run-id>/ に JSON と test-report.html を書く
//   --web:  Playwright の @web (実ブラウザ、約 4 分) も回す
//   --from: 回さずに、<dir> の JSON から HTML を描き直す
// 終了コード: 0 全て成功 / 1 失敗あり / 2 実行・入力のエラー。パスは表示するだけで、自動では開かない。
// ツールは execFile / spawn に配列で渡す (シェルを通さない)。

type Meta = { generatedAt: string; durationMs: number; rootDir: string; env: TestReportEnv; web: boolean };

const readJson = async (file: string): Promise<unknown> => {
  if (!existsSync(file)) throw new AnalysisError("INPUT", `レポートの入力がない: ${file}`);
  try {
    return JSON.parse(await readFile(file, "utf8"));
  } catch (e) {
    throw new AnalysisError("INPUT", `JSON を読めない: ${file}`, { cause: e });
  }
};

const readMeta = async (dir: string): Promise<Meta> => {
  const m = (await readJson(join(dir, "meta.json"))) as Partial<Meta> | null;
  if (!m || typeof m.generatedAt !== "string" || typeof m.durationMs !== "number" || typeof m.rootDir !== "string" || !m.env) {
    throw new AnalysisError("INPUT", `meta.json の形が想定と違う: ${join(dir, "meta.json")}`);
  }
  return { generatedAt: m.generatedAt, durationMs: m.durationMs, rootDir: m.rootDir, env: m.env, web: m.web === true };
};

/** `dir` の meta.json / vitest.json / playwright.json (`meta.web` のとき) を読んで、レポートの入力にする。 */
export const loadInput = async (dir: string): Promise<TestReportInput> => {
  const meta = await readMeta(dir);
  const unit = parseVitestJson(await readJson(join(dir, "vitest.json")), meta.rootDir);
  const web = meta.web ? parsePlaywrightJson(await readJson(join(dir, "playwright.json"))) : null;
  return { generatedAt: meta.generatedAt, durationMs: meta.durationMs, env: meta.env, unit, web };
};

/** JSON から `dir/test-report.html` を描き直し、そのパスを返す。 */
export const renderFromDir = async (dir: string): Promise<string> => {
  const file = join(dir, "test-report.html");
  await writeFile(file, renderTestReport(await loadInput(dir)));
  return file;
};

const hasFailure = (i: TestReportInput): boolean => [...i.unit, ...(i.web ?? [])].some((r) => r.status === "failed");

// ---- 実行 -------------------------------------------------------------------------------------

/** 子プロセスを、端末の出力をそのまま流して実行する。終了コードを返す (テストの失敗も非 0 になる)。 */
const runInherit = (cmd: string, args: string[], env: NodeJS.ProcessEnv = {}): Promise<number> =>
  new Promise((res, rej) => {
    const child = spawn(cmd, args, { stdio: "inherit", env: { ...process.env, ...env } });
    child.on("error", rej);
    child.on("close", (code) => res(code ?? 1));
  });

const chromeVersion = (): Promise<string | undefined> =>
  new Promise((res) => {
    const bin = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
    if (!existsSync(bin)) return res(undefined);
    execFile(bin, ["--version"], (err, stdout) => res(err ? undefined : stdout.trim().split(/\s+/).pop()));
  });

export const main = async (argv: string[]): Promise<number> => {
  const args = argv[0] === "--" ? argv.slice(1) : argv;
  const web = args.includes("--web");
  const from = args.includes("--from") ? args[args.indexOf("--from") + 1] : undefined;
  if (args.includes("--from") && !from) {
    log("error: --from にはディレクトリを渡す");
    return 2;
  }
  try {
    if (from) {
      const dir = resolve(from);
      const file = await renderFromDir(dir);
      log(`report: ${file}`);
      return hasFailure(await loadInput(dir)) ? 1 : 0;
    }

    const rootDir = process.cwd();
    const { runDir } = await allocateRunDir(join(rootDir, "reports"));
    const started = Date.now();
    const loadStart = loadavg()[0] ?? 0;
    log(`reports: ${runDir}`);

    // vitest は失敗があると非 0 で終わる。それ自体はエラーではなく、JSON ができているかで見る
    await runInherit("pnpm", [
      "exec", "vitest", "run", "--reporter=default", "--reporter=json", `--outputFile.json=${join(runDir, "vitest.json")}`,
    ]);
    if (web) {
      await runInherit("pnpm", ["exec", "playwright", "test", "--grep", "@web", "--reporter=list,json"], {
        PLAYWRIGHT_JSON_OUTPUT_FILE: join(runDir, "playwright.json"),
      });
    }

    const env: TestReportEnv = {
      node: process.versions.node,
      cpus: availableParallelism(),
      loadStart,
      loadEnd: loadavg()[0] ?? 0,
    };
    try {
      env.ffmpeg = await ffmpegVersion();
    } catch {
      // ffmpeg が無い・壊れているときは、版を載せないだけ (テストの失敗として別に出ている)
    }
    const chrome = web ? await chromeVersion() : undefined;
    if (chrome) env.chrome = chrome;
    const meta: Meta = { generatedAt: new Date(started).toISOString(), durationMs: Date.now() - started, rootDir, env, web };
    await writeFile(join(runDir, "meta.json"), `${JSON.stringify(meta, null, 2)}\n`);

    const input = await loadInput(runDir);
    const file = await renderFromDir(runDir);
    const failed = [...input.unit, ...(input.web ?? [])].filter((r) => r.status === "failed").length;
    log(`report: ${file}  (${failed === 0 ? "全て成功" : `${failed} 件失敗`}${web ? "" : "、実ブラウザは未実行"})`);
    return failed === 0 ? 0 : 1;
  } catch (e) {
    reportError(e);
    return 2;
  }
};

if (import.meta.main) {
  process.exitCode = await main(process.argv.slice(2));
}
