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
| `pnpm compare -- <baseline> <target> [--profile golden\|master] [--timestamps 1,2,3] [--scan] [--align] [--out <dir>] [--json]` | 2 つのファイルを比べる。シナリオ不要。成果物は `--out` (既定 `artifacts/compare-<run-id>`) に `metrics.json` `result.json` `diff/` など | T-110 | 実装済み |
| `pnpm run:scenario <id> [--scenarios <dir>] [--baselines <dir>] [--artifacts <dir>] [--json]` | シナリオ (`scenarios/<id>.ts`) を通しで実行。成果物は `artifacts/<id>/<run-id>/`。**golden は書き換えない** | T-301 | 実装済み |
| `pnpm serve:fixtures` | 自前プレーヤー (`tests/web/fixtures/player.html`) と合成素材を `127.0.0.1:8123` で配る。`scenarios/` の `web` サンプルの前に起動する | T-301 | 実装済み |
| `pnpm baseline:update <id> [--scenarios <dir>] [--baselines <dir>]` | golden を取り直す。**golden を書き換えるのはこのコマンドだけ**。`baselines/<id>/` の中の golden だけ更新できる (外のファイル・共有している golden は拒否)。`file` は対象のファイルをコピー、`web` は `run:scenario` と同じ捕捉で取る。校正は消える | T-302 | 実装済み |
| `pnpm test:report [-- --web] [-- --from <dir>]` | vitest (`pnpm test` と同じ) を回し、`reports/<run-id>/` に `vitest.json`・`meta.json`・`test-report.html` を書く。`--web` で Playwright の `@web` も回し (`playwright.json`、約 4 分)、`--from <dir>` は回さずに JSON から描き直す。終了コード 0 (全て成功) / 1 (失敗あり) / 2 (実行・入力のエラー)。HTML は実行環境 (版・load average・CPU 数) と、失敗を先頭に載せる。実ブラウザを回していないときは「未実行」と出る (T-305) |
| `pnpm report:overview [--artifacts <dir>]` | `artifacts/<シナリオ id>/<run-id>/` を全部読み、シナリオごとの最新 run を `artifacts/index.html` にまとめる (合否、前回との比較 = 新規の失敗・継続・回復・初回、壊れた箇所の日本語の要約、直近 10 回の履歴)。`run:scenario` は run のあとに自動で更新する。run が 1 つも無ければ終了コード 2 (T-306) |
| `pnpm calibrate <id> [--runs 5] [--scenarios <dir>] [--baselines <dir>] [--artifacts <dir>]` | N 回 (既定 5) 実行して golden と比べ、最悪値から閾値を決めて `baseline.json` に保存する。golden は変えない。捕捉方式ごとに行う | T-302 | 実装済み |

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
compareFramePairs(baselineDir: string, targetDir: string, times: number[],
                  opts: VideoOptions): Promise<FrameSample[]>               // T-301。PNG のペアを比べる (ADR-0009)
```
- `compareFramePairs` は、`<dir>/frames/t-<時刻>.png` (`sampleFrames` の出力と同じ名前) どうしを、`frameSsim` と差分画像で比べる。ffmpeg で動画から抽出しない (seek-sample の PNG は、ffmpeg 抽出と混ぜない。ADR-0008)。`compareFramesAt` と、SSIM・差分画像・保存の処理を共通にする。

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
alignWaveform(baseline: Float32Array, target: Float32Array, coarseOffsetMs: number,
              opts?: { sampleRate?: number }): { lagMs: number; residualDb: number; overlapSec: number; silent?: boolean }  // 3.5 (T-310)。48 kHz の PCM を渡す (既定 48000)。どちらかが無音なら silent: true、residualDb: 0
```

### `src/analyze/video-checks.ts` (T-105) と `src/analyze/audio-checks.ts` (T-109)
```ts
videoChecks(samples: FrameSample[], scan: FrameScan | undefined, t: Thresholds): Check[]   // video.ssim@<t>、video.scan
audioChecks(baseline: AudioMetrics, target: TargetAudioMetrics, t: Thresholds): Check[]    // audio.lufsDelta / truePeakDelta / duration / silence / offset / corr、target.waveform があれば最後に audio.waveform (T-310)
// AudioMetrics = { integratedLufs, truePeakDbtp, durationSec, silences }。TargetAudioMetrics = AudioMetrics & { offsetMs, corr, silent?, waveform? } (基準との位置合わせの結果。metrics.json の audio と同じ形)
// Check = { id: string; pass: boolean; actual: unknown; limit: unknown; reason?: string }
```
測った値 (数値) を受けてチェックを組み立てる純関数。ffmpeg を呼ばない (境界値のテストを合成の値で書ける)。`compare` (T-110) がこれらと測定をつなぐ。

### `src/analyze/calibrate.ts` (T-302)
```ts
worstValues(results: Result[]): WorstValues          // checks の actual から、指標ごとの最悪値 (下限は最小、上限は絶対値の最大)。測っていない指標は入らない
calibrateThresholds(worst: WorstValues, master: Thresholds): Partial<Thresholds>   // analysis-spec 5.3。master より緩ければ master の値
```
純関数 (ffmpeg もファイルも触らない)。キーは閾値の名前 (`ssimMin` `corrMin` `offsetMsMax` など)。`silenceTolMs` は、無音区間の開始・終了のずれの大きい方。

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
- **`compareFrameDirs(baselineDir, targetDir, options): Promise<CompareResult>`** (T-301、ADR-0009): seek-sample 用の、映像だけの入口。PNG ペア (`compareFramePairs`) と `videoChecks` をつなぎ、`Metrics` / `Result` を返す。音声・マーカーは見ない (`metrics.audio` は付かない)。

