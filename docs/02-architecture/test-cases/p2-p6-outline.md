# テストケース: P2〜P6: 骨子 (T-201 の結果を見てから詳細化する)

P2 以降は、ケースの名前と検証観点だけを定義する。実ブラウザ系 (`@web`) は T-201 のスパイクで可否が分かってから、Given / When / Then を書き足す。判断だけのチケット (T-204、T-205、T-502) と、記録・ドキュメント更新の条件は、チケットの受け入れ条件に `[非テスト]` と書いてあり、ケースはない。

## T-201 capture-spike

- チケット: [T-201](../../04-roadmap/tickets/T-201-capture-spike.md) / 要件: FR-12

### `tests/web/capture-spike.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-201-01 | 正常 | 録画に映像と音声の両方がある @web: `captureStream` + `MediaRecorder` で録った webm を ffprobe で見る | AC |
| TC-201-02 | 正常 | 録画の長さが 3±0.5 秒 @web: 3 秒録った webm の長さ | AC |
| TC-201-03 | 正常 | canvas が汚染されず toDataURL が成功する @web: `video` を canvas に描いて `toDataURL` | AC |
| TC-201-04 | 正常 | headed と headless の結果が記録される @web: 両方で試し、Chrome のバージョン・フラグ・可否をテスト出力に残す | AC |

## T-202 seek-sample

- チケット: [T-202](../../04-roadmap/tickets/T-202-seek-sample.md) / 要件: FR-11

### `tests/web/seek-sample.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-202-01 | 決定性 | 同じ t を 2 回取ると同一フレーム @web: `frameSsim` ≥ 0.9999 | AC |
| TC-202-02 | 正常 | t=0.5 が閃光フレーム @web: `player.html` で t=0.5 を取り YAVG ≥ 200 | AC |
| TC-202-03 | 正常 | PNG が動画の解像度 640x360 @web: 出力 PNG の寸法 | AC |
| TC-202-04 | 性能 | 9 サンプルが実時間 9 秒より速い @web: t=1〜9 の取得時間を記録し 9 秒未満 | AC |

Given / When / Then (共通の前提: `fixtures/master.mp4` を `player.html` で開き、一時停止した状態。`sampleFrames(page, times, outDir)` は `outDir/frames/t-<0 埋め 4 桁>.<小数 3 桁>.png` に書き、そのパスを返す)。
- TC-202-01: Given 同じページ。When t=3 を 2 回、別の `outDir` に取る。Then 2 枚の `frameSsim` ≥ 0.9999。
- TC-202-02: Given 同じページ。When t=0.5 を取る。Then その PNG の YAVG ≥ 200 (master の idx=15 の閃光フレーム)。
- TC-202-03: Given 同じページ。When 任意の t を取る。Then PNG の幅 640、高さ 360。
- TC-202-04: Given 同じページ。When t=1〜9 を 1 回の `sampleFrames` で取る。Then 9 枚できて、所要時間が 9 秒未満。所要時間は実測ログに記録する。

## T-203 record-stream

- チケット: [T-203](../../04-roadmap/tickets/T-203-record-stream.md) / 要件: FR-12

### `tests/web/record-stream.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-203-01 | 正常 | 5 秒録ると webm と wav ができ長さが 5±0.5 秒 @web: `recordStream(page, 5, outDir)` | AC |
| TC-203-02 | 正常 | recording.webm を probe で読め映像と音声がある @web: `probe(recording.webm)` | AC |
| TC-203-03 | 正常 | compare(master, recording.webm) が master プロファイルで動く @web: エラーなく終わる。数値は実測ログに追記する | AC |

Given / When / Then (共通の前提: `fixtures/master.mp4` を `player.html` で開いたページ。`recordStream(page, durationSec, outDir)` は `outDir/recording.webm` と `outDir/audio.wav` を書き、そのパスを `{ webm, wav }` で返す。`recording.webm` は `ffmpeg -c copy` で詰め直して duration を持たせてあり、生の録画は残さない)。
- TC-203-01: Given 同じページ。When `recordStream(page, 5, outDir)` を呼ぶ。Then `webm` と `wav` のファイルがあり、`recording.webm` の長さが 5 ± 0.5 秒。
- TC-203-02: Given 5 秒録った `recording.webm`。When `probe` で読む。Then エラーにならず、映像と音声の両方があり、`durationSec` が 0 より大きい。
- TC-203-03: Given 5 秒録った `recording.webm`。When `compare(master.mp4, recording.webm, options)` を `master` プロファイルの既定閾値、`video.times` を録画の範囲内 (1〜4 秒) で呼ぶ。Then エラーなく終わり、`Metrics` と `Result` が返る。合否ではなく、t 秒ごとの SSIM・`audio.offsetMs`・`corr` などの数値を実測ログに記録する。

## T-204 fallback-decision

- チケット: [T-204](../../04-roadmap/tickets/T-204-fallback-decision.md) / 要件: FR-12

ケースなし (判断チケット)。

## T-205 baseline-store

- チケット: [T-205](../../04-roadmap/tickets/T-205-baseline-store.md) / 要件: FR-14

ケースなし (判断チケット)。

## T-301 scenario-runner

- チケット: [T-301](../../04-roadmap/tickets/T-301-scenario-runner.md) / 要件: FR-13

### `tests/unit/runner.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-301-01 | 正常 | run:scenario が通しで動く: `file` ターゲットのシナリオを実行 | AC |
| TC-301-02 | 正常 | 成果物が artifacts/<id>/<run-id>/ に揃う: `metrics.json` `result.json` `frames/` `diff/` の有無と形 (data-model 2) | AC |
| TC-301-03 | 正常 | 終了コードが 0 / 1 / 2: 合格・不合格・エラーの 3 パターン | AC |
| TC-301-04 | 回帰 | compareFramePairs が PNG ペアで比べ、閾値割れの差分画像を保存する: master と mut_a の PNG (ADR-0009) | AC |
| TC-301-05 | 回帰 | compareFrameDirs が映像だけの結果を返す: 音声のチェックは付かない (ADR-0009) | AC |
| TC-301-06 | 異常 | PNG が欠けていると INPUT エラー: ペアの片方がない | AC |

### `tests/web/scenario.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-301-07 | 正常 | web ターゲットのシナリオが通しで動く @web: seek-sample と record-stream、clean は 0・劣化は 1 | AC |

