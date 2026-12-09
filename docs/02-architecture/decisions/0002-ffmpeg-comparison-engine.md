# ADR-0002: 比較エンジンは ffmpeg。VMAF は後段で追加

状態: 採用 (2026-12-09)

## コンテキスト
映像・音声の比較に使える候補は多い (ffmpeg フィルタ、VMAF、ViSQOL、sounddiff、audio-offset-finder など)。比較は [tool-selection.md](../../03-research/tool-selection.md)。

## 決定
- 映像: ffmpeg の `ssim` で判定する。PSNR / XPSNR は MVP では計算しない (必要になったら `metrics.video` に追加)。
- 音声: ffmpeg の `ebur128` (LUFS・true peak)、`silencedetect` (無音)、ffprobe (長さ)。ずれと類似度は ADR-0006 の自前の相互相関。
- VMAF は P3b (T-304) で「master と配信後の品質確認」にだけ追加する。
- 使わないもの: `apsnr` (音声 PSNR)。

## 理由
- 手元の ffmpeg 8.0.1 に必要なフィルタがあり (`tests/unit/env.test.ts` で確認)、CLI なので CI に乗る。追加依存がない。
- `apsnr` は clean / gain / delay / lowbr の全てで 165〜172 dB となり、劣化を区別できなかった ([実測 E10](../../03-research/experiments.md))。
- 低ビットレートは LUFS・true peak がほとんど動かない (+0.4 LU、+0.8 dB) ので、音量の指標だけでは足りない。波形相関が必要 (実測 E2)。
- VMAF は手元の ffmpeg が非対応 (libvmaf なし) で、`ffmpeg-full` が必要。用途 (圧縮劣化の評価) が限られるので後段にする。
- sounddiff は新しく、所有者表記が食い違い、ライセンス情報が空のため依存にしない。

## 結果
ffmpeg の呼び出しは `src/analyze/ffmpeg.ts` に集約する (NFR-6)。指標と閾値は [analysis-spec.md](../analysis-spec.md)。

## 再評価の条件
SSIM が配信の再エンコードのノイズで安定しない場合は、VMAF を主指標に昇格させる (T-302 の校正で判断)。
