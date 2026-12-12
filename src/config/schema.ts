import { z } from "zod";
import { DEFAULT_THRESHOLDS } from "../analyze/thresholds.ts";
import type { CompareOptions, Thresholds } from "../analyze/types.ts";

// シナリオの定義と検証 (data-model 1)。型の正はここ。`config` は `analyze` の型を参照してよい (逆は不可)。
// タイポを見逃さないよう、全てのオブジェクトで未知のキーを拒否する。

const nonNegative = z.number().min(0);

const ThresholdsSchema = z
  .strictObject({
    ssimMin: z.number(),
    lufsDeltaMax: z.number(),
    truePeakDeltaMax: z.number(),
    durationTolSec: z.number(),
    silenceTolMs: z.number(),
    offsetMsMax: z.number(),
    corrMin: z.number(),
    avSkewMsMax: z.number(),
    residualDbMax: z.number(),
  })
  .partial();

const TargetSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("file"), path: z.string().min(1) }),
  z.strictObject({ kind: z.literal("web"), url: z.string().min(1), player: z.string().optional() }),
]);

const CaptureSchema = z.strictObject({
  mode: z.enum(["seek-sample", "record-stream"]).default("seek-sample"),
  durationSec: z.number().positive().optional(),
});

const IgnoreRangeSchema = z
  .tuple([nonNegative, nonNegative])
  .refine(([from, to]) => from < to, { message: "ignoreRanges は from < to にする" });

const MaskSchema = z.strictObject({
  x: z.number().int().min(0),
  y: z.number().int().min(0),
  w: z.number().int().positive(),
  h: z.number().int().positive(),
});

const VideoSchema = z.strictObject({
  timestamps: z
    .union([z.array(nonNegative), z.strictObject({ everySec: z.number().positive() })])
    .default({ everySec: 1 }),
  ignoreRanges: z.array(IgnoreRangeSchema).default([]),
  masks: z.array(MaskSchema).default([]),
  frameScan: z.boolean().default(false),
});

const ScenarioSchema = z
  .strictObject({
    id: z.string().regex(/^[a-z0-9-]+$/, "id は小文字・数字・ハイフンだけにする"),
    description: z.string().optional(),
    target: TargetSchema,
    capture: CaptureSchema.optional(),
    baseline: z.strictObject({ golden: z.string().min(1), master: z.string().optional() }),
    profile: z.enum(["golden", "master"]).default("golden"),
    video: VideoSchema.default(VideoSchema.parse({})),
    audio: z
      .strictObject({ enabled: z.boolean().default(true), align: z.boolean().default(false) })
      .default({ enabled: true, align: false }),
    marker: z.strictObject({ enabled: z.boolean().default(false) }).default({ enabled: false }),
    thresholds: ThresholdsSchema.default({}),
  })
  .refine((s) => !(s.target.kind === "file" && s.capture !== undefined), {
    message: "target.kind が file のとき capture は指定できない",
    path: ["capture"],
  });

export type ScenarioInput = z.input<typeof ScenarioSchema>;
export type Scenario = z.output<typeof ScenarioSchema>;

/** シナリオを検証し、既定値を入れて返す。不正なら ZodError を投げる。 */
export const defineScenario = (input: ScenarioInput): Scenario => ScenarioSchema.parse(input);

// 0.1 刻みなどで 0.30000000000000004 にならないよう、6 桁に丸める
const round6 = (v: number): number => Math.round(v * 1e6) / 1e6;

// --- baseline.json (data-model 4。ADR-0008) ---

/** golden を取った方式。`file` は、ファイルそのものを基準にするとき (P1 のオフライン比較) */
export const BASELINE_MODES = ["file", "seek-sample", "record-stream"] as const;
export type BaselineMode = (typeof BASELINE_MODES)[number];

export const BaselineMetaSchema = z.strictObject({
  schemaVersion: z.literal(1),
  scenarioId: z.string(),
  kind: z.literal("golden"),
  createdAt: z.string(),
  capture: z.strictObject({ mode: z.enum(BASELINE_MODES) }),
  /** golden を取った環境。今の環境と違うときは警告して baseline:update を促す */
  env: z.strictObject({ ffmpeg: z.string(), node: z.string(), chrome: z.string().optional() }),
  /** `calibrate` が保存する。baseline:update で golden を取り直すと消える */
  calibration: z
    .strictObject({
      runs: z.number().int().positive(),
      calibratedAt: z.string(),
      worst: ThresholdsSchema,
      thresholds: ThresholdsSchema,
    })
    .optional(),
});
export type BaselineMeta = z.output<typeof BaselineMetaSchema>;

/**
 * シナリオから比較の設定を作る。
 * - 閾値: profile の既定値に、baseline.json の校正値 (`calibrated`)、シナリオの thresholds の順に重ねる。
 * - 時刻: everySec は 0 から durationSec 未満まで展開する。明示した timestamps は昇順・重複なし。
 * - ignoreRanges の区間 (両端を含む) に入る時刻は除く。
 */
export const toCompareOptions = (
  s: Scenario,
  durationSec: number,
  calibrated: Partial<Thresholds> = {},
): CompareOptions => {
  const overrides = Object.fromEntries(Object.entries(s.thresholds).filter(([, v]) => v !== undefined));
  const ts = s.video.timestamps;

  let times: number[];
  if (Array.isArray(ts)) {
    times = [...new Set(ts)].sort((a, b) => a - b);
  } else {
    times = [];
    for (let i = 0; round6(i * ts.everySec) < durationSec; i++) times.push(round6(i * ts.everySec));
  }
  times = times.filter((t) => !s.video.ignoreRanges.some(([from, to]) => t >= from && t <= to));

  return {
    profile: s.profile,
    thresholds: { ...DEFAULT_THRESHOLDS[s.profile], ...calibrated, ...overrides },
    video: { times, masks: s.video.masks, frameScan: s.video.frameScan },
    audio: { enabled: s.audio.enabled, align: s.audio.align },
    marker: { enabled: s.marker.enabled },
  };
};