Given / When / Then (共通の前提: `file` のシナリオは、テストが一時ディレクトリに `scenarios/<id>.ts` (`export default { … }` の素のオブジェクト。ランナーが `defineScenario` で検証する) を書き、`--scenarios` `--baselines` `--artifacts` で一時ディレクトリを渡す。CLI は Node で `src/cli/run-scenario.ts` を起動する。`baseline.golden` は `baselines/<id>/` からの相対パス (絶対パスも可)、`target.path` は絶対パスで書く)。
- TC-301-01: Given `target` = `fixtures/clean.mp4`、`baseline.golden` = `fixtures/master.mp4`、`profile` = `golden` のシナリオ。When `run-scenario <id>` を起動。Then 終了コード 0。標準エラーに `PASS` が出る。`result.json` の `pass` が `true`。
- TC-301-02: Given `target` = `fixtures/mut_a_frame.mp4` のシナリオ (他は TC-301-01 と同じ)。When 起動。Then `artifacts/<id>/<run-id>/` が 1 つできる (`<run-id>` は `20261209T031500Z` の形)。その中に `metrics.json` (`schemaVersion` 1、`scenarioId` = `<id>`、`runId` = フォルダ名)、`result.json` (`video.ssim@3.000` が不合格)、`frames/t-0003.000.png`、`baseline-frames/t-0003.000.png`、`diff/t-0003.000.png` がある。
- TC-301-03: Given 3 つのシナリオ。When それぞれ起動。Then 合格 (clean) は 0、不合格 (mut_a) は 1、エラーは 2。エラーは、存在しない ID、`id` が不正なシナリオ (zod の検証エラー)、`baseline.golden` のファイルがない、の 3 つで、いずれも 2 で標準エラーに理由が出る。ランナーは `baselines/` を書き換えない (実行の前後で、ディレクトリのファイル一覧と更新時刻が同じ)。
- TC-301-04: Given `master.mp4` と `mut_a_frame.mp4` の t=1〜4 の PNG を、テストが ffmpeg で `frames/t-<時刻>.png` の名前で 2 つのディレクトリに作ったもの。When `compareFramePairs(基準, 対象, [1, 2, 3, 4], { ssimMin: 0.99, outDir })`。Then 4 サンプルを返し、t=3 の `ssim` < 0.7、ほかは ≥ 0.99。`outDir` に t=3 だけ `frames/` `baseline-frames/` `diff/` ができ、そのサンプルの `diffPng` がある。基準どうし (同じディレクトリ) を比べると 4 点とも ≥ 0.9999 で、`outDir` に何も書かない。
- TC-301-05: Given TC-301-04 と同じ 2 つのディレクトリ。When `compareFrameDirs(基準, 対象, オプション)` を `golden` の既定閾値、`video.times` = 1〜4 で呼ぶ。Then `result.pass` が `false`、`video.ssim@3.000` だけが不合格、`checks` に `audio.` で始まる ID がなく、`metrics.audio` がない。`metrics.video.samples` が 4 件。基準どうしなら `pass` が `true`。
- TC-301-06: Given 基準のディレクトリに t=3 の PNG がない。When `compareFramePairs` を t=3 で呼ぶ。Then `AnalysisError` (kind は `INPUT`) を投げる。
- TC-301-07: Given `player.html` を配る静的サーバと、`web` のシナリオ 2 つ (seek-sample と record-stream)。golden はテストが同じ捕捉関数 (`sampleFrames` / `recordStream`) で `master.mp4` から `baselines/<id>/golden/` に作る。When ランナーの実行関数をシナリオごとに呼ぶ (`?src=` で、`master.mp4` (golden と同じ素材) と、劣化 (seek-sample は `mut_a_frame`、record-stream は `mut_c_delay`) を再生する)。Then `master.mp4` は 0、劣化は 1。record-stream は、校正前の `golden` 既定閾値だと offset が不安定なので、シナリオの `thresholds` で緩める (E20)。成果物に `recording.webm` (record-stream) か `frames/` (seek-sample) が出る。

## T-302 baseline-calibration

- チケット: [T-302](../../04-roadmap/tickets/T-302-baseline-calibration.md) / 要件: FR-14, NFR-7

### `tests/unit/calibrate.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-302-01 | 正常 | baseline:update だけが golden を書き換える: `run:scenario` 後に golden が変わらず、`baseline:update` 後に変わる | AC |
| TC-302-02 | 正常 | 校正の規則どおりに閾値を保存する: 純関数: 下限 = 最悪値 − 0.005、上限 = max(最悪値 × 2, 下限値)。`baseline.json` に保存 | AC |
| TC-302-03 | 境界 | 校正値が master より緩ければ master に丸める: analysis-spec 5.3 の丸め | AC |
| TC-302-04 | 正常 | 校正後に同条件 5 回が全て合格する: NFR-7 | AC |
| TC-302-05 | 正常 | baseline.json の環境が今と違うと警告して baseline:update を促す: ADR-0008 | AC |

Given / When / Then (共通の前提: T-301 と同じ。`file` のシナリオを一時ディレクトリに作る。`golden` は `baselines/<id>/` の中 (`golden/video.mp4`) に置く。コマンドは `src/cli/*.ts` を Node で起動する)。
- TC-302-01: Given `target` = `master.mp4` のシナリオ。When `baseline:update <id>` を起動。Then `baselines/<id>/golden/video.mp4` ができ (中身は `master.mp4` と同じ)、`baseline.json` に種類 (`golden`)・作成日時・捕捉方式 (`file`)・環境 (ffmpeg のバージョン) が入る。続けて `target` を `mut_a_frame.mp4` に変えて `run:scenario <id>` を起動 (終了コード 1) しても、golden の中身と更新時刻は変わらない。もう一度 `baseline:update <id>` を起動すると、golden の中身が `mut_a_frame.mp4` に変わり、`baseline.json` の校正 (`calibration`) は消える (golden が変わるので古い校正は使えない)。`golden` が `baselines/<id>/` の外 (絶対パス) のシナリオと、別のシナリオの golden を共有するシナリオ (`../<別の id>/golden/…`) は、終了コード 2 で、golden のファイルは変わらない。
- TC-302-02: Given 5 回分の測定値 (最悪値) を、合成の値で作る。When `calibrateThresholds(worst, DEFAULT_THRESHOLDS.master)` を呼ぶ。Then 下限は `最悪値 − 0.005` を小数 3 桁に切り下げ (`ssim` 最悪 0.9973 → 0.992、`corr` 最悪 0.9907 → 0.985)、上限は `max(最悪値 × 2, 下限値)` (offset 最悪 21.375 → 42.75、LUFS の差 最悪 0.1 → 下限値の 0.3、silence 最悪 7 → 下限値の 30)。測っていない指標 (音声のない seek-sample など) は結果に入らない。`worstValues(results)` は、5 つの `Result` の `checks` から、最悪値 (下限は最小、上限は絶対値の最大) を取り出す。`calibrate <id> --runs 5` を `file` のシナリオで実行すると、規則どおりの値が `baselines/<id>/baseline.json` の `calibration.thresholds` に保存され、`calibration.runs` が 5。golden は変わらない。
- TC-302-03: Given 最悪値が `master` の既定より悪い合成の値 (`ssim` 最悪 0.90、offset 最悪 40、`corr` 最悪 0.80)。When `calibrateThresholds` を呼ぶ。Then `ssimMin` = 0.95、`offsetMsMax` = 50、`corrMin` = 0.95 (`master` の値)。`master` と同じ値になる境界 (`ssim` 最悪がちょうど 0.955 → 0.95) も `master` の値。
- TC-302-04: Given TC-302-02 の `calibrate` を済ませたシナリオ (`target` = `clean.mp4`)。When `run:scenario` 相当 (`runScenario`) を 5 回呼ぶ。Then 5 回とも終了コード 0。各 `result.json` のチェックの `limit` が `baseline.json` の校正値になっている (`video.ssim@1.000` の `limit.min` が `calibration.thresholds.ssimMin`)。シナリオの `thresholds` で `ssimMin` を上書きすると、そちらが使われる。
- TC-302-05: Given `baseline:update` を済ませたシナリオで、`baseline.json` の `env.ffmpeg` を `0.0.0` に書き換えたもの。When `run:scenario` を起動。Then 終了コードは通常どおり (合格なら 0)。`result.json` の `warnings` と標準エラーに、環境が違うこと (`baseline:update` を促す文) が出る。捕捉方式が違う (`baseline.json` の `capture.mode` と、シナリオの方式が違う) ときも同じ警告が出て、校正した閾値は使わない。

