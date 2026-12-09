# 実測ログ

2026-12-09 に手元で測った結果。[analysis-spec.md](../02-architecture/analysis-spec.md) の既定閾値と [test-strategy.md](../02-architecture/test-strategy.md) の期待値の根拠になる。

- 環境: macOS (Darwin 24.5, arm64) / ffmpeg 8.0.1 (Homebrew) / Node v24.18.0
- 素材: [test-strategy.md](../02-architecture/test-strategy.md) の仕様 (master と変異素材 4 種 + clean) を `scripts/make-fixtures.sh` (T-101) で生成して測った。最初はリポジトリ外の作業ディレクトリで測り、T-101 で測り直した (E1 の末尾に違いを記録)。
- 再現: 生成スクリプトで作った素材で測り直した (E2・E3 の表はこの値)。ffmpeg のバージョンが変わって数値がずれたら、このファイルと閾値を更新する。
- 比較の向き: 全て「対象 vs master」。映像は master を基準 (ref) にした。

## E1 素材生成は決定的
`-fflags +bitexact -flags:v +bitexact -flags:a +bitexact -map_metadata -1` を付けて master を 2 回生成したところ、ファイルの md5 が一致 (`e90c226c…`)。映像・音声ストリーム単体の md5 も一致。
- 結論: 同じマシン・同じ ffmpeg なら素材はバイト単位で同一になる。ただし ffmpeg のバージョンが変わると変わりうるので、テストはハッシュではなく指標の範囲で判定する (NFR-1)。
- **mut_d だけは、既定のままだと毎回違う (T-101 で分かった)。** ABR + VBV (`-b:v 100k -maxrate 100k -bufsize 200k`) の x264 は、スレッド数でレート制御の結果が変わる。3 回生成して映像の md5 が 3 回とも別だった。`-threads 1` を付けると 3 回とも一致する。`make-fixtures.sh` は mut_d だけシングルスレッドにしている (CRF の他の素材は影響なし)。最初の測定の mut_d は、この非決定的なエンコードの 1 サンプルだった。
- 測り直し (T-101): 生成スクリプトで作り直した素材で E2・E3 を測り直した。映像は clean / mut_a / mut_b / mut_c が前と同一 (SSIM も同じ)。違いは 2 つ。(1) mut_d の映像が変わった (t=3 が 0.9100 → 0.9345、最小が 0.8878 → 0.8978)。(2) master の音声ストリームが前の素材と一致しない (AAC のエンコード結果の微差。原因は特定していない。E1 の md5 `e90c226c…` は今回の生成物と一致する)。そのため true peak が −13.7 → −13.9、mut_c の無音開始の遅れが +92 → +80 ms になった。いずれも判定の向きは変わらない。

## E2 音声指標 (対象 vs master)
測り方: LUFS と true peak は `ebur128=peak=true`、無音は `silencedetect=noise=-50dB:d=0.3`、長さは ffprobe。オフセットと相関は E9 のプロトタイプ。

| 素材 | integrated LUFS | true peak (dBTP) | 長さ (秒) | 無音区間 (秒) | offset (ms) | corr |
|---|---|---|---|---|---|---|
| master | -21.7 | -13.9 | 10.000 | 6.016 – 7.019 | 0 | 1.0000 |
| clean | -21.7 | -13.9 | 10.005 | 6.023 – 7.019 | 0 | 0.9997 |
| mut_b_gain (+6dB) | -15.7 | -7.9 | 10.005 | 6.030 – 7.019 | 0 | 0.9998 |
| mut_c_delay (80ms) | -21.7 | -13.8 | 10.000 | 6.096 – 7.099 | +80 | 0.9993 |
| mut_d_lowbr (24kbps AAC) | -21.3 | -12.9 | 10.005 | 6.032 – 7.018 | 0 | 0.9573 |

分かったこと:
- 音量 +6dB は LUFS で +6.0、true peak で +5.9。はっきり検知できる。
- 低ビットレート再エンコード (d) は LUFS が +0.4、true peak が +1.0 (0.97) しか動かない。**音量の指標では検知できず、波形相関 (corr 0.9573) で検知する。** ただし true peak の +0.97 は、`golden` の上限 1.0 まで 0.03 dB しかなかった。そのため上限を 1.5 に緩めた (2026-12-09 決定、E11 と [Q7](../05-risks/open-questions.md))。
- 80ms 遅延は offset が +80 ms でぴったり。相関は 0.9993 のままなので、相関だけでは遅延に気付けない。
- AAC の再エンコードだけで、長さが +5ms、無音の開始が +7ms (clean) 〜 +16ms (mut_d) ずれる。**無音境界と長さには許容幅が必要。**

