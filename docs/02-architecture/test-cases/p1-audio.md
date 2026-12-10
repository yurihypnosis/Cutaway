# テストケース: P1: 音声 (T-106, T-107, T-108, T-109)

種別の凡例と ID の規則は [README.md](README.md)。「条件」が **AC** のケースは、チケットの受け入れ条件に直結する (チケット側の条件に `(TC-…)` で対応付けてある)。「追加」は条件には書かれていないが、境界・異常・安全などを押さえるためのケース。※は、実測して期待値を確定する (E11 以降に追記)。

## T-106 audio-loudness

- チケット: [T-106](../../04-roadmap/tickets/T-106-audio-loudness.md) / 要件: FR-4

### `tests/unit/loudness.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-106-01 | 正常 | master | `measureLoudness(master)` | integratedLufs = −21.7±0.3、truePeakDbtp = −13.9±0.3 | AC |
| TC-106-02 | 回帰 | master と mut_b_gain | 両方を `measureLoudness` し差を取る | LUFS の差 = +6.0±0.3 | AC |
| TC-106-03 | 回帰 | master と mut_b_gain | 同上 | true peak の差 = +5.9±0.3 | AC |
| TC-106-04 | 回帰 | master と mut_d_lowbr | 同上 | LUFS の差の絶対値が 0.2〜0.6 (実測 −0.455。8.0.1 は +0.4。E22)。音量では検知できないことの記録 | AC |
| TC-106-05 | 正常 | master と mut_c_delay | 同上 | LUFS の差が 0.2 以内 | 追加 |
| TC-106-06 | 異常 | master から `-an` で作った動画 | `measureLoudness` | `AnalysisError` (kind=`INPUT`) | AC |
| TC-106-07 | 異常 | 存在しないパス | `measureLoudness` | `AnalysisError` (kind=`INPUT`) | 追加 |
| TC-106-08 | 境界 | 全区間が無音の音声 (テスト内で作る) | `measureLoudness` | 例外を投げず、`integratedLufs` = −70.0±0.1、`truePeakDbtp` は有限で −100 未満 (ebur128 は true peak に −inf を返すので、下限値 −150 にする。実測 E11) | 追加 |

## T-107 audio-silence

- チケット: [T-107](../../04-roadmap/tickets/T-107-audio-silence.md) / 要件: FR-5

### `tests/unit/silence.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-107-01 | 正常 | master | `detectSilence(master)` | 1 区間、`startSec` 6.0±0.05、`endSec` 7.0±0.05 | AC |
| TC-107-02 | 回帰 | master と mut_c_delay | 両方を `detectSilence` し開始の差を取る | 差 = 80±20 ms (80ms 遅延 + AAC。実測 +80) | AC |
| TC-107-03 | 正常 | master と clean | 開始・終了の差 | どちらも 0.06 秒以内 (実測 +9ms) | 追加 |
| TC-107-04 | 境界 | master に `volume=0:enable='gte(t,8)'` をかけた素材 (テスト内で作る) | `detectSilence` | 最後の区間の `endSec` = `durationSec`±0.05 | AC |
| TC-107-05 | 境界 | 440Hz のサイン波だけの音声 (テスト内で作る) | `detectSilence` | `[]` | AC |
| TC-107-06 | 境界 | 全区間が無音の音声 | `detectSilence` | 1 区間、`startSec`≈0 (±0.05)、`endSec`≈duration (±0.05)。実測 E12: 0 から 10.005 | 追加 |
| TC-107-07 | 境界 | 0.2 秒だけ無音の音声 | `detectSilence` (d=0.3) | `[]` | 追加 |
| TC-107-08 | 異常 | master から `-an` で作った動画 | `detectSilence` | `AnalysisError` (kind=`INPUT`) | 追加 |
| TC-107-09 | 境界 | 先頭 1 秒が無音の音声 | `detectSilence` | 最初の区間の `startSec` ≈ 0 (±0.05) | 追加 |

## T-108 audio-offset

- チケット: [T-108](../../04-roadmap/tickets/T-108-audio-offset.md) / 要件: FR-6

