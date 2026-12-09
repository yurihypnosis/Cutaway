# T-401 IMA サンプルタグのテストページ

- フェーズ: P4
- 状態: todo
- 依存: T-203
- 要件: FR-17
- ADR: -

## 目的
Google IMA 公式サンプルタグ (`single_preroll_skippable` など) を使う自前ページで、広告の再生を再現する。本番の広告配信にインプレッションを積まずに、広告用の解析を検証できる。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-401-ima-page) の T-401。テストファイル: `tests/web/ad.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] ローカルのページで広告が再生され、`recordStream` で録れる (TC-401-01)
- [ ] 広告が出ない場合 (空の VAST) を検知できる (TC-401-02)
