import { defineScenario } from "../src/config/schema.ts";

// `file` ターゲット: t=3 の 1 フレームを赤で塗りつぶした素材 (mut_a)。`video.ssim@3.000` が落ちる (終了コード 1)。
export default defineScenario({
  id: "fixture-file-mut-a",
  description: "mut_a (t=3 の 1 フレームの破壊) を検知する",
  target: { kind: "file", path: "fixtures/mut_a_frame.mp4" },
  baseline: { golden: "../../fixtures/master.mp4" },
});
