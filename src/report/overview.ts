import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { AnalysisError } from "../analyze/ffmpeg.ts";
import type { Check } from "../analyze/types.ts";
import { summarizeChecks } from "./summary.ts";

// T-306: `artifacts/<シナリオ id>/<run-id>/` を全部読み、シナリオごとの最新 run を 1 ページ (index.html) にまとめる。
// 「どの動画で、リグレッションが起きているか」を把握するためのページ。判定 (合否・閾値) は変えない。
// - サーバも JavaScript も要らない (file:// で開ける)。リンクは artifacts/ からの相対パス。値は全て HTML エスケープする。
// - 前回との比較は、最新の run と、その前の読める run を比べる。履歴は残っている run だけ (直近 10 回)。

export type Trend = "new-failure" | "still-failing" | "first-fail" | "recovered" | "pass" | "first-pass" | "unreadable";

type Run = { runId: string; pass: boolean | null; checks: Check[]; warnings: string[] };
type Scenario = { id: string; runs: Run[]; latest: Run; trend: Trend };

const RUN_ID = /^\d{8}T\d{6}Z$/;
const HISTORY = 10;

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown): string => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]!);
const rel = (...parts: string[]): string => esc(parts.map(encodeURIComponent).join("/"));

const readRun = async (dir: string, runId: string): Promise<Run> => {
  const bad: Run = { runId, pass: null, checks: [], warnings: [] };
  try {
    const result = JSON.parse(await readFile(join(dir, "result.json"), "utf8")) as Record<string, unknown>;
    JSON.parse(await readFile(join(dir, "metrics.json"), "utf8")); // 無い・壊れているものは「読めない」
    if (typeof result.pass !== "boolean" || !Array.isArray(result.checks)) return bad;
    const warnings = Array.isArray(result.warnings) ? result.warnings.map(String) : [];
    return { runId, pass: result.pass, checks: result.checks as Check[], warnings };
  } catch {
    return bad;
  }
};

const trendOf = (runs: Run[]): Trend => {
  const latest = runs[runs.length - 1]!;
  if (latest.pass === null) return "unreadable";
  const prev = [...runs.slice(0, -1)].reverse().find((r) => r.pass !== null);
  if (latest.pass) return prev === undefined ? "first-pass" : prev.pass ? "pass" : "recovered";
  return prev === undefined ? "first-fail" : prev.pass ? "new-failure" : "still-failing";
};

const readScenarios = async (artifactsDir: string): Promise<Scenario[]> => {
  const out: Scenario[] = [];
  const entries = existsSync(artifactsDir) ? await readdir(artifactsDir, { withFileTypes: true }) : [];
  for (const e of entries) {
    if (!e.isDirectory()) continue;
    const runIds = (await readdir(join(artifactsDir, e.name), { withFileTypes: true }))
      .filter((r) => r.isDirectory() && RUN_ID.test(r.name))
      .map((r) => r.name)
      .sort();
    if (runIds.length === 0) continue; // run のフォルダが無いもの (スパイクの出力など) は対象外
    const runs = await Promise.all(runIds.map((id) => readRun(join(artifactsDir, e.name, id), id)));
    out.push({ id: e.name, runs, latest: runs[runs.length - 1]!, trend: trendOf(runs) });
  }
  if (out.length === 0) throw new AnalysisError("INPUT", `run が 1 つも無い (artifacts/<シナリオ id>/<run-id>/ を探した): ${artifactsDir}`);
  return out;
};

const RANK: Record<Trend, number> = { "new-failure": 0, "still-failing": 1, "first-fail": 2, unreadable: 3, recovered: 4, pass: 5, "first-pass": 5 };
const LABEL: Record<Trend, string> = {
  "new-failure": "新規の失敗 (前回は合格)",
  "still-failing": "失敗が続いている",
  "first-fail": "失敗 (初回の実行)",
  recovered: "回復 (前回は失敗)",
  pass: "合格",
  "first-pass": "合格 (初回の実行)",
  unreadable: "読めない",
};
const isFail = (t: Trend): boolean => t === "new-failure" || t === "still-failing" || t === "first-fail";

