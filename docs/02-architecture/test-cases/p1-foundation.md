# テストケース: P1: 素材とラッパー (T-101, T-102)

種別の凡例と ID の規則は [README.md](README.md)。「条件」が **AC** のケースは、チケットの受け入れ条件に直結する (チケット側の条件に `(TC-…)` で対応付けてある)。「追加」は条件には書かれていないが、境界・異常・安全などを押さえるためのケース。※は、実測して期待値を確定する (E11 以降に追記)。

## T-101 fixtures

- チケット: [T-101](../../04-roadmap/tickets/T-101-fixtures.md) / 要件: FR-10, NFR-1

### `tests/unit/fixtures.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-101-01 | 正常 | `pnpm fixtures` 実行後 | `fixtures/` を列挙 | `master` `clean` `mut_a_frame` `mut_b_gain` `mut_c_delay` `mut_d_lowbr` の `.mp4` がある | AC |
| TC-101-02 | 正常 | master.mp4 | ffprobe | 映像は h264、640x360、30fps、300 フレーム、長さ 10.0±0.01 秒 | AC |
| TC-101-03 | 正常 | master.mp4 | ffprobe | 音声は aac、48000Hz、2ch、長さ 10.0±0.01 秒 | AC |
| TC-101-04 | 正常 | master.mp4 | `signalstats` の YAVG を全フレームで取る | YAVG ≥ 200 のフレームがちょうど 1 つ、その `pts_time` = 0.5 (他は 122.8〜125.5) | AC |
| TC-101-05 | 正常 | master.mp4 | `silencedetect=noise=-50dB:d=0.3` | 検出は 1 区間、開始 6.0±0.05、終了 7.0±0.05 | AC |
| TC-101-06 | 決定性 | 同じマシン・同じ ffmpeg | master を 2 回生成し、映像と音声を別々に md5 (`-f md5`) | 映像どうし、音声どうしが一致 (コンテナ全体の md5 ではなくストリームで比べる) | AC |
| TC-101-07 | 正常 | mut_b_gain / mut_c_delay (映像は `-c:v copy`) | 映像ストリームの md5 | どちらも master と一致 | AC |
| TC-101-08 | 正常 | mut_a_frame (音声は `-c:a copy`) | 音声ストリームの md5 | master と一致 | 追加 |
| TC-101-09 | 境界 | `fixtures/` が既にある | `pnpm fixtures` をもう一度実行 | エラーなく終わり、各ストリームの md5 が 1 回目と同じ | 追加 |

## T-102 ffmpeg-wrapper

- チケット: [T-102](../../04-roadmap/tickets/T-102-ffmpeg-wrapper.md) / 要件: NFR-2, NFR-6

### `tests/unit/ffmpeg.test.ts`

| ID | 種別 | 前提 (Given) | 操作 (When) | 期待 (Then) | 条件 |
|---|---|---|---|---|---|
| TC-102-01 | 正常 | ffmpeg が PATH にある | `run(["-version"])` | stdout に `ffmpeg version` を含む | 追加 |
| TC-102-02 | 異常 | 不正なオプション (`-no-such-option`) | `run([...])` | `AnalysisError` (kind=`EXEC`) が投げられ、`args` `exitCode` (≠0) `stderr` を持つ | AC |
| TC-102-03 | 異常 | PATH を空にした環境 | `run(["-version"])` | `AnalysisError` (kind=`ENV`) | AC |
| TC-102-04 | 異常 | 存在しないパス | `probe(path)` | `AnalysisError` (kind=`INPUT`) | AC |
| TC-102-05 | 正常 | master | `probe(master)` | `durationSec` = 10.0±0.01 | AC |
| TC-102-06 | 正常 | master | `probe(master)` | `video` = 640x360・fps 30・300 フレーム | AC |
| TC-102-07 | 正常 | master | `probe(master)` | `audio` = sampleRate 48000・channels 2 | AC |
| TC-102-08 | 境界 | master から `-an` で作った動画 | `probe` | `audio` は undefined、`video` はある | AC |
| TC-102-09 | 境界 | master から `-vn` で作った音声ファイル | `probe` | `video` は undefined、`audio` はある | AC |
| TC-102-10 | 安全 | ファイル名が `a;touch PWNED`、`$(touch PWNED)`、`` `touch PWNED` `` (it.each) | `probe(name)` | INPUT エラーになり、`PWNED` ファイルは作られない (シェルを通していない) | AC |
| TC-102-11 | 正常 | `my video 日本語.mp4` にコピーした master | `probe` | 正しく読める (長さ 10.0±0.01) | 追加 |
| TC-102-12 | 正常 | ffmpeg が PATH にある | `ffmpegVersion()` | 数字.数字 で始まる文字列 (例 8.0.1)。メジャーバージョンは固定しない (brew に 9.1 が出ているため) | AC |
| TC-102-13 | 境界 | 長く走る ffmpeg (`-f lavfi -i testsrc2 -t 60 -f null -`) | `run(args, { timeoutMs: 200 })` | 約 0.2 秒で `EXEC` (reason に timeout)。プロセスが残らない | 追加 |

