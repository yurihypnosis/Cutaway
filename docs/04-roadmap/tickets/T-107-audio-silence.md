# T-107 無音検出と長さ

- フェーズ: P1
- 状態: done
- 依存: T-101, T-102
- 要件: FR-5
- ADR: -

## 目的
無音区間を取り出す。長さは T-102 の `probe` を使う。

## 仕様
[analysis-spec 3.2・3.3](../../02-architecture/analysis-spec.md)。`silencedetect=noise=-50dB:d=0.3`。AAC により境界が 9〜16 ms ずれる ([実測 E2](../../03-research/experiments.md))。

## 成果物
`src/analyze/audio-compare.ts` の `detectSilence`。

## テスト
`tests/unit/silence.test.ts`。

ケース定義: [p1-audio.md](../../02-architecture/test-cases/p1-audio.md#t-107-audio-silence) の T-107。テストファイル: `tests/unit/silence.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] master: 1 区間、開始 = 6.0 ± 0.05、終了 = 7.0 ± 0.05 (TC-107-01)
- [x] mut_c_delay: 開始が master より 80 ± 20 ms 遅い (80ms 遅延 + AAC) (TC-107-02)
- [x] 末尾が無音の素材 (master に `volume=0:enable='gte(t,8)'` をかけて作る): 最後の区間の `endSec` = `durationSec` ± 0.05 (TC-107-04)
- [x] 無音のない素材 (例: 440Hz のサイン波だけ) は空配列 (TC-107-05)
