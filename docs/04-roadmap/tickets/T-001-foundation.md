# T-001 土台のセットアップ

- フェーズ: P0
- 状態: done
- 依存: -
- 要件: -
- ADR: ADR-0001

## 目的
リポジトリ、ビルド・テスト環境、設定を用意する。

## 成果物
`package.json`、`tsconfig.json`、`vitest.config.ts`、`playwright.config.ts` (`channel: "chrome"`、`workers: 1`)、`.gitignore`、`tests/unit/env.test.ts`。

## テスト
`tests/unit/env.test.ts`: 解析と素材生成が使う ffmpeg のフィルタ・エンコーダ (libx264、aac) が手元にある。

## 受け入れ条件
- [x] `pnpm test` が通る
- [x] `pnpm typecheck` が通る
- [x] `@web` タグのテストだけを `pnpm test:web` で手動実行する設定になっている

## メモ
VMAF 用の ffmpeg は `brew install ffmpeg-full` (libvmaf 依存、keg-only) で入手できると確認した。導入は T-304。
