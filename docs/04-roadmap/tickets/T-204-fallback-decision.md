# T-204 フォールバック判断

- フェーズ: P2
- 状態: todo
- 依存: T-201
- 要件: FR-12
- ADR: ADR-0003

## 目的
B 方式が使えない場合に、代替 (① `tabCapture` 拡張 → ② ループバック音声デバイス) を決める。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-204-fallback-decision) の T-204。テストファイル: 。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] T-201 の結果で判断し、ADR-0003 を更新する (必要なら新しい ADR で置き換える) [非テスト]
- [ ] B 方式が使えるなら、このチケットは「不要」と書いてクローズする (状態は `done`) [非テスト]
