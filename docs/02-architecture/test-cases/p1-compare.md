# テストケース: P1: 比較ファサード・マーカー・既定閾値 (T-110, T-111, T-112)

種別の凡例と ID の規則は [README.md](README.md)。「条件」が **AC** のケースは、チケットの受け入れ条件に直結する (チケット側の条件に `(TC-…)` で対応付けてある)。「追加」は条件には書かれていないが、境界・異常・安全などを押さえるためのケース。※は、実測して期待値を確定する (E11 以降に追記)。

## T-110 compare-facade

- チケット: [T-110](../../04-roadmap/tickets/T-110-compare-facade.md) / 要件: FR-8, FR-9, FR-15, NFR-1, NFR-3

### `tests/unit/schema.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-110-01 | 正常 | `id` と `target: { kind: "file", path }`、`baseline` だけのシナリオ | `defineScenario` | エラーにならない | 追加 |
| TC-110-02 | 異常 | `id` = `Bad ID` / `` / `A` | `defineScenario` (it.each) | エラー (`^[a-z0-9-]+$` でない) | AC |
| TC-110-03 | 異常 | `video.timestamps` = [-1, 2] | `defineScenario` | エラー | AC |
| TC-110-04 | 異常 | `video.ignoreRanges` = [[3, 3]] と [[5, 2]] | `defineScenario` | どちらもエラー | AC |
| TC-110-05 | 異常 | `video.masks` = [{x:0,y:0,w:0,h:10}] と h:-1 | `defineScenario` | どちらもエラー | AC |
| TC-110-06 | 異常 | `thresholds` = { ssimMinn: 0.9 } | `defineScenario` | エラー (strict) | AC |
| TC-110-07 | 異常 | `target.kind` = `file` かつ `capture` あり | `defineScenario` | エラー | AC |
| TC-110-08 | 正常 | 最小のシナリオ | `defineScenario` の戻り値 | profile=`golden`、timestamps=`{ everySec: 1 }`、frameScan=false、audio.enabled=true、marker.enabled=false | 追加 |
| TC-110-09 | 正常 | profile=`golden`、`thresholds` = { ssimMin: 0.97 } | `toCompareOptions(s, 10)` | ssimMin=0.97、他の 7 つは golden の既定値 (`DEFAULT_THRESHOLDS.golden`) | AC |
| TC-110-10 | 正常 | durationSec=10、`{ everySec: 1 }` | `toCompareOptions` | `video.times` = [0, 1, …, 9] | AC |
| TC-110-11 | 正常 | `ignoreRanges` = [[0, 2]]、everySec=1 | `toCompareOptions` | `video.times` = [3, …, 9] (t=0,1,2 を除く) | AC |
| TC-110-12 | 正常 | `timestamps` = [5, 1, 5, 3] | `toCompareOptions` | [1, 3, 5] | 追加 |

### `tests/unit/compare.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-110-13 | 回帰 | master と clean、golden、t=1..9 | `compare` | `result.pass` = true、失敗チェックなし | AC |
| TC-110-14 | 回帰 | master と mut_a_frame、frameScan 有効 | `compare` | `result.pass` = false。失敗は `video.ssim@3.000` と `video.scan` だけ (audio.* は全て合格) | AC |
| TC-110-15 | 回帰 | master と mut_b_gain | `compare` | 失敗の集合 = { `audio.lufsDelta`, `audio.truePeakDelta` } ちょうど | AC |
| TC-110-16 | 回帰 | master と mut_c_delay | `compare` | 失敗の集合 = { `audio.offset`, `audio.silence` } ちょうど (video.* は合格) | AC |
| TC-110-17 | 回帰 | master と mut_d_lowbr | `compare` | 失敗に `video.ssim@*` と `audio.corr` を含み、`audio.lufsDelta` と `audio.truePeakDelta` は合格 | AC |
| TC-110-18 | 正常 | 任意の比較 | `compare` の戻り値 | `{ metrics, result }`。`result.pass` は全チェック合格のとき true。ID は analysis-spec 5.1 の一覧のみ。`schemaVersion` = 1 | AC |
| TC-110-19 | 境界 | master と 25fps の動画、frameScan 有効 | `compare` | 例外なし。`warnings` に `frameScan.skipped`。`video.scan` のチェックは出ない | AC |
| TC-110-20 | 正常 | master と mut_c_delay / clean、marker.enabled | `compare` | mut_c: `avSync.skew` が +80 (> 40) で失敗。clean: 0 で合格 | AC |
| TC-110-21 | 異常 | 閃光のない素材 (テスト内で作る)、marker.enabled | `compare` | `avSync.marker` が失敗、reason = `marker-missing` | AC |
| TC-110-22 | 正常 | master と clean、audio.enabled=false | `compare` | チェックに `audio.*` が含まれない | 追加 |
| TC-110-23 | 決定性 | master と mut_c_delay | `compare` を 2 回 | `metrics` が完全に一致 (`runId` と時刻を除く) | AC |
| TC-110-24 | 性能 | 640x360・10 秒の 1 組、frameScan 有効、marker 有効 | `compare` の実行時間 | 10 秒以内 | AC |
| TC-110-25 | 正常 | master と mut_d_lowbr、profile=master | `compare` | `video.ssim@*` のどれかが失敗 (t=5 で 0.944 < 0.95 など。t=3 は 0.9496 で境界、E15)、`audio.corr` は合格 (0.957 ≥ 0.95) | 追加 |

