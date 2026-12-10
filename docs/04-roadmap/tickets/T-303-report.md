# T-303 HTML レポートと終了コード

- フェーズ: P3
- 状態: done
- 依存: T-301
- 要件: FR-15, NFR-7
- ADR: -

## 目的
失敗した秒・指標と差分画像を見られるレポートを出し、CI 向けに終了コードを返す。

## 成果物
`src/report/html-report.ts` の `renderReport(runDir)`。成果物は DualView / Audacity にそのまま読み込める形式 (ADR-0005)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-303-report) の T-303。テストファイル: `tests/unit/report.test.ts`、`tests/web/scenario.spec.ts`。`file` ターゲットでの確認は `tests/unit/report.test.ts`、実ブラウザでの確認は `tests/web/scenario.spec.ts` (`@web`、TC-303-04)。

## 受け入れ条件
- [x] 合否、チェックの一覧 (実測値・閾値・理由)、差分画像、録画へのリンクを含む `report.html` ができる (TC-303-01)
- [x] 失敗したチェックが先頭に並ぶ (TC-303-02)
- [x] **P3 完了条件**: 同条件の 5 回で偽陽性ゼロ。元動画を mut_a / mut_c に差し替えると失敗する (TC-303-03)
- [x] **P3 完了条件 (実ブラウザ)**: seek-sample と record-stream で、校正後に同条件 5 回が偽陽性ゼロ。差し替えた動画 (mut_a / mut_c) で失敗する。結果を実測ログ (E21) に記録する (TC-303-04)

## メモ
- `renderReport(runDir)` は `runDir/report.html` を書き、そのパスを返す。ランナー (`runScenario`) が成果物を書いたあとに呼ぶ。画像・録画へのリンクは `runDir` からの相対パスで、`report.html` を開くだけで見られる (サーバ不要)。
- 値 (理由・シナリオ ID など) は HTML エスケープする。`result.json` の内容をそのままタグとして出さない。
- 実ブラウザの結果は [E21](../../03-research/experiments.md)。record-stream の `avSync.skew` は余裕が 0.6 ms で、校正の規則の見直しを [Q10](../../05-risks/open-questions.md) に残した (P3 の完了条件は満たした)。