## T-303 report

- チケット: [T-303](../../04-roadmap/tickets/T-303-report.md) / 要件: FR-15, NFR-7

### `tests/unit/report.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-303-01 | 正常 | report.html に合否・チェック一覧・差分画像・録画リンクがある: `renderReport(runDir)` の内容 | AC |
| TC-303-02 | 正常 | 失敗したチェックが先頭に並ぶ: チェックの並び順 | AC |
| TC-303-03 | 回帰 | 同条件 5 回で偽陽性ゼロ、差し替えた動画で失敗する: P3 完了条件。clean を 5 回、mut_a / mut_c を各 1 回 | AC |
| TC-303-04 | 回帰 | 実ブラウザで、校正後に同条件 5 回が偽陽性ゼロ、差し替えた動画で失敗する @web: P3 完了条件 (seek-sample と record-stream) | AC |

Given / When / Then (`file` ターゲットのシナリオは T-301・T-302 と同じ作り。`renderReport(runDir)` は `runDir/report.html` を書き、そのパスを返す。ランナーは、成果物を書いたあとに `renderReport` を呼ぶ)。
- TC-303-01: Given mut_a (対象) と master (golden) の `file` シナリオを `runScenario` で実行した成果物 (`runDir`)。`runDir` には、テストが `recording.webm` と `audio.wav` の空ファイルを置き、`result.json` の 1 つのチェックの `reason` を `<script>alert(1)</script>` に書き換えておく。When `renderReport(runDir)` を呼ぶ。Then `report.html` ができ、`FAIL` の表示、シナリオ ID と run-id、失敗したチェック (`video.ssim@3.000`) の実測値と閾値と理由、差分画像 (`diff/t-0003.000.png`)・対象 (`frames/…`)・基準 (`baseline-frames/…`) の相対パスの `<img>`、`recording.webm` と `audio.wav` へのリンクがある。`<script>` は文字のまま (エスケープ済み) で、タグとしては出ない。ランナー (`runScenario`) を実行しただけでも、`report.html` ができている。合格の実行 (clean) の `report.html` には `PASS` があり、`<img>` がない。
- TC-303-02: Given チェックが「合格 A、失敗 B、合格 C、失敗 D」の順に並ぶ `result.json` を持つ `runDir`。When `renderReport(runDir)` を呼ぶ。Then 一覧の並びが B、D、A、C (失敗が先頭、各グループの中は元の順)。
- TC-303-03: Given clean・mut_a・mut_c と、master を golden にした `file` シナリオ。When clean を 5 回、mut_a と mut_c を各 1 回 `runScenario` で実行する (校正なしの既定閾値)。Then clean は 5 回とも終了コード 0 で、失敗したチェックがない (偽陽性ゼロ)。mut_a は `video.ssim@3.000`、mut_c は `audio.offset` が落ちて終了コード 1。どの実行も `report.html` がある。
- TC-303-04: Given 自前プレーヤー (`player.html`) を配る静的サーバと、`web` のシナリオ 2 つ (seek-sample と record-stream。どちらも `master.mp4` を golden にして `baseline:update` 相当で取り、`calibrate` を 5 回行う)。When 校正後に、同じ条件 (`master.mp4`) で 5 回実行し、続けて元の動画を差し替えて (seek-sample は `mut_a_frame`、record-stream は `mut_c_delay`) 1 回実行する。Then `master.mp4` の 5 回は全て終了コード 0 (偽陽性ゼロ)。差し替えた動画は終了コード 1 で、seek-sample は `video.ssim@3.000`、record-stream は `audio.offset` が落ちる。校正した閾値と、5 回の結果は実測ログ (E21) に記録する。

## T-304 vmaf

- チケット: [T-304](../../04-roadmap/tickets/T-304-vmaf.md) / 要件: FR-16

### `tests/unit/vmaf.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-304-01 | 正常 | libvmaf 対応の ffmpeg を検出できる: `ffmpeg -filters` に `libvmaf` があるか。無ければスキップ理由を出す | AC |
| TC-304-02 | 正常 | VMAF が metrics.video に入る: master と低ビットレート素材の VMAF が数値で入る | AC |

## T-305 test-report

- チケット: [T-305](../../04-roadmap/tickets/T-305-test-report.md) / 要件: -

### `tests/unit/testreport.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-305-01 | 正常 | vitest の JSON から件数と全体の合否が出る: 成功・失敗・todo・スキップの件数、失敗が 1 件でもあれば「失敗」 | AC |
| TC-305-02 | 正常 | 失敗したテストが先頭に並び、理由が HTML エスケープされる: 並び順と、`<script>` がタグにならないこと | AC |
| TC-305-03 | 正常 | TC の ID でファイルごとに表になり、ID が無いテストは「その他」に入る | AC |
| TC-305-04 | 正常 | Playwright の JSON も統合する (`fixme` は todo、`skipped` は skipped)。実ブラウザを回していないときは「未実行」と出る | AC |
| TC-305-05 | 異常 | 実行環境 (版・load average・CPU 数) が載る。入力の JSON が壊れていれば INPUT エラーになる | AC |

Given / When / Then (入力は、テストの中に書いた小さな合成 JSON。ffmpeg・Chrome は使わない)。
- TC-305-01: Given vitest の JSON (2 ファイル、passed 3・failed 1・todo 2・skipped 1)。When `parseVitestJson` → `renderTestReport` を呼ぶ。Then 件数が 3 / 1 / 2 / 1 で、全体が「失敗」。failed が 0 件の入力では「成功」になる。
- TC-305-02: Given 失敗が 2 件 (間に成功が入る順) で、片方の理由が `<script>alert(1)</script>` を含む入力。When `renderTestReport` を呼ぶ。Then 「失敗」の一覧が 2 件とも先頭にあり、元の順。HTML に `<script>` のタグが出ず、`&lt;script&gt;` になる。
- TC-305-03: Given タイトルが `TC-104-01 …`、`TC-104-02 …` のテストと、ID が無いテスト (`ffmpeg has the ssim filter`) が混ざる入力。When `renderTestReport` を呼ぶ。Then TC の行は `data-tc` に ID を持ち、ID が無いものは `data-group="other"` の表に入る。
- TC-305-04: Given Playwright の JSON (入れ子の suite、expected・unexpected・skipped、`fixme` 注釈つきの skipped)。When `parsePlaywrightJson` する。Then 状態が passed / failed / skipped / todo になる。`web` が null のときは、HTML に「未実行」が出て、実ブラウザの件数は出ない。
- TC-305-05: Given `meta.json` に Node・ffmpeg の版、load average (開始 11.7、終了 12.3)、CPU 数を入れたディレクトリ。When `renderFromDir` で描く。Then HTML にそれらが載る。`vitest.json` が壊れた JSON のときは `AnalysisError` (kind は INPUT) で、メッセージにファイル名が入る。

