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

## T-302 baseline-calibration

- チケット: [T-302](../../04-roadmap/tickets/T-302-baseline-calibration.md) / 要件: FR-14, NFR-7

### `tests/unit/calibrate.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-302-01 | 正常 | baseline:update だけが golden を書き換える: `run:scenario` 後に golden が変わらず、`baseline:update` 後に変わる | AC |
| TC-302-02 | 正常 | 校正の規則どおりに閾値を保存する: 純関数: 下限 = 最悪値 − 0.005、上限 = max(最悪値 × 2, 下限値)。`baseline.json` に保存 | AC |
| TC-302-03 | 境界 | 校正値が master より緩ければ master に丸める: analysis-spec 5.3 の丸め | AC |
| TC-302-04 | 正常 | 校正後に同条件 5 回が全て合格する: NFR-7 | AC |

## T-303 report

- チケット: [T-303](../../04-roadmap/tickets/T-303-report.md) / 要件: FR-15, NFR-7

### `tests/unit/report.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-303-01 | 正常 | report.html に合否・チェック一覧・差分画像・録画リンクがある: `renderReport(runDir)` の内容 | AC |
| TC-303-02 | 正常 | 失敗したチェックが先頭に並ぶ: チェックの並び順 | AC |
| TC-303-03 | 回帰 | 同条件 5 回で偽陽性ゼロ、差し替えた動画で失敗する: P3 完了条件。clean を 5 回、mut_a / mut_c を各 1 回 | AC |

## T-304 vmaf

- チケット: [T-304](../../04-roadmap/tickets/T-304-vmaf.md) / 要件: FR-16

### `tests/unit/vmaf.test.ts`

| ID | 種別 | 検証観点 | 条件 |
|---|---|---|---|
| TC-304-01 | 正常 | libvmaf 対応の ffmpeg を検出できる: `ffmpeg -filters` に `libvmaf` があるか。無ければスキップ理由を出す | AC |
| TC-304-02 | 正常 | VMAF が metrics.video に入る: master と低ビットレート素材の VMAF が数値で入る | AC |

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

