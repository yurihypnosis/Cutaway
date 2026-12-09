# T-402 広告メトリクス

- フェーズ: P4
- 状態: todo
- 依存: T-110, T-401
- 要件: FR-17
- ADR: -

## 目的
広告の長さ・スキップが出る秒・音量・t 秒ごとの映像を検証する。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-402-ad-metrics) の T-402。テストファイル: `tests/web/ad.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 広告の長さとスキップ出現秒を数値で取り、基準と比べる (TC-402-01)
- [ ] LUFS と t 秒ごとの SSIM を、[analysis-spec](../../02-architecture/analysis-spec.md) のチェックで比べる (TC-402-02)