## T-306 regression-overview

- チケット: [T-306](../../04-roadmap/tickets/T-306-regression-overview.md) / 要件: FR-15

### `tests/unit/overview.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-306-01 | 正常 | 失敗したチェックが日本語の要約になる: 映像は秒をまとめ、音声は音量・長さ・無音・ずれ・波形、同期のずれ、マーカー無し。合格のチェックは出ない | AC |
| TC-306-02 | 正常 | run の report.html の先頭に要約があり、秒ごとの SSIM の棒グラフ (閾値の線、割れた秒が赤) がある | AC |
| TC-306-03 | 正常 | 一覧が複数シナリオの最新 run を並べ、失敗が先頭、要約と run の詳細へのリンクがある | AC |
| TC-306-04 | 正常 | 前回との比較 (新規の失敗・継続・回復・初回の合格 / 失敗) と、直近 10 回の合否の履歴 | AC |
| TC-306-05 | 異常 | 読めない run があっても一覧は作られ「読めない」になる。値は HTML エスケープされる | AC |
| TC-306-06 | 回帰 | `report:overview` の本体が、実 run (clean と mut_a) から index.html を作る。run が無ければ INPUT エラー | AC |

Given / When / Then (1〜5 は、テストの中で作った合成の run フォルダ (`metrics.json` と `result.json`)。6 は `file` ターゲットの `runScenario` の実 run)。
- TC-306-01: Given 失敗が `video.ssim@3.000` と `video.ssim@5.000`、`audio.offset` (+80)、`avSync.skew` (96)、`audio.corr` (0.979)、`avSync.marker` (reason あり) のチェック。合格のチェックも混ぜる。When `summarizeChecks` を呼ぶ。Then 映像は 1 文に「3 秒・5 秒」とまとまり、音声が 80 ms 遅れていること、同期が 96 ms ずれていること、波形が違うこと、同期の目印が見つからないことが、それぞれ 1 文で出る。合格のチェックの文は出ない。失敗が無ければ空の配列。
- TC-306-02: Given mut_a (t=3 だけ失敗) を `runScenario` した run。When `renderReport` を呼ぶ。Then `report.html` に、要約 (「3 秒」を含む文) が `<h2>` のチェック一覧より前にある。SSIM の棒が全ての秒に 1 本ずつ (`data-t`) あり、t=3 だけ `data-fail="true"`。
- TC-306-03: Given 3 つのシナリオ (合格、失敗、合格) の run フォルダ。When `renderOverview` を呼ぶ。Then 失敗したシナリオの行が先頭。各行に要約と、最新の run の `report.html` への相対リンク (`<id>/<run-id>/report.html`) がある。ページ先頭の件数が 失敗 1 / 全 3。
- TC-306-04: Given あるシナリオの run が、古い順に「合格、合格、失敗」(新規の失敗)、別のシナリオが「失敗、失敗」(継続)、「失敗、合格」(回復)、1 回だけの合格・失敗 (初回)。When `renderOverview` を呼ぶ。Then 行の `data-trend` が `new-failure` / `still-failing` / `recovered` / `first-pass` / `first-fail` になる。履歴の点は古い順に最大 10 個で、それぞれが run の `report.html` へのリンク。run が 12 回あるシナリオでは新しい 10 個だけが出る。
- TC-306-05: Given `result.json` が壊れた最新の run を持つシナリオと、理由が `<script>alert(1)</script>` のシナリオ。When `renderOverview` を呼ぶ。Then 壊れた方は `data-trend="unreadable"` の行で、ほかの行は出る。`<script>` はタグにならず `&lt;script&gt;` になる。
- TC-306-06: Given clean と mut_a の `file` シナリオを `runScenario` した `artifacts` ディレクトリ。When `buildOverview(artifactsDir)` を呼ぶ。Then `artifactsDir/index.html` ができ、clean は `first-pass`、mut_a は `first-fail` で先頭。run が 1 つも無いディレクトリでは `AnalysisError` (kind は INPUT)。

## T-307 report-compare-view

- チケット: [T-307](../../04-roadmap/tickets/T-307-report-compare-view.md) / 要件: FR-15 / 設計: [report-design.md](../report-design.md)

### `tests/unit/report-compare.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-307-01 | 正常 | 使用率の計算: 下限の指標 (SSIM・corr) は (1 − 実測) / (1 − 下限)、上限の指標 (音量・ピーク・長さ・offset・skew) は実測の絶対値 / 上限、無音は開始・終了のずれの大きい方 / `maxMs`。符号は結果に影響しない | AC |
| TC-307-02 | 境界 | 3 状態の境界: 79.9% は合格、80% は ぎりぎり、100% ちょうどで `pass` は ぎりぎり、`pass` が偽は使用率にかかわらず失敗 | AC |
| TC-307-03 | 異常 | 使用率が出ないチェック: `video.scan`、`avSync.marker`、無音区間の数の不一致、下限が 1 (分母 0) は使用率なし (null)。状態は `pass` に従う | AC |
| TC-307-04 | 正常 | 比較表: 失敗 → ぎりぎり → 合格の順で、各行に状態・使用率・「基準 → 対象」と差・閾値がある。基準が 0 の指標 (offset・skew) は対象の値と「基準 0」だけを出す。基準が分からない指標は「−」 | AC |
| TC-307-05 | 正常 | 一覧のマトリクス: シナリオ × 5 観点 (映像・音量・長さ無音・音の一致・同期) のセルに、観点内の最悪の状態が出る。チェックが無い観点は「−」(未検査) | AC |
| TC-307-06 | 正常 | 使用率の履歴: 直近 10 回の最大使用率の折れ線と 100% の線。読めない run は線を切る。「悪化中」は、ぎりぎりで直近 3 回が増え続けているときだけ付く | AC |
| TC-307-07 | 正常 | 共通原因の注記: 新規の失敗が 2 つ以上のシナリオで、同じ観点・同じ向きのとき、一覧に注記が出る。1 つだけ・初回の失敗・向きが逆のときは出ない | AC |
| TC-307-08 | 正常 | 次の手と読み方: 失敗の run に `baseline:update` と `run:scenario` のコマンドが出て、合格の run には出ない。指標ごとに `<details>` の読み方がある | AC |
| TC-307-09 | 回帰 | 判定を変えない: レポートを描く前後で `result.json`・`metrics.json` が同じ。実 run (clean と mut_c) で、clean は全て合格 (ぎりぎりなし)、mut_c の `audio.offset` の使用率が 350〜450% で失敗 | AC |
| TC-307-10 | 安全 | 値は HTML エスケープされ、ページに `<script` がない。状態は文字 (合格・ぎりぎり・失敗) で書かれ、表のセルの記号 (○ △ × —) には `aria-label` に文字が入っている | AC |
| TC-307-11 | 正常 | 結論の 1 文: 失敗のある run は、使用率が最大の失敗を「主因」として 1 文で言い、ほかの失敗は件数と 1 行ずつ。使用率のない失敗 (`video.scan` など) があれば、それを主因にする。失敗もぎりぎりも無い run は「出せます」と、いちばん余裕が小さい指標を言う | AC |
| TC-307-12 | 正常 | 次の手の並び: 再実行を勧める状況 (高負荷。T-308 が渡す) では先頭が「もう一度回す」、それ以外は先頭が「目と耳で確かめる」。`baseline:update` は常に最後で、基準を上書きする注意が付く | AC |
| TC-307-13 | 正常 | 合格の行を畳む: 比較表は失敗・ぎりぎりだけを既定で見せ、合格は `<details data-fold="pass">` に、件数と最大使用率つきで畳む。失敗もぎりぎりも無い run では、開いた状態で出す | AC |
| TC-307-14 | 正常 | 時刻と履歴: 時刻は JST と UTC の両方 (`16:41 JST / 07:41 UTC`)。履歴が 1 件の run (初めての run) は、折れ線でなく「履歴なし」 | AC |
| TC-307-15 | 正常 | 一覧の行: 行の中のリンクは 1 つ (行全体を押せる)。理由は最大 2 行で、残りは「ほか N 件」。使用率が 999% を超えたら「10倍超」 | AC |
| TC-307-16 | 正常 | 一覧の先頭: 件数は「N 失敗 (うち新規 M)・ぎりぎり・合格」。失敗が 0 でも、読めない run があれば「全て合格」とは言わず「確認できない run があります」 | AC |
| TC-307-17 | 正常 | ページ内ナビ: run の詳細のナビの全リンク (`href="#…"`) が、同じページの `id` に 1 つずつ届く | AC |

