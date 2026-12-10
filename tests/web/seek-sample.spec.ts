import { expect, test, type Page } from "@playwright/test";
import { frameSsim } from "../../src/analyze/video-compare.ts";
import { sampleFrames } from "../../src/capture/seek-sample.ts";
import { frameYavg, probeRaw } from "../unit/helpers/media.ts";
import { makeTmpDir } from "../unit/helpers/fixtures.ts";
import { startStaticServer, type StaticServer } from "./helpers/static-server.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-202: 本編の指定秒のフレームを、実時間再生に頼らず seek で取る (A 方式)。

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

test.describe("T-202 seek-sample", () => {
  test("TC-202-01 同じ t を 2 回取ると同一フレーム @web", async ({ page }) => {
    await openPlayer(page);
    const [a] = await sampleFrames(page, [3], makeTmpDir("cutaway-seek-"));
    const [b] = await sampleFrames(page, [3], makeTmpDir("cutaway-seek-"));
    expect(await frameSsim(a!, b!)).toBeGreaterThanOrEqual(0.9999);
  });

  test("TC-202-02 t=0.5 が閃光フレーム @web", async ({ page }) => {
    await openPlayer(page);
    const [png] = await sampleFrames(page, [0.5], makeTmpDir("cutaway-seek-"));
    const frames = frameYavg(png!);
    expect(frames).toHaveLength(1);
    expect(frames[0]!.yavg).toBeGreaterThanOrEqual(200);
  });

  test("TC-202-03 PNG が動画の解像度 640x360 @web", async ({ page }) => {
    await openPlayer(page);
    const [png] = await sampleFrames(page, [2], makeTmpDir("cutaway-seek-"));
    const v = probeRaw(png!).streams.find((s) => s.codec_type === "video");
    expect(v?.width).toBe(640);
    expect(v?.height).toBe(360);
  });

  test("TC-202-04 9 サンプルが実時間 9 秒より速い @web", async ({ page }) => {
    await openPlayer(page);
    const times = [1, 2, 3, 4, 5, 6, 7, 8, 9];
    const t0 = Date.now();
    const files = await sampleFrames(page, times, makeTmpDir("cutaway-seek-"));
    const sec = (Date.now() - t0) / 1000;
    console.log(`seek-sample: 9 サンプルの所要時間 ${sec.toFixed(2)} 秒`);
    expect(files).toHaveLength(9);
    expect(sec).toBeLessThan(9);
  });
});
