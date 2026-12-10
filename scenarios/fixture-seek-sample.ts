import { defineScenario } from "../src/config/schema.ts";

// `web` + seek-sample: 自前プレーヤーで master.mp4 を再生し、1 秒ごとのフレームを golden と比べる。
// 先に `pnpm serve:fixtures` で自前プレーヤーを配り、golden を `baseline:update` で作っておく (T-302)。
export default defineScenario({
  id: "fixture-seek-sample",
  description: "自前プレーヤーの master.mp4 を seek-sample で比べる",
  target: { kind: "web", url: "http://127.0.0.1:8123/player.html?src=master.mp4" },
  capture: { mode: "seek-sample" },
  baseline: { golden: "golden" },
});
