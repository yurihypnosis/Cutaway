import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/unit/**/*.test.ts"],
    // 合成素材を全テストの前に 1 回だけ生成する (必要なときだけ)
    globalSetup: ["tests/unit/helpers/global-setup.ts"],
    // ffmpeg を呼ぶテストがあるので余裕を持たせる
    testTimeout: 60_000,
    hookTimeout: 120_000,
  },
});
