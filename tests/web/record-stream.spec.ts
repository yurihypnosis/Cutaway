import { existsSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { compare } from "../../src/analyze/compare.ts";
import { probe } from "../../src/analyze/ffmpeg.ts";
import { DEFAULT_THRESHOLDS } from "../../src/analyze/thresholds.ts";
import { recordStream } from "../../src/capture/record-stream.ts";
import { FIX, makeTmpDir } from "../unit/helpers/fixtures.ts";
import { probeRaw } from "../unit/helpers/media.ts";
import { startStaticServer, type StaticServer } from "./helpers/static-server.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-203: 広告・音声用に、映像+音声を実時間で録る (B 方式)。

let server: StaticServer;
test.beforeAll(async () => {
  server = await startStaticServer();
});
test.afterAll(async () => {
  await server.close();
});

const openPlayer = async (page: Page) => {
  await page.goto(`${server.origin}/player.html`);
  await page.waitForFunction(() => (window as any).spike?.ready === true);
};

test.describe("T-203 record-stream", () => {
  test("TC-203-01 5 秒録ると webm と wav ができ長さが 5±0.5 秒 @web", async ({ page }) => {
    await openPlayer(page);
    const outDir = makeTmpDir("cutaway-rec-");
    const { webm, wav } = await recordStream(page, 5, outDir);
    expect(existsSync(webm)).toBe(true);
    expect(existsSync(wav)).toBe(true);
    // 測定は本体 (src/analyze/) の probe に頼らず、ffprobe を直接読む
    const sec = Number(probeRaw(webm).format.duration);
    console.log(`record-stream: webm の長さ ${sec.toFixed(3)} 秒、wav の長さ ${Number(probeRaw(wav).format.duration).toFixed(3)} 秒`);
    expect(Math.abs(sec - 5)).toBeLessThanOrEqual(0.5);
  });

  test("TC-203-02 recording.webm を probe で読め映像と音声がある @web", async ({ page }) => {
    await openPlayer(page);
    const { webm } = await recordStream(page, 5, makeTmpDir("cutaway-rec-"));
    const info = await probe(webm);
    expect(info.video).toBeDefined();
    expect(info.audio).toBeDefined();
    expect(info.durationSec).toBeGreaterThan(0);
  });

  test("TC-203-03 compare(master, recording.webm) が master プロファイルで動く @web", async ({ page }) => {
    await openPlayer(page);
    const { webm } = await recordStream(page, 5, makeTmpDir("cutaway-rec-"));
    const { metrics, result } = await compare(FIX.master, webm, {
      profile: "master",
      thresholds: DEFAULT_THRESHOLDS.master,
      video: { times: [1, 2, 3, 4], masks: [], frameScan: false },
      audio: { enabled: true },
      marker: { enabled: true },
    });
    expect(metrics).toBeDefined();
    expect(result.checks.length).toBeGreaterThan(0);
    console.log(`record-stream: compare の結果 ${JSON.stringify({ metrics, checks: result.checks }, null, 1)}`);
  });
});
