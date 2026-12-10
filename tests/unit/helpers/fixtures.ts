import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// 合成素材 (docs/02-architecture/test-strategy.md) のパスと、テスト用の一時ディレクトリ。
export const ROOT = resolve(import.meta.dirname, "../../..");
export const FIXTURES_DIR = join(ROOT, "fixtures");
export const MAKE_FIXTURES = join(ROOT, "scripts/make-fixtures.sh");

export const FIXTURE_NAMES = [
  "master",
  "clean",
  "mut_a_frame",
  "mut_b_gain",
  "mut_c_delay",
  "mut_d_lowbr",
] as const;
export type FixtureName = (typeof FIXTURE_NAMES)[number];

export const fixturePath = (name: FixtureName, dir = FIXTURES_DIR) => join(dir, `${name}.mp4`);

export const FIX = {
  master: fixturePath("master"),
  clean: fixturePath("clean"),
  mutA: fixturePath("mut_a_frame"),
  mutB: fixturePath("mut_b_gain"),
  mutC: fixturePath("mut_c_delay"),
  mutD: fixturePath("mut_d_lowbr"),
} as const;

export const makeTmpDir = (prefix = "cutaway-") => mkdtempSync(join(tmpdir(), prefix));
