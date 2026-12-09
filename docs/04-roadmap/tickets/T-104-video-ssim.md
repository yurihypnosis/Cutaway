# T-104 t 秒ごとの SSIM と差分画像

- フェーズ: P1
- 状態: done
- 依存: T-103
- 要件: FR-2, FR-3
- ADR: ADR-0007

## 目的
基準と対象を、時刻ごと (フレームペア方式) と全フレームで比べる。

## 仕様
[analysis-spec 2.2〜2.5](../../02-architecture/analysis-spec.md)。SSIM は yuv420p に揃えて測る ([実測ログ E5](../../03-research/experiments.md))。

## 成果物
`src/analyze/video-compare.ts` の `frameSsim`、`compareFramesAt`、`scanAllFrames`。型 `FrameSample` / `FrameScan` は `src/analyze/types.ts` (T-112) を使う。

## テスト
`tests/unit/video-compare.test.ts`。

ケース定義: [p1-video.md](../../02-architecture/test-cases/p1-video.md#t-104-video-ssim) の T-104。テストファイル: `tests/unit/video-compare.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] `compareFramesAt(master, master, [1..9])` は全て SSIM ≥ 0.9999 (TC-104-01)
- [x] `frameSsim` で mut_a の t=3 のフレームと master の t=3 のフレームを比べると 0.67 ± 0.02 (TC-104-02)
- [x] `compareFramesAt(master, mut_a, [1..9])` は 9 サンプルを返し、t=3 だけが 0.7 未満、残りは ≥ 0.99 (TC-104-03)
- [x] SSIM が `ssimMin` を下回ったサンプルについて、`diff/t-<t>.png` と、基準・対象のフレームが保存される。合格したサンプルは保存しない (TC-104-04)
- [x] マスク: 画面全体をマスクすると SSIM = 1.0。左半分をマスクすると、マスクなしより SSIM が上がる (mut_a、t=3) (TC-104-06, TC-104-07)
- [x] 解像度が違う対象 (master を 320x180 にしたもの) を、基準の解像度に合わせて比べられる (SSIM は 0〜1 の範囲に入り、画像サイズは基準と同じ) (TC-104-08)
- [x] `scanAllFrames(master, mut_a, 0.99)` は t=3.0 付近の区間を 1 つ返す (`minSsim` ≈ 0.668)。`scanAllFrames(master, clean, 0.99)` は区間なし (最小 ≈ 0.9973) (TC-104-09, TC-104-10)
- [x] 解像度か fps が違うと `scanAllFrames` は `INPUT` エラーを投げる (T-110 の `compare` が警告に変える) (TC-104-11)
