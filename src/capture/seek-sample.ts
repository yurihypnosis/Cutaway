import type { Page } from "@playwright/test";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

// A 方式 (architecture 3、ADR-0003): 一時停止して currentTime を動かし、描画された 1 フレームを canvas から PNG にする。
// 実時間再生に頼らないので決定的に取れる。ページ内の最初の <video> を対象にする (サイト固有の探し方は targets/ に置く予定)。

type Sampled = { dataUrl: string; mediaTime: number; width: number; height: number };

// フレームの pts が t とぴったり同じでも、浮動小数の誤差で 1 つ前のフレームに落ちないよう、境界から少し進める。
const SEEK_EPSILON_SEC = 0.001;
const FRAME_TIMEOUT_MS = 5000;
const NO_NEW_FRAME_GRACE_MS = 200;

/** `t-0003.000.png` のような、時刻を並べ替えやすい名前 (data-model 4)。 */
export const frameFileName = (t: number): string => `t-${t.toFixed(3).padStart(8, "0")}.png`;

/** page.evaluate の中で動く。1 つの t について seek → 描画された新フレームを待つ → canvas で PNG にする。 */
const sampleOne = async ([t, epsilon, timeoutMs, graceMs]: [number, number, number, number]): Promise<Sampled> => {
  const v = document.querySelector("video");
  if (!v) throw new Error("video 要素が無い");
  v.pause();

  const withTimeout = <T>(p: Promise<T>, what: string): Promise<T> =>
    Promise.race([
      p,
      new Promise<T>((_, reject) => setTimeout(() => reject(new Error(`${what} が ${timeoutMs}ms で来ない (t=${t})`)), timeoutMs)),
    ]);

  // 提示は seeked とほぼ同時に起きるので、rVFC は seek の前に張る (seeked の後だと取りこぼす。実測 E17)。
  // 同じ位置への seek のように新しいフレームが出ないときは、seeked の後の猶予で打ち切る (すでに描かれているフレームを使う)。
  const presented = new Promise<number>((resolve) => v.requestVideoFrameCallback((_now, meta) => resolve(meta.mediaTime)));
  const seeked = new Promise<void>((resolve) => v.addEventListener("seeked", () => resolve(), { once: true }));
  v.currentTime = t + epsilon;
  await withTimeout(seeked, "seeked");
  const mediaTime = await Promise.race([
    presented,
    new Promise<number>((resolve) => setTimeout(() => resolve(v.currentTime), graceMs)),
  ]);

  const c = document.createElement("canvas");
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  c.getContext("2d")!.drawImage(v, 0, 0);
  return { dataUrl: c.toDataURL("image/png"), mediaTime, width: c.width, height: c.height };
};

/**
 * 時刻 `times` (秒) のフレームを `outDir/frames/t-<時刻>.png` に保存し、そのパスを `times` と同じ順で返す。
 */
export const sampleFrames = async (page: Page, times: number[], outDir: string): Promise<string[]> => {
  const dir = join(outDir, "frames");
  await mkdir(dir, { recursive: true });
  const files: string[] = [];
  for (const t of times) {
    if (!Number.isFinite(t) || t < 0) throw new Error(`t は 0 以上の有限の秒数にする: ${t}`);
    const s = await page.evaluate(sampleOne, [t, SEEK_EPSILON_SEC, FRAME_TIMEOUT_MS, NO_NEW_FRAME_GRACE_MS] as [number, number, number, number]);
    // data URL は ";base64," で分ける (mimeType にカンマが入りうる。T-201)
    const base64 = s.dataUrl.split(";base64,")[1];
    if (!base64) throw new Error(`canvas の PNG を読めない (t=${t})`);
    const file = join(dir, frameFileName(t));
    await writeFile(file, Buffer.from(base64, "base64"));
    files.push(file);
  }
  return files;
};
