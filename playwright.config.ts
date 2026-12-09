import { defineConfig } from "@playwright/test";

// 実サイトを開く系のテストは @web タグ付きで、既定の CI では回さない (pnpm test:web で手動実行)。
export default defineConfig({
  testDir: "tests/web",
  timeout: 120_000,
  workers: 1, // 並列だと負荷で再生がずれ、録画が不安定になるため直列
  retries: 0,
  reporter: [["list"]],
  use: {
    // 同梱 Chromium は H.264 非対応なので、インストール済みの Chrome を使う
    channel: "chrome",
    headless: false,
    launchOptions: {
      args: ["--autoplay-policy=no-user-gesture-required"],
    },
  },
});
