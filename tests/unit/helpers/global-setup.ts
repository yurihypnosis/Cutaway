import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { FIXTURE_NAMES, FIXTURES_DIR, MAKE_FIXTURES, fixturePath } from "./fixtures.ts";

// vitest の globalSetup。全テストの前に 1 回だけ、合成素材を (必要なときだけ) 生成する。
// 作り直す条件: 素材が欠けている、または scripts/make-fixtures.sh が素材より新しい。
export default function setup() {
  const files = FIXTURE_NAMES.map((n) => fixturePath(n));
  const script = statSync(MAKE_FIXTURES).mtimeMs;
  const stale =
    files.some((f) => !existsSync(f)) || files.some((f) => statSync(f).mtimeMs < script);
  if (!stale) return;
  console.log("[fixtures] generating synthetic media …");
  execFileSync("bash", [MAKE_FIXTURES, FIXTURES_DIR], { stdio: "inherit" });
}
