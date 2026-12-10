import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { AnalysisError } from "../../src/analyze/ffmpeg.ts";
import { renderFromDir } from "../../src/cli/test-report.ts";
import {
  parsePlaywrightJson,
  parseVitestJson,
  renderTestReport,
  type TestRecord,
  type TestReportEnv,
} from "../../src/report/test-report.ts";
import { makeTmpDir } from "./helpers/fixtures.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md (T-305)
// 入力は、テストの中に書いた小さな合成 JSON。ffmpeg・Chrome は使わない。

// 合成データの TC の ID は、文字列リテラルの先頭に書かない (カタログとの件数の確認が崩れる)
const tc = (rest: string): string => `TC-${rest}`;

const ROOT = "/repo";
const ENV: TestReportEnv = { node: "24.18.0", ffmpeg: "9.1", cpus: 10, loadStart: 11.7, loadEnd: 12.3 };

type VItem = { title: string; status: string; duration?: number; failureMessages?: string[] };
const vitestJson = (files: Record<string, VItem[]>) => ({
  testResults: Object.entries(files).map(([name, items]) => ({
    name: `${ROOT}/${name}`,
    status: items.some((i) => i.status === "failed") ? "failed" : "passed",
    assertionResults: items.map((i) => ({
      ancestorTitles: ["suite"],
      fullName: `suite ${i.title}`,
      title: i.title,
      status: i.status,
      duration: i.duration ?? 5,
      failureMessages: i.failureMessages ?? [],
    })),
  })),
});

const input = (unit: TestRecord[], web: TestRecord[] | null = null) => ({
  generatedAt: "2026-12-10T01:00:00.000Z",
  durationMs: 61_000,
  env: ENV,
  unit,
  web,
});

const attr = (html: string, name: string): string | undefined => html.match(new RegExp(`${name}="([^"]*)"`))?.[1];

