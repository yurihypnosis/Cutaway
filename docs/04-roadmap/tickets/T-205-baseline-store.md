# T-205 baseline 管理方式の判断

- フェーズ: P2
- 状態: done
- 依存: T-104, T-202
- 要件: FR-14
- ADR: ADR-0004, ADR-0007, ADR-0008

## 目的
baseline の保存と更新を自前でやるか、Playwright のスナップショット機能を流用するかを決める。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-205-baseline-store) の T-205。テストファイル: 。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] 同じ動画を 5 回取り、画素比較と SSIM のぶれを比べた結果が [実測ログ](../../03-research/experiments.md) に残る [非テスト]
- [x] 判断を ADR として記録する (Q4 の状態も更新) [非テスト]
- [x] [data-model 4](../../02-architecture/data-model.md) の baseline の形を、判断に合わせて更新する [非テスト]

## メモ
結果は [E19](../../03-research/experiments.md)、判断は [ADR-0008](../../02-architecture/decisions/0008-baseline-self-managed.md)。baseline は自前で管理し、主指標は SSIM のまま。baseline の PNG は `sampleFrames` と同じ経路で取る。
