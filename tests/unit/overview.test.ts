import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import type { Check } from "../../src/analyze/types.ts";
import { buildOverview } from "../../src/cli/report-overview.ts";
import { runScenario } from "../../src/cli/run-scenario.ts";
import { defineScenario } from "../../src/config/schema.ts";
import { renderReport } from "../../src/report/html-report.ts";
import { renderOverview } from "../../src/report/overview.ts";
import { summarizeChecks } from "../../src/report/summary.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md (T-306)
// 1〜5 は、テストの中で作った合成の run フォルダ。2・6 は `file` ターゲットの実 run (ネット・Chrome は不要)。

const ok = (id: string, actual: unknown = 1, limit: unknown = {}): Check => ({ id, pass: true, actual, limit });
const ng = (id: string, actual: unknown, limit: unknown, reason = "x"): Check => ({ id, pass: false, actual, limit, reason });

/** 合成の run フォルダ (metrics.json と result.json だけ)。runId は `n` 番目 (大きいほど新しい) */
const mkRun = (artifacts: string, scenarioId: string, n: number, checks: Check[], broken = false): string => {
  const runId = `20261210T0100${String(n).padStart(2, "0")}Z`;
  const dir = join(artifacts, scenarioId, runId);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "metrics.json"), JSON.stringify({ scenarioId, runId }));
  writeFileSync(
    join(dir, "result.json"),
    broken ? "{ not json" : JSON.stringify({ pass: checks.every((c) => c.pass), profile: "golden", checks, warnings: [] }),
  );
  return runId;
};
const PASS = [ok("video.ssim@1.000", 1, { min: 0.99 })];
const FAIL = [ng("audio.offset", 80, { maxAbs: 20 }, "audio offset")];

const rowOf = (html: string, id: string): string => html.match(new RegExp(`<tr data-scenario="${id}"[\\s\\S]*?</tr>`))![0];
const trendOf = (html: string, id: string): string => rowOf(html, id).match(/data-trend="([^"]+)"/)![1]!;

const scenarioOf = (id: string, target: string) =>
  defineScenario({
    id,
    target: { kind: "file", path: target },
    baseline: { golden: FIX.master },
    video: { timestamps: [1, 3, 5, 7] },
  });
const dirs = () => ({ baselines: makeTmpDir("cutaway-baselines-"), artifacts: makeTmpDir("cutaway-artifacts-") });

