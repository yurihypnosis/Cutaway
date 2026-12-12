# 解析仕様

`src/analyze/` が何をどう計算し、どう合否を決めるか。数値の根拠は [実測ログ](../03-research/experiments.md) (E1〜E10)。入出力の型は [data-model.md](data-model.md)、関数は [interfaces.md](interfaces.md)。

## 1. 共通

### 1.1 時刻とフレーム
- 時刻 `t` は秒 (小数)。フレーム番号 (0 始まり) は `idx = round(t × fps)`。ffmpeg の `ssim` の stats_file の `n` は 1 始まりなので `n = idx + 1` (E3)。
- ログとファイル名の時刻は小数 3 桁に揃える (`3.000`、ファイル名は `t-0003.000.png`)。

### 1.2 フレーム抽出 (FR-1)
```
ffmpeg -nostdin -v error -y -ss <t - 0.5/fps> -i <file> -frames:v 1 <out.png>
```
- `-ss` は「pts が指定値以上の最初のフレーム」を返す (E4)。半フレーム引くことで、t に最も近いフレームが返る。`t − 0.5/fps` が負になるときは 0。
- `t` が `duration − 1/fps` を超える場合は、最後のフレームに丸める。

## 2. 映像比較 (FR-2, FR-3)

### 2.1 サンプル時刻
- シナリオの `video.timestamps` は、秒の配列、または `{ everySec: n }` (既定 `everySec: 1`、0 から `duration − 1/fps` まで)。
- `video.ignoreRanges` (例: 冒頭 `[0, 2]`) に入る時刻はサンプルしない。ABR による冒頭の画質ぶれを避けるための設定 (open-questions のリスク)。

### 2.2 フレームペア方式 (主)
各時刻 `t` について:
1. 基準と対象のそれぞれから、1.2 の規則でフレームを抽出する (**fps 変換はしない**、E6)。
2. 対象を基準の解像度に `scale=<W>:<H>:flags=bicubic` で合わせる。
3. 両方を `format=yuv420p` に揃える (E5)。
4. マスク領域 (`video.masks`) を、両方に同じ黒塗り (`drawbox=...:color=black:t=fill`) で消す。
5. `ssim` を計算し、`All` の値をそのフレームの SSIM とする。
```
ffmpeg -nostdin -i target.png -i baseline.png -lavfi \
  "[0:v]scale=W:H:flags=bicubic,format=yuv420p[a];[1:v]format=yuv420p[b];[a][b]ssim" -f null -
```
→ stderr の `All:<値>` を読む。

### 2.3 判定
`ssim ≥ ssimMin` で合格。閾値割れの時刻ごとに、チェック `video.ssim@<t>` が失敗になる (5 の表)。

### 2.4 差分画像
失敗した時刻について、`diff/t-<t>.png` に次を保存する。基準フレームと対象フレームも `frames/` に残す (T-104)。
```
ffmpeg -i target.png -i baseline.png -lavfi "blend=all_mode=difference,eq=contrast=4" diff.png
```

### 2.5 全フレームスキャン (任意、FR-3)
- 条件: 基準と対象の解像度・fps が同じ。違う場合はスキャンをしないで、結果の `warnings` に `frameScan.skipped` を入れる (E6)。
- 計算: `[0:v][1:v]ssim=stats_file=<log>` で全フレームの `All` を得て、`ssim < ssimMin` が連続する区間 `{ fromSec, toSec, minSsim }` にまとめる。
- チェック `video.scan` は、閾値割れ区間が 1 つでもあれば失敗。
- 目的: サンプル時刻の外にある短い破壊を拾うこと (E3: 3.4 秒の 1 フレームは 1 秒刻みでは外れる)。

### 2.6 使わない指標
PSNR / XPSNR は MVP では計算しない。必要になったら `metrics.video` に追加する (ADR-0002)。

## 3. 音声比較 (FR-4, FR-5, FR-6)

### 3.1 音量 (FR-4)
```
ffmpeg -nostdin -nostats -i <file> -vn -af "ebur128=peak=true:metadata=1,ametadata=print:file=-" -f null -
```
stdout に出る、フレームごとの `lavfi.r128.I` (integrated LUFS、小数 3 桁) と `lavfi.r128.true_peaks_ch*` (線形) の**最後の値**を使う。true peak は、チャンネルの最大を `20·log10` で dBTP にする。Summary (小数 1 桁) は、差を取ると丸めが判定に混ざるので使わない (E11)。チェック: `audio.lufsDelta` = |対象 − 基準| ≤ `lufsDeltaMax`、`audio.truePeakDelta` も同様 (E2)。
- 全区間が無音だと、LUFS は −70.0、true peak は −inf になる。true peak は有限の下限値 −150 dBTP にする (JSON に書け、差が NaN にならない。E11)。

### 3.2 長さ (FR-5)
`ffprobe` の `format=duration`。チェック `audio.duration` = |対象 − 基準| ≤ `durationTolSec`。AAC の再エンコードで +0.005 秒ほど延びる (E2)。

