# T-302 baseline 更新と閾値校正

- フェーズ: P3
- 状態: todo
- 依存: T-205, T-301
- 要件: FR-14, NFR-7
- ADR: ADR-0004

## 目的
golden を明示的に更新するコマンドと、閾値をばらつきから決める手順を作る。

## 仕様
[analysis-spec 5.3](../../02-architecture/analysis-spec.md) の校正の規則 (下限は最悪値 − 0.005、上限は max(最悪値 × 2, 下限値)、master を超えない)。

## 成果物
`src/cli/baseline-update.ts`、`src/cli/calibrate.ts`、`package.json` の `baseline:update` / `calibrate`。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-302-baseline-calibration) の T-302。テストファイル: `tests/unit/calibrate.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] `baseline:update <id>` だけが golden を書き換える。`run:scenario` は書き換えない (TC-302-01)
- [ ] `calibrate <id> --runs 5` が、規則どおりの閾値を `baselines/<id>/baseline.json` に保存する (TC-302-02)
- [ ] 校正した閾値が `master` の既定値より緩いときは、`master` の値に丸められる (TC-302-03)
- [ ] 校正後、同条件で 5 回実行して全て合格する (NFR-7) (TC-302-04)