## E3 映像 SSIM (対象 vs master, 全フレーム, yuv の All)
| 素材 | 最小 (フレーム) | 平均 | t=0.5 | t=3.0 | t=5.0 |
|---|---|---|---|---|---|
| clean | 0.9973 (n=300) | 0.9986 | 1.0000 | 0.9996 | 0.9997 |
| mut_a_frame (t=3.0 の 1 フレームを赤に) | 0.6679 (n=91) | 0.9975 | 1.0000 | **0.6679** | 0.9997 |
| mut_b_gain / mut_c_delay (映像はコピー) | 1.0000 | 1.0000 | 1.0000 | 1.0000 | 1.0000 |
| mut_d_lowbr (100kbps) | 0.8978 (n=222) | 0.9286 | 1.0000 | **0.9345** | **0.9306** |

- n は 1 始まり。**t 秒のフレームは n = round(t × fps) + 1**。
- t=0.5 は白い閃光フレームで、平坦なので低ビットレートでも SSIM がほぼ 1 になる。**t=0.5 は (d) の検知に使えない。** 検知の確認は t=3.0 などで行う。
- 1 フレームだけの破壊は、**そのフレームをサンプルしないと** 見逃す。1 秒刻みのサンプルでは t=3.0 に当たったが、3.4 秒なら外れる。全フレームスキャン (FR-3) を用意する理由。
- PSNR (平均) は mut_d で 29.8 dB。判定には SSIM を使い、PSNR は参考値にとどめる (ADR-0002)。

## E4 フレーム抽出の規則
`ffmpeg -ss <t> -i file -frames:v 1` は「pts が t 以上の最初のフレーム」を返す。
- t=0.4667 を指定すると、本来は 14 番目のフレーム (0.46667) のはずだが、0.4667 より小さいので飛ばされ、15 番目の閃光フレーム (0.5) が返った。
- **対策: `-ss (t − 0.5/fps)` を使う** (analysis-spec 1.2)。T-103 で閃光フレームを使って確かめる。

## E5 SSIM の正規化
同じ 2 フレーム (mut_a の t=3.0 と master の t=3.0) の SSIM:
| 計算方法 | SSIM |
|---|---|
| PNG どうしを RGB のまま `ssim` | 0.4182 |
| PNG どうしを `format=yuv420p` に揃えて `ssim` | 0.6706 |
| 動画全体の `stats_file` (yuv) の n=91 | 0.6679 |
- 結論: RGB のまま比べると値が大きく違う。**SSIM は常に yuv420p に揃えて計算する** (ADR-0007)。そうすると PNG どうし (0.6706) と動画の stats (0.6679) がほぼ一致する (差 0.003。ただし赤い 1 フレームの場合。低ビットレートでは PNG ペアが約 0.015 高い、E15)。

## E6 解像度と fps が違う録画の影響
master を 960x540 / 25fps の VP9 (webm) に変換し、640x360 / 30fps に戻して全フレーム SSIM を取った: 平均 0.9709、最小 0.6260。
- fps の変換でフレームが重複・欠落し、ずれたフレームどうしを比べてしまう。
- 結論: **fps 変換はせず、各ファイルから時刻 t のフレームを別々に抽出して比べる** (フレームペア方式、ADR-0007)。解像度の違いは baseline 側に合わせて `scale` する。全フレームスキャンは解像度・fps が同じときだけ使う。

## E7 閃光フレームの検出
`signalstats` の YAVG (輝度の平均) を全フレームで見た: 通常フレームは 122.8 – 125.5、閃光フレームは 235 (1 フレームだけ)。
- 結論: **YAVG ≥ 200 の最初のフレーム**を同期マーカーとする (analysis-spec 4)。
- 音声側のビープ検出は、`silencedetect` では使えなかった (ノイズ床が高く全区間が「無音でない」扱い)。音声のずれは相互相関で測る。

## E8 差分画像
`blend=all_mode=difference,eq=contrast=4` で、2 枚の PNG から差分画像 (約 20KB) を作れた。

