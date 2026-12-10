import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Check, Metrics, Result } from "../analyze/types.ts";
import { summarizeChecks } from "./summary.ts";

// 人が読むレポート (FR-15)。`runDir` の metrics.json / result.json / 画像から、1 枚の report.html を作る。
// - サーバも JavaScript も要らない。画像・録画へのリンクは `runDir` からの相対パスで、report.html を開くだけで見られる。
// - result.json の値 (理由・ID・ファイル名など) は全て HTML エスケープする。タグとしては出さない。
// - 失敗したチェックを先頭に並べる (各グループの中は元の順)。
// 成果物は、DualView / Audacity にそのまま読み込める形式のまま (ADR-0005): recording.webm と audio.wav へのリンクを置く。

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = (v: unknown): string => String(v).replace(/[&<>"']/g, (c) => ESCAPES[c]!);
/** 実測値・閾値の表示。数値と文字列はそのまま、オブジェクトは JSON */
const show = (v: unknown): string => esc(typeof v === "object" && v !== null ? JSON.stringify(v) : String(v));
const rel = (...parts: string[]): string => esc(parts.map(encodeURIComponent).join("/"));

const CSS = `
body { font-family: system-ui, sans-serif; margin: 2rem; color: #1b1b1b; }
.status { display: inline-block; padding: 0.1em 0.6em; border-radius: 0.3em; color: #fff; font-weight: bold; }
.status.pass { background: #1a7f37; } .status.fail { background: #cf222e; }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid #d0d7de; padding: 0.3em 0.6em; text-align: left; vertical-align: top; font-size: 0.9em; }
tr.fail { background: #ffebe9; } td.mono, code { font-family: ui-monospace, monospace; }
figure { display: inline-block; margin: 0 1em 1em 0; } figcaption { font-size: 0.85em; } img { max-width: 24rem; border: 1px solid #d0d7de; }
.warn { background: #fff8c5; padding: 0.5em 1em; }
.summary { background: #ffebe9; padding: 0.5em 1em; border-left: 4px solid #cf222e; } .summary.pass { background: #dafbe1; border-color: #1a7f37; }
svg text { font-size: 11px; fill: #57606a; } svg .ok { fill: #1a7f37; } svg .ng { fill: #cf222e; } svg .limit { stroke: #bf8700; stroke-dasharray: 4 3; }
`;

const checkRow = (c: Check): string =>
  `<tr class="${c.pass ? "pass" : "fail"}" data-check-id="${esc(c.id)}">` +
  `<td>${c.pass ? "✓ PASS" : "✗ FAIL"}</td><td class="mono">${esc(c.id)}</td>` +
  `<td class="mono">${show(c.actual)}</td><td class="mono">${show(c.limit)}</td><td>${esc(c.reason ?? "")}</td></tr>`;

/**
 * 秒ごとの SSIM の棒グラフ (インライン SVG、T-306)。閾値の線を引き、割れた秒を赤にする。
 * `video.ssim@<t>` のチェックが 1 つも無ければ空文字。
 */
const ssimTimeline = (checks: Check[]): string => {
  const bars = checks
    .filter((c) => /^video\.ssim@/.test(c.id) && typeof c.actual === "number")
    .map((c) => ({ t: c.id.slice("video.ssim@".length), ssim: c.actual as number, fail: !c.pass }));
  if (bars.length === 0) return "";
  const limit = (checks.find((c) => /^video\.ssim@/.test(c.id))?.limit as { min?: number } | undefined)?.min;
  const lo = Math.max(0, Math.floor((Math.min(...bars.map((b) => b.ssim), limit ?? 1) - 0.02) * 20) / 20);
  const H = 130, TOP = 10, LEFT = 44, W = 44;
  const y = (v: number): number => TOP + H - Math.max(1, ((Math.min(v, 1) - lo) / (1 - lo)) * H);
  const rects = bars
    .map((b, i) => {
      const x = LEFT + i * W + 8;
      const top = y(b.ssim);
      return (
        `<rect data-t="${esc(b.t)}" data-ssim="${esc(b.ssim)}" data-fail="${b.fail}" class="${b.fail ? "ng" : "ok"}" x="${x}" y="${top}" width="${W - 16}" height="${TOP + H - top}">` +
        `<title>t=${esc(Number(b.t))} 秒: SSIM ${esc(b.ssim)}</title></rect>` +
        `<text x="${x + (W - 16) / 2}" y="${TOP + H + 14}" text-anchor="middle">${esc(Number(b.t))}</text>`
      );
    })
    .join("");
  const line =
    limit === undefined
      ? ""
      : `<line class="limit" x1="${LEFT}" x2="${LEFT + bars.length * W}" y1="${y(limit)}" y2="${y(limit)}"/><text x="${LEFT - 4}" y="${y(limit) + 4}" text-anchor="end">${esc(limit)}</text>`;
  const axis = `<text x="${LEFT - 4}" y="${TOP + H + 4}" text-anchor="end">${esc(lo)}</text>${limit !== undefined && limit > 0.95 ? "" : `<text x="${LEFT - 4}" y="${TOP + 8}" text-anchor="end">1</text>`}`;
  return (
    `<section id="ssim-timeline"><h2>秒ごとの映像の一致度 (SSIM)</h2>` +
    `<svg role="img" aria-label="秒ごとの SSIM" width="${LEFT + bars.length * W + 10}" height="${TOP + H + 24}">${axis}${line}${rects}</svg>` +
    `<p><small>横軸は秒。破線が閾値で、赤い棒が閾値を割った秒。</small></p></section>`
  );
};

/** 失敗したチェックを先頭に (各グループの中は元の順) */
const sortChecks = (checks: Check[]): Check[] => [...checks.filter((c) => !c.pass), ...checks.filter((c) => c.pass)];

const readJson = async <T>(file: string): Promise<T> => {
  if (!existsSync(file)) throw new Error(`レポートの入力がない: ${file}`);
  return JSON.parse(await readFile(file, "utf8")) as T;
};

/**
 * `runDir/report.html` を書き、そのパスを返す。
 * 入力: `metrics.json`・`result.json` (必須)、`diff/` `baseline-frames/` `frames/` の画像、`recording.webm`・`audio.wav` (あれば)。
 */
export const renderReport = async (runDir: string): Promise<string> => {
  const metrics = await readJson<Metrics>(join(runDir, "metrics.json"));
  const result = await readJson<Result>(join(runDir, "result.json"));
  const failed = result.checks.filter((c) => !c.pass);
  const status = result.pass ? "pass" : "fail";

  // 差分画像: diff/ にある時刻ごとに、基準・対象・差分を並べる
  const diffDir = join(runDir, "diff");
  const diffs = existsSync(diffDir) ? (await readdir(diffDir)).filter((n) => n.endsWith(".png")).sort() : [];
  const figure = (sub: string, name: string, caption: string): string =>
    existsSync(join(runDir, sub, name))
      ? `<figure><img src="${rel(sub, name)}" alt="${esc(caption)} ${esc(name)}"><figcaption>${esc(caption)}</figcaption></figure>`
      : "";
  const diffSection = diffs.length === 0
    ? ""
    : `<h2>差分画像 (閾値を下回った時刻)</h2>\n` +
      diffs
        .map(
          (name) =>
            `<h3 class="mono">${esc(name.replace(/^t-0*(?=\d)/, "t=").replace(/\.png$/, ""))} 秒</h3>\n<div>` +
            figure("baseline-frames", name, "基準 (golden)") +
            figure("frames", name, "対象") +
            figure("diff", name, "差分 (強調)") +
            `</div>`,
        )
        .join("\n");

  const files = ["recording.webm", "audio.wav", "metrics.json", "result.json"].filter((n) => existsSync(join(runDir, n)));
  const fileList = files.map((n) => `<li><a href="${rel(n)}">${esc(n)}</a></li>`).join("\n");

  const warnings = [...new Set([...result.warnings, ...metrics.warnings])];
  const lines = summarizeChecks(result.checks);
  const summary =
    `<section id="summary" class="summary ${result.pass ? "pass" : ""}"><h2>要約</h2>` +
    (lines.length === 0 ? "<p>問題は見つかっていない。</p>" : `<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>`) +
    `</section>`;
  const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<title>${esc(metrics.scenarioId ?? "run")} ${esc(metrics.runId ?? "")}: ${status.toUpperCase()}</title>
<style>${CSS}</style>
</head>
<body>
<h1><span class="status ${status}">${result.pass ? "PASS" : "FAIL"}</span> ${esc(metrics.scenarioId ?? "(シナリオなし)")}</h1>
<p>run <code>${esc(metrics.runId ?? "")}</code> / profile <code>${esc(result.profile)}</code> / ffmpeg ${esc(metrics.tool.ffmpeg)} / node ${esc(metrics.tool.node)}</p>
<p>基準: <code>${esc(metrics.baseline.file)}</code> / 対象: <code>${esc(metrics.target.file)}</code></p>
${warnings.length === 0 ? "" : `<div class="warn"><strong>警告</strong><ul>${warnings.map((w) => `<li>${esc(w)}</li>`).join("")}</ul></div>`}
${summary}
${ssimTimeline(result.checks)}
<h2>チェック (失敗 ${failed.length} / 全 ${result.checks.length})</h2>
<table>
<thead><tr><th>合否</th><th>チェック</th><th>実測値</th><th>閾値</th><th>理由</th></tr></thead>
<tbody>
${sortChecks(result.checks).map(checkRow).join("\n")}
</tbody>
</table>
${diffSection}
<h2>成果物</h2>
<ul>
${fileList}
</ul>
</body>
</html>
`;
  const out = join(runDir, "report.html");
  await writeFile(out, html);
  return out;
};