### `tests/unit/compare-cli.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-110-26 | 正常 | `pnpm compare -- master clean` を子プロセスで実行 | 終了コード | 0 | AC |
| TC-110-27 | 回帰 | `compare master mut_a_frame` | 終了コード | 1 | AC |
| TC-110-28 | 異常 | 存在しない対象 | 終了コードと stderr | 2。stderr にメッセージがある | AC |
| TC-110-29 | 異常 | PATH を空にした環境 | 終了コード | 2 (`ENV`) | 追加 |
| TC-110-30 | 正常 | `--json` 付きで実行 | stdout / stderr | stdout は `JSON.parse` でき、`schemaVersion`=1 と `checks` を持つ。人向けの出力は stderr だけ | AC |
| TC-110-31 | 正常 | `--profile master --timestamps 1,3,5` | `--json` の結果 | `profile`=`master`。`video.ssim@` のチェックが 1.000 / 3.000 / 5.000 の 3 つ | 追加 |
| TC-110-32 | 異常 | `--no-such-option` | 終了コードと stderr | 2。stderr に usage | 追加 |

## T-111 flash-marker

- チケット: [T-111](../../04-roadmap/tickets/T-111-flash-marker.md) / 要件: FR-7

### `tests/unit/marker.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-111-01 | 正常 | master | `findMarker(master)` | 0.5±0.034 (1 フレーム以内) | AC |
| TC-111-02 | 正常 | mut_b_gain / mut_c_delay / mut_d_lowbr (it.each) | `findMarker` | 0.5±0.034 | AC |
| TC-111-03 | 境界 | `testsrc2` だけの動画 (テスト内で作る) | `findMarker` | `null` | AC |
| TC-111-04 | 正常 | master | `findMarker(master, { yavgMin: 100 })` と `{ yavgMin: 250 }` | 100 → 0.0 (最初のフレームが 100 以上)、250 → `null` | AC |
| TC-111-05 | 境界 | t=0.5 と t=5.0 に閃光を入れた動画 (テスト内で作る) | `findMarker` | 0.5±0.034 | 追加 |
| TC-111-06 | 異常 | master から `-vn` で作った音声ファイル | `findMarker` | `AnalysisError` (kind=`INPUT`) | 追加 |

## T-112 types-thresholds

- チケット: [T-112](../../04-roadmap/tickets/T-112-types-thresholds.md) / 要件: FR-8

### `tests/unit/thresholds.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-112-01 | 正常 | `docs/02-architecture/analysis-spec.md` の 5.2 の表 | 表を読み、`DEFAULT_THRESHOLDS.golden` と比べる | 9 つの値が全て一致 | AC |
| TC-112-02 | 正常 | 同上 | `DEFAULT_THRESHOLDS.master` と比べる | 9 つの値が全て一致 | AC |
| TC-112-03 | 正常 | `DEFAULT_THRESHOLDS` | 下限 (`ssimMin` `corrMin`) と上限 (他) を比べる | golden の下限 ≥ master の下限、golden の上限 ≤ master の上限 | AC |
| TC-112-04 | 正常 | `DEFAULT_THRESHOLDS` | キーを列挙 | `ssimMin` `lufsDeltaMax` `truePeakDeltaMax` `durationTolSec` `silenceTolMs` `offsetMsMax` `corrMin` `avSkewMsMax` `residualDbMax` (T-310 で追加) だけ | 追加 |
| TC-112-05 | 正常 | `src/analyze/**/*.ts` のソース | import 文を走査 | `config` `capture` `targets` `report` `cli` への import が無い | AC |

