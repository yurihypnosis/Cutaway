import { relative } from "node:path";
import { AnalysisError } from "../analyze/ffmpeg.ts";

// ローカルのテストレポート (T-305)。vitest / Playwright の JSON を、1 枚の HTML にまとめる。
// - サーバも JavaScript も要らない (file:// で開ける)。値は全て HTML エスケープする。
// - 目的は「いつ・どんな負荷で・どのテストが・なぜ落ちたか」を後から見返すこと。実時間の録画は負荷で揺れる (E22)。
// - シナリオ 1 回ごとの report.html (T-303、html-report.ts) とは別物。

export type TestStatus = "passed" | "failed" | "todo" | "skipped";
export type TestRecord = { file: string; title: string; status: TestStatus; durationMs: number; message?: string };
export type TestReportEnv = {
  node: string;
  ffmpeg?: string;
  chrome?: string;
  cpus: number;
  /** 1 分平均の load average (開始時・終了時) */
  loadStart: number;
  loadEnd: number;
};
export type TestReportInput = {
  generatedAt: string;
  durationMs: number;
  env: TestReportEnv;
  unit: TestRecord[];
  /** null は「実ブラウザのテストを回していない」 */
  web: TestRecord[] | null;
};

// ---- 入力 (vitest / Playwright の JSON) ------------------------------------------------------

const ANSI = /\u001b\[[0-9;]*m/g;
const stripAnsi = (s: string): string => s.replace(ANSI, "");

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const str = (v: unknown, fallback = ""): string => (typeof v === "string" ? v : fallback);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

const inputError = (what: string): AnalysisError => new AnalysisError("INPUT", `${what} の形が想定と違う`);

const VITEST_STATUS: Record<string, TestStatus> = { passed: "passed", failed: "failed", todo: "todo" };

/** `vitest --reporter=json` の出力 (jest 互換の形) を、テスト 1 件 1 行にする。`rootDir` は、ファイル名を相対にするため。 */
export const parseVitestJson = (json: unknown, rootDir: string): TestRecord[] => {
  if (!isObj(json) || !Array.isArray(json.testResults)) throw inputError("vitest の JSON (testResults がない)");
  const out: TestRecord[] = [];
  for (const file of json.testResults) {
    if (!isObj(file)) throw inputError("vitest の JSON (testResults の要素)");
    const name = relative(rootDir, str(file.name));
    for (const a of arr(file.assertionResults)) {
      if (!isObj(a)) throw inputError("vitest の JSON (assertionResults の要素)");
      const messages = arr(a.failureMessages).map((m) => stripAnsi(str(m))).filter((m) => m !== "");
      out.push({
        file: name,
        title: str(a.title),
        status: VITEST_STATUS[str(a.status)] ?? "skipped",
        durationMs: num(a.duration),
        ...(messages.length > 0 ? { message: messages.join("\n\n") } : {}),
      });
    }
  }
  return out;
};

const pwStatus = (test: Record<string, unknown>): TestStatus => {
  switch (str(test.status)) {
    case "expected":
    case "flaky": // retries は 0 だが、付けたときの再実行で通ったもの
      return "passed";
    case "unexpected":
      return "failed";
    default:
      // `test.fixme` は「定義済みだが未実装」として todo に数える
      return arr(test.annotations).some((a) => isObj(a) && a.type === "fixme") ? "todo" : "skipped";
  }
};

/** `playwright test --reporter=json` の出力 (入れ子の suite) を、テスト 1 件 1 行にする。 */
export const parsePlaywrightJson = (json: unknown): TestRecord[] => {
  if (!isObj(json) || !Array.isArray(json.suites)) throw inputError("Playwright の JSON (suites がない)");
  const out: TestRecord[] = [];
  const walk = (suite: unknown, file: string): void => {
    if (!isObj(suite)) throw inputError("Playwright の JSON (suite の要素)");
    const here = str(suite.file, file);
    for (const spec of arr(suite.specs)) {
      if (!isObj(spec)) throw inputError("Playwright の JSON (specs の要素)");
      for (const t of arr(spec.tests)) {
        if (!isObj(t)) throw inputError("Playwright の JSON (tests の要素)");
        const results = arr(t.results).filter(isObj);
        const last = results[results.length - 1];
        const err = last && isObj(last.error) ? str(last.error.message) : "";
        const message = stripAnsi(err);
        out.push({
          file: str(spec.file, here),
          title: str(spec.title),
          status: pwStatus(t),
          durationMs: results.reduce((sum, r) => sum + num(r.duration), 0),
          ...(message !== "" ? { message } : {}),
        });
      }
    }
    for (const child of arr(suite.suites)) walk(child, here);
  };
  for (const s of json.suites) walk(s, "");
  return out;
};

// ---- 出力 (HTML) -----------------------------------------------------------------------------

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown): string => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]!);

const CSS = `
body { font-family: system-ui, sans-serif; margin: 2rem; color: #1b1b1b; }
h1 { margin-bottom: 0.2em; } h2 { margin-top: 2em; border-bottom: 1px solid #d0d7de; padding-bottom: 0.2em; }
.status { display: inline-block; padding: 0.1em 0.6em; border-radius: 0.3em; color: #fff; font-weight: bold; }
.status.pass { background: #1a7f37; } .status.fail { background: #cf222e; }
.counts span { margin-right: 1.2em; } .counts b { font-size: 1.3em; }
table { border-collapse: collapse; width: 100%; margin-bottom: 1.2em; }
th, td { border: 1px solid #d0d7de; padding: 0.3em 0.6em; text-align: left; vertical-align: top; font-size: 0.9em; }
tr.failed { background: #ffebe9; } tr.todo, tr.skipped { color: #6e7781; }
td.mono, code, pre, dd { font-family: ui-monospace, monospace; }
pre { background: #f6f8fa; padding: 0.6em; overflow-x: auto; white-space: pre-wrap; }
dl { display: grid; grid-template-columns: max-content 1fr; gap: 0.2em 1em; } dt { color: #57606a; } dd { margin: 0; }
.warn { background: #fff8c5; padding: 0.5em 1em; }
details { margin: 0.3em 0; }
`;

