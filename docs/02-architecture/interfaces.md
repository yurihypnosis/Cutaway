# インターフェース

コマンド (CLI) とモジュール (TypeScript) の入口。計算は [analysis-spec.md](analysis-spec.md)、型の中身は [data-model.md](data-model.md)。「状態」の列は、実装済みか予定かを示す。

## 1. コマンド
`package.json` の scripts。実行は `pnpm <name>`。

| コマンド | 内容 | チケット | 状態 |
|---|---|---|---|
| `pnpm test` | 単体テスト (vitest)。ネット不要 | T-001 | 実装済み |
| `pnpm typecheck` | 型検査 | T-001 | 実装済み |
| `pnpm test:web` | 実サイトを開くテスト (`@web`)。手動実行 | T-001 | 設定のみ |
| `pnpm fixtures` | 合成素材と変異素材を `fixtures/` に生成 | T-101 | 予定 (script は名前だけ) |
| `pnpm compare -- <baseline> <target> [--profile golden\|master] [--timestamps 1,2,3] [--scan] [--out <dir>] [--json]` | 2 つのファイルを比べる。シナリオ不要。成果物は `--out` (既定 `artifacts/compare-<run-id>`) に `metrics.json` `result.json` `diff/` など | T-110 | 実装済み |
| `pnpm run:scenario <id>` | シナリオを通しで実行 | T-301 | 予定 |
| `pnpm baseline:update <id>` | golden を更新 | T-302 | 予定 |
| `pnpm calibrate <id> --runs 5` | 5 回録って閾値を算出 | T-302 | 予定 |

### 終了コード (FR-15)
| コード | 意味 |
|---|---|
| 0 | 全チェックが合格 |
| 1 | 1 つ以上のチェックが失敗 (回帰を検知) |
| 2 | エラー (`ENV` / `INPUT` / `EXEC`、analysis-spec 6) |

`--json` は `result.json` と同じ形を標準出力に出す。人向けの出力は標準エラーに出し、標準出力を汚さない。

## 2. モジュール
依存の向きは [architecture.md](architecture.md) のとおり (`analyze` は他の層を知らない)。

### `src/analyze/ffmpeg.ts` (T-102)
```ts
run(args: string[], opts?: { timeoutMs?: number }): Promise<{ stdout: string; stderr: string }>
// 終了コードが 0 以外なら AnalysisError (kind: "EXEC"、args・exitCode・stderr を持つ) を投げる。シェルは通さない。
probe(file: string): Promise<MediaInfo>
// { durationSec, video?: { width, height, fps, frames? }, audio?: { sampleRate, channels } }
ffmpegVersion(): Promise<string>
runBinary(args: string[], opts?: { timeoutMs?: number }): Promise<{ stdout: Buffer; stderr: string }>   // run と同じ。stdout を Buffer のまま返す (PCM 用)

class AnalysisError extends Error { kind: "ENV" | "INPUT" | "EXEC"; args?: string[]; exitCode?: number; stderr?: string }
// ENV: ffmpeg / ffprobe が見つからない。INPUT: ファイルがない、ストリームがない。EXEC: 非 0 終了 (analysis-spec 6)
```
- `durationSec` は**コンテナ (format) の長さ**を使う。webm (VP9) では、ストリームごとの `duration` と `nb_frames` が `N/A` になる (手元の録画で確認)。そのため `frames` は省略可能 (`nb_frames` がないとき `undefined`)。fps は `r_frame_rate` から取る (`30/1` → 30)。

### `src/analyze/remux.ts` (T-203)
```ts
remuxCopy(input: string, output: string): Promise<void>   // -c copy で詰め直す。MediaRecorder の webm に duration を持たせる (E16)
extractWav(input: string, output: string): Promise<void>  // -vn -c:a pcm_s16le。サンプルレート・チャンネルは元のまま
```
- `run` (`ffmpeg.ts`) を通す。`capture/record-stream.ts` が呼ぶ。`probe` は変えない。

### `src/analyze/video-compare.ts` (T-103, T-104)
```ts
extractFrame(file: string, t: number, outPng: string): Promise<void>        // analysis-spec 1.2
frameSsim(baselinePng: string, targetPng: string, opts?: { masks?: Mask[] }): Promise<number>  // 2.2
compareFramesAt(baseline: string, target: string, times: number[],
                opts: VideoOptions): Promise<FrameSample[]>                 // サンプル + 差分画像
scanAllFrames(baseline: string, target: string, ssimMin: number): Promise<FrameScan>  // 2.5
```

### `src/analyze/audio-compare.ts` (T-106, T-107)
```ts
measureLoudness(file: string): Promise<{ integratedLufs: number; truePeakDbtp: number }>  // 3.1
detectSilence(file: string): Promise<{ startSec: number; endSec: number }[]>            // 3.3
```