### 3.3 無音 (FR-5)
```
ffmpeg -nostdin -nostats -i <file> -af silencedetect=noise=-50dB:d=0.3 -f null -
```
- `silence_start` / `silence_end` の組を区間にする。終わりのない区間 (最後まで無音) は `end = duration`。
- チェック `audio.silence`: 区間数が同じで、各区間の開始・終了のずれが `silenceTolMs` 以内。AAC で 9〜16 ms ずれる (E2)。

### 3.4 オフセットと波形相関 (FR-6)
1. 両方を PCM にする: `ffmpeg -i <file> -vn -ac 1 -ar 8000 -f f32le -`。
2. ラグ `lag ∈ [−4000, +4000]` サンプル (±500 ms) について、重なる区間で正規化相関
   `r(lag) = Σ target[n] · baseline[n − lag] / √(Σ target² · Σ baseline²)` を計算する。
3. `r` が最大のラグを `offsetMs = lag × 1000 / 8000` とし、そのときの `r` を `corr` とする。
- **符号: `offsetMs` が正なら、対象が基準より遅れている。** 80ms 遅延の素材で +80 になる (E2)。
- 分解能 0.125 ms。10 秒の素材 1 組で約 0.7 秒 (E9)。60 秒を超える素材では FFT 化を検討する (ADR-0006)。
- チェック: `audio.offset` = |offsetMs| ≤ `offsetMsMax`、`audio.corr` = `corr` ≥ `corrMin`。
- 片方が無音 (エネルギーがほぼ 0) のときは相関を定義できないので、`audio.corr` を理由 `silent-input` で失敗にする。
- 制限: 8 kHz にするので 4 kHz 以下の帯域だけを見る。

### 3.5 整列後の波形の残差 (FR-19、オプトイン)
開始位置のずれを引いたうえで、波形がどれだけ一致するかを測る。シナリオの `audio.align`、`compare --align` のときだけ測る (既定は測らない)。
1. 粗いラグは 3.4 の `offsetMs` をそのまま使う。
2. 両方を PCM にする: `ffmpeg -i <file> -vn -ac 1 -ar 48000 -f f32le -`。
3. 粗いラグ (48 kHz のサンプルに換算) の ±8 サンプルについて、重なる区間の正規化相関を求め、最大のラグ (整数サンプル) を `lagMs` とする。
4. 対象をそのラグだけずらし、**重なる区間だけ**で、利得をあてはめた残差を測る。`g = Σ(x·y) / Σx²`、`residualDb = 10·log10(Σ(y − g·x)² / Σy²)` (x = 基準、y = 対象)。下限は −120 dB に丸める (完全一致)。利得は引くので、音量の差は含まない (音量は `audio.lufsDelta` が見る)。
- チェック `audio.waveform` = `residualDb` ≤ `residualDbMax`。ID の順序は `audio.corr` の次。片方が無音のときは、`audio.corr` と同じく理由 `silent-input` で失敗にする。
- `metrics.audio.waveform` に `{ lagMs, residualDb, overlapSec }` を記録する。
- **「完全一致」になるのは、整数サンプルの遅れだけ** (E23)。再エンコードを挟むと床がある。AAC は −36 dB (フレーム位置が揃えば −49 dB)、Opus の録画でずれた回は −26 dB。サブサンプルの遅れ (0.5 サンプルで −24.6 dB) は整列で消えない。
- 範囲: ラグの探索は粗い推定 (3.4、±500 ms) の周りだけ。±500 ms を超えるずれは、3.4 と同じく端に張り付く。
- 10 秒の素材 1 組で約 0.8 秒 (E23)。
- `audio.offset` / `avSync.skew` の判定は変えない。整列は、ずれの大きさを見逃さないために、**ずれの判定を残したまま**、中身の一致だけを別に見る (ADR-0011)。

## 4. A/V 同期マーカー (FR-7)
同期マーカーは、素材の中に埋めた 1 フレームの白い閃光 (合成素材では t=0.5 s)。
```
ffmpeg -nostdin -i <file> -vf "signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=-" -an -f null -
```
- YAVG が 200 以上の最初のフレームの `pts_time` を `markerTimeSec` とする (通常フレームは 122.8〜125.5、閃光は 235、E7)。
- `videoOffsetMs = (対象.markerTimeSec − 基準.markerTimeSec) × 1000`。
- `avSkewMs = audio.offsetMs − videoOffsetMs`。チェック `avSync.skew` = |avSkewMs| ≤ `avSkewMsMax`。
- マーカーが見つからないとき、シナリオで `marker.enabled` ならチェック `avSync.marker` を失敗にする (理由 `marker-missing`)。
- マーカーを埋められない実コンテンツでは使わない (`marker.enabled: false`)。その場合、映像側のオフセットは求めない。

## 5. 判定と既定閾値

### 5.1 判定ルール
- 結果は「チェック」の一覧。**全チェックが合格のとき全体が合格**。
- チェック ID: `video.ssim@<t>`、`video.scan`、`audio.lufsDelta`、`audio.truePeakDelta`、`audio.duration`、`audio.silence`、`audio.offset`、`audio.corr`、`audio.waveform` (`audio.align` のときだけ)、`avSync.skew`、`avSync.marker`。
- 各チェックは `{ id, pass, actual, limit, reason? }` を持つ ([data-model.md](data-model.md))。

