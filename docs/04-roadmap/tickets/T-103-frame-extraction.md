# T-103 t 秒指定のフレーム抽出

- フェーズ: P1
- 状態: done
- 依存: T-101, T-102
- 要件: FR-1
- ADR: ADR-0007

## 目的
動画から、時刻 t に最も近いフレームを PNG で取り出す。

## 仕様
[analysis-spec 1.2](../../02-architecture/analysis-spec.md): `-ss (t − 0.5/fps)`。理由は [実測ログ E4](../../03-research/experiments.md)。

## 成果物
`src/analyze/video-compare.ts` の `extractFrame(file, t, outPng)`。

## テスト
`tests/unit/frames.test.ts`。閃光フレーム (t=0.5) を使って、時刻の精度を確かめる。

ケース定義: [p1-video.md](../../02-architecture/test-cases/p1-video.md#t-103-frame-extraction) の T-103。テストファイル: `tests/unit/frames.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] `extractFrame(master, 0.5)` のフレームは閃光 (YAVG ≥ 200) (TC-103-01)
- [x] `t = 0.4667` と `t = 0.5333` のフレームは閃光ではない (隣のフレームを返さない) (TC-103-02, TC-103-03)
- [x] 出力 PNG は 640x360 (TC-103-04)
- [x] `t` が `duration − 1/fps` を超えたら最後のフレームを返す (TC-103-05)
- [x] `t < 0` は `INPUT` エラー (TC-103-06)