Given / When / Then (1〜8・10〜17 は、テストの中で作った合成のチェック・run フォルダ。9 は `file` ターゲットの `runScenario` の実 run)。
- TC-307-01: Given `video.ssim@3.000` (実測 0.995、下限 0.99)、`audio.offset` (+80 と −80、`maxAbs` 20)、`audio.lufsDelta` (0.25、`max` 0.5)、`audio.corr` (0.98、下限 0.95)、`audio.silence` (開始 +30 ms・終了 −45 ms、`maxMs` 60)、理想値 (SSIM 1.0・offset 0)。When 使用率を求める。Then 50% / 400% / 400% / 50% / 40% / 75% / 0%。小数の誤差 ((1 − 0.992) / (1 − 0.99) が 0.8000000000000007) は 6 桁に丸めてから比べる。
- TC-307-02: Given 使用率が 79.9%、80%、99.9%、100% (`pass` 真、`audio.offset` 20 / 20)、100.1% (`pass` 偽) と、使用率 50% なのに `pass` 偽 (`audio.corr` の `reason: silent-input`) のチェック。When 状態を求める。Then 順に 合格 / ぎりぎり / ぎりぎり / ぎりぎり / 失敗 / 失敗。
- TC-307-03: Given `video.scan` (失敗)、`avSync.marker` (失敗)、`audio.silence` の区間数の不一致 (失敗)、下限 1 の `video.ssim@1.000` (合格)。When 使用率を求める。Then 全て null (「−」)。状態は 失敗 / 失敗 / 失敗 / 合格。例外にならない。
- TC-307-04: Given 失敗 1 (`audio.offset`)・ぎりぎり 1 (`avSync.skew` 19.4 / 20)・合格 3 を、混ぜた順で並べた `result.json`。`metrics.json` に対象の音量と、`baseline.audio` が無いもの / あるもの。When `renderReport` を呼ぶ。Then 表の行が 失敗 → ぎりぎり → 合格の順 (`data-state`)。`data-usage` が行ごとにある。`baseline.audio` が無い run の音量の「基準」は「−」、ある run は基準の値。
- TC-307-05: Given 4 つのシナリオの run: 映像だけ失敗、音の一致と同期が失敗、音声のチェックが無い (seek-sample)、全て合格で 1 つだけぎりぎり。When `renderOverview` を呼ぶ。Then 各行に `data-cell="video|loudness|length|match|sync"` のセルがあり、状態は順に 失敗 / 失敗 / 合格 / …。音声のチェックが無い行の音声の 3 観点は「−」。観点内に失敗とぎりぎりが混ざるセルは失敗。
- TC-307-06: Given 同じシナリオの run 12 件 (最大使用率が 20 から増加)、途中に壊れた run 1 件、別のシナリオに「50、60、85」(増加・最新 85 で合格)、「50、60、70」(増加だが 80 未満)、「60、70、120」(失敗)。When `renderOverview` を呼ぶ。Then 12 件のシナリオの折れ線は直近 10 点で、壊れた run の所で線が切れ、100% の線がある。`data-worsening="true"` は「50、60、85」だけ。
- TC-307-07: Given 前回合格・今回 `audio.offset` が + で失敗 (新規) のシナリオ 2 つと、映像で失敗した 1 つ。When `renderOverview` を呼ぶ。Then 注記 (`data-common-cause`) に「音の一致」が出る。新規の失敗が 1 つだけ、初回の失敗が 2 つ、向きが + と − の 2 つ、のどれでも注記は出ない。
- TC-307-08: Given 失敗した run (シナリオ id `fixture-file-mut-c`) と、合格した run。When `renderReport` を呼ぶ。Then 失敗の run に `pnpm baseline:update fixture-file-mut-c` と `pnpm run:scenario fixture-file-mut-c` が出て、合格の run には出ない。指標 (SSIM・LUFS・true peak・offset・corr・skew) ごとに `<details>` の読み方がある。
- TC-307-09: Given clean と mut_c の `file` シナリオを `runScenario` した run。When `renderReport` を呼ぶ。Then 前後で `metrics.json`・`result.json` のバイト列が同じ。clean の行は全て 合格 (`data-state="pass"`)、mut_c の `audio.offset` の `data-usage` が 350〜450 で失敗。
- TC-307-10: Given 理由が `<script>alert(1)</script>`、シナリオ id が `a"><img src=x>` の run。When `renderReport` と `renderOverview` を呼ぶ。Then HTML に `<script` と `<img src=x>` のタグが出ず、`&lt;` になる。状態を示す要素 (`data-state`) の全てに、文字 (合格・ぎりぎり・失敗) が、表示か `aria-label` にある。
- TC-307-11: Given 失敗 3 (使用率 467% の `video.ssim@5.000`、253% の `audio.offset`、160% の `audio.silence`) の run、`video.scan` と `audio.offset` (400%) が失敗した run、全て合格 (最大使用率 37% の `video.ssim@3.000`) の run。When `renderReport` を呼ぶ。Then 1 つ目は `data-main-cause="video.ssim@5.000"` で、「ほか 2 件」と 2 行の失敗。2 つ目は `video.scan` が主因。3 つ目は `data-main-cause="none"` で「出せます」と `video.ssim@3.000` の使用率 37%。
- TC-307-12: Given 失敗した run で、再実行を勧めない場合と、勧める場合 (`rerunFirst` が真)、合格した run。When 次の手を作る。Then 前者は 目と耳 → 基準の更新 の順、後者は もう一度回す → 目と耳 → 基準の更新 の順 (`<ol>` の並び)。どちらも `baseline:update` が最後で、「上書き」の注意が付く。合格の run には出ない。
- TC-307-13: Given 失敗 1・ぎりぎり 1・合格 5 の run と、合格 9 の run。When `renderReport` を呼ぶ。Then 前者は、既定の表の行が 2 (失敗・ぎりぎり) で、`details[data-fold="pass"]` に行が 5 つ、「合格 5 件」と最大使用率があり、`open` がない。後者は、既定の表の行が 0 で、`details` が `open`。
- TC-307-14: Given run id `20261210T074102Z` の run と、run が 1 件だけのシナリオ。When `renderReport` と `renderOverview` を呼ぶ。Then `16:41 JST` と `07:41 UTC` の両方が出る。1 件だけのシナリオは、折れ線 (`polyline`) がなく「履歴なし」と出る。
- TC-307-15: Given 理由が 4 件の失敗、最大使用率 1200% の失敗、7 つのシナリオ。When `renderOverview` を呼ぶ。Then 各行の `<a>` は 1 つ (`rowlink`)。理由の `li` は 2 つと「ほか 2 件」。1200% の折れ線の `aria-label` は「10倍超」。
- TC-307-16: Given 失敗 4 (新規 2)・合格 2・ぎりぎり 1 の一覧、失敗 0・合格 5・読めない 2 の一覧、全て合格の一覧。When `renderOverview` を呼ぶ。Then 1 つ目は「4 失敗」と「うち新規 2」。2 つ目は「全て合格」が出ず、「確認できない run があります」(`data-unreadable="2"`)。3 つ目は「全て合格」。
- TC-307-17: Given 失敗した run。When `renderReport` を呼ぶ。Then ナビの `a[href^="#"]` 全てについて、同じ id の要素がページに 1 つある。