### 5.2 既定閾値 (暫定。T-302 で、複数回の録画から校正して置き換える)
| 閾値 | `golden` (回帰検知) | `master` (絶対品質) | 根拠 |
|---|---|---|---|
| `ssimMin` | 0.99 | 0.95 | clean の最小 0.9973 に余裕を持たせる。低ビットレート (d) は、PNG ペアで t=3 が 0.950、t=7 が 0.932 (全フレーム stats の最小は 0.90)。`golden` では全サンプルが落ち、`master` では t=3 が境界 (差 0.0004) で、t=5〜9 などが落ちる (E3、E15) |
| `lufsDeltaMax` (LU) | 0.5 | 1.0 | +6dB は 6.0 で落ちる。(d) は 8.0.1 で +0.4、9.1 で −0.455 (差の絶対値で見る) で通る (E2、E22) |
| `truePeakDeltaMax` (dB) | 1.5 | 2.0 | +6dB は 5.9 で落ちる。(d) は 8.0.1 で +0.97 (余裕 0.53 dB)、9.1 で −0.22 で通る。1.0 だと余裕が 0.03 dB しかなく、ffmpeg のバージョンで誤って落ちるので 1.5 にした (E2、E11、Q7) |
| `durationTolSec` | 0.1 | 0.2 | clean は +0.005 (E2) |
| `silenceTolMs` | 60 | 100 | clean は +7、(d) は +16 (E2)。80ms 遅延は +80 で落ちる |
| `offsetMsMax` | 20 | 50 | 80ms 遅延は +80 で落ちる。clean は 0 (E2) |
| `corrMin` | 0.99 | 0.95 | clean は 0.9997 (9.1 は 1.0000)、(d) は 8.0.1 で 0.9573、9.1 で 0.9792。`golden` では (d) が落ち、`master` では通る (E2) |
| `avSkewMsMax` | 40 | 80 | 30fps の約 1 フレーム (33ms) |
| `residualDbMax` (dB) | -30 | -20 | 整列後の残差 (3.5)。AAC の床は −36 dB で 5.8 dB の余裕、30 ms の欠落 (−23.2) が落ちる。`master` は録画 (Opus) のずれた回の床 −26 dB に 6 dB の余裕で、30 ms の欠落は通り、300 ms の欠落 (−14.8)・低ビットレート (−13.3) は落ちる (E23) |

`profile` は `golden` か `master` で、`compare` の `--profile` で選ぶ。シナリオごとに個別の値で上書きできる。

### 5.3 校正の規則 (T-302)
同じ動画を同条件で 5 回録り、golden どうしを比べたときの**最悪値**から、閾値を次のように決める。
| 閾値 | 規則 |
|---|---|
| `ssimMin`、`corrMin` (下限) | `最悪値 − 0.005` (小数 3 桁に切り下げ) |
| `lufsDeltaMax`、`truePeakDeltaMax`、`durationTolSec`、`silenceTolMs`、`offsetMsMax`、`avSkewMsMax` (上限) | `max(最悪値 × 2, 下限値)`。下限値は順に 0.3 / 0.5 / 0.05 / 30 / 10 / 20 |
| `residualDbMax` (dB、負の値) | `max(最悪値 + 6, −20)`。最悪値は残差の最大 (一番一致しない回)。−20 が下限で、これより厳しくしない |
- 結果が `master` の既定値より緩くなるときは、`master` の値に丸める (golden が master より緩いのは矛盾するため)。 **`residualDbMax` は除く** (下限の −20 が `master` の既定値と同じなので、丸めると常に −20 になり、校正の意味がなくなる。残差が大きい録画では、−20 より緩い値になりうる)。
- 校正した値は `baselines/<id>/baseline.json` に保存し、シナリオの `thresholds` で上書きされない限り使う (data-model 4)。校正は**捕捉方式ごと**に行う (ADR-0008)。
- 最悪値は、各回の `checks` の `actual` から取る。`ssim` は全サンプルの最小、`corr` は最小 (無音で測れなかった回は除く)、上限の指標は絶対値の最大、`silence` は開始・終了のずれの大きい方。無音区間の数が合わない回や、測っていない指標 (音声のない seek-sample など) は、校正の対象にしない (既定値のまま)。下限の丸めは、浮動小数の誤差で 0.985 が 0.984 にならないよう、先に丸めてから切り下げる。
- 例 (E20): record-stream の録画どうし 7 組で、`offsetMsMax` は最悪値 21.375 → 42.75 ms、`avSkewMsMax` は最悪値 20.375 → 40.75 ms、`corrMin` は最悪値 0.9907 → 0.985。

## 6. エラー
外部の問題は、合否 (終了コード 1) とは別に、エラー (終了コード 2) として扱う。
| 種類 | 例 |
|---|---|
| `ENV` | ffmpeg / ffprobe が見つからない、必要なフィルタがない |
| `INPUT` | ファイルがない、映像または音声のストリームがない、長さが 0 |
| `EXEC` | ffmpeg が非 0 で終了した (stderr を付けて報告) |