## E9 相互相関のプロトタイプ
8kHz mono / f32 に変換した PCM で、ラグ ±500ms を総当たりし、正規化相関 r = Σxy / √(ΣxΣy) が最大のラグを採用した (Node の素朴な二重ループ)。
- 10 秒の素材 1 組で約 0.7 秒。分解能は 0.125ms (1 サンプル)。
- 結果は E2 の offset / corr の列のとおり。
- 結論: MVP は素朴な総当たりで足りる。60 秒を超えるような長い素材では FFT 化を検討する (ADR-0006)。
- 注意: 合成素材はピンクノイズ (seed 固定) が入っているので、相関のピークが鋭く有利。ただし音の大半は 440Hz のサイン波 (E13) で、真のラグ以外でも相関が 0.9 前後になる。実際の音声 (音楽・ナレーション) での精度は未検証 (Q6)。
- 注意: 8kHz にしているので 4kHz 以下の帯域しか見ていない。

## E10 不採用: `apsnr`
`apsnr` (ffmpeg の音声 PSNR) は、clean / gain / delay / lowbr のどれも 165 – 172 dB で、区別できなかった。
- 結論: 音声の類似度は自前の正規化相関 (corr) を使う。

## E11 音量の測り方: 全無音と Summary の丸め (T-106)
測り方 1: `ebur128=peak=true` の Summary (stderr)。測り方 2: `ebur128=peak=true:metadata=1,ametadata=print:file=-` の最後の `lavfi.r128.I` と `lavfi.r128.true_peaks_ch*` (線形)。

全区間が無音の音声 (`anullsrc` 10 秒、wav と AAC の両方) の Summary:
| 項目 | 値 |
|---|---|
| Integrated loudness `I:` | −70.0 LUFS (下限で止まる) |
| True peak `Peak:` | **−inf dBFS** (有限の値は返らない) |
| `lavfi.r128.true_peaks_ch*` | 0.000 (線形) |
- 例外は出ない。ただし true peak は有限でない。そのまま JSON に書くと `null` になり、無音どうしの差 (−inf − (−inf)) は NaN になって判定できない。
- 結論: **true peak (線形) が 0 のときは、有限の下限値 −150 dBTP にする** (`TRUE_PEAK_FLOOR_DBTP`)。LUFS は −70.0 のまま使う。基準が無音で対象が有音 (またはその逆) なら、差が大きく出て落ちる。

Summary は小数 1 桁、`metadata=1` は LUFS が小数 3 桁、true peak が線形で 3 桁 (dB にすると ±0.02 dB)。同じ素材の測り比べ:
| 素材 | I (Summary / metadata) | true peak dBTP (Summary / metadata) |
|---|---|---|
| master | −21.7 / −21.686 | −13.9 / −13.85 |
| clean | −21.7 / −21.694 | −13.9 / −13.89 |
| mut_b_gain | −15.7 / −15.688 | −7.9 / −7.92 |
| mut_c_delay | −21.7 / −21.726 | −13.8 / −13.85 |
| mut_d_lowbr | −21.3 / −21.308 | −12.9 / −12.88 |
- mut_d の true peak の差は、metadata で **+0.97 dB** (E2 の値)。Summary どうしの差は +1.0 で、浮動小数の誤差 (13.9 − 12.9 = 1.0000000000000004) で `golden` の上限 1.0 を超えてしまう。metadata の 0.97 でも余裕は 0.03 dB しかなく、ffmpeg のバージョンで動きうる。**そのため `golden` の `truePeakDeltaMax` を 1.0 から 1.5 に緩める** (2026-12-09 決定)。+6dB の gain は +5.9 で、1.5 でも落ちる。mut_d は 0.97 で、余裕が 0.53 dB になる。`master` の 2.0 以下なので、golden が master より緩くなることはない。
- 結論: **音量は `metadata=1` の値で測る** (analysis-spec 3.1)。E2 の表の LUFS・true peak は Summary 由来の丸めた値で、判定の向きは変わらない。

