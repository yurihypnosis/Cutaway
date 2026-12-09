# テストケース: P1: 映像 (T-103, T-104, T-105)

種別の凡例と ID の規則は [README.md](README.md)。「条件」が **AC** のケースは、チケットの受け入れ条件に直結する (チケット側の条件に `(TC-…)` で対応付けてある)。「追加」は条件には書かれていないが、境界・異常・安全などを押さえるためのケース。※は、実測して期待値を確定する (E11 以降に追記)。

## T-103 frame-extraction

- チケット: [T-103](../../04-roadmap/tickets/T-103-frame-extraction.md) / 要件: FR-1

### `tests/unit/frames.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-103-01 | 正常 | master | `extractFrame(master, 0.5, out)` | 出力 PNG の YAVG ≥ 200 | AC |
| TC-103-02 | 境界 | master | `extractFrame(master, 0.4667, out)` | YAVG < 200 (`-ss` が次のフレームを返す問題の回避を確認。実測 E4) | AC |
| TC-103-03 | 境界 | master | `extractFrame(master, 0.5333, out)` | YAVG < 200 | AC |
| TC-103-04 | 正常 | master | 任意の t で抽出 | PNG の幅 640、高さ 360 | AC |
| TC-103-05 | 境界 | master | `extractFrame(master, 99, a)` と `extractFrame(master, 9.9667, b)` | エラーにならず、2 枚が同一 (画素が一致) | AC |
| TC-103-06 | 異常 | master | `extractFrame(master, -1, out)` | `AnalysisError` (kind=`INPUT`) | AC |
| TC-103-07 | 境界 | master | `extractFrame(master, 0, out)` | エラーにならず PNG ができる | 追加 |
| TC-103-08 | 異常 | 存在しないパス | `extractFrame` | `AnalysisError` (kind=`INPUT`) | 追加 |
| TC-103-09 | 正常 | 存在しないディレクトリ配下の出力パス | `extractFrame` | ディレクトリが作られ PNG ができる | 追加 |
| TC-103-10 | 正常 | master | t=3.0 と t=3.0333 を抽出 | 2 枚の画素が一致しない (`testsrc2` はフレームごとに変わる) | 追加 |

## T-104 video-ssim

- チケット: [T-104](../../04-roadmap/tickets/T-104-video-ssim.md) / 要件: FR-2, FR-3

### `tests/unit/video-compare.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-104-01 | 正常 | master | `compareFramesAt(master, master, [1..9])` | 9 サンプル全ての SSIM ≥ 0.9999 | AC |
| TC-104-02 | 正常 | mut_a と master の t=3 の PNG | `frameSsim(masterPng, mutPng)` | 0.67±0.02 (yuv420p に揃えた値。実測 E5: 0.6706) | AC |
| TC-104-03 | 回帰 | master と mut_a_frame | `compareFramesAt(master, mut_a, [1..9])` | 9 サンプルを返し、t=3 だけ < 0.7、他は全て ≥ 0.99 | AC |
| TC-104-04 | 正常 | ssimMin=0.99 で mut_a を比較 | `compareFramesAt(..., { outDir })` | `diff/t-0003.000.png` と基準・対象のフレームが保存され、合格した時刻のファイルは無い | AC |
| TC-104-05 | 正常 | 上の diff | PNG の寸法 | 640x360 | 追加 |
| TC-104-06 | 正常 | master と mut_a_frame、画面全体をマスク | `compareFramesAt(..., { masks: [全面] }, t=3)` | SSIM = 1.0 (両方を同じ黒で塗るため) | AC |
| TC-104-07 | 正常 | master と mut_a_frame、t=3 | マスクなし / 左半分マスクで比べる | 左半分マスクの SSIM > マスクなしの SSIM | AC |
| TC-104-08 | 境界 | master を 320x180 にした動画 (テスト内で作る) | `compareFramesAt(master, small, [1..9])` | エラーにならず SSIM は 0〜1。保存した画像の寸法は基準 (640x360) | AC |
| TC-104-09 | 回帰 | master と mut_a_frame | `scanAllFrames(master, mut_a, 0.99)` | 区間が 1 つ。`fromSec`≈3.0、`toSec`≈3.0、`minSsim`≈0.668 (±0.02) | AC |
| TC-104-10 | 正常 | master と clean | `scanAllFrames(master, clean, 0.99)` | 区間は空。`minSsim`≈0.9973 (±0.002) | AC |
| TC-104-11 | 異常 | master と 25fps に変換した動画 | `scanAllFrames` | `AnalysisError` (kind=`INPUT`、理由に format) | AC |
| TC-104-12 | 異常 | master と 320x180 の動画 | `scanAllFrames` | `AnalysisError` (kind=`INPUT`) | 追加 |
| TC-104-13 | 境界 | master | `compareFramesAt(master, master, [])` | 空配列。エラーにならない | 追加 |
| TC-104-14 | 境界 | master | `compareFramesAt(master, master, [99])` | 1 サンプル。`t`=99、`frameIndex`=299、SSIM ≥ 0.9999 | 追加 |
| TC-104-15 | 正常 | master | `compareFramesAt(master, master, [3.0])` | `frameIndex` = 90 | 追加 |
| TC-104-16 | 境界 | master の t=3.0 から 2 フレームを赤にした動画 (テスト内で作る) | `scanAllFrames(master, mutX, 0.99)` | 区間が 1 つ (3.0〜3.033) | 追加 |
| TC-104-17 | 境界 | t=3.0 の 2 フレームと t=6.0 の 1 フレームを破壊した動画 (上と同じ素材) | `scanAllFrames(master, mutX, 0.99)` | 区間が 2 つ (≈3.0〜3.033 と ≈6.0) | 追加 |