const STATUS_LABEL: Record<TestStatus, string> = { passed: "✓ 成功", failed: "✗ 失敗", todo: "… 未実装 (todo)", skipped: "- スキップ" };
const TC_ID = /^(TC-\d{3}-\d{2})\b/;
const secs = (ms: number): string => `${(ms / 1000).toFixed(ms < 10_000 ? 2 : 1)} 秒`;

type Tagged = TestRecord & { suite: "単体" | "実ブラウザ" };

const failureItem = (r: Tagged): string =>
  `<li data-test="${esc(r.title)}"><b>${esc(r.title)}</b> <span class="mono">(${esc(r.suite)}: ${esc(r.file)})</span>` +
  (r.message ? `<details open><summary>理由</summary><pre>${esc(r.message)}</pre></details>` : "") +
  `</li>`;

const row = (r: Tagged, withTc: boolean): string => {
  const id = withTc ? r.title.match(TC_ID)?.[1] : undefined;
  return (
    `<tr class="${r.status}"${id ? ` data-tc="${id}"` : ""} data-status="${r.status}">` +
    `<td class="mono">${id ?? esc(r.file)}</td><td>${esc(id ? r.title.slice(id.length).trim() : r.title)}</td>` +
    `<td>${STATUS_LABEL[r.status]}</td><td class="mono">${secs(r.durationMs)}</td></tr>`
  );
};

const HEAD = "<thead><tr><th>ID / ファイル</th><th>タイトル</th><th>状態</th><th>時間</th></tr></thead>";

export const renderTestReport = (input: TestReportInput): string => {
  const all: Tagged[] = [
    ...input.unit.map((r): Tagged => ({ ...r, suite: "単体" })),
    ...(input.web ?? []).map((r): Tagged => ({ ...r, suite: "実ブラウザ" })),
  ];
  const count = (s: TestStatus): number => all.filter((r) => r.status === s).length;
  const failed = all.filter((r) => r.status === "failed");
  const result = failed.length === 0 ? "pass" : "fail";

  // ファイルごとの表 (TC の ID があるテスト) と、「その他」の表 (ID が無いテスト)
  const byFile = new Map<string, Tagged[]>();
  const other: Tagged[] = [];
  for (const r of all) {
    if (!TC_ID.test(r.title)) {
      other.push(r);
      continue;
    }
    const key = `${r.suite}\u0000${r.file}`;
    byFile.set(key, [...(byFile.get(key) ?? []), r]);
  }
  const fileTables = [...byFile.entries()]
    .map(([key, rows]) => {
      const [suite, file] = key.split("\u0000");
      return `<h3>${esc(file)} <small>(${esc(suite)})</small></h3><table data-file="${esc(file)}">${HEAD}<tbody>${rows.map((r) => row(r, true)).join("")}</tbody></table>`;
    })
    .join("\n");

  const slowest = [...all].sort((a, b) => b.durationMs - a.durationMs).slice(0, 10);
  const { env } = input;
  const dd = (label: string, v: string | number | undefined): string =>
    v === undefined ? "" : `<dt>${esc(label)}</dt><dd>${esc(v)}</dd>`;

  return `<!DOCTYPE html>
<html lang="ja"><head><meta charset="utf-8"><title>テストレポート ${esc(input.generatedAt)}</title><style>${CSS}</style></head>
<body>
<h1>テストレポート <span class="status ${result}">${result === "pass" ? "PASS" : "FAIL"}</span></h1>
<p>${esc(input.generatedAt)} / 所要 ${secs(input.durationMs)}</p>
<section id="summary" class="counts" data-total="${all.length}" data-passed="${count("passed")}" data-failed="${failed.length}" data-todo="${count("todo")}" data-skipped="${count("skipped")}" data-result="${result}">
<span><b>${count("passed")}</b> 成功</span><span><b>${failed.length}</b> 失敗</span><span><b>${count("todo")}</b> 未実装 (todo)</span><span><b>${count("skipped")}</b> スキップ</span><span>全 ${all.length} 件</span>
</section>
<h2>実行環境</h2>
<dl id="env">${dd("Node", env.node)}${dd("ffmpeg", env.ffmpeg)}${dd("Chrome", env.chrome)}${dd("CPU 数", env.cpus)}${dd("load average (1 分)", `開始 ${env.loadStart.toFixed(2)} → 終了 ${env.loadEnd.toFixed(2)}`)}</dl>
${input.web === null ? '<p id="web-not-run" class="warn">実ブラウザのテスト (@web) は未実行。このレポートの「成功」には含まれない (<code>pnpm test:report -- --web</code> で回す)。</p>' : ""}
<h2>失敗したテスト</h2>
<section id="failures">${failed.length === 0 ? "<p>失敗はない。</p>" : `<ol>${failed.map(failureItem).join("")}</ol>`}</section>
<h2>ファイルごとの結果 (TC)</h2>
<section id="files">${fileTables}</section>
<h2>その他 (TC の ID が無いテスト)</h2>
<section id="other"><table data-group="other">${HEAD}<tbody>${other.map((r) => row(r, false)).join("")}</tbody></table></section>
<h2>遅いテスト (上位 10 件)</h2>
<section id="slowest"><table>${HEAD}<tbody>${slowest.map((r) => row(r, false).replace(/^<tr /, "<tr data-slow ")).join("")}</tbody></table></section>
</body></html>
`;
};
