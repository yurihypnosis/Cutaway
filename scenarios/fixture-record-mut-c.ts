import { defineScenario } from "../src/config/schema.ts";

// `web` + record-stream: 元の動画を mut_c (音声 +80 ms) に差し替える。`audio.offset` が落ちる (終了コード 1)。
// golden は fixture-record-stream のものを共有する。
export default defineScenario({
  id: "fixture-record-mut-c",
  description: "自前プレーヤーで mut_c (音声の 80ms 遅延) を検知する",
  target: { kind: "web", url: "http://127.0.0.1:8123/player.html?src=mut_c_delay.mp4" },
  capture: { mode: "record-stream", durationSec: 5 },
  baseline: { golden: "../fixture-record-stream/golden" },
  video: { timestamps: [1, 2, 3, 4] },
  marker: { enabled: true },
});