describe("T-305 test-report", () => {
  it("TC-305-01 vitest の JSON から件数と全体の合否が出る", () => {
    const json = vitestJson({
      "tests/unit/a.test.ts": [
        { title: tc("101-01 a"), status: "passed" },
        { title: tc("101-02 b"), status: "passed" },
        { title: tc("101-03 c"), status: "failed", failureMessages: ["boom"] },
        { title: tc("101-04 d"), status: "todo" },
      ],
      "tests/unit/b.test.ts": [
        { title: tc("102-01 e"), status: "passed" },
        { title: tc("102-02 f"), status: "todo" },
        { title: tc("102-03 g"), status: "skipped" },
      ],
    });
    const records = parseVitestJson(json, ROOT);
    expect(records).toHaveLength(7);
    expect(records[0]!.file).toBe("tests/unit/a.test.ts");
    const html = renderTestReport(input(records));
    const summary = html.match(/<section id="summary"[^>]*>/)![0];
    expect(attr(summary, "data-passed")).toBe("3");
    expect(attr(summary, "data-failed")).toBe("1");
    expect(attr(summary, "data-todo")).toBe("2");
    expect(attr(summary, "data-skipped")).toBe("1");
    expect(attr(summary, "data-result")).toBe("fail");

    const ok = renderTestReport(input(records.filter((r) => r.status !== "failed")));
    expect(attr(ok.match(/<section id="summary"[^>]*>/)![0], "data-result")).toBe("pass");
  });

  it("TC-305-02 失敗したテストが先頭に並び、理由が HTML エスケープされる", () => {
    const records = parseVitestJson(
      vitestJson({
        "tests/unit/a.test.ts": [
          { title: tc("103-01 ok1"), status: "passed" },
          { title: tc("103-02 ng1"), status: "failed", failureMessages: ["Error: <script>alert(1)</script>"] },
          { title: tc("103-03 ok2"), status: "passed" },
          { title: tc("103-04 ng2"), status: "failed", failureMessages: ["Error: second"] },
        ],
      }),
      ROOT,
    );
    const html = renderTestReport(input(records));
    const failures = html.slice(html.indexOf('id="failures"'), html.indexOf('id="files"'));
    const order = [...failures.matchAll(/data-test="([^"]+)"/g)].map((m) => m[1]);
    expect(order).toEqual([tc("103-02 ng1"), tc("103-04 ng2")]);
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
  });

  it("TC-305-03 TC の ID でファイルごとに表になり、ID が無いテストは「その他」に入る", () => {
    const records = parseVitestJson(
      vitestJson({
        "tests/unit/frames.test.ts": [
          { title: tc("104-01 a"), status: "passed" },
          { title: tc("104-02 b"), status: "passed" },
        ],
        "tests/unit/env.test.ts": [{ title: "ffmpeg has the ssim filter", status: "passed" }],
      }),
      ROOT,
    );
    const html = renderTestReport(input(records));
    const rows = [...html.matchAll(/<tr [^>]*data-tc="(TC-\d{3}-\d{2})"[^>]*>/g)].map((m) => m[1]);
    expect(rows).toEqual([tc("104-01"), tc("104-02")]);
    const other = html.match(/<table[^>]*data-group="other"[\s\S]*?<\/table>/)![0];
    expect(other).toContain("ffmpeg has the ssim filter");
    expect(other).not.toContain(tc("104-01"));
  });

  it("TC-305-04 Playwright の JSON も統合し、実ブラウザを回していないときは「未実行」と出る", () => {
    const spec = (title: string, status: string, annotations: { type: string }[] = [], message?: string) => ({
      title,
      file: "scenario.spec.ts",
      tests: [
        {
          status,
          annotations,
          results: [{ status: status === "unexpected" ? "failed" : status === "skipped" ? "skipped" : "passed", duration: 1500, ...(message ? { error: { message } } : {}) }],
        },
      ],
    });
    const pw = {
      config: { rootDir: `${ROOT}/tests/web` },
      suites: [
        {
          title: "scenario.spec.ts",
          file: "scenario.spec.ts",
          specs: [spec(tc("301-07 通しで動く @web"), "expected")],
          suites: [
            {
              title: "inner",
              specs: [
                spec(tc("303-04 5 回 @web"), "unexpected", [], "\u001b[31mExpected: 0\u001b[39m"),
                spec(tc("201-04 fixme @web"), "skipped", [{ type: "fixme" }]),
                spec("plain skip", "skipped"),
              ],
            },
          ],
        },
      ],
    };
    const web = parsePlaywrightJson(pw);
    expect(web.map((r) => r.status)).toEqual(["passed", "failed", "todo", "skipped"]);
    expect(web[1]!.message).toBe("Expected: 0"); // 色の制御文字は取る
    const html = renderTestReport(input([], web));
    expect(html).not.toContain("未実行");
    expect(html).toContain(tc("303-04 5 回 @web"));

    const none = renderTestReport(input([], null));
    expect(none).toContain('id="web-not-run"');
    expect(none).toContain("未実行");
  });

  it("TC-305-05 実行環境が載り、入力の JSON が壊れていれば INPUT エラーになる", async () => {
    const dir = makeTmpDir("cutaway-testreport-");
    writeFileSync(join(dir, "vitest.json"), JSON.stringify(vitestJson({ "tests/unit/a.test.ts": [{ title: tc("105-01 a"), status: "passed" }] })));
    writeFileSync(
      join(dir, "meta.json"),
      JSON.stringify({ generatedAt: "2026-12-10T01:00:00.000Z", durationMs: 61_000, rootDir: ROOT, env: ENV, web: false }),
    );
    const file = await renderFromDir(dir);
    expect(file).toBe(join(dir, "test-report.html"));
    const html = readFileSync(file, "utf8");
    expect(existsSync(file)).toBe(true);
    for (const s of ["24.18.0", "9.1", "11.7", "12.3", "10"]) expect(html).toContain(s);

    writeFileSync(join(dir, "vitest.json"), "{ not json");
    const e = await renderFromDir(dir).then(
      () => undefined,
      (x: unknown) => x,
    );
    expect(e).toBeInstanceOf(AnalysisError);
    expect((e as AnalysisError).kind).toBe("INPUT");
    expect((e as AnalysisError).message).toContain("vitest.json");
  });
});
