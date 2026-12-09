# ADR-0008: baseline は自前で管理し、判定の主指標は SSIM のまま

状態: 採用 (2026-12-09)

## コンテキスト
T-205 は、baseline の保存と更新を自前でやるか、Playwright のスナップショット機能 (`toHaveScreenshot` など、画素比較) を流用するかを決める (FR-14)。判断の根拠は [E19](../../03-research/experiments.md): 同じ動画を A 方式で 5 回取ると、画素単位で一致する (差 0、SSIM 1.0)。再エンコードした正常と劣化は、画素比較・SSIM のどちらでも分かれるが、差のある画素の割合を「ゼロ許容」で使うと、正常 (clean) でも 3.5〜6.1% が違って落ちる。Q4 の問い (どちらが再エンコードのノイズに強いか) への答えは、E19 のとおり。

## 決定
- baseline は自前で管理する (`baselines/<scenario-id>/`、[data-model 4](../data-model.md))。Playwright のスナップショットは使わない。
- 判定の主指標は SSIM (ADR-0007)。画素比較 (YMAX・YAVG・差のある画素の割合) は、差分画像と診断の記録に使い、合否には使わない。
- **baseline は、比べる側と同じ経路で取る。** seek-sample のシナリオでは、golden のフレームを `sampleFrames` で取った PNG にする。ffmpeg で抽出した PNG とは混ぜない (E17: SSIM が約 0.0055 下がる)。
- ADR-0004 (golden と master の 2 種類) は変えない。この ADR は、その保存の仕組みを決めるもの。

## 理由
- Playwright のスナップショットは、合否 (画素数・割合) しか返さず、SSIM の値が残らない。閾値の校正 (T-302、同条件 5 回のばらつき) と `metrics.json` の数値の記録には、数値が要る。
- 1 つの baseline (期待画像) と更新の仕組みしか持たない。golden と master の 2 種類 (ADR-0004)、音声の基準 (`pcm-8k-mono.wav`)、校正した閾値の保存 (`baseline.json`) は扱えない。
- 画素比較は、許容の値 (差の大きさ・画素の割合) を素材ごとに決める必要がある。SSIM は 1 つの値で、既定閾値と校正の仕組み (analysis-spec 5) がそのまま使える。
- 同じ環境の取り直しでぶれがゼロ (E19 の (a)) なので、golden の PNG を保存して SSIM で比べる方式で、偽陽性は出ない。ぶれは、環境 (Chrome・ffmpeg のバージョン) が変わったときに出る。

## 結果
- `baseline.json` に、捕捉方式 (`seek-sample` / `record-stream`) と、フレームを取った環境 (Chrome のバージョン、ffmpeg のバージョン) を記録する。環境が変わったら、警告して `baseline:update` を促す (T-302)。
- master の基準が ffmpeg で抽出したフレームのとき (ファイル直接比較) と、Chrome の canvas のとき (seek-sample) で、SSIM の水準が約 0.0055 違う。`master` の閾値の校正 (T-302、Q7) は、捕捉方式ごとに行う。
- 画素比較の合否への採用は、SSIM で見逃す劣化が出たときに再評価する。

## 再評価の条件
- 実際の対象サイトのフレームで、SSIM が正常と劣化を分けられないとき (Q1 の後)。
- Playwright 側が、数値 (SSIM など) を返す比較を標準で持ったとき。
