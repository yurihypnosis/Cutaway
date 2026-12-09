import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";

// 解析 (docs/02-architecture/analysis-spec.md) と素材生成 (test-strategy.md) が使う
// ffmpeg のフィルタが手元にあるかを確認する環境ガード。
const ANALYSIS_FILTERS = [
  "ssim", "ebur128", "silencedetect", "signalstats", "metadata",
  "scale", "format", "drawbox", "blend", "eq",
];
const FIXTURE_FILTERS = [
  "testsrc2", "anoisesrc", "sine", "amix", "adelay", "apad", "atrim", "volume", "aformat",
];

describe("environment", () => {
  const filters = execFileSync("ffmpeg", ["-hide_banner", "-filters"], { encoding: "utf8" });

  it.each([...ANALYSIS_FILTERS, ...FIXTURE_FILTERS])("ffmpeg has the %s filter", (name) => {
    expect(filters).toMatch(new RegExp(`\\s${name}\\s`));
  });

  it("ffmpeg has the libx264 and aac encoders", () => {
    const encoders = execFileSync("ffmpeg", ["-hide_banner", "-encoders"], { encoding: "utf8" });
    expect(encoders).toMatch(/\slibx264\s/);
    expect(encoders).toMatch(/\saac\s/);
  });
});