## E12 無音検出の端: 全無音・先頭・末尾・短い無音 (T-107)
`silencedetect=noise=-50dB:d=0.3` を、テスト用に作った音声 (440Hz のサイン波 10 秒、`anullsrc`) で測った。
| 素材 | 検出された区間 (秒) |
|---|---|
| 全区間が無音 (AAC) | 0 – 10.005 (1 区間。長さは 10.005) |
| 全区間が無音 (wav) | 0 – 10.000 |
| 先頭 1 秒が無音 | 0 – 1.003 |
| master に 8 秒以降の無音を足した (AAC) | 6.023 – 7.019 と 8.000 – 10.005 (長さは 10.005) |
| サイン波だけ | 区間なし |
| 4.0 – 4.2 秒の無音 (0.2 秒) | 区間なし (0.3 秒未満) |
- **無音が最後まで続くときも `silence_end` が出て、値は長さと同じ。** 全無音は `[0, duration]` の 1 区間になる。AAC は長さが +5 ms 延びるので、`endSec` は 10.005 (許容幅 0.05 で足りる)。
- 開始は 0 または正の値で出た。念のため、負の値が出たら 0 に丸める。
- 結論: 全無音 (TC-107-06) は `[0, duration]` の 1 区間。出なかったときの保険として、終わりの無い区間は `end = duration` にする (analysis-spec 3.3 のとおり)。

## E13 探索範囲を超えるずれ (600ms 遅れ、maxLagMs=500) (T-108)
master を `adelay=600:all=1,atrim=0:10` で 600ms 遅らせた音声を対象にして、E9 と同じ方法で測った。
| ラグ | 相関 |
|---|---|
| +600 ms (真のラグ。範囲の外) | 0.9991 |
| +500 ms (範囲の端) | **0.935** |
| +499.9 ms | 0.880 |
| +499.4 ms | −0.147 |
| +250 ms | 0.896 |
| 0 ms | 0.855 |
- 結果: offsetMs = **+500 (端に張り付く)**、corr = **0.935**。「corr が 0.5 未満に下がる」という想定は外れた。
- 原因: master の音声は、440Hz のサイン波 (RMS −21 dB) がピンクノイズ (−34 dB) より約 13 dB 優勢。サイン波は 2.27 ms 周期で相関が戻るので、500 ms (ちょうど 220 周期) や 250 ms でも 0.9 前後になる。ピンクノイズが、真のラグを 1.0 に、その他を 0.9 前後に分ける。
- 判定への影響: offsetMs = +500 は `offsetMsMax` (20 / 50) を超え、corr 0.935 は `corrMin` (0.99 / 0.95) を下回る。**範囲外のずれも、両方のプロファイルで落ちる。** 範囲外のずれを「ずれ量」としては測れず、端の値になる。
- 結論: TC-108-09 は「オフセットの絶対値が 50 超 500 以下、corr < 0.99」で確定する。合成素材の相関は、音が周期的なので高く出やすい。実際の音声での精度は Q6。

## E14 長さの違う音声 (9 秒 vs 10 秒) (T-108)
master を `-t 9` で 9 秒に切った音声と、master を比べた (引数の入れ替えも)。
- 結果: どちらも offsetMs = 0、corr = 0.9996。例外は出ない。
- 方法: 短い方の長さに合わせ、重なる区間だけで相関を取る (analysis-spec 3.4 のとおり)。長さの差は `audio.duration` が別に見る。
- 結論: TC-108-11 は「offsetMs = 0±10、corr ≥ 0.99」で確定する。

## E15 低ビットレート (mut_d) の SSIM: PNG ペアと全フレーム stats (T-105)
mut_d の映像 (100kbps) を、判定に使う PNG ペア方式 (`compareFramesAt`) と、全フレームの stats (E3 と同じ測り方) で比べた。stats の t 秒は n = round(t × fps) + 1。
| t | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 |
|---|---|---|---|---|---|---|---|---|---|
| PNG ペア | 0.9632 | 0.9597 | 0.9496 | 0.9503 | 0.9441 | 0.9466 | 0.9318 | 0.9463 | 0.9481 |
| 全フレーム stats | 0.9532 | 0.9457 | 0.9345 | 0.9382 | 0.9306 | 0.9341 | 0.9186 | 0.9337 | 0.9363 |
- **PNG ペアの方が約 0.015 高い。** E5 の「PNG ペアと stats は差 0.003」は、赤い 1 フレーム (mut_a) の場合で、低ビットレートでは当てはまらない。PNG は RGB なので、デコード後の yuv420p を RGB に往復した分、色差のブロックノイズがならされるため (原因の切り分けはしていない)。
- 判定 (`video.ssim@t`) は PNG ペアの値を使うので、期待値は PNG ペアの値で書く。**mut_d の t=3 は 0.950、t=5 は 0.944** (「0.93 付近」は stats の値)。
- golden (0.99) は 9 サンプル全てが落ちる。master (0.95) は t=3 (0.9496)・t=5〜9 が落ち、t=1・2・4 は通る。**t=3 は master の閾値の境界 (差 0.0004)** なので、master で mut_d の検知を確かめるときは、特定の 1 時刻ではなく「どれかが落ちる」で書く。
- 結論: TC-105-06 は「t=3 と t=5 が 0.95±0.02 で、どちらも < 0.99」にする。