## T-308 report-run-context

- チケット: [T-308](../../04-roadmap/tickets/T-308-report-run-context.md) / 要件: FR-15 / 設計: [report-design.md](../report-design.md)

### `tests/unit/report-context.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-308-01 | 正常 | `runScenario` が `run.json` を書く: シナリオの写し (捕捉方式・サンプルする秒・除外・マスク・全フレーム走査・音声・マーカー・プロファイル)、環境 (Node・ffmpeg の版、CPU 数、load average の開始と終了)、baseline の環境。zod のスキーマで読める | AC |
| TC-308-02 | 正常 | 検査範囲の文: 「1 秒ごと N 点 / 除外 / マスク / 全フレーム走査 / 音声 / マーカー」。全フレーム走査が無いときは見逃しの注意、音声が無いときは「音声は検査していない」 | AC |
| TC-308-03 | 正常 | 環境差の警告: baseline を取ったときの ffmpeg・Chrome の版と違えば警告、同じなら出ない。baseline に環境の記録が無いときは「記録なし」。判定は変わらない | AC |
| TC-308-04 | 境界 | 負荷の警告: load average (開始と終了の大きい方) が CPU 数以上なら「負荷が高い」。CPU 数ちょうどは出る、未満は出ない。出ているときは、次の手の先頭が「もう一度回す」 (TC-307-12 の `rerunFirst`) | AC |
| TC-308-05 | 異常 | `run.json` が無い run (T-307 以前) や壊れた `run.json` でもレポートは作られ、その節は「記録なし」「読めない」になる。値は HTML エスケープされる | AC |
| TC-308-06 | 正常 | `metrics.json` に基準の音声の測定値 (`baseline.audio`: 音量・true peak・長さ) が入る。オプションの項目で、無い `metrics.json` も読める。レポートの音量・ピーク・長さの「基準」と、差の符号に使われる | AC |

Given / When / Then (1・6 は `file` ターゲットの `runScenario` の実 run。2〜5 は、テストの中で作った `run.json` つきの run フォルダ)。
- TC-308-01: Given `video.timestamps` が `{ everySec: 1 }`、`ignoreRanges` が `[[0, 1]]`、`masks` が 1 つ、`frameScan` が偽の `file` シナリオ。When `runScenario` する。Then `run.json` に `schemaVersion: 1`、シナリオの写し (解決した秒のリスト 9 点を含む)、環境 (`node`・`ffmpeg`・`cpus`・`loadAverage.start / end`)、baseline の環境が入る。`RunMetaSchema` で検証が通る。
- TC-308-02: Given `run.json` が (1 秒ごと 10 点・除外なし・マスクなし・全フレーム走査なし・音声あり) の run と、(seek-sample・音声なし) の run。When `renderReport` を呼ぶ。Then 前者は「1 秒ごと 10 点」と見逃しの注意が出る。後者は「音声は検査していない」が出る。
- TC-308-03: Given `baseline` の Chrome が 158.0.8127.108 で、run の Chrome が 159.0.0.1 の run、同じ版の run、`baseline.json` に環境が無い run。When `renderReport` を呼ぶ。Then 順に `data-warning="env-diff"` が出る / 出ない / 「baseline の環境が記録されていない」と出る。`result.json` の `pass` は変わらない。
- TC-308-04: Given CPU 数 10 で、load average が (開始 9.9・終了 9.9)、(10.0・3.0)、(3.0・12.3) の run。When `renderReport` を呼ぶ。Then 順に 出ない / 出る / 出る。出る run は、次の手の先頭が「もう一度回す」。
- TC-308-05: Given `run.json` が無い run、中身が壊れた JSON の run、`<script>` を含む文字列を持つ run。When `renderReport` を呼ぶ。Then 3 つとも `report.html` ができる。順に「記録なし」「読めない」の節になり、3 つ目は `&lt;script&gt;`。
- TC-308-06: Given `file` シナリオ (mut_c) の `runScenario` の実 run と、`baseline.audio` が無い古い `metrics.json`。When `renderReport` を呼ぶ。Then 実 run の `metrics.json` に `baseline.audio.integratedLufs` などが数値で入り、音量の要約に符号が付く (`−` の変化は「−」)。古い `metrics.json` は、読めて、基準は「−」。

## T-309 report-timeline-evidence

- チケット: [T-309](../../04-roadmap/tickets/T-309-report-timeline-evidence.md) / 要件: FR-15 / 設計: [report-design.md](../report-design.md)

### `tests/unit/report-timeline.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-309-01 | 正常 | `waveformPeaks(file, bins)` が、区間ごとの最小・最大 (−1〜1) を `bins` 個返す。無音はほぼ 0、同じ入力で同じ結果 | AC |
| TC-309-02 | 正常 | `runScenario` が、基準の音声 (`baseline-audio.wav`) と波形のピーク (`waveform.json`) を run に書く。音声のない対象では書かない | AC |
| TC-309-03 | 正常 | 波形の重ね書き (SVG): 基準と対象の 2 本、無音区間の帯、offset の注記 (mut_c で約 +80 ms) | AC |
| TC-309-04 | 正常 | 時間軸の帯: 映像の秒ごとのセル (割れた秒が分かる)、無音区間、音のずれが、同じ秒の軸に並ぶ | AC |
| TC-309-05 | 正常 | フレーム: 失敗・ぎりぎりの秒ごとに、基準・対象・差分の 3 枚が並ぶ。最悪の秒が先。`<script>` がない | AC |
| TC-309-06 | 正常 | 聞き比べ: 基準と対象の `<audio controls>` が相対リンクで出る。基準の音声が無い run では出ない | AC |
| TC-309-07 | 正常 | 音のずれの拡大図: 最初の音の立ち上がりの前後 200 ms (早い方 − 200 ms 〜 遅い方 + 200 ms) を拡大し、基準と対象を上下 2 段に並べる。立ち上がりの縦線とずれの寸法 (`data-offset-ms`) が出る。波形は `waveform.json` の `onsetZoom` から。無音で立ち上がりがない run では出さない | AC |
| TC-309-08 | 正常 | 秒ごとのフレーム: 失敗・ぎりぎりの秒ごとに `id="frame-t<秒>"` の節があり、時間軸の帯と「問題のある秒」のリンクがそこへ届く。該当する秒がない run では節がない | AC |