const CSS = `
body { font-family: system-ui, sans-serif; margin: 2rem; color: #1b1b1b; }
.status { display: inline-block; padding: 0.1em 0.6em; border-radius: 0.3em; color: #fff; font-weight: bold; }
.status.pass { background: #1a7f37; } .status.fail { background: #cf222e; } .status.unreadable { background: #6e7781; }
.counts span { margin-right: 1.2em; } .counts b { font-size: 1.3em; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #d0d7de; padding: 0.4em 0.6em; text-align: left; vertical-align: top; font-size: 0.9em; }
tr.fail { background: #ffebe9; } tr.unreadable { background: #f6f8fa; color: #57606a; }
ul { margin: 0; padding-left: 1.2em; } td.mono, code { font-family: ui-monospace, monospace; }
a.dot { display: inline-block; width: 0.9em; height: 0.9em; border-radius: 50%; margin-right: 0.2em; background: #6e7781; }
a.dot[data-pass="true"] { background: #1a7f37; } a.dot[data-pass="false"] { background: #cf222e; }
`;

const runTime = (runId: string): string =>
  runId.replace(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/, "$1-$2-$3 $4:$5:$6 UTC");

const row = (s: Scenario): string => {
  const fail = isFail(s.trend);
  const cls = fail ? "fail" : s.trend === "unreadable" ? "unreadable" : "pass";
  const link = rel(s.id, s.latest.runId, "report.html");
  const lines = summarizeChecks(s.latest.checks);
  const detail =
    s.trend === "unreadable"
      ? "metrics.json / result.json を読めない"
      : lines.length > 0
        ? `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`
        : "問題は見つかっていない";
  const warn = s.latest.warnings.length > 0 ? `<br><small>警告 ${s.latest.warnings.length} 件: ${esc(s.latest.warnings.join(" / "))}</small>` : "";
  const dots = s.runs
    .slice(-HISTORY)
    .map(
      (r) =>
        `<a class="dot" data-run-id="${esc(r.runId)}" data-pass="${r.pass === null ? "unknown" : r.pass}" href="${rel(s.id, r.runId, "report.html")}" title="${esc(runTime(r.runId))}"></a>`,
    )
    .join("");
  return (
    `<tr data-scenario="${esc(s.id)}" data-trend="${s.trend}" class="${cls}">` +
    `<td><span class="status ${cls}">${fail ? "FAIL" : s.trend === "unreadable" ? "?" : "PASS"}</span></td>` +
    `<td class="mono"><a href="${link}">${esc(s.id)}</a></td>` +
    `<td>${esc(LABEL[s.trend])}</td><td>${detail}${warn}</td><td>${dots}</td>` +
    `<td class="mono">${esc(runTime(s.latest.runId))}</td></tr>`
  );
};

/** `artifactsDir` の全シナリオの最新 run を並べた HTML を返す。run が 1 つも無ければ AnalysisError (INPUT)。 */
export const renderOverview = async (artifactsDir: string): Promise<string> => {
  const scenarios = (await readScenarios(artifactsDir)).sort((a, b) => RANK[a.trend] - RANK[b.trend] || a.id.localeCompare(b.id));
  const failed = scenarios.filter((s) => isFail(s.trend)).length;
  const fresh = scenarios.filter((s) => s.trend === "new-failure").length;
  const unreadable = scenarios.filter((s) => s.trend === "unreadable").length;
  const verdict = failed > 0 ? "fail" : "pass";
  return `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>動画のリグレッション一覧: ${verdict.toUpperCase()}</title>
<style>${CSS}</style>
</head>
<body>
<h1>動画のリグレッション一覧 <span class="status ${verdict}">${failed > 0 ? "失敗あり" : "全て合格"}</span></h1>
<section id="overview" class="counts" data-total="${scenarios.length}" data-failed="${failed}" data-new-failures="${fresh}" data-unreadable="${unreadable}">
<span><b>${failed}</b> 失敗</span><span><b>${fresh}</b> うち新規の失敗</span><span><b>${scenarios.length - failed - unreadable}</b> 合格</span>${unreadable > 0 ? `<span><b>${unreadable}</b> 読めない</span>` : ""}<span>全 ${scenarios.length} シナリオ</span>
</section>
<p>各シナリオの最新の run。点は直近 ${HISTORY} 回の合否 (古い → 新しい。緑 = 合格、赤 = 失敗)。クリックで run の詳細へ。</p>
<table>
<thead><tr><th>合否</th><th>シナリオ</th><th>前回との比較</th><th>壊れた箇所</th><th>履歴</th><th>最新の run</th></tr></thead>
<tbody>
${scenarios.map(row).join("\n")}
</tbody>
</table>
</body>
</html>
`;
};
