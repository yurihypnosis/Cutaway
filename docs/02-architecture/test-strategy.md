# テスト戦略

## 方針
- **TDD**: 失敗するテストを先に書き、通す。**テストケースは実装より先に [test-cases/](test-cases/README.md) で定義済み** (`TC-104-03` のような ID、前提・操作・期待値)。テスト側は同じ ID の `it.todo` で、着手時に実テストへ置き換えて赤 → 緑にする。
- **ID の対応**: カタログの行 ⇔ テストのタイトル先頭の ID ⇔ チケットの受け入れ条件末尾の `(TC-…)`。`tests/unit/docs.test.ts` が確認する。
- **3 種類のテスト**
  | 種類 | 場所 | 実行 | ネット |
  |---|---|---|---|
  | 単体 (解析・設定・ドキュメント) | `tests/unit/*.test.ts` (vitest) | `pnpm test` (PR ごと) | 不要 |
  | 実サイト | `tests/web/*.spec.ts` (Playwright、`@web` タグ) | `pnpm test:web` (手動) | 必要 |
  | ドキュメント整合性 | `tests/unit/docs.test.ts` | `pnpm test` に含まれる | 不要 |
  | 結果を HTML に残す | `pnpm test:report [-- --web]` (T-305) | 手元で。`reports/<run-id>/test-report.html`。実時間の録画が負荷で揺れるので、load average と一緒に残す (E22) | 単体は不要 |
- 数値はハッシュではなく**範囲**で判定する。ffmpeg のバージョンで値が少し動くため (E1)。範囲の根拠は [実測ログ](../03-research/experiments.md)、ずれたらそちらを更新する。

## 合成素材 (FR-10, T-101)
`pnpm fixtures` が `fixtures/` (gitignore) に生成する。

| ファイル | 内容 | 作り方 |
|---|---|---|
| `master.mp4` | 基準。下の仕様 | 下のコマンド |
| `clean.mp4` | 無変異 (master を同じ設定で再エンコード) | 再エンコード |
| `mut_a_frame.mp4` | t=3.0 の 1 フレーム (n=91) を赤で塗りつぶす | `drawbox` |
| `mut_b_gain.mp4` | 音量 +6dB (映像はコピー) | `volume=6dB` |
| `mut_c_delay.mp4` | 音声を 80ms 遅らせる (映像はコピー) | `adelay=80:all=1,atrim=0:10` |
| `mut_d_lowbr.mp4` | 映像 100kbps / 音声 AAC 24kbps | 低ビットレートで再エンコード (**シングルスレッド**。下の注) |

### master の仕様
- 映像: 640x360、30fps、10 秒 (300 フレーム)、H.264 (`-crf 18 -g 30 -pix_fmt yuv420p`)。`testsrc2` 由来。**t=0.5 s の 1 フレーム (idx=15) が白の閃光** (YAVG=235)。
- 音声: AAC 128kbps、48kHz、ステレオ、10 秒。ピンクノイズ (`seed=42`、振幅 0.1) + 440Hz のサイン波 + **t=0.5〜0.6 s に 1kHz のビープ**。**t=6.0〜7.0 s は無音**。
- ノイズを使うのは、相互相関のピークを鋭くするため (サイン波だけだと周期で曖昧になる)。