Given / When / Then (1 は `fixtures/master.mp4` の音声など合成素材。2〜6 は `file` ターゲットの実 run (mut_a・mut_c) と、合成した run フォルダ)。
- TC-309-01: Given 440Hz のサイン波 (振幅 0.5) の 10 秒と、全区間が無音の 10 秒。When `waveformPeaks(file, 200)` を呼ぶ。Then 長さ 200 の `{ min, max }`。サイン波は `max` が 0.45〜0.55、`min` が −0.55〜−0.45。無音は両方の絶対値が 0.001 未満。2 回呼ぶと同じ値。
- TC-309-02: Given mut_c と、音声のない動画の `file` シナリオ。When `runScenario` する。Then 前者の run に `baseline-audio.wav` と `waveform.json` (`bins`・基準・対象のピーク) ができる。後者にはできない。
- TC-309-03: Given mut_c の run。When `renderReport` を呼ぶ。Then `<svg>` に `data-series="baseline"` と `data-series="target"` のパスが 1 本ずつ。無音区間の帯 (`data-silence`)。`data-offset-ms` が 70〜90。
- TC-309-04: Given mut_a (t=3 だけ失敗) と mut_c の run。When `renderReport` を呼ぶ。Then 時間軸の映像のセルがサンプル数と同数で、`data-fail="true"` が t=3 だけ。同じ秒のセルの x 座標が、無音・音のずれの帯と同じ軸 (同じ秒の幅) になる。
- TC-309-05: Given 差分画像のある run (mut_a)。When `renderReport` を呼ぶ。Then 失敗した秒ごとに、基準・対象・差分の 3 枚の画像が並ぶ (mut_a は t=3 の 1 組)。2 組あるときは、使用率の大きい秒が先。HTML に `<script` がない。
- TC-309-06: Given `baseline-audio.wav` と `audio.wav` がある run と、`baseline-audio.wav` が無い run。When `renderReport` を呼ぶ。Then 前者に `<audio controls>` が 2 本 (`baseline-audio.wav`・`audio.wav` への相対リンク)。後者は対象の 1 本だけ。
- TC-309-07: Given 立ち上がりが 0.600 s の基準と 0.701 s の対象の合成音声 (無音のあとに 180 Hz のサイン波)、全区間が無音の音声。When `waveform.json` を作り、`renderReport` を呼ぶ。Then `onsetZoom` の窓が 0.400〜0.901 s。`#onset-zoom-svg` に `data-window-start="0.400"`・`data-window-end="0.901"`、`data-series="baseline"` と `data-series="target"` が 1 本ずつ、`data-offset-ms` が 96〜106。無音のときは `#onset-zoom-svg` がない。
- TC-309-08: Given 失敗 (t=5) とぎりぎり (t=2) がある run と、全て合格の run。When `renderReport` を呼ぶ。Then 前者に `#frame-t2`・`#frame-t5` があり、時間軸の黄・赤の帯のリンクと、「問題のある秒」のリンクが、同じ `href` (`#frame-t2`・`#frame-t5`) を指す。後者に `id^="frame-t"` はない。

## T-310 audio-waveform-align

- チケット: [T-310](../../04-roadmap/tickets/T-310-audio-waveform-align.md) / 要件: FR-19 / 仕様: [analysis-spec 3.5](../analysis-spec.md) / 実測: [E23](../../03-research/experiments.md)

### `tests/unit/waveform.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-310-01 | 正常 | master vs master: ラグ 0、残差 −100 dB 以下 (完全一致。下限の −120) | AC |
| TC-310-02 | 正常 | master を PCM (f32) で 37 ms 遅らせた素材 (テスト内で作る): ラグ 37 ms を ±0.1 で復元し、残差 −100 dB 以下 | AC |
| TC-310-03 | 回帰 | master vs clean (AAC 再エンコード、フレームの位置が同じ): ラグ 0、残差 −55〜−40 dB (実測 −49.1) | AC |
| TC-310-04 | 回帰 | master vs mut_b (+6 dB): ラグ 0、残差 −55〜−40 dB (実測 −45.9。音量に依存しない) | AC |
| TC-310-05 | 回帰 | master vs mut_c (+80 ms、AAC): ラグ +80 ms を ±0.1 で復元し、残差 −40〜−30 dB (実測 −35.8。フレームの位置がずれた AAC の床) | AC |
| TC-310-06 | 回帰 | master vs mut_d (24 kbps): 残差が −20 dB より大きい (実測 −13.3) | AC |
| TC-310-07 | 回帰 | master の 3.0〜3.03 秒を無音にした素材 (テスト内で作る、AAC): 残差 −27〜−20 dB (実測 −23.2) | AC |
| TC-310-08 | 境界 | master を 0.5 サンプル遅らせた素材 (テスト内で作る): ラグ 0、残差 −30〜−20 dB (実測 −24.6。整数サンプル整列の限界) | AC |
| TC-310-09 | 異常 | 片方が無音: `silent: true`。`audioChecks` は `audio.waveform` を理由 `silent-input` で失敗にする | AC |
| TC-310-10 | 境界 | 長さが違う (対象が 5 秒): 重なる区間 (5 秒) だけで測る。`overlapSec` が 4.9〜5.1、残差 −55〜−40 dB | AC |
| TC-310-11 | 正常 | `compare` で `audio.align` が無い (既定) と、チェックは従来の 16 で、`audio.waveform` も `metrics.audio.waveform` も無い | AC |
| TC-310-12 | 回帰 | `compare` で `audio.align`、master vs mut_c: 17 チェックで `audio.waveform` は `audio.corr` の次。`audio.offset` は落ち、`audio.waveform` は通る。`metrics.audio.waveform.lagMs` が 80 ± 0.1 | AC |
| TC-310-13 | 回帰 | `compare` で `audio.align`、master vs 30 ms の欠落: `audio.waveform` は落ち (理由 `waveform differs`)、`audio.corr` は通る | AC |
| TC-310-14 | 正常 | シナリオの `audio.align` は既定 `false`、`true` で `toCompareOptions` に渡る。`thresholds.residualDbMax` を上書きでき、未知のキーはエラー | AC |
| TC-310-15 | 正常 | `compare --align` (CLI) が `audio.waveform` を含む `result.json` を書く。mut_c で終了コードは 1 (`audio.offset` が落ちる) | AC |
| TC-310-16 | 境界 | 校正: 最悪の残差が −120 dB でも −26 dB でも `residualDbMax` は −20、最悪が −10 dB なら −4。`master` の既定値への丸めは掛からない | AC |
| TC-310-17 | 性能 | 10 秒の素材 1 組で、デコード (48 kHz) と整列を含めて 10 秒以内 (実測は約 0.8 秒。CPU の取り合いを見込んだ上限、E9 と同じ) | AC |