### `src/config/schema.ts` (T-110)
```ts
defineScenario(input: ScenarioInput): Scenario        // zod で検証。不正ならエラー
toCompareOptions(s: Scenario, durationSec: number, calibrated?: Partial<Thresholds>): CompareOptions
// profile の既定値に、baseline.json の校正値 (calibrated)、シナリオの thresholds の順に重ね、timestamps / everySec を時刻の配列にし、ignoreRanges を除く
BaselineMetaSchema / BaselineMeta   // baseline.json の形 (data-model 4)
```

### `src/capture/` (T-202, T-203)
```ts
sampleFrames(page: Page, times: number[], outDir: string): Promise<string[]>   // seek-sample。PNG のパスを返す
recordStream(page: Page, durationSec: number, outDir: string): Promise<{ webm: string; wav: string }>
// outDir/recording.webm (-c copy で duration 付き) と outDir/audio.wav を書く。生の録画は残さない。録画は最初のフレームを待ってから始める (E18)
```

### `src/targets/web-player/` (P2 以降、Q1 で中身が決まる)
`selectors.ts` (サイト固有のセレクタ)、`player.ts` (開く・再生・一時停止・シーク)、`ad.ts` (広告の検知)。他の層はセレクタを直接書かない。
- `player.ts` (T-301): `withPlayer(url, fn)`。Chrome を起動して `url` を開き、`<video>` の準備を待って `fn(page, { durationSec })` を呼び、終わったら閉じる。今は最初の `<video>` を使う汎用の形 (Q1 の後に、サイト固有の操作を足す)。

### `src/cli/` (T-110, T-301, T-302)
コマンドの入口。引数を読み、`config` / `analyze` / `capture` / `report` を呼び、成果物を書き、終了コードを返す。ロジックは持たない。
`compare.ts` (T-110)、`run-scenario.ts` (T-301)、`baseline-update.ts` と `calibrate.ts` (T-302)。共通部品は `common.ts` (run-id、成果物の書き出し、出力の整形)。
- `baseline-store.ts` (T-302): `ownerOf(golden, baselines)` (golden が入っている `baselines/<id>/`。外なら undefined)、`readBaselineMeta` / `writeBaselineMeta` (`baselines/<持ち主の id>/baseline.json`)、`currentEnv`、`envWarnings` (環境・方式が違うときの警告)。
- `baseline-update.ts`: `updateBaseline(scenario, { baselines })`。`calibrate.ts`: `calibrateScenario(scenario, dirs, runs)`。実行は 1 つずつ順番に行う。
```ts
// src/cli/run-scenario.ts (T-301)
captureTarget(scenario: Scenario, outDir: string): Promise<{ durationSec: number }>
// web ターゲットを開き、シナリオの捕捉方式で outDir に取る。seek-sample は outDir/frames/t-<時刻>.png、record-stream は outDir/recording.webm と audio.wav。
// baseline:update と run:scenario が同じ関数を使う (baseline は、比べる側と同じ経路で取る。ADR-0008・ADR-0009)
runScenario(scenario: Scenario, dirs: { baselines: string; artifacts: string }): Promise<{ exitCode: 0 | 1; runDir: string; result: Result; metrics: Metrics }>
// file は compare(golden のファイル, target.path)。seek-sample は captureTarget → compareFrameDirs(golden, runDir)。record-stream は captureTarget → compare(golden/recording.webm, recording.webm)
```
- `baseline.golden` は `baselines/<id>/` からの相対パス (絶対パスも可。`file` ターゲットでは基準のファイル)。別のシナリオの golden は `../<別の id>/golden` で共有できる。

### `src/report/html-report.ts` (T-303)
```ts
renderReport(runDir: string): Promise<string>   // metrics.json / result.json / 画像から runDir/report.html を書き、そのパスを返す

// src/report/summary.ts・overview.ts (T-306。動画のリグレッションの一覧)
summarizeChecks(checks: Check[]): string[]       // 失敗したチェックを日本語の文に。映像の秒はまとめる。run の report.html の先頭と一覧で共通
renderOverview(artifactsDir: string): Promise<string>   // 全シナリオの最新 run の HTML。run が無ければ AnalysisError (INPUT)
// src/cli/report-overview.ts: buildOverview(artifactsDir): Promise<string>   // artifactsDir/index.html を書き、そのパスを返す

// src/report/test-report.ts (T-305。テスト結果のレポート。シナリオのレポートとは別)
parseVitestJson(json: unknown, rootDir: string): TestRecord[]   // vitest --reporter=json → テスト 1 件 1 行。形が違えば AnalysisError (INPUT)
parsePlaywrightJson(json: unknown): TestRecord[]               // playwright --reporter=json。fixme は todo
renderTestReport(input: TestReportInput): string               // 純関数。web が null なら「未実行」
// src/cli/test-report.ts: renderFromDir(dir): Promise<string>   // dir の meta.json / vitest.json / playwright.json から test-report.html を書く
```
- サーバも JavaScript も要らない 1 枚の HTML。画像・録画 (`recording.webm`) と音声 (`audio.wav`) へのリンクは `runDir` からの相対パス。失敗したチェックを先頭に並べ、閾値を下回った時刻は基準・対象・差分の画像を並べる。`result.json` の値は HTML エスケープする。
- `runScenario` が、成果物を書いたあとに呼ぶ (`run:scenario` のたびに `report.html` ができる)。
