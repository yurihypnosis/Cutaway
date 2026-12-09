# T-110 比較ファサード、シナリオ定義、compare コマンド

- フェーズ: P1
- 状態: done
- 依存: T-105, T-109, T-111, T-112
- 要件: FR-8, FR-9, FR-15, NFR-1, NFR-3
- ADR: ADR-0004, ADR-0007

## 目的
映像・音声・同期の比較を 1 つの入口にまとめ、シナリオ定義と `pnpm compare` で使えるようにする。

## 仕様
[interfaces.md](../../02-architecture/interfaces.md) の `compare` / `defineScenario` / `toCompareOptions`、[data-model.md](../../02-architecture/data-model.md) 1・3、終了コード 0 / 1 / 2。

## 成果物
`src/analyze/compare.ts`、`src/config/schema.ts` (zod)、`src/cli/compare.ts`、`package.json` の `compare` スクリプト。

## テスト
`tests/unit/schema.test.ts`、`tests/unit/compare.test.ts`、`tests/unit/compare-cli.test.ts`。

ケース定義: [p1-compare.md](../../02-architecture/test-cases/p1-compare.md#t-110-compare-facade) の T-110。テストファイル: `tests/unit/schema.test.ts`、`tests/unit/compare.test.ts`、`tests/unit/compare-cli.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] **P1 完了条件**: [期待値表](../../02-architecture/test-strategy.md) どおり、clean は全チェック合格、mut_a / mut_b / mut_c / mut_d はそれぞれ表の失敗チェックを出し全体が不合格 (TC-110-13, TC-110-14, TC-110-15, TC-110-16, TC-110-17)
- [x] `compare` は `{ metrics, result }` を返す。`result.checks[].id` は analysis-spec 5.1 の一覧のみ。`pass` は全チェック合格のとき true (TC-110-18)
- [x] フレームスキャンで解像度か fps が違うとき、`warnings` に `frameScan.skipped` を入れ、エラーにしない (25fps の素材で確認) (TC-110-19)
- [x] `marker.enabled` で、mut_c_delay の `avSync.skew` が +80 ms (> 40) で失敗、clean は 0 で合格。マーカーのない素材は `avSync.marker` が `marker-missing` で失敗 (TC-110-20, TC-110-21)
- [x] シナリオ検証 ([data-model 1](../../02-architecture/data-model.md)): 不正な `id`、負の `timestamps`、`from ≥ to` の `ignoreRanges`、`w` か `h` が 0 以下の `masks`、未知の `thresholds` のキー、`file` なのに `capture` あり、をエラーにする (TC-110-02, TC-110-03, TC-110-04, TC-110-05, TC-110-06, TC-110-07)
- [x] `toCompareOptions` は `profile` の既定値に `thresholds` を重ね、`everySec` を時刻に展開し、`ignoreRanges` の時刻を除く (TC-110-09, TC-110-10, TC-110-11)
- [x] CLI の終了コード: clean = 0、mut_a = 1、存在しないファイル = 2。`--json` は標準出力に `result.json` と同じ形だけを出す (TC-110-26, TC-110-27, TC-110-28, TC-110-30)
- [x] 同じ入力で 2 回実行すると、`metrics` (`runId` と時刻を除く) が完全に一致する (NFR-1) (TC-110-23)
- [x] 640x360・10 秒の 1 組の `compare` (全チェック、フレームスキャンあり) が 10 秒以内 (NFR-3) (TC-110-24)
