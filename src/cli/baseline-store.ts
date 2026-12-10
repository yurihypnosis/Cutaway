import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { isAbsolute, join, relative, resolve, sep } from "node:path";
import { AnalysisError, ffmpegVersion } from "../analyze/ffmpeg.ts";
import { BaselineMetaSchema, type BaselineMeta, type BaselineMode } from "../config/schema.ts";

// baselines/<id>/baseline.json の読み書きと、環境の確認 (data-model 4、ADR-0008)。
// baseline.json は golden の「持ち主」のシナリオのフォルダ (baselines/<持ち主の id>/) に置く。
// 別のシナリオが `../<持ち主の id>/golden` で golden を共有するときは、持ち主の校正値を使う。

const META_FILE = "baseline.json";

/** golden のパスが、どのシナリオのフォルダ (`<baselines>/<id>/`) の中にあるか。`baselines/` の外なら undefined。 */
export const ownerOf = (goldenPath: string, baselines: string): { id: string; dir: string } | undefined => {
  const rel = relative(resolve(baselines), resolve(goldenPath));
  if (rel === "" || rel.startsWith("..") || isAbsolute(rel)) return undefined;
  const id = rel.split(sep)[0]!;
  return { id, dir: join(resolve(baselines), id) };
};

export const readBaselineMeta = async (dir: string): Promise<BaselineMeta | undefined> => {
  const file = join(dir, META_FILE);
  if (!existsSync(file)) return undefined;
  const parsed = BaselineMetaSchema.safeParse(JSON.parse(await readFile(file, "utf8")));
  if (!parsed.success) throw new AnalysisError("INPUT", `${file} を読めない (baseline:update で作り直す): ${parsed.error.message}`);
  return parsed.data;
};

export const writeBaselineMeta = async (dir: string, meta: BaselineMeta): Promise<void> => {
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, META_FILE), `${JSON.stringify(meta, null, 2)}\n`);
};

/** 今の環境。`chrome` は、ブラウザを使ったときだけ (`web` ターゲット) */
export const currentEnv = async (chrome?: string): Promise<BaselineMeta["env"]> => ({
  ffmpeg: await ffmpegVersion(),
  node: process.versions.node,
  ...(chrome === undefined ? {} : { chrome }),
});

/**
 * baseline.json と今の実行が違うときの警告 (ADR-0008)。警告だけで、合否は変えない。
 * - 捕捉方式が違う: 校正した閾値は、方式ごとのもの。使わない (呼び出し側が判断する)。
 * - ffmpeg・Chrome のバージョンが違う: 数値がずれうる。
 * どちらも、golden を取り直す `baseline:update` を促す。
 */
export const envWarnings = (meta: BaselineMeta, mode: BaselineMode, env: BaselineMeta["env"]): string[] => {
  const out: string[] = [];
  if (meta.capture.mode !== mode) {
    out.push(`baseline.capture-mismatch: golden は ${meta.capture.mode} で取ったが、今は ${mode} (baseline:update で golden を取り直す。校正した閾値は使わない)`);
  }
  if (meta.env.ffmpeg !== env.ffmpeg) {
    out.push(`baseline.env-mismatch: ffmpeg ${meta.env.ffmpeg} → ${env.ffmpeg} (baseline:update で golden を取り直す)`);
  }
  if (meta.env.chrome !== undefined && env.chrome !== undefined && meta.env.chrome !== env.chrome) {
    out.push(`baseline.env-mismatch: Chrome ${meta.env.chrome} → ${env.chrome} (baseline:update で golden を取り直す)`);
  }
  return out;
};
