# T-108 オフセット推定 (相互相関)

- フェーズ: P1
- 状態: done
- 依存: T-101, T-102
- 要件: FR-6
- ADR: ADR-0006

## 目的
録画と基準の間の時間のずれ (オフセット) と、波形の類似度 (corr) を求める。

## 仕様
[analysis-spec 3.4](../../02-architecture/analysis-spec.md): PCM 8kHz mono、ラグ ±500 ms の総当たり、正規化相互相関。**オフセットが正なら対象が遅れている**。

## 成果物
`src/analyze/align.ts` の `decodePcm`、`estimateOffset`。

## テスト
`tests/unit/align.test.ts`。

ケース定義: [p1-audio.md](../../02-architecture/test-cases/p1-audio.md#t-108-audio-offset) の T-108。テストファイル: `tests/unit/align.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] master vs master: オフセット = 0、corr ≥ 0.9999 (TC-108-01)
- [x] 基準 = master、対象 = mut_c_delay: オフセット = +80 ± 10 ms。引数を入れ替えると −80 ± 10 ms (符号の確認) (TC-108-02, TC-108-03)
- [x] 基準 = master、対象 = clean: オフセット 0 ± 10 ms、corr ≥ 0.99 (0.9997 付近) (TC-108-04)
- [x] 基準 = master、対象 = mut_b_gain: オフセット 0、corr ≥ 0.99 (音量に影響されない) (TC-108-05)
- [x] 基準 = master、対象 = mut_d_lowbr: オフセット 0、corr = 0.979 ± 0.02 (0.99 を下回る。8.0.1 は 0.957。E22) (TC-108-06)
- [x] どちらかが無音なら `silent: true`、`corr: 0` (TC-108-07)
- [x] 10 秒の素材 1 組で 10 秒以内 (実測は単独で約 0.7 秒、`pnpm test` の中では CPU の取り合いで 1.3〜4 秒。[実測 E9](../../03-research/experiments.md)) (TC-108-08)

## メモ
実際の音声で精度が出ない場合は、ADR-0006 の再評価条件に従う (open-questions の Q6)。
