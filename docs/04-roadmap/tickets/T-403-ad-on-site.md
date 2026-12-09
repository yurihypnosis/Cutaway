# T-403 対象サイト上の広告検知

- フェーズ: P4
- 状態: todo
- 依存: T-402
- 要件: FR-17
- ADR: -

## 目的
実際の対象サイトで広告を検知し、検証する。対象サイトが未確定 (Q1) のため、確定後に具体化する。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-403-ad-on-site) の T-403。テストファイル: `tests/unit/targets.test.ts`、`tests/web/ad.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 広告表示の検知が `src/targets/web-player/selectors.ts` に閉じている (TC-403-01)
- [ ] 広告を出す手段 (プレビュー系など) を調べた結果が残る (Q3 の状態も更新) [非テスト]
