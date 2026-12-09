# T-303 HTML レポートと終了コード

- フェーズ: P3
- 状態: todo
- 依存: T-301
- 要件: FR-15, NFR-7
- ADR: -

## 目的
失敗した秒・指標と差分画像を見られるレポートを出し、CI 向けに終了コードを返す。

## 成果物
`src/report/html-report.ts` の `renderReport(runDir)`。成果物は DualView / Audacity にそのまま読み込める形式 (ADR-0005)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-303-report) の T-303。テストファイル: `tests/unit/report.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 合否、チェックの一覧 (実測値・閾値・理由)、差分画像、録画へのリンクを含む `report.html` ができる (TC-303-01)
- [ ] 失敗したチェックが先頭に並ぶ (TC-303-02)
- [ ] **P3 完了条件**: 同条件の 5 回で偽陽性ゼロ。元動画を mut_a / mut_c に差し替えると失敗する (TC-303-03)
