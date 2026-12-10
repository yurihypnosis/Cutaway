# T-305 ローカルのテストレポート (HTML)

- フェーズ: P3
- 状態: done
- 依存: T-303
- 要件: -
- ADR: -

## 目的
vitest (`pnpm test`) と Playwright (`pnpm test:web`) の結果を、後から見返せる 1 枚の HTML にまとめる。実時間の録画は実行時の負荷で揺れる ([E22](../../03-research/experiments.md)) ので、「いつ・どんな負荷で・どのテストが・なぜ落ちたか」を残す。

## 成果物
- `src/report/test-report.ts`: `parseVitestJson` / `parsePlaywrightJson` (どちらも JSON → `TestRecord[]`) と、純関数 `renderTestReport(input)`。
- `src/cli/test-report.ts` と `pnpm test:report`: ツールを回す → `reports/<run-id>/` に `vitest.json`・`playwright.json`・`meta.json`・`test-report.html` を書く。`-- --web` で実ブラウザのテストも回す。`-- --from <dir>` は回さずに描き直す。終了コードは 0 (全て成功) / 1 (失敗あり) / 2 (実行・入力のエラー)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-305-test-report) の T-305。テストファイル: `tests/unit/testreport.test.ts` (合成した JSON で確かめる。ネット・ffmpeg・Chrome は要らない)。

## 受け入れ条件
- [x] vitest の JSON から、成功・失敗・todo・スキップの件数と全体の合否を出す (TC-305-01)
- [x] 失敗したテストが先頭に並び、理由が HTML エスケープされる (TC-305-02)
- [x] TC の ID でファイルごとに表にし、ID が無いテストは「その他」に入る (TC-305-03)
- [x] Playwright の JSON も統合する (`fixme` は未実装として数える)。実ブラウザを回していないときは「未実行」と出る (TC-305-04)
- [x] 実行環境 (Node・ffmpeg・Chrome の版、load average、CPU 数) が載る。入力の JSON が壊れていれば INPUT エラー (TC-305-05)
- [x] `pnpm test:report` で `reports/<run-id>/test-report.html` ができ、ブラウザで開いて確かめる [非テスト] (2026-12-10: 341 件成功・7 件 todo の結果が、実行環境つきで 1 ページに出ることを Chrome のスクリーンショットで確認した)

## メモ
- シナリオ 1 回ごとの `report.html` (T-303) とは別物。そちらは変えない。
- JavaScript は使わない。`file://` で開ける自己完結のページ。値は全て HTML エスケープする。
- `reports/` は gitignore 済み。パスは表示するだけで、自動では開かない。
- 実行環境の揺れそのものを直す話は [Q11](../../05-risks/open-questions.md) に分ける。このチケットは「揺れたことを記録に残す」までを扱う。
