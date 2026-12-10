import { defineScenario } from "../src/config/schema.ts";

// `web` + seek-sample: 元の動画を mut_a に差し替える。t=3 の SSIM が落ちる (終了コード 1)。
// golden は fixture-seek-sample のものを共有する。
export default defineScenario({
  id: "fixture-seek-mut-a",
  description: "自前プレーヤーで mut_a (t=3 の破壊) を検知する",
  target: { kind: "web", url: "http://127.0.0.1:8123/player.html?src=mut_a_frame.mp4" },
  capture: { mode: "seek-sample" },
  baseline: { golden: "../fixture-seek-sample/golden" },
});
