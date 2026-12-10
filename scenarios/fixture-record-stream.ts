import { defineScenario } from "../src/config/schema.ts";

// `web` + record-stream: 自前プレーヤーで master.mp4 を 5 秒録り、golden (同じ経路の録画) と比べる (ADR-0009)。
// 録画どうしの offset は 0 / ±21 ms 揺れる (E20) ので、`calibrate` (T-302) で閾値を決めてから使う。
export default defineScenario({
  id: "fixture-record-stream",
  description: "自前プレーヤーの master.mp4 を record-stream で比べる",
  target: { kind: "web", url: "http://127.0.0.1:8123/player.html?src=master.mp4" },
  capture: { mode: "record-stream", durationSec: 5 },
  baseline: { golden: "golden" },
  video: { timestamps: [1, 2, 3, 4] },
  marker: { enabled: true },
});
