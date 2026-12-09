# T-105 映像の変異検知テスト

- フェーズ: P1
- 状態: done
- 依存: T-101, T-104, T-112
- 要件: FR-2
- ADR: -

## 目的
映像の劣化を検知できることを、テストで固定する。

## 仕様
[test-strategy.md](../../02-architecture/test-strategy.md) の期待値表 (映像の列)。閾値は `DEFAULT_THRESHOLDS.golden.ssimMin` (0.99)。

## 成果物
`src/analyze/video-checks.ts` の `videoChecks(samples, scan, thresholds): Check[]` (analysis-spec 2.3・5.1 のチェックを組み立てる)、`tests/unit/video-mutations.test.ts`。

## テスト
ケース定義: [p1-video.md](../../02-architecture/test-cases/p1-video.md#t-105-video-mutations) の T-105。テストファイル: `tests/unit/video-mutations.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] clean: t=1〜9 の全てで SSIM ≥ 0.99。全フレームスキャンでも区間なし (TC-105-01, TC-105-02)
- [x] mut_a_frame: **t=3 だけ**が閾値割れ。全フレームスキャンは t=3.0 付近の 1 区間 (TC-105-03, TC-105-04)
- [x] mut_a_frame を `timestamps: [1, 2, 4]` でサンプルすると全て通り、全フレームスキャンだけが 1 区間を返す (サンプルの外の破壊を拾う) (TC-105-05)
- [x] mut_d_lowbr: t=3 と t=5 が閾値割れ (どちらも 0.95 前後。PNG ペアの値。E15)。t=0.5 は閃光フレームなので検知の確認には使わない (TC-105-06)
- [x] mut_b_gain、mut_c_delay: 映像は全て通る (映像はコピー) (TC-105-08)
