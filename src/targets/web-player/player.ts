import type { Page } from "@playwright/test";

// 対象サイト固有の操作 (開く・準備を待つ)。サイト固有のセレクタはここに閉じる (Q1 は未確定なので、今は最初の <video> を使う汎用の形)。
// 同梱の Chromium は H.264 非対応なので、インストール済みの Chrome を使う (playwright.config.ts と同じ)。

const READY_TIMEOUT_MS = 30_000;

/**
 * Chrome を起動して `url` を開き、`<video>` の準備 (最初のフレームを描ける状態) を待ってから `fn` を呼ぶ。終わったら閉じる。
 * `durationSec` は動画の長さ (秒)、`browserVersion` は Chrome のバージョン (baseline.json の環境の記録に使う)。
 * Playwright は、ブラウザを使うときだけ読み込む (`file` ターゲットの実行・単体テストでは読み込まない)。
 */
export const withPlayer = async <T>(
  url: string,
  fn: (page: Page, info: { durationSec: number; browserVersion: string }) => Promise<T>,
): Promise<T> => {
  const { chromium } = await import("@playwright/test");
  const browser = await chromium.launch({
    channel: "chrome",
    headless: false,
    args: ["--autoplay-policy=no-user-gesture-required"],
  });
  try {
    const page = await browser.newPage();
    await page.goto(url);
    await page.waitForFunction(
      () => {
        const v = document.querySelector("video");
        return v !== null && v.readyState >= 2;
      },
      undefined,
      { timeout: READY_TIMEOUT_MS },
    );
    const durationSec = await page.evaluate(() => document.querySelector("video")!.duration);
    return await fn(page, { durationSec, browserVersion: browser.version() });
  } finally {
    await browser.close();
  }
};
