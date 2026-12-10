import { existsSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { defineScenario } from "../../src/config/schema.ts";
import { updateBaseline } from "../../src/cli/baseline-update.ts";
import { calibrateScenario } from "../../src/cli/calibrate.ts";
import { captureTarget, runScenario } from "../../src/cli/run-scenario.ts";
import { makeTmpDir } from "../unit/helpers/fixtures.ts";
import { startStaticServer, type StaticServer } from "./helpers/static-server.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-301: `web` ターゲットのシナリオを通しで動かす (golden は、比べる側と同じ捕捉関数で master.mp4 から作る。ADR-0009)。

let server: StaticServer;
test.beforeAll(async () => {
  server = await startStaticServer();
});
test.afterAll(async () => {
  await server.close();
});

// record-stream の golden は校正 (T-302) の前だと、既定の閾値では offset が不安定 (録画どうしで 0 / ±21 ms、E20)。
// 校正の代わりに、劣化 (mut_c の +80〜+101 ms) は落とし、揺れは通す値に緩める。
const LOOSE_AUDIO = { offsetMsMax: 60, avSkewMsMax: 60, corrMin: 0.98 };

const scenarioOf = (id: string, mode: "seek-sample" | "record-stream", src: string, loose = true) =>
  defineScenario({
    id,
    target: { kind: "web", url: `${server.origin}/player.html?src=${src}` },
    capture: mode === "record-stream" ? { mode, durationSec: 5 } : { mode },
    baseline: { golden: "golden" },
    video: { timestamps: [1, 2, 3, 4] },
    marker: { enabled: mode === "record-stream" },
    ...(mode === "record-stream" && loose ? { thresholds: LOOSE_AUDIO } : {}),
  });

test.describe("T-301 scenario-runner (web)", () => {
  test("TC-301-07 web ターゲットのシナリオが通しで動く @web", async () => {
    const dirs = { baselines: makeTmpDir("cutaway-web-baselines-"), artifacts: makeTmpDir("cutaway-web-artifacts-") };

    for (const mode of ["seek-sample", "record-stream"] as const) {
      const id = `web-${mode}`;
      const bad = mode === "seek-sample" ? "mut_a_frame.mp4" : "mut_c_delay.mp4";
      // golden は master.mp4 から、同じ捕捉関数で作る
      await captureTarget(scenarioOf(id, mode, "master.mp4"), join(dirs.baselines, id, "golden"));

      const ok = await runScenario(scenarioOf(id, mode, "master.mp4"), dirs);
      expect(ok.exitCode, `${mode} master: ${JSON.stringify(ok.result.checks.filter((c) => !c.pass))}`).toBe(0);
      const ng = await runScenario(scenarioOf(id, mode, bad), dirs);
      expect(ng.exitCode, `${mode} ${bad}`).toBe(1);

      if (mode === "seek-sample") {
        expect(existsSync(join(ng.runDir, "frames", "t-0003.000.png"))).toBe(true);
        expect(existsSync(join(ng.runDir, "diff", "t-0003.000.png"))).toBe(true);
      } else {
        expect(existsSync(join(ng.runDir, "recording.webm"))).toBe(true);
        expect(existsSync(join(ng.runDir, "audio.wav"))).toBe(true);
      }
    }
  });

  // P3 完了条件 (実ブラウザ): baseline:update → calibrate (5 回) → 同条件で 5 回実行して偽陽性ゼロ → 差し替えた動画で失敗する。
  // 校正した閾値と各回の値は、実測ログ (E21) に記録する (標準出力に出す)。
  test("TC-303-04 実ブラウザで、校正後に同条件 5 回が偽陽性ゼロ、差し替えた動画で失敗する @web", async () => {
    test.setTimeout(900_000);
    const dirs = { baselines: makeTmpDir("cutaway-p3-baselines-"), artifacts: makeTmpDir("cutaway-p3-artifacts-") };
    const KEY = /^(video\.ssim@|audio\.(offset|corr|lufsDelta|truePeakDelta|duration|silence)|avSync\.skew)/;
    const brief = (checks: { id: string; pass: boolean; actual: unknown }[]) =>
      checks.filter((c) => KEY.test(c.id)).map((c) => `${c.id}=${JSON.stringify(c.actual)}${c.pass ? "" : "(NG)"}`);

    for (const mode of ["seek-sample", "record-stream"] as const) {
      const id = `p3-${mode}`;
      const bad = mode === "seek-sample" ? "mut_a_frame.mp4" : "mut_c_delay.mp4";
      const master = scenarioOf(id, mode, "master.mp4", false); // 校正前の既定閾値のまま、閾値の上書きはしない

      await updateBaseline(master, dirs);
      const { worst, thresholds } = await calibrateScenario(master, dirs, 5);
      console.log(`E21 ${mode} 校正: worst=${JSON.stringify(worst)} thresholds=${JSON.stringify(thresholds)}`);

      for (let i = 1; i <= 5; i++) {
        const r = await runScenario(master, dirs);
        console.log(`E21 ${mode} master #${i}: ${r.result.pass ? "pass" : "FAIL"} ${brief(r.result.checks).join(" ")}`);
        expect(r.exitCode, `${mode} master #${i} (偽陽性): ${JSON.stringify(r.result.checks.filter((c) => !c.pass))}`).toBe(0);
      }

      const ng = await runScenario(scenarioOf(id, mode, bad, false), dirs);
      console.log(`E21 ${mode} ${bad}: ${ng.result.pass ? "pass" : "FAIL"} ${brief(ng.result.checks).join(" ")}`);
      expect(ng.exitCode, `${mode} ${bad}`).toBe(1);
      const failedIds = ng.result.checks.filter((c) => !c.pass).map((c) => c.id);
      expect(failedIds).toContain(mode === "seek-sample" ? "video.ssim@3.000" : "audio.offset");
      expect(existsSync(join(ng.runDir, "report.html"))).toBe(true);
    }
  });
});
