# T-106 音量解析 (LUFS / true peak)

- フェーズ: P1
- 状態: done
- 依存: T-101, T-102
- 要件: FR-4
- ADR: ADR-0002

## 目的
音量を数値で取り出す。

## 仕様
[analysis-spec 3.1](../../02-architecture/analysis-spec.md)。`ebur128=peak=true` の Summary を読む。

## 成果物
`src/analyze/audio-compare.ts` の `measureLoudness`。

## テスト
`tests/unit/loudness.test.ts`。

ケース定義: [p1-audio.md](../../02-architecture/test-cases/p1-audio.md#t-106-audio-loudness) の T-106。テストファイル: `tests/unit/loudness.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] master: integrated LUFS = −21.7 ± 0.3、true peak = −13.9 ± 0.3 dBTP (TC-106-01)
- [x] mut_b_gain: master との差が LUFS で +6.0 ± 0.3、true peak で +5.9 ± 0.3 (TC-106-02, TC-106-03)
- [x] mut_d_lowbr: LUFS の差の絶対値は 0.2〜0.6 (9.1 で −0.455、8.0.1 で +0.4。**音量では検知できない**ことをテストとして残す。[実測 E2・E22](../../03-research/experiments.md)) (TC-106-04)
- [x] 音声のない動画は `INPUT` エラー (TC-106-06)