## T-105 video-mutations

- チケット: [T-105](../../04-roadmap/tickets/T-105-video-mutations.md) / 要件: FR-2

### `tests/unit/video-mutations.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-105-01 | 正常 | master と clean、golden の ssimMin=0.99 | `compareFramesAt` | 全サンプルが閾値以上 (実測の最小 0.9997) | AC |
| TC-105-02 | 正常 | master と clean | `scanAllFrames(…, 0.99)` | 区間なし | AC |
| TC-105-03 | 回帰 | master と mut_a_frame | t=1..9 をサンプルし `videoChecks` | 失敗は `video.ssim@3.000` だけ | AC |
| TC-105-04 | 回帰 | master と mut_a_frame | `scanAllFrames` | 区間 1 つ、`fromSec`≈3.0 | AC |
| TC-105-05 | 回帰 | master と mut_a_frame、時刻 [1, 2, 4] のみ | サンプルと scan の両方 | `video.ssim@*` は全て合格、`video.scan` だけ失敗 | AC |
| TC-105-06 | 回帰 | master と mut_d_lowbr | t=1..9 をサンプル | t=3 は 0.95±0.02、t=5 は 0.95±0.02 で、どちらも < 0.99 (実測 PNG ペア 0.9496 / 0.9441。全フレーム stats の 0.9345 / 0.9306 より約 0.015 高い。E15) | AC |
| TC-105-07 | 正常 | master と mut_d_lowbr | t=0.5 をサンプル | SSIM ≥ 0.99 (閃光は平坦で低ビットレートでも崩れない。検知の確認に t=0.5 を使わない理由の記録) | 追加 |
| TC-105-08 | 正常 | mut_b_gain / mut_c_delay (it.each) | t=1..9 をサンプル | 全サンプルが 1.0 (≥ 0.9999) | AC |
| TC-105-09 | 正常 | サンプル t=3.0 と scan あり | `videoChecks(...)` | ID は `video.ssim@3.000` と `video.scan` (時刻は小数 3 桁)。各要素が `{ id, pass, actual, limit, reason? }` | 追加 |
| TC-105-10 | 境界 | 合成のサンプル (SSIM=0.99、ssimMin=0.99。ffmpeg 不要) | `videoChecks` | `video.ssim@t` は合格 | 追加 |
| TC-105-11 | 正常 | (a) 区間あり (b) 区間なし (c) frameScan 無効 | `videoChecks` | (a) `video.scan` が失敗 (b) 合格 (c) `video.scan` が出ない | 追加 |