### 生成コマンド (bash。配列で渡す)
```bash
E=(ffmpeg -hide_banner -loglevel error -y -nostdin)
BX=(-map_metadata -1 -fflags +bitexact -flags:v +bitexact -flags:a +bitexact)
V=(-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -g 30)
A=(-c:a aac -b:a 128k -ar 48000)

# master
"${E[@]}" \
  -f lavfi -i "testsrc2=size=640x360:rate=30:duration=10" \
  -f lavfi -i "anoisesrc=color=pink:amplitude=0.1:seed=42:sample_rate=48000:duration=10" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=10" \
  -f lavfi -i "sine=frequency=1000:sample_rate=48000:duration=0.1" \
  -filter_complex "[0:v]drawbox=x=0:y=0:w=iw:h=ih:color=white@1:t=fill:enable='between(t,0.5,0.5333)'[v];\
[3:a]adelay=500:all=1,apad=whole_dur=10[beep];[1:a][2:a]amix=inputs=2:normalize=0[bed];\
[bed][beep]amix=inputs=2:normalize=0,volume='if(between(t,6,7),0,1)':eval=frame,aformat=channel_layouts=stereo[a]" \
  -map "[v]" -map "[a]" "${V[@]}" "${A[@]}" -t 10 "${BX[@]}" master.mp4

# 無変異と変異 (入力は master.mp4)
"${E[@]}" -i master.mp4 "${V[@]}" "${A[@]}" clean.mp4
"${E[@]}" -i master.mp4 -vf "drawbox=x=0:y=0:w=iw:h=ih:color=red@1:t=fill:enable='between(t,3.0,3.0333)'" "${V[@]}" -c:a copy mut_a_frame.mp4
"${E[@]}" -i master.mp4 -c:v copy -af "volume=6dB" "${A[@]}" mut_b_gain.mp4
"${E[@]}" -i master.mp4 -c:v copy -af "adelay=80:all=1,atrim=0:10" "${A[@]}" mut_c_delay.mp4
"${E[@]}" -i master.mp4 -c:v libx264 -preset medium -b:v 100k -maxrate 100k -bufsize 200k -pix_fmt yuv420p -g 30 -threads 1 -c:a aac -b:a 24k -ar 48000 "${BX[@]}" mut_d_lowbr.mp4
```
- zsh では配列を単語分割しないため、**スクリプトは `bash` で書く** (`#!/usr/bin/env bash`、`set -euo pipefail`)。実測中に zsh で失敗した。
- **mut_d は `-threads 1` が必要**。ABR + VBV の x264 はスレッド数で結果が変わり、既定のままでは毎回違う素材になる (E1)。
- 同じマシン・同じ ffmpeg なら素材はバイト単位で同一 (E1)。`tests/unit/fixtures.test.ts` は 2 回生成して映像・音声ストリームの md5 を比べる。

## 期待値 (`golden` の既定閾値で、対象 vs master)
実測値は [実測ログ](../03-research/experiments.md) E2・E3。テストは**範囲**で書く。

| 素材 | 映像 `video.ssim@t` (t=1,2,…,9 の 1 秒刻み) | 音量 | 長さ・無音 | offset | corr | 全体 |
|---|---|---|---|---|---|---|
| clean | 全て ≥ 0.99 (実測の最小 0.9973) | 差 0.0 | 通る | 0 ± 10 ms | ≥ 0.99 (0.9997) | **合格** |
| mut_a_frame | **t=3 だけ**落ちる (0.668) | 通る | 通る | 通る | 通る | **不合格** (`video.ssim@3.000`、`video.scan` も) |
| mut_b_gain | 通る | **LUFS +6.0 ± 0.5、true peak +5.9 ± 0.5 で落ちる** | 通る | 通る | 通る | **不合格** |
| mut_c_delay | 通る | 通る | **無音の開始 +80 ms で落ちる** | **+80 ± 10 ms で落ちる** | 通る | **不合格** |
| mut_d_lowbr | **t=3, 5 などが落ちる** (どちらも 0.95 前後。PNG ペアの値。E15) | 通る (9.1: LUFS −0.455、true peak −0.22。8.0.1 は +0.4 / +0.97。E22) | 通る | 通る | **0.979 で落ちる** (8.0.1 は 0.957) | **不合格** |

注意:
- **t=0.5 は閃光フレームなので、(d) の検知確認には使わない** (E3)。タイムスタンプは `[1, 2, …, 9]` を明示して使う (`everySec: 1` は t=0 も含むため)。
- (d) は**音量では検知できない** (E2)。「(d) が LUFS で落ちる」と書かない。
- mut_a は、1 秒刻み (t=3 に当たる) と全フレームスキャン (どの秒でも拾える) の両方で検知できることを確かめる。さらに、サンプルが t=3 を外れる設定 (例: `timestamps: [1, 2, 4]`) では `video.ssim` は通り、`video.scan` だけが落ちることを確かめる。