Given / When / Then (素材は `fixtures/` と、テスト内で `makeTmpDir()` の下に作るもの。測定の道具は `tests/unit/helpers/` で、テスト側は本体を使って測る)。
- TC-310-01: Given `fixtures/master.mp4` を基準と対象の両方に。When `decodePcm` で 48 kHz にして `alignWaveform(base, target, 0)` を呼ぶ。Then `lagMs` が 0、`residualDb` が −100 以下、`overlapSec` が 10 ± 0.1、`silent` は付かない。
- TC-310-02: Given master の音声を `adelay=37:all=1` で遅らせ、`pcm_f32le` の wav にした素材 (AAC を通さない)。When `estimateOffset` (8 kHz) の `offsetMs` を粗いラグにして `alignWaveform` を呼ぶ。Then `lagMs` が 37 ± 0.1、`residualDb` が −100 以下。
- TC-310-03〜06: Given 基準 = master、対象 = clean / mut_b / mut_c / mut_d。When 粗いラグ (`estimateOffset`) から `alignWaveform` を呼ぶ。Then 上の表の範囲。mut_b は、`residualDb` が clean と ±5 dB 以内。
- TC-310-07: Given master の 3.0〜3.03 秒を `volume=0:enable='between(t,3,3.03)'` で無音にし、AAC で再エンコードした素材。When 同じく。Then `residualDb` が −27〜−20。同じ素材の 8 kHz の `corr` は 0.99 以上 (corr では見逃す差)。
- TC-310-08: Given master を `aresample=96000,adelay=1S:all=1,aresample=48000` で 0.5 サンプル遅らせ、`pcm_f32le` にした素材。When 同じく。Then `lagMs` が 0、`residualDb` が −30〜−20。
- TC-310-09: Given 全区間が無音の PCM (`new Float32Array(480000)`) と master の PCM。When `alignWaveform` を呼び、その結果で `audioChecks` を組む。Then `silent: true`、`residualDb` は 0、`audio.waveform` が `pass: false`、`reason: "silent-input"`。
- TC-310-10: Given master と、master を `-t 5` で 5 秒に切った素材 (AAC)。When 同じく。Then `overlapSec` が 4.9〜5.1、`residualDb` が −55〜−40。
- TC-310-11: Given master vs clean。When `compare` を `audio: { enabled: true }` (`align` なし) で呼ぶ。Then `result.checks` が 16、ID に `audio.waveform` がなく、`metrics.audio` に `waveform` がない。
- TC-310-12: Given master vs mut_c。When `compare` を `audio: { enabled: true, align: true }` で呼ぶ。Then `result.checks` が 17、`audio.corr` の次が `audio.waveform`。`audio.offset` は `pass: false`、`audio.waveform` は `pass: true` (実測 −35.8 dB ≤ −30)、`metrics.audio.waveform.lagMs` が 80 ± 0.1。
- TC-310-13: Given master vs TC-310-07 の素材。When `align: true` で `compare`。Then `audio.waveform` が `pass: false`・`reason: "waveform differs"`、`audio.corr` が `pass: true`。
- TC-310-14: Given `defineScenario` に `audio: { align: true }` と、何も書かないもの。When `toCompareOptions` を呼ぶ。Then 前者は `options.audio.align` が `true`、後者は `false`。`thresholds: { residualDbMax: -25 }` は通り、`thresholds: { residualDb: -25 }` はエラー。
- TC-310-15: Given `pnpm compare` の `main` を、`[master, mut_c, "--align", "--out", <tmp>]` で呼ぶ。When 実行する。Then 終了コード 1。`result.json` に `audio.waveform` がある。`--align` なしでは `audio.waveform` がない。
- TC-310-16: Given 最悪の残差が −120 dB・−26.1 dB・−10 dB の 3 つの校正結果 (合成)。When 校正の関数を呼ぶ。Then `residualDbMax` が −20・−20・−4。
- TC-310-17: Given master vs mut_c。When デコード (基準・対象とも 48 kHz) から `alignWaveform` までを測る。Then 10 秒以内。

## T-401 ima-page

- チケット: [T-401](../../04-roadmap/tickets/T-401-ima-page.md) / 要件: FR-17

### `tests/web/ad.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-401-01 | 正常 | IMA サンプルタグのページで広告が再生され録れる @web: `single_preroll_skippable` を使う自前ページを `recordStream` | AC |
| TC-401-02 | 異常 | 広告が出ない場合 (空の VAST) を検知できる @web: 空の VAST を返すタグで広告なしと判定 | AC |

## T-402 ad-metrics

- チケット: [T-402](../../04-roadmap/tickets/T-402-ad-metrics.md) / 要件: FR-17

### `tests/web/ad.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-402-01 | 正常 | 広告の長さとスキップ出現秒を数値で取り基準と比べる @web: 長さ・スキップ秒のチェック | AC |
| TC-402-02 | 正常 | 広告の LUFS と t 秒ごとの SSIM を比べる @web: analysis-spec のチェックを広告に適用 | AC |

## T-403 ad-on-site

- チケット: [T-403](../../04-roadmap/tickets/T-403-ad-on-site.md) / 要件: FR-17

### `tests/unit/targets.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-403-01 | 正常 | 広告検知のセレクタが selectors.ts にだけある: `src/targets/web-player/` 以外にセレクタ文字列が無い (静的チェック) | AC |

### `tests/web/ad.spec.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-403-02 | 正常 | 実際の対象サイトで広告を検知できる @web (Q1 の確定後): 対象サイトが決まってから具体化 | 追加 |

## T-501 android-recording

- チケット: [T-501](../../04-roadmap/tickets/T-501-android-recording.md) / 要件: FR-18

### `tests/unit/android.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-501-01 | 正常 | 画面録画のファイルを compare にそのまま渡せる: `adb screenrecord` 形式 (H.264 / 可変 fps) のサンプルで `compare` が動く | AC |
| TC-501-02 | 正常 | 録画開始のずれを閃光マーカーで合わせられる: T-111 の `findMarker` で位置合わせ | AC |

## T-502 e2e-mobile

- チケット: [T-502](../../04-roadmap/tickets/T-502-e2e-mobile.md) / 要件: FR-18

ケースなし (判断チケット)。

## T-601 ci

- チケット: [T-601](../../04-roadmap/tickets/T-601-ci.md) / 要件: NFR-4

### `tests/unit/ci.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-601-01 | 正常 | CI の設定が pnpm test と typecheck を実行する: `.github/workflows/*.yml` を読んで確認 (ffmpeg を入れる手順を含む) | AC |
| TC-601-02 | 正常 | @web のテストは既定では回らない: ワークフローが `test:web` を呼ばない | AC |

