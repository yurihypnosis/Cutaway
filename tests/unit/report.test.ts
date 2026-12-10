import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Check, Metrics, Result } from "../../src/analyze/types.ts";
import { runScenario } from "../../src/cli/run-scenario.ts";
import { defineScenario } from "../../src/config/schema.ts";
import { renderReport } from "../../src/report/html-report.ts";
import { FIX, makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-303: HTML レポート。ここは `file` ターゲット (ネット不要)。実ブラウザでの P3 完了条件は tests/web/scenario.spec.ts。

const dirs = () => ({ baselines: makeTmpDir("cutaway-baselines-"), artifacts: makeTmpDir("cutaway-artifacts-") });
const scenarioOf = (id: string, target: string) =>
  defineScenario({
    id,
    target: { kind: "file", path: target },
    baseline: { golden: FIX.master },
    video: { timestamps: [1, 3, 5, 7] },
  });

const readJson = <T>(file: string): T => JSON.parse(readFileSync(file, "utf8")) as T;

describe("T-303 report", () => {
  it("TC-303-01 report.html に合否・チェック一覧・差分画像・録画リンクがある", async () => {
    const d = dirs();
    const run = await runScenario(scenarioOf("report-mut-a", FIX.mutA), d);
    // ランナーは、成果物を書いたあとに renderReport を呼ぶ
    expect(existsSync(join(run.runDir, "report.html"))).toBe(true);

    // record-stream の成果物 (録画・音声) があるときのリンクと、エスケープの確認用に、成果物を足し・書き換える
    writeFileSync(join(run.runDir, "recording.webm"), "");
    writeFileSync(join(run.runDir, "audio.wav"), "");
    const resultFile = join(run.runDir, "result.json");
    const result = readJson<Result>(resultFile);
    const failed = result.checks.find((c) => c.id === "video.ssim@3.000")!;
    failed.reason = "<script>alert(1)</script>";
    writeFileSync(resultFile, `${JSON.stringify(result, null, 2)}\n`);

    const path = await renderReport(run.runDir);
    expect(path).toBe(join(run.runDir, "report.html"));
    const html = readFileSync(path, "utf8");

    expect(html).toContain("FAIL");
    expect(html).toContain("report-mut-a");
    expect(html).toContain(run.metrics.runId!);
    // チェック一覧: 失敗したチェックの実測値・閾値・理由
    expect(html).toContain("video.ssim@3.000");
    expect(html).toContain(String(failed.actual));
    expect(html).toContain("0.99");
    // 差分画像・対象・基準 (runDir からの相対パス)
    for (const sub of ["diff", "frames", "baseline-frames"]) {
      expect(html, sub).toContain(`src="${sub}/t-0003.000.png"`);
    }
    // 録画・音声へのリンク
    expect(html).toContain('href="recording.webm"');
    expect(html).toContain('href="audio.wav"');
    // result.json の値は HTML エスケープされ、タグとして出ない
    expect(html).not.toContain("<script");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");

    // 合格の実行: PASS で、差分画像がない
    const ok = await runScenario(scenarioOf("report-clean", FIX.clean), d);
    const okHtml = readFileSync(join(ok.runDir, "report.html"), "utf8");
    expect(okHtml).toContain("PASS");
    expect(okHtml).not.toContain("<img");
  });

  it("TC-303-02 失敗したチェックが先頭に並ぶ", async () => {
    const runDir = makeTmpDir("cutaway-report-order-");
    const checks: Check[] = [
      { id: "check.a", pass: true, actual: 1, limit: { min: 0 } },
      { id: "check.b", pass: false, actual: 2, limit: { max: 1 }, reason: "too big" },
      { id: "check.c", pass: true, actual: 3, limit: { max: 4 } },
      { id: "check.d", pass: false, actual: 5, limit: { max: 4 }, reason: "too big" },
    ];
    const result: Result = { schemaVersion: 1, pass: false, profile: "golden", checks, warnings: [] };
    const metrics: Metrics = {
      schemaVersion: 1,
      scenarioId: "order",
      runId: "20261209T000000Z",
      tool: { ffmpeg: "8.0.1", node: "24.18.0" },
      baseline: { kind: "golden", file: "golden.mp4" },
      target: { file: "target.mp4" },
      video: { width: 640, height: 360, samples: [] },
      warnings: [],
    };
    mkdirSync(runDir, { recursive: true });
    writeFileSync(join(runDir, "metrics.json"), JSON.stringify(metrics));
    writeFileSync(join(runDir, "result.json"), JSON.stringify(result));

    const html = readFileSync(await renderReport(runDir), "utf8");
    const order = [...html.matchAll(/data-check-id="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual(["check.b", "check.d", "check.a", "check.c"]);
  });

  it("TC-303-03 同条件 5 回で偽陽性ゼロ、差し替えた動画で失敗する", async () => {
    const d = dirs();
    // 順番に実行する (並行にすると、ffmpeg が CPU を取り合って、ほかのテストの時間制限を巻き込む)
    const clean: Awaited<ReturnType<typeof runScenario>>[] = [];
    for (let i = 0; i < 5; i++) clean.push(await runScenario(scenarioOf("p3-clean", FIX.clean), d));
    for (const r of clean) {
      expect(r.result.checks.filter((c) => !c.pass), "偽陽性").toEqual([]);
      expect(r.exitCode).toBe(0);
      expect(existsSync(join(r.runDir, "report.html"))).toBe(true);
    }
    expect(new Set(clean.map((r) => r.runDir)).size).toBe(5); // 5 回とも別の run-id (上書きしない)

    const mutA = await runScenario(scenarioOf("p3-mut-a", FIX.mutA), d);
    expect(mutA.exitCode).toBe(1);
    expect(mutA.result.checks.find((c) => c.id === "video.ssim@3.000")?.pass).toBe(false);
    const mutC = await runScenario(scenarioOf("p3-mut-c", FIX.mutC), d);
    expect(mutC.exitCode).toBe(1);
    expect(mutC.result.checks.find((c) => c.id === "audio.offset")?.pass).toBe(false);
    for (const r of [mutA, mutC]) expect(readFileSync(join(r.runDir, "report.html"), "utf8")).toContain("FAIL");
  }, 180_000);
});
