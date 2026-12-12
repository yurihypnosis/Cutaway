// 解析層の共通の型。他の層 (config / capture / targets / report / cli) を import しない (NFR-2)。
// 形は docs/02-architecture/interfaces.md と data-model.md 3 節 (metrics.json / result.json) のとおり。

export type Profile = "golden" | "master";

/** 比較から外す矩形 (基準の解像度の px) */
export type Mask = { x: number; y: number; w: number; h: number };

/** 既定値は analysis-spec 5.2。`ssimMin` `corrMin` は下限、他は上限 */
export type Thresholds = {
  ssimMin: number;
  lufsDeltaMax: number;
  truePeakDeltaMax: number;
  durationTolSec: number;
  silenceTolMs: number;
  offsetMsMax: number;
  corrMin: number;
  avSkewMsMax: number;
  /** 整列後の波形の残差 (dB) の上限。負の値で、小さいほど厳しい (analysis-spec 3.5・5.2) */
  residualDbMax: number;
};

export type CompareOptions = {
  /** result.json / metrics.json に記録するプロファイル。閾値は thresholds で渡す */
  profile: Profile;
  thresholds: Thresholds;
  /** ignoreRanges は times から除いて渡す */
  video: { times: number[]; masks: Mask[]; frameScan: boolean };
  /** align: 開始位置を揃えた波形の残差 (`audio.waveform`) も測る (analysis-spec 3.5、既定 false) */
  audio: { enabled: boolean; align?: boolean };
  marker: { enabled: boolean };
  /** 指定すると、閾値割れの時刻の frames/ baseline-frames/ diff/ をここに保存する */
  outDir?: string;
};

/** 1 つのチェックの結果。result.json の checks の要素 */
export type Check = {
  id: string;
  pass: boolean;
  actual: unknown;
  limit: unknown;
  reason?: string;
};

export type FrameSample = {
  t: number;
  /** 動画から抽出したときだけ。PNG のペア (seek-sample) では付かない */
  frameIndex?: number;
  ssim: number;
  /** 差分画像の PNG のパス (出力先を指定したときだけ) */
  diffPng?: string;
};

/** SSIM が ssimMin を下回った連続区間 (analysis-spec 2.5)。秒はフレームの開始時刻 */
export type SsimInterval = { fromSec: number; toSec: number; minSsim: number };

export type FrameScan = {
  minSsim: number;
  minAtSec: number;
  belowThreshold: SsimInterval[];
};

export type VideoOptions = {
  /** 閾値を下回った時刻の画像を保存する基準。既定は golden の 0.99 */
  ssimMin?: number;
  masks?: Mask[];
  /** 指定すると、閾値割れの時刻の frames/ baseline-frames/ diff/ を保存する */
  outDir?: string;
};

export type SilenceInterval = { startSec: number; endSec: number };

/** 1 本のファイルから測った音声の値 */
export type AudioMetrics = {
  integratedLufs: number;
  truePeakDbtp: number;
  durationSec: number;
  silences: SilenceInterval[];
};

/** 整列後の波形の残差 (analysis-spec 3.5)。`silent` は、どちらかが無音だったとき true (`residualDb` は 0) */
export type WaveformMetrics = { lagMs: number; residualDb: number; overlapSec: number; silent?: boolean };

/** 対象の音声。基準との位置合わせの結果 (offsetMs / corr) を持つ。silent は、どちらかが無音だったとき true。waveform は `audio.align` のときだけ */
export type TargetAudioMetrics = AudioMetrics & { offsetMs: number; corr: number; silent?: boolean; waveform?: WaveformMetrics };

export type Metrics = {
  schemaVersion: 1;
  scenarioId?: string;
  runId?: string;
  tool: { ffmpeg: string; node: string };
  baseline: { kind?: Profile; file: string };
  target: { file: string };
  video: {
    width: number;
    height: number;
    /** fps と durationSec は、動画ファイルを比べたときだけ。PNG のペア (seek-sample) では付かない */
    fps?: number;
    durationSec?: number;
    samples: FrameSample[];
    frameScan?: FrameScan;
    markerTimeSec?: number | null;
  };
  audio?: TargetAudioMetrics;
  warnings: string[];
};

export type Result = {
  schemaVersion: 1;
  pass: boolean;
  profile: Profile;
  checks: Check[];
  warnings: string[];
};

export type CompareResult = { metrics: Metrics; result: Result };
