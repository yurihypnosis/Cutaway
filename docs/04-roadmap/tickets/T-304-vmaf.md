# T-304 VMAF の追加 (P3b)

- フェーズ: P3
- 状態: todo
- 依存: T-303
- 要件: FR-16
- ADR: ADR-0002

## 目的
master と配信後の知覚品質を VMAF で確認できるようにする。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-304-vmaf) の T-304。テストファイル: `tests/unit/vmaf.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] libvmaf 対応の ffmpeg を使える (`brew install ffmpeg-full` か Docker。**インストールはシステム変更を伴うので、着手時に確認する**) (TC-304-01)
- [ ] master vs 配信後 (またはその代わりの低ビットレート素材) の VMAF が、`metrics.video` に追加される (TC-304-02)
- [ ] 導入手順を README に書く [非テスト]