### `tests/unit/align.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-108-01 | 正常 | master | `estimateOffset(pcm(master), pcm(master))` | offsetMs = 0、corr ≥ 0.9999、silent=false | AC |
| TC-108-02 | 回帰 | 基準 master、対象 mut_c_delay | `estimateOffset(base, target)` | offsetMs = +80±10 (正 = 対象が遅れている) | AC |
| TC-108-03 | 回帰 | 基準 mut_c_delay、対象 master | `estimateOffset` | offsetMs = −80±10 | AC |
| TC-108-04 | 正常 | 基準 master、対象 clean | `estimateOffset` | offsetMs = 0±10、corr ≥ 0.99 (実測 0.9997) | AC |
| TC-108-05 | 回帰 | 基準 master、対象 mut_b_gain | `estimateOffset` | offsetMs = 0、corr ≥ 0.99 (相関は音量に影響されない) | AC |
| TC-108-06 | 回帰 | 基準 master、対象 mut_d_lowbr | `estimateOffset` | offsetMs = 0、corr = 0.979±0.02 (E22) | AC |
| TC-108-07 | 境界 | 全無音の PCM と master の PCM | `estimateOffset` | silent=true、corr=0、offsetMs=0。例外を投げない | AC |
| TC-108-08 | 性能 | 10 秒の PCM 2 本 (8kHz) | `estimateOffset` の実行時間 | 10 秒以内 (実測は単独で約 0.7 秒、`pnpm test` の中では 1.3〜4 秒。E9) | AC |
| TC-108-09 | 境界 | 基準 master、対象は 600ms 遅らせた音声 (maxLagMs=500) | `estimateOffset` | offsetMs の絶対値が 50 より大きく 500 以下 (範囲の端に張り付く。実測 +500)、corr < 0.99 (実測 0.935。500ms はサイン波 440Hz のちょうど 220 周期で、相関が高く出る。E13)。どちらも判定は落ちる | 追加 |
| TC-108-10 | 回帰 | 基準 master、対象は先頭を 80ms 削った音声 | `estimateOffset` | offsetMs = −80±10 (入れ替えではなく実メディアで負の値を確認) | 追加 |
| TC-108-11 | 正常 | 基準 master、対象は 9 秒に切った音声 | `estimateOffset` (引数を入れ替えても) | 例外なく offsetMs = 0±10、corr ≥ 0.99 (実測 0, 0.9996。短い方に合わせて比べる。E14) | 追加 |
| TC-108-12 | 正常 | master | `decodePcm(master)` | 長さ = 80000 サンプル (±1 フレーム分)、`Float32Array` | 追加 |
| TC-108-13 | 正常 | master | `decodePcm(master, { sampleRate: 16000 })` | 長さが 8000Hz の約 2 倍 (160000) | 追加 |
| TC-108-14 | 異常 | 存在しないパス | `decodePcm` | `AnalysisError` (kind=`INPUT`) | 追加 |
| TC-108-15 | 境界 | master の音声を 44.1kHz にした素材 (テスト内で作る) | 両方を 8kHz に変換して `estimateOffset` | offsetMs = 0±10、corr ≥ 0.99 | 追加 |

## T-109 audio-mutations

- チケット: [T-109](../../04-roadmap/tickets/T-109-audio-mutations.md) / 要件: FR-4, FR-5, FR-6

### `tests/unit/audio-mutations.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-109-01 | 正常 | master と clean、golden の閾値 | `audioChecks` | 全チェック合格 (長さの差 +0.005 は 0.1 以内) | AC |
| TC-109-02 | 回帰 | master と mut_b_gain | `audioChecks` | 失敗は `audio.lufsDelta` と `audio.truePeakDelta` だけ | AC |
| TC-109-03 | 回帰 | master と mut_c_delay | `audioChecks` | 失敗は `audio.offset` (+80) と `audio.silence` (開始 +80)。`audio.corr` と `audio.lufsDelta` は合格 | AC |
| TC-109-04 | 回帰 | master と mut_d_lowbr | `audioChecks` | `audio.corr` (0.979) が失敗。`audio.lufsDelta` と `audio.truePeakDelta` は合格 (音量では検知できない) | AC |
| TC-109-05 | 正常 | 任意の結果 | `audioChecks` の戻り値 | 各要素が `{ id, pass, actual, limit, reason? }`。ID は analysis-spec 5.1 の音声分 (`audio.lufsDelta` `audio.truePeakDelta` `audio.duration` `audio.silence` `audio.offset` `audio.corr`) だけ | AC |
| TC-109-06 | 異常 | 対象が全無音 | `audioChecks` | `audio.corr` が失敗し `reason` = `silent-input` | AC |
| TC-109-07 | 境界 | master と mut_d_lowbr、master の閾値 (corrMin 0.95) | `audioChecks` | `audio.corr` は合格 (0.979 ≥ 0.95)。golden との違いの記録 | 追加 |
| TC-109-08 | 境界 | 合成の metrics (ffmpeg 不要)。各閾値と同じ値 | `audioChecks` | 全て合格 (下限は ≥、上限は ≤) | 追加 |
| TC-109-09 | 境界 | 合成の metrics。基準 1 区間、対象 0 区間 | `audioChecks` | `audio.silence` が失敗、reason = `silence count mismatch` | 追加 |
| TC-109-10 | 境界 | 合成の metrics。差 = durationTolSec と +0.001 | `audioChecks` | ちょうどは合格、+0.001 は `audio.duration` が失敗 | 追加 |