## E16 実 Chrome での captureStream / canvas の可否 (T-201)
自前の `tests/web/fixtures/player.html` (同一オリジンの HTTP サーバ経由で `fixtures/master.mp4` を再生) で、B 方式 (`video.captureStream()` + `MediaRecorder`、3 秒) と A 方式 (canvas の `drawImage` + `toDataURL`) を、`pnpm test:web` の TC-201-01〜04 で測った。結果の生データは実行ごとに `artifacts/spike/t-201-result.json` に出る。
- 環境: Google Chrome 158.0.8127.108 (`channel: "chrome"`)、Playwright 1.65.2、起動フラグ `--autoplay-policy=no-user-gesture-required` (Playwright の既定の `--mute-audio` も付く)。

| 項目 | headed | headless |
|---|---|---|
| `captureStream()` のトラック | 映像 1 + 音声 1 | 映像 1 + 音声 1 |
| 録画の形式 (候補のうち最初に使えたもの) | `video/webm;codecs=vp9,opus` | 同じ |
| `isTypeSupported`: vp9,opus / vp8,opus / webm / mp4 | 全て true | 全て true |
| 録画のサイズ (3 秒) | 約 585 KB | 約 585 KB (628 KB の回もあり) |
| webm の映像 / 音声 | VP9 640x360 / Opus 48kHz 2ch | 同じ |
| デコードした長さ (映像 / 音声) | 3.03 / 3.00 秒 (2.94 の回もあり) | 3.03 / 3.00 秒 |
| 音声の平均音量 (volumedetect) | −23.8 dB (master は −24.3 dB) | −23.8 dB |
| canvas `toDataURL` | 成功 (640x360) | 成功 (640x360) |

- **B 方式は、headed でも headless でも使える。** 映像と音声が同じ録画に入り、音声は無音ではない (master の −24.3 dB に対し −23.8 dB)。ただしこれは、無変換の再生を録ったとき (MediaRecorder で VP9 / Opus に再エンコードされる) の値で、master との比較の数値は T-203 で測る。
- **A 方式 (canvas) は、同一オリジンなら汚染されない。** 配信は `file://` でなく HTTP サーバにした (`file://` は試していない。汚染の有無は未確認)。クロスオリジンや DRM の動画は未確認 (Q1 の後)。
- **MediaRecorder の webm は format に duration を持たない。** `ffprobe` の `format.duration` が N/A になり、`probe` の `durationSec` は **0** を返す (ストリーム・フレーム数・音声の有無は読める)。実際にデコードすると 3.0 秒・90 フレーム。T-203 の「長さ 5±0.5 秒」(TC-203-01) と `probe` で読めること (TC-203-02) に影響する。対処は T-203 の前に決める (候補: `probe` が長さ不明のときデコードして測る / 録画を `ffmpeg -c copy` で詰め直す)。
- ffprobe は、この webm で `Error parsing Opus packet header.` を 1 回出すが、音声は最後までデコードでき、音量も正常だった (原因は切り分けていない)。
- **muted でも captureStream の音声は録れる。** `video.muted = true` で録っても、音声は −23.8 dB で同じだった。
- **自動再生は、起動フラグ無しでも通った** (音あり・muted の両方、headed・headless とも)。Playwright は既定で `--mute-audio` を付けるので、それが効いている可能性はあるが、切り分けていない。`playwright.config.ts` のフラグは念のため残す。
- 結論: ADR-0003 の B 方式は採用できる。T-204 (フォールバック) は不要。TC-201-01〜04 は上の値で確定する。

