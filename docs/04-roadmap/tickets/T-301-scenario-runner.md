# T-301 シナリオランナー

- フェーズ: P3
- 状態: todo
- 依存: T-110, T-202, T-203
- 要件: FR-13
- ADR: -

## 目的
シナリオを読み、捕捉 → 解析 → 比較を通しで実行する。

## 成果物
`src/cli/run-scenario.ts`、`package.json` の `run:scenario`、`scenarios/` のサンプル (自前プレーヤーページ + `master.mp4`)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-301-scenario-runner) の T-301。テストファイル: `tests/unit/runner.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] `pnpm run:scenario <id>` が通しで動く (TC-301-01)
- [ ] [data-model 2](../../02-architecture/data-model.md) のとおり `artifacts/<id>/<run-id>/` に `metrics.json`・`result.json`・`frames/`・`diff/` が出る (TC-301-02)
- [ ] 終了コードは 0 / 1 / 2 ([interfaces 1](../../02-architecture/interfaces.md)) (TC-301-03)

## メモ
録画 (`recordStream`) と master の位置合わせは、T-203 で決めていない。録画は映像と音声の間に約 −80〜−100 ms のずれを持ち、`master` の `offsetMsMax` と `avSkewMsMax` を超える ([E18](../../03-research/experiments.md)、[Q8](../../05-risks/open-questions.md))。ランナーが `compare` を呼ぶ前に、方針を決める。seek-sample の PNG を `compare` に渡す形も未決定 ([Q9](../../05-risks/open-questions.md))。設計や閾値を変えるときは ADR を足す。