## 期待値 (`--align` の `audio.waveform`、対象 vs master)
実測値は [実測ログ](../03-research/experiments.md) E23。`golden` の既定閾値は `residualDbMax` −30 dB。テストは**範囲**で書く。

| 対象 | ラグ | 残差 (dB) | `audio.waveform` | 備考 |
|---|---|---|---|---|
| master (同一) | 0 | −100 以下 (下限 −120) | 合格 | 完全一致 |
| PCM で 37 ms 遅らせた素材 | 37 ± 0.1 ms | −100 以下 | 合格 | 整数サンプルの遅れは消える |
| clean | 0 | −55〜−40 (実測 −49.1) | 合格 | AAC のフレームの位置が同じ |
| mut_b (+6 dB) | 0 | −55〜−40 (実測 −45.9) | 合格 | 音量は利得で引く |
| mut_c (+80 ms) | 80 ± 0.1 ms | −40〜−30 (実測 −35.8) | 合格 (`audio.offset` は落ちる) | フレームの位置がずれた AAC の床 |
| mut_d (24 kbps) | 0 | −20 より大きい (実測 −13.3) | **落ちる** | |
| 30 ms の欠落 (AAC) | 0 | −27〜−20 (実測 −23.2) | **落ちる** (`audio.corr` は通る) | corr で見逃す差 |
| 0.5 サンプル遅れ | 0 | −30〜−20 (実測 −24.6) | 境界 (閾値の近く) | 整数サンプル整列の限界 |

注意:
- 床は、**フレームの位置が揃うか**で動く。clean は −49 dB、遅れで位置がずれた素材は遅れの量によらず −36 dB (E23)。期待値は clean と mut_c を分けて書く。
- 薄いヒス (-50 dB 相当、−35.1 dB) は AAC の床と区別できない。期待値表には入れない (検知できない)。

## テスト一覧
ケース数と内容は [test-cases/README.md](test-cases/README.md)。P2 以降のテストファイル (`runner` `calibrate` `report` `vmaf` `android` `ci` `targets` の各 `.test.ts` と、`tests/web/` の `.spec.ts`) もカタログに骨子がある。

| ファイル | 対象 | チケット |
|---|---|---|
| `env.test.ts` | ffmpeg のフィルタの有無 | T-001 |
| `docs.test.ts` | ドキュメントの整合性 | T-003 |
| `fixtures.test.ts` | 素材ができる、決定的である | T-101 |
| `ffmpeg.test.ts` | 実行・失敗時の例外・probe・シェルを通さないこと | T-102 |
| `frames.test.ts` | フレーム抽出 (閃光フレームで t の精度を確認) | T-103 |
| `video-compare.test.ts` | t 秒ごとの SSIM・差分画像・除外・マスク・全フレームスキャン | T-104 |
| `video-mutations.test.ts` | 映像の変異 (a)(d) を検知、clean は合格 | T-105 |
| `loudness.test.ts` | LUFS・true peak | T-106 |
| `silence.test.ts` | 無音区間・長さ | T-107 |
| `align.test.ts` | オフセット・相関 | T-108 |
| `audio-mutations.test.ts` | 音声の変異 (b)(c)(d) を検知、clean は合格 | T-109 |
| `marker.test.ts` | 閃光マーカーと A/V スキュー | T-111 |
| `schema.test.ts` | シナリオ定義の検証 | T-110 |
| `thresholds.test.ts` | 既定閾値が analysis-spec 5.2 の表と一致する | T-112 |
| `compare.test.ts` | 全チェックの統合・決定性・NFR-3 の時間 | T-110 |
| `compare-cli.test.ts` | `pnpm compare` の終了コード (0 / 1 / 2)・`--json` | T-110 |
| `waveform.test.ts` | 整列後の波形の残差 (`audio.waveform`、`--align`)・校正の下限 | T-310 |

## 実サイトのテスト
`tests/web/` に置く。既定の CI では回さず、手動で実行する。T-201 のスパイクでは、まず自前の簡易プレーヤーページ (`tests/web/fixtures/player.html`) で確かめる。
