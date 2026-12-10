# T-109 音声の変異検知テスト

- フェーズ: P1
- 状態: done
- 依存: T-106, T-107, T-108, T-112
- 要件: FR-4, FR-5, FR-6
- ADR: -

## 目的
音声の劣化を検知できることを、テストで固定する。

## 仕様
[test-strategy.md](../../02-architecture/test-strategy.md) の期待値表 (音量・長さ・無音・offset・corr の列)。閾値は `DEFAULT_THRESHOLDS.golden`。

## 成果物
`src/analyze/audio-checks.ts` の `audioChecks(baseline, target, thresholds): Check[]` (analysis-spec 3 のチェックを組み立てる)。`tests/unit/audio-mutations.test.ts`。

## テスト
ケース定義: [p1-audio.md](../../02-architecture/test-cases/p1-audio.md#t-109-audio-mutations) の T-109。テストファイル: `tests/unit/audio-mutations.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] clean: 音声のチェックが全て合格 (長さの差 +0.005 は `durationTolSec` 0.1 以内) (TC-109-01)
- [x] mut_b_gain: `audio.lufsDelta` と `audio.truePeakDelta` が失敗。他は合格 (TC-109-02)
- [x] mut_c_delay: `audio.offset` (+80 ms) と `audio.silence` (開始 +80 ms) が失敗。`audio.corr` は合格 (TC-109-03)
- [x] mut_d_lowbr: `audio.corr` (0.979) が失敗。`audio.lufsDelta` (−0.455) と `audio.truePeakDelta` (−0.22、上限 1.5 以内。値は 9.1、E22) は**合格** (音量では検知できない) (TC-109-04)
- [x] 各チェックは `{ id, pass, actual, limit, reason? }` の形で、ID は [analysis-spec 5.1](../../02-architecture/analysis-spec.md) の一覧のとおり (TC-109-05)
- [x] 無音の入力は `audio.corr` が `reason: "silent-input"` で失敗 (TC-109-06)
