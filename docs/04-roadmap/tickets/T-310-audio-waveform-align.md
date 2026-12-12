# T-310 開始位置を揃えた波形の残差 (`audio.waveform`)

- フェーズ: P3
- 状態: doing
- 依存: T-108, T-110, T-112, T-302
- 要件: FR-19
- ADR: ADR-0011

## 目的
開始位置がずれても、自動で揃えたうえで、波形がどれだけ一致するかを判定できるようにする。録画の開始位置は毎回少しずれる ([E20](../../03-research/experiments.md))。ずれの大きさは `audio.offset` が見るが、中身の一致 (欠落・ノイズ) は、ずれに影響されない形で別に見たい。

## 仕様
- [analysis-spec 3.5](../../02-architecture/analysis-spec.md): 粗いラグ (3.4) の ±8 サンプルを 48 kHz で詰め、重なる区間で利得をあてはめた残差 `residualDb` を測る。チェック `audio.waveform` = `residualDb` ≤ `residualDbMax`。
- オプトイン: シナリオの `audio.align` (既定 `false`)、`compare --align`。
- 既定閾値: `golden` −30 dB、`master` −20 dB。校正は `max(最悪値 + 6, −20)` ([analysis-spec 5.2・5.3](../../02-architecture/analysis-spec.md))。
- ずれの判定 (`audio.offset`・`avSync.skew`) は変えない ([ADR-0011](../../02-architecture/decisions/0011-waveform-residual-opt-in.md))。

## 成果物
`src/analyze/align.ts` の `alignWaveform`、`audio-checks.ts`・`compare.ts`・`calibrate.ts`・`thresholds.ts`・`types.ts` の拡張、`src/config/schema.ts` の `audio.align` と `residualDbMax`、`src/cli/compare.ts` の `--align`。

## テスト
`tests/unit/waveform.test.ts`。

ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-310-audio-waveform-align) の T-310。テストファイル: `tests/unit/waveform.test.ts`。ケースは `it.todo` として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] master vs master は、ラグ 0、残差 −100 dB 以下 (完全一致)。PCM で 37 ms 遅らせた素材は、ラグ 37 ms を復元し、残差 −100 dB 以下 (TC-310-01, TC-310-02)
- [x] 基準 = master で、clean と mut_b (+6 dB) は残差が −55〜−40 dB (音量に依存しない)。mut_c (+80 ms) は、ラグ +80 ms を復元して残差が −40〜−30 dB (TC-310-03, TC-310-04, TC-310-05)
- [x] mut_d (低ビットレート) は残差が −20 dB より大きい。30 ms の欠落は −27〜−20 dB。0.5 サンプル遅れは、ラグ 0 で −30〜−20 dB (整数サンプル整列の限界) (TC-310-06, TC-310-07, TC-310-08)
- [x] 片方が無音なら `silent: true`、`audio.waveform` は `silent-input` で落ちる。長さが違うときは、重なる区間だけで測る (TC-310-09, TC-310-10)
- [x] `audio.align` が無いときは従来の 16 チェックのまま。有るときは `audio.corr` の次に `audio.waveform` が付く。mut_c で `audio.offset` は落ち、`audio.waveform` は通る。30 ms の欠落で `audio.waveform` は落ち、`audio.corr` は通る (TC-310-11, TC-310-12, TC-310-13)
- [x] シナリオの `audio.align` (既定 `false`) と `compare --align` が使える (TC-310-14, TC-310-15)
- [x] 校正が `residualDbMax` を `max(最悪値 + 6, −20)` で決める (TC-310-16)
- [x] 10 秒の素材 1 組で、デコードを含めて 10 秒以内 (TC-310-17)
- [ ] 実ブラウザの録画 10 回以上で、ずれた回の床 (E23 は −26 dB) を測り直し、閾値と校正の下限 (−20 dB) の妥当性を確かめる [非テスト]

## メモ
- 層の規則: `analyze` は他の層を import しない。デコードは `decodePcm` (`ffmpeg.ts` 経由)。
- 整数サンプルの整列なので、サブサンプルの遅れ (0.5 サンプルで −24.6 dB) は消えない。小数のラグの推定は、必要になったら別のチケット (ADR-0011 の再評価条件)。
- 無音境界のずれ補正 (`audio.silence`)、映像のフレーム単位の整列は、このチケットに含めない。