### `src/analyze/align.ts` (T-108, T-111)
```ts
decodePcm(file: string, opts?: { sampleRate?: number }): Promise<Float32Array>  // 既定 8000, mono
estimateOffset(baseline: Float32Array, target: Float32Array,
               opts?: { sampleRate?: number; maxLagMs?: number }): { offsetMs: number; corr: number; silent: boolean }  // 3.4。どちらかが無音なら silent: true、corr: 0
findMarker(file: string, opts?: { yavgMin?: number }): Promise<number | null>   // 4。秒。見つからなければ null
```

### `src/analyze/video-checks.ts` (T-105) と `src/analyze/audio-checks.ts` (T-109)
```ts
videoChecks(samples: FrameSample[], scan: FrameScan | undefined, t: Thresholds): Check[]   // video.ssim@<t>、video.scan
audioChecks(baseline: AudioMetrics, target: TargetAudioMetrics, t: Thresholds): Check[]    // audio.lufsDelta / truePeakDelta / duration / silence / offset / corr
// AudioMetrics = { integratedLufs, truePeakDbtp, durationSec, silences }。TargetAudioMetrics = AudioMetrics & { offsetMs, corr, silent? } (基準との位置合わせの結果。metrics.json の audio と同じ形)
// Check = { id: string; pass: boolean; actual: unknown; limit: unknown; reason?: string }
```
測った値 (数値) を受けてチェックを組み立てる純関数。ffmpeg を呼ばない (境界値のテストを合成の値で書ける)。`compare` (T-110) がこれらと測定をつなぐ。

### `src/analyze/types.ts` と `src/analyze/thresholds.ts` (T-112)
```ts
type Profile = "golden" | "master"
type Thresholds = { ssimMin; lufsDeltaMax; truePeakDeltaMax; durationTolSec; silenceTolMs; offsetMsMax; corrMin; avSkewMsMax }
const DEFAULT_THRESHOLDS: Record<Profile, Thresholds>   // analysis-spec 5.2 の既定値
type CompareOptions = {
  profile: Profile                                                // result.json / metrics.json に記録する。閾値は thresholds で渡す
  thresholds: Thresholds
  video: { times: number[]; masks: Mask[]; frameScan: boolean }   // ignoreRanges は times から除いて渡す
  audio: { enabled: boolean }
  marker: { enabled: boolean }
  outDir?: string                                                 // 指定すると、閾値割れの時刻の frames/ baseline-frames/ diff/ を保存する
}
```
`analyze` が使う型はここで定義する。`config` が `analyze` の型を参照する (逆はない)。

### `src/analyze/compare.ts` (T-110) ← 全てをまとめる入口
```ts
compare(baseline: string, target: string, options: CompareOptions): Promise<CompareResult>
// CompareResult = { metrics: Metrics; result: Result }  (data-model 3.1 / 3.2)
```
- 引数がファイルパスと `CompareOptions` だけなのは、`analyze` が capture・ブラウザ・シナリオを知らないため (NFR-2)。
- 結果から `metrics.json` / `result.json` を書くのは呼び出し側 (CLI / ランナー)。`compare` は値を返すだけ。

### `src/config/schema.ts` (T-110)
```ts
defineScenario(input: ScenarioInput): Scenario        // zod で検証。不正ならエラー
toCompareOptions(s: Scenario, durationSec: number): CompareOptions
// profile の既定値に thresholds を重ね、timestamps / everySec を時刻の配列にし、ignoreRanges を除く
```

### `src/capture/` (T-202, T-203)
```ts
sampleFrames(page: Page, times: number[], outDir: string): Promise<string[]>   // seek-sample。PNG のパスを返す
recordStream(page: Page, durationSec: number, outDir: string): Promise<{ webm: string; wav: string }>
// outDir/recording.webm (-c copy で duration 付き) と outDir/audio.wav を書く。生の録画は残さない。録画は最初のフレームを待ってから始める (E18)
```

### `src/targets/web-player/` (P2 以降、Q1 で中身が決まる)
`selectors.ts` (サイト固有のセレクタ)、`player.ts` (開く・再生・一時停止・シーク)、`ad.ts` (広告の検知)。他の層はセレクタを直接書かない。

### `src/cli/` (T-110, T-301, T-302)
コマンドの入口。引数を読み、`config` / `analyze` / `capture` / `report` を呼び、成果物を書き、終了コードを返す。ロジックは持たない。
`compare.ts` (T-110)、`run-scenario.ts` (T-301)、`baseline-update.ts` と `calibrate.ts` (T-302)。

### `src/report/html-report.ts` (T-303)
```ts
renderReport(runDir: string): Promise<string>   // metrics.json / result.json / 画像から report.html を作る
```
