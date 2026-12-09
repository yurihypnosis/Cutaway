#!/usr/bin/env bash
# 合成素材 (master) と、そこから作る無変異 (clean) / 変異素材 4 種を生成する。
# 仕様: docs/02-architecture/test-strategy.md「合成素材」。
#
# 使い方: bash scripts/make-fixtures.sh [出力先ディレクトリ]   (既定: <repo>/fixtures)
#
# bash で書く (zsh は配列を単語分割しないため、ffmpeg の引数を配列で渡せない)。
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OUT="${1:-$ROOT/fixtures}"

for cmd in ffmpeg ffprobe; do
  command -v "$cmd" >/dev/null 2>&1 || { echo "make-fixtures: $cmd not found in PATH" >&2; exit 1; }
done
mkdir -p "$OUT"

E=(ffmpeg -hide_banner -loglevel error -y -nostdin)
# 同じマシン・同じ ffmpeg なら出力がバイト単位で同一になるようにする (NFR-1)
BX=(-map_metadata -1 -fflags +bitexact -flags:v +bitexact -flags:a +bitexact)
V=(-c:v libx264 -preset medium -crf 18 -pix_fmt yuv420p -g 30)
A=(-c:a aac -b:a 128k -ar 48000)

# --- master: 640x360 / 30fps / 10 秒。t=0.5s に白い閃光 1 フレーム、t=6〜7s は無音、t=0.5s に 1kHz のビープ。
# 音声はピンクノイズ (seed 固定) + 440Hz。ノイズを使うのは相互相関のピークを鋭くするため。
"${E[@]}" \
  -f lavfi -i "testsrc2=size=640x360:rate=30:duration=10" \
  -f lavfi -i "anoisesrc=color=pink:amplitude=0.1:seed=42:sample_rate=48000:duration=10" \
  -f lavfi -i "sine=frequency=440:sample_rate=48000:duration=10" \
  -f lavfi -i "sine=frequency=1000:sample_rate=48000:duration=0.1" \
  -filter_complex "[0:v]drawbox=x=0:y=0:w=iw:h=ih:color=white@1:t=fill:enable='between(t,0.5,0.5333)'[v];\
[3:a]adelay=500:all=1,apad=whole_dur=10[beep];\
[1:a][2:a]amix=inputs=2:normalize=0[bed];\
[bed][beep]amix=inputs=2:normalize=0,volume='if(between(t,6,7),0,1)':eval=frame,aformat=channel_layouts=stereo[a]" \
  -map "[v]" -map "[a]" "${V[@]}" "${A[@]}" -t 10 "${BX[@]}" "$OUT/master.mp4"

M="$OUT/master.mp4"

# --- clean: 無変異 (master を同じ設定で再エンコード)
"${E[@]}" -i "$M" "${V[@]}" "${A[@]}" "${BX[@]}" "$OUT/clean.mp4"

# --- (a) t=3.0 の 1 フレーム (n=91) を赤で塗りつぶす。音声はコピー
"${E[@]}" -i "$M" \
  -vf "drawbox=x=0:y=0:w=iw:h=ih:color=red@1:t=fill:enable='between(t,3.0,3.0333)'" \
  "${V[@]}" -c:a copy "${BX[@]}" "$OUT/mut_a_frame.mp4"

# --- (b) 音量 +6dB。映像はコピー
"${E[@]}" -i "$M" -c:v copy -af "volume=6dB" "${A[@]}" "${BX[@]}" "$OUT/mut_b_gain.mp4"

# --- (c) 音声を 80ms 遅らせる。映像はコピー
"${E[@]}" -i "$M" -c:v copy -af "adelay=80:all=1,atrim=0:10" "${A[@]}" "${BX[@]}" "$OUT/mut_c_delay.mp4"

# --- (d) 低ビットレート: 映像 100kbps / 音声 AAC 24kbps
# ABR + VBV のレート制御は、x264 のスレッド数で結果が変わる (実測: 既定だと 3 回とも別の md5)。
# 出力を毎回同じにするため、この素材だけシングルスレッドにする (CRF の他の素材は影響なし)。
"${E[@]}" -i "$M" \
  -c:v libx264 -preset medium -b:v 100k -maxrate 100k -bufsize 200k -pix_fmt yuv420p -g 30 -threads 1 \
  -c:a aac -b:a 24k -ar 48000 "${BX[@]}" "$OUT/mut_d_lowbr.mp4"

echo "make-fixtures: wrote 6 files to $OUT" >&2