## E17 seek-sample (A 方式) の決定性・速度・ffmpeg との差 (T-202)
`sampleFrames` (`src/capture/seek-sample.ts`) を、同じ環境 (Chrome 158.0.8127.108、headed、`player.html` + `master.mp4`) で測った。
- **rVFC は seek の前に張る。** `seeked` の後で `requestVideoFrameCallback` を張ると、フレームが `seeked` とほぼ同時 (数 ms 以内) に提示されて取りこぼし、5 秒待っても来ない。seek の前に張ると `mediaTime` が来る。同じ位置への seek では新しいフレームが出ないので、`seeked` の後 200 ms の猶予で打ち切り、すでに描かれているフレームを使う。
- **フレームの時刻**: `currentTime = t + 0.001` で seek すると、t = 0.5, 1〜9 の全てで rVFC の `mediaTime` が t と一致した (1 つ前・後のフレームに落ちない)。
- **速度**: t=1〜9 の 9 サンプルが 0.15〜0.19 秒 (3 回: 0.19 / 0.145 / 0.151)。実時間再生の 9 秒の約 1/50。
- **決定性**: 同じ t を 2 回取った 2 枚の SSIM ≥ 0.9999 (TC-202-01)。t=0.5 の YAVG ≥ 200 (閃光)。PNG は 640x360。
- **Chrome の canvas と ffmpeg の `extractFrame` (同じ t) の SSIM**: t=1〜9 で 0.9944〜0.9945 (9 点のばらつきは 0.0001)。同じ映像でも 1 にならない。Chrome のデコード後の色変換 (YUV → RGB の係数・丸め) が ffmpeg と違うためと考えられる (原因の切り分けはしていない)。
  - 影響: baseline (ffmpeg で取り出したフレーム) と Chrome で取ったフレームを混ぜて比べると、それだけで約 0.0055 下がる。`golden` の `ssimMin` 0.99 までの余裕は 0.0045 しかない。baseline も同じ経路 (`sampleFrames`) で取れば、この差は出ない (T-205 で検討)。
- 結論: TC-202-01〜04 は上の値で確定する。

## 結論と反映先
| 結論 | 反映先 |
|---|---|
| 低ビットレートは音量では検知できず、corr と映像 SSIM で検知する | test-strategy の期待値表、T-109 |
| 1 フレーム破壊は、サンプル外だと見逃す | analysis-spec 2.5 (全フレームスキャン)、FR-3、T-104 |
| `-ss` は「t 以上の最初のフレーム」なので半フレーム引く | analysis-spec 1.2、T-103 |
| SSIM は yuv420p に揃える | ADR-0007、analysis-spec 2.2 |
| fps 変換はせず時刻で抽出して比べる | ADR-0007、analysis-spec 2.2 |
| 無音境界・長さには許容幅が要る | analysis-spec 5 (silenceTolMs / durationTolSec) |
| 閃光フレームは YAVG ≥ 200 で検出できる | analysis-spec 4、T-111 |
| `apsnr` は使えない | ADR-0002 |
| 実際の音声での相関精度は未検証 | open-questions Q6 |
| 範囲外のずれ (600ms) は端 (+500) に張り付き、corr は 0.935 と高めに出るが、offset と corr の両方の判定で落ちる | analysis-spec 3.4、T-108 |
| 低ビットレートの SSIM は、判定に使う PNG ペアの方が stats より約 0.015 高い (t=3 で 0.950、t=5 で 0.944)。master の ssimMin 0.95 では t=3 が境界 | analysis-spec 5.2、test-strategy、TC-105-06 |
| `golden` の `truePeakDeltaMax` は 1.5 (mut_d の +0.97 に 0.53 dB の余裕) | analysis-spec 5.2、test-strategy、T-109 |
| 音量は `metadata=1` で測る (Summary は丸めが判定に混ざる)。全無音の true peak (−inf) は下限値 −150 dBTP にする | analysis-spec 3.1、T-106 |
| `captureStream()` + `MediaRecorder` が headed・headless の両方で映像+音声を録れ、canvas も汚染されない。ただし webm に duration が無く、`probe` の `durationSec` が 0 になる | ADR-0003、Q2、T-204 (不要)、T-203 |
| seek-sample は rVFC を seek の前に張れば決定的に取れ、9 サンプルが 0.2 秒未満。ただし Chrome の canvas と ffmpeg のフレームは SSIM 0.9945 で一致しない (baseline も同じ経路で取る必要がある) | T-202、T-205、ADR-0003 |
