# T-101 合成素材と変異素材の生成

- フェーズ: P1
- 状態: done
- 依存: T-001
- 要件: FR-10, NFR-1
- ADR: -

## 目的
解析をオフラインで検証するための素材を、ffmpeg で再現可能に作る。

## 仕様
[test-strategy.md](../../02-architecture/test-strategy.md) の「合成素材」: master (640x360 / 30fps / 10 秒、t=0.5 s に白い閃光 1 フレーム、t=6〜7 s が無音、t=0.5 s に 1kHz のビープ) と、clean / mut_a_frame / mut_b_gain / mut_c_delay / mut_d_lowbr。

## 成果物
`scripts/make-fixtures.sh` (**bash**、`set -euo pipefail`、コマンドは配列で渡す)。出力先は `fixtures/` (gitignore)。`pnpm fixtures` で実行する。

## テスト
`tests/unit/fixtures.test.ts`。素材は vitest の `globalSetup` (`tests/unit/helpers/global-setup.ts`) が全テストの前に 1 回だけ生成する (素材が欠けている、またはスクリプトが新しいときだけ)。決定性のテストだけは、別の一時ディレクトリに 2 回生成して比べる。

ケース定義: [p1-foundation.md](../../02-architecture/test-cases/p1-foundation.md#t-101-fixtures) の T-101。テストファイル: `tests/unit/fixtures.test.ts`。ケースは実テストに置き換え済み。

## 受け入れ条件
- [x] 6 ファイル (`master` `clean` `mut_a_frame` `mut_b_gain` `mut_c_delay` `mut_d_lowbr`) ができる (TC-101-01)
- [x] master: 640x360、30fps、300 フレーム、10.0 秒、AAC 48000Hz ステレオ (TC-101-02, TC-101-03)
- [x] master の閃光: `signalstats` の YAVG ≥ 200 のフレームがちょうど 1 つで、`pts_time` = 0.5 (TC-101-04)
- [x] master の無音: `silencedetect` が 1 区間だけ検出し、開始 = 6.0 ± 0.05、終了 = 7.0 ± 0.05 (TC-101-05)
- [x] 2 回生成して、映像ストリームと音声ストリームの md5 が一致する (NFR-1) (TC-101-06)
- [x] mut_b_gain と mut_c_delay の映像ストリームの md5 が master と一致する (映像はコピー) (TC-101-07)

## メモ
zsh では配列が単語分割されないので、シェルスクリプトは bash で書く。実測値は [実測ログ](../../03-research/experiments.md) E1〜E3。このチケットで素材を作り直して測り直したところ、mut_d だけは ABR + VBV のため既定では毎回違うエンコードになると分かり、`-threads 1` で固定した (E1)。mut_d の SSIM と master の true peak などが前の測定とずれたため、実測ログと期待値を更新した。
