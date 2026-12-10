import { chromium, expect, test, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { probe, run } from "../../src/analyze/ffmpeg.ts";
import { makeTmpDir } from "../unit/helpers/fixtures.ts";
import { startStaticServer, type StaticServer } from "./helpers/static-server.ts";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// T-201: 自前の player.html (master.mp4) で B 方式 (captureStream + MediaRecorder) と A 方式 (canvas) の可否を確かめる。

type RecordResult = {
  mimeType: string;
  supported: Record<string, boolean>;
  tracks: { video: number; audio: number };
  base64: string;
  bytes: number;
};
type CanvasResult = { ok: boolean; error?: string; width: number; height: number };

const LAUNCH_ARGS = ["--autoplay-policy=no-user-gesture-required"];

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

const record = (page: Page, sec: number, opts: { muted?: boolean } = {}): Promise<RecordResult> =>
  page.evaluate(([s, o]) => (window as any).spike.record(s, o), [sec, opts] as const);

// ジェスチャ無しの play() が通るか。フラグ無しの Chrome は、音あり (muted=false) の自動再生を拒否する。
const tryAutoplay = (page: Page, muted: boolean): Promise<string> =>
  page.evaluate(async (m) => {
    const v = document.getElementById("v") as HTMLVideoElement;
    v.muted = m;
    v.currentTime = 0;
    try {
      await v.play();
      v.pause();
      return "ok";
    } catch (e) {
      return String(e);
    }
  }, muted);

const canvasProbe = (page: Page): Promise<CanvasResult> => page.evaluate(() => (window as any).spike.canvasProbe());

const saveRecording = (r: RecordResult, name: string): string => {
  const dir = makeTmpDir("cutaway-spike-");
  const file = join(dir, name);
  writeFileSync(file, Buffer.from(r.base64, "base64"));
  return file;
};

// 音声が無音でないか (ffmpeg の volumedetect の mean_volume)。無音なら -91 dB 前後になる。
const meanVolumeDb = async (file: string): Promise<number> => {
  const r = await run(["-hide_banner", "-nostdin", "-i", file, "-vn", "-af", "volumedetect", "-f", "null", "-"]);
  const m = /mean_volume:\s*(-?[\d.]+|-inf) dB/.exec(r.stderr);
  return m ? Number(m[1]) : Number.NEGATIVE_INFINITY;
};

// 実際にデコードして測った長さ (秒)。MediaRecorder の webm は format に duration を持たず、probe の durationSec が 0 になるため
// (実測ログ E16)、ここでは `-f null` のデコード時間で測る。
const decodedDurationSec = async (file: string, stream: "v" | "a"): Promise<number> => {
  const r = await run(["-hide_banner", "-nostdin", "-i", file, stream === "v" ? "-an" : "-vn", "-f", "null", "-"]);
  const times = [...r.stderr.matchAll(/time=(\d+):(\d+):([\d.]+)/g)];
  const last = times.at(-1);
  return last ? Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3]) : 0;
};

test.describe("T-201 capture-spike", () => {
  test("TC-201-01 録画に映像と音声の両方がある @web", async ({ page }) => {
    await openPlayer(page);
    const r = await record(page, 3);
    expect(r.tracks.video, "captureStream の映像トラック数").toBeGreaterThan(0);
    expect(r.tracks.audio, "captureStream の音声トラック数").toBeGreaterThan(0);
    const file = saveRecording(r, "spike.webm");
    const info = await probe(file);
    expect(info.video, "webm に映像ストリーム").toBeDefined();
    expect(info.audio, "webm に音声ストリーム").toBeDefined();
    // 音声が実際に入っている (muted の再生で無音になっていない)
    expect(await meanVolumeDb(file)).toBeGreaterThan(-60);
  });

  test("TC-201-02 録画の長さが 3±0.5 秒 @web", async ({ page }) => {
    await openPlayer(page);
    const r = await record(page, 3);
    const file = saveRecording(r, "spike.webm");
    for (const stream of ["v", "a"] as const) {
      const sec = await decodedDurationSec(file, stream);
      expect(sec, `${stream} の長さ`).toBeGreaterThanOrEqual(2.5);
      expect(sec, `${stream} の長さ`).toBeLessThanOrEqual(3.5);
    }
  });

  test("TC-201-03 canvas が汚染されず toDataURL が成功する @web", async ({ page }) => {
    await openPlayer(page);
    const c = await canvasProbe(page);
    expect(c.error, "toDataURL のエラー").toBeUndefined();
    expect(c.ok).toBe(true);
    expect(c.width).toBe(640);
    expect(c.height).toBe(360);
  });

  test("TC-201-04 headed と headless の結果が記録される @web", async ({}, testInfo) => {
    const results: Record<string, unknown> = {};
    for (const headless of [false, true]) {
      const mode = headless ? "headless" : "headed";
      const browser = await chromium.launch({ channel: "chrome", headless, args: LAUNCH_ARGS });
      try {
        const page = await browser.newPage();
        await openPlayer(page);
        const rec = await record(page, 3);
        const canvas = await canvasProbe(page);
        const file = saveRecording(rec, `spike-${mode}.webm`);
        const info = await probe(file);
        const mutedRec = await record(page, 3, { muted: true });
        const mutedFile = saveRecording(mutedRec, `spike-${mode}-muted.webm`);
        const noFlag = await chromium.launch({ channel: "chrome", headless });
        let autoplayNoFlag: Record<string, string>;
        try {
          const p2 = await noFlag.newPage();
          await openPlayer(p2);
          autoplayNoFlag = { unmuted: await tryAutoplay(p2, false), muted: await tryAutoplay(p2, true) };
        } finally {
          await noFlag.close();
        }
        results[mode] = {
          autoplayNoFlag,
          mutedRecording: { tracks: mutedRec.tracks, meanVolumeDb: await meanVolumeDb(mutedFile) },
          chromeVersion: browser.version(),
          args: LAUNCH_ARGS,
          mimeType: rec.mimeType,
          supported: rec.supported,
          tracks: rec.tracks,
          recordedBytes: rec.bytes,
          probeDurationSec: info.durationSec,
          decodedVideoSec: await decodedDurationSec(file, "v"),
          decodedAudioSec: await decodedDurationSec(file, "a"),
          hasVideo: info.video !== undefined,
          hasAudio: info.audio !== undefined,
          meanVolumeDb: await meanVolumeDb(file),
          canvas,
        };
      } finally {
        await browser.close();
      }
    }
    const outDir = join(process.cwd(), "artifacts", "spike");
    mkdirSync(outDir, { recursive: true });
    const text = JSON.stringify(results, null, 2);
    writeFileSync(join(outDir, "t-201-result.json"), text);
    await testInfo.attach("t-201-result.json", { body: text, contentType: "application/json" });
    console.log(text);
    // 記録が目的なので、可否そのものは落とさない (落とすのは「記録できなかった」とき)。
    expect(Object.keys(results)).toEqual(["headed", "headless"]);
  });
});
