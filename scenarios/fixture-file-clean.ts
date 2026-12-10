import { defineScenario } from "../src/config/schema.ts";

// `file` ターゲット (ネット不要): 再エンコードした正常 (clean) を master と比べる。合格 (終了コード 0)。
// `baseline.golden` は baselines/<id>/ からの相対パス。ここでは fixtures/master.mp4 (`pnpm fixtures` で作る)。
export default defineScenario({
  id: "fixture-file-clean",
  description: "clean (再エンコードした正常) は合格する",
  target: { kind: "file", path: "fixtures/clean.mp4" },
  baseline: { golden: "../../fixtures/master.mp4" },
});
