# T-302 baseline 更新と閾値校正

- フェーズ: P3
- 状態: done
- 依存: T-205, T-301
- 要件: FR-14, NFR-7
- ADR: ADR-0004, ADR-0008, ADR-0009

## 目的
golden を明示的に更新するコマンドと、閾値をばらつきから決める手順を作る。

## 仕様
[analysis-spec 5.3](../../02-architecture/analysis-spec.md) の校正の規則 (下限は最悪値 − 0.005、上限は max(最悪値 × 2, 下限値)、master を超えない)。

## 成果物
`src/cli/baseline-update.ts`、`src/cli/calibrate.ts`、`src/cli/baseline-store.ts` (`baseline.json` の読み書きと環境の確認)、`src/analyze/calibrate.ts` (`worstValues` と `calibrateThresholds`。純関数)、`src/config/schema.ts` の `BaselineMetaSchema`、`package.json` の `baseline:update` / `calibrate`。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-302-baseline-calibration) の T-302。テストファイル: `tests/unit/calibrate.test.ts`。

## 受け入れ条件
- [x] `baseline:update <id>` だけが golden を書き換える。`run:scenario` は書き換えない (TC-302-01)
- [x] `calibrate <id> --runs 5` が、規則どおりの閾値を `baselines/<id>/baseline.json` に保存する (TC-302-02)
- [x] 校正した閾値が `master` の既定値より緩いときは、`master` の値に丸められる (TC-302-03)
- [x] 校正後、同条件で 5 回実行して全て合格する (NFR-7) (TC-302-04)
- [x] `baseline.json` の環境 (ffmpeg・Chrome のバージョン) や捕捉方式が今と違うときは、警告して `baseline:update` を促す (ADR-0008) (TC-302-05)

## メモ
- 規則どおりの校正値は、E20 の record-stream の録画どうし (7 組) で、`offsetMsMax` 42.75 ms、`avSkewMsMax` 40.75 ms、`corrMin` 0.985、`ssimMin` 0.995 になる ([E20](../../03-research/experiments.md))。実ブラウザでの校正は T-303 の完了条件で確かめる。
- `baseline:update` は、`baselines/<id>/` の中の golden だけを書き換える (別のシナリオと共有している golden や、`baselines/` の外のファイルは拒否する)。`file` ターゲットでは、対象のファイルを golden としてコピーする。`web` ターゲットでは、`run:scenario` と同じ捕捉 (`captureTarget`) で取る。
- `baseline.json` は `baselines/<持ち主の id>/` に置く。共有している golden (`../<別の id>/golden`) は、持ち主の校正値を使う。
- `golden/metrics.json` と `golden/pcm-8k-mono.wav` ([data-model 4](../../02-architecture/data-model.md)) は、今は作らない (比較のたびに golden から測る)。
