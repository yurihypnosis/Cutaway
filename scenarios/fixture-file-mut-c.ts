import { defineScenario } from "../src/config/schema.ts";

// `file` ターゲット: 音声を 80ms 遅らせた素材 (mut_c)。`audio.silence` と `audio.offset` が落ちる (終了コード 1)。
export default defineScenario({
  id: "fixture-file-mut-c",
  description: "mut_c (音声の 80ms 遅延) を検知する",
  target: { kind: "file", path: "fixtures/mut_c_delay.mp4" },
  baseline: { golden: "../../fixtures/master.mp4" },
});
