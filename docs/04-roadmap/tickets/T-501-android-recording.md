# T-501 Android 録画の解析再利用

- フェーズ: P5
- 状態: todo
- 依存: T-110
- 要件: FR-18
- ADR: -

## 目的
`adb screenrecord` で録った動画を、P1 の解析にかける (任意)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-501-android-recording) の T-501。テストファイル: `tests/unit/android.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 録画ファイルを `compare` にそのまま渡して比較できる (TC-501-01)
- [ ] 録画開始のずれを、閃光マーカー (T-111) で合わせられる (TC-501-02)