describe("T-306 regression-overview", () => {
  it("TC-306-01 失敗したチェックが日本語の要約になる", () => {
    const lines = summarizeChecks([
      ok("video.ssim@1.000", 1, { min: 0.99 }),
      ng("video.ssim@3.000", 0.668, { min: 0.99 }),
      ng("video.ssim@5.000", 0.95, { min: 0.99 }),
      ok("audio.lufsDelta", 0, { max: 0.5 }),
      ng("audio.offset", 80, { maxAbs: 20 }),
      ng("audio.corr", 0.979, { min: 0.99 }),
      ng("avSync.skew", 96, { maxAbs: 20 }),
      ng("avSync.marker", { baselineSec: 0.5, targetSec: null }, { required: true }, "marker-missing"),
    ]);
    expect(lines).toHaveLength(5);
    expect(lines[0]).toMatch(/映像.*3.*5 秒/);
    expect(lines[0]).toContain("0.668"); // 最小の SSIM
    expect(lines.join("\n")).toMatch(/音声が 80 ms 遅れ/);
    expect(lines.join("\n")).toMatch(/同期.*96 ms/);
    expect(lines.join("\n")).toMatch(/波形.*0\.979/);
    expect(lines.join("\n")).toMatch(/目印|マーカー/);
    expect(lines.join("\n")).not.toContain("音量"); // 合格したチェックの文は出ない
    expect(summarizeChecks([ok("audio.corr")])).toEqual([]);
  });

  it("TC-306-02 run の report.html の先頭に要約があり、秒ごとの SSIM の棒グラフで割れた秒が分かる", async () => {
    const run = await runScenario(scenarioOf("overview-mut-a", FIX.mutA), dirs());
    const html = readFileSync(await renderReport(run.runDir), "utf8");
    const summary = html.indexOf('id="summary"');
    expect(summary).toBeGreaterThan(-1);
    expect(summary).toBeLessThan(html.indexOf("<h2>チェック"));
    expect(html.slice(summary, html.indexOf("<h2>チェック"))).toMatch(/3 秒/);
    const bars = [...html.matchAll(/<rect data-t="([\d.]+)" data-ssim="[\d.]+" data-fail="(true|false)"/g)].map((m) => [m[1], m[2]]);
    expect(bars).toEqual([["1.000", "false"], ["3.000", "true"], ["5.000", "false"], ["7.000", "false"]]);
  });

  it("TC-306-03 一覧が複数シナリオの最新 run を並べ、失敗が先頭、要約と詳細へのリンクがある", async () => {
    const a = makeTmpDir("cutaway-ov-");
    const runA = mkRun(a, "a-ok", 1, PASS);
    const runB = mkRun(a, "b-ng", 1, FAIL);
    mkRun(a, "c-ok", 1, PASS);
    const html = await renderOverview(a);
    const order = [...html.matchAll(/<tr data-scenario="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["b-ng", "a-ok", "c-ok"]);
    const head = html.match(/<section id="overview"[^>]*>/)![0];
    expect(head).toContain('data-total="3"');
    expect(head).toContain('data-failed="1"');
    const row = rowOf(html, "b-ng");
    expect(row).toMatch(/音声が 80 ms 遅れ/);
    expect(row).toContain(`href="b-ng/${runB}/report.html"`);
    expect(rowOf(html, "a-ok")).toContain(`href="a-ok/${runA}/report.html"`);
  });

  it("TC-306-04 前回との比較と、直近 10 回の合否の履歴が出る", async () => {
    const a = makeTmpDir("cutaway-ov-");
    [PASS, PASS, FAIL].forEach((c, i) => mkRun(a, "s-new", i + 1, c));
    [FAIL, FAIL].forEach((c, i) => mkRun(a, "s-still", i + 1, c));
    [FAIL, PASS].forEach((c, i) => mkRun(a, "s-rec", i + 1, c));
    mkRun(a, "s-first-pass", 1, PASS);
    mkRun(a, "s-first-fail", 1, FAIL);
    for (let n = 1; n <= 12; n++) mkRun(a, "s-long", n, PASS);
    const html = await renderOverview(a);
    expect(trendOf(html, "s-new")).toBe("new-failure");
    expect(trendOf(html, "s-still")).toBe("still-failing");
    expect(trendOf(html, "s-rec")).toBe("recovered");
    expect(trendOf(html, "s-first-pass")).toBe("first-pass");
    expect(trendOf(html, "s-first-fail")).toBe("first-fail");
    expect(trendOf(html, "s-long")).toBe("pass");
    expect(html.match(/<section id="overview"[^>]*>/)![0]).toContain('data-new-failures="1"');

    const dots = (id: string) => [...rowOf(html, id).matchAll(/<a class="dot" data-run-id="([^"]+)" data-pass="(true|false)" href="([^"]+)"/g)];
    expect(dots("s-new").map((m) => m[2])).toEqual(["true", "true", "false"]); // 古い順
    const long = dots("s-long");
    expect(long).toHaveLength(10);
    expect(long[0]![1]).toBe("20261210T010003Z"); // 古い 2 回 (01・02) は出ない
    expect(long[9]![3]).toBe("s-long/20261210T010012Z/report.html");
  });

  it("TC-306-05 読めない run があっても一覧は作られ、値は HTML エスケープされる", async () => {
    const a = makeTmpDir("cutaway-ov-");
    mkRun(a, "good", 1, [ng("audio.corr", 0.9, { min: 0.99 }, "<script>alert(1)</script>")]);
    mkRun(a, "bad", 1, PASS);
    mkRun(a, "bad", 2, PASS, true); // 最新の result.json が壊れている
    const html = await renderOverview(a);
    expect(trendOf(html, "bad")).toBe("unreadable");
    expect(trendOf(html, "good")).toBe("first-fail");
    expect(html).not.toContain("<script");
    mkRun(a, "a<b>c", 1, PASS); // シナリオ id もエスケープされる (スラッシュはフォルダの区切りになるので使わない)
    expect(await renderOverview(a)).toContain("a&lt;b&gt;c");
  });

  it("TC-306-06 report:overview の本体が、実 run から index.html を作る。run が無ければ INPUT エラー", async () => {
    const d = dirs();
    await runScenario(scenarioOf("ov-clean", FIX.clean), d);
    await runScenario(scenarioOf("ov-mut-a", FIX.mutA), d);
    const file = await buildOverview(d.artifacts);
    expect(file).toBe(join(d.artifacts, "index.html"));
    expect(existsSync(file)).toBe(true);
    const html = readFileSync(file, "utf8");
    expect(trendOf(html, "ov-clean")).toBe("first-pass");
    expect(trendOf(html, "ov-mut-a")).toBe("first-fail");
    expect([...html.matchAll(/<tr data-scenario="([^"]+)"/g)].map((m) => m[1])).toEqual(["ov-mut-a", "ov-clean"]);

    const e = await buildOverview(makeTmpDir("cutaway-ov-empty-")).then(
      () => undefined,
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(AnalysisError);
    expect((e as AnalysisError).kind).toBe("INPUT");
  });
});
