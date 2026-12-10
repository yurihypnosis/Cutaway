import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // 合成素材を全テストの前に 1 回だけ生成する (必要なときだけ)
    globalSetup: ["tests/unit/helpers/global-setup.ts"],
    // ffmpeg を呼ぶテストがあるので余裕を持たせる。シナリオを通しで動かすテスト (T-301〜T-303) は、単独で 10〜30 秒かかり、
    // ほかのテストと並行すると遅くなる (負荷が 2 倍だと 60 秒を超えて落ちた)
    testTimeout: 120_000,
    hookTimeout: 120_000,
  },
});
