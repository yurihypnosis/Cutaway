# ADR-0006: MVP は TypeScript のみ。Python を入れない

状態: 採用 (2026-12-09)

## コンテキスト
音声のオフセット推定には Python の `audio-offset-finder` や `audalign` がある。一方、本体は Playwright (TypeScript)。

## 決定
ずれ (オフセット) と波形類似度 (corr) は、ffmpeg で取り出した PCM (8kHz mono、f32) に対して、TypeScript で正規化相互相関を実装する。ラグは ±500 ms、素朴な総当たりで始める。仕様は [analysis-spec.md](../analysis-spec.md) 3.4。

## 理由
- 言語とパッケージ管理が 1 つで済み、環境構築が軽い。
- プロトタイプで、80ms 遅延を ±0.125ms の分解能で +80 ms と正確に推定できた。10 秒の素材 1 組で約 0.7 秒 ([実測 E9](../../03-research/experiments.md))。
- corr は低ビットレート (0.957) と clean (0.9997) を分けられた (実測 E2)。

## 結果
`src/analyze/align.ts` に実装する (T-108)。

## 再評価の条件
- 実際の音声 (音楽・ナレーション) で 80ms 遅延を ±10ms 以内で推定できないとき (open-questions Q6) は、`audio-offset-finder` を Python の補助ツールとして導入する。
- 60 秒を超える素材で時間がかかりすぎるときは、FFT 化を検討する。
