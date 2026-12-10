# ADR-0009: 録画のずれは同じ経路の golden で相殺し、seek-sample の PNG は PNG ペアで比べる

状態: 採用 (2026-12-09)

## コンテキスト
T-301 (シナリオランナー) の前に、2 つの問いに答える必要があった ([Q8・Q9](../../05-risks/open-questions.md))。
- **Q8**: `recordStream` の録画は、映像を master と揃えると、音声が約 −80〜−100 ms ずれる ([E18](../../03-research/experiments.md))。`master` の `offsetMsMax` (50 ms) と `avSkewMsMax` (80 ms) を超える。録画 (5 秒) と master (10 秒) の長さの違いで、`audio.duration` と `audio.silence` も落ちる。
- **Q9**: `compare` はファイル 2 つを受け取り、ffmpeg でフレームを抽出して比べる。一方 `sampleFrames` は Chrome の canvas から PNG を作る。ADR-0008 は、この PNG を ffmpeg 抽出と混ぜないとした (混ぜると SSIM が約 0.0055 下がる、E17)。

判断の根拠は [E20](../../03-research/experiments.md): 同じ経路で録った録画どうしでは、ずれが消えて `audio.offsetMs` は 0 / ±21.4 ms になり、mut_c (+80 ms) は +80〜+101 ms、mut_a は t=3 の SSIM 0.668 で検知できる。

## 決定
- **録画のずれは、同じ経路で取った golden で相殺する** (Q8)。record-stream のシナリオでは、golden を `recordStream` で録った録画 (`golden/recording.webm`) にする。ずれは golden と対象の両方に入るので、比べると消える。ADR-0008 の「baseline は、比べる側と同じ経路で取る」を、録画にも広げたもの。
  - 閾値は変えない (analysis-spec 5.2 の既定値のまま)。record-stream の golden は、T-302 の校正 (同条件 5 回の最悪値、analysis-spec 5.3) で閾値を決めてから使う。既定のままだと `audio.offset` (20 ms) が、E20 の 7 組中 3 組で落ちる。
  - **`master` プロファイルで、録画と master のファイルを比べる使い方は、P3 では扱わない。** 録画のずれが残るため。
- **seek-sample の PNG は、PNG のペアで比べる** (Q9)。`analyze` に PNG ペアの入口 (`compareFramePairs`、映像だけの `compare` の入口) を足す。`analyze` は他の層を import しない。seek-sample は映像だけで、音声のチェックはない。
  - golden の置き場は、seek-sample が `golden/frames/*.png`、record-stream が `golden/recording.webm` ([data-model 4](../data-model.md))。

## 理由
- 録画のずれ (−80〜−100 ms) は、`captureStream` が出す映像と音声の間の、キャプチャ固有のものと見ている (原因の切り分けはしていない)。同じ経路の golden なら、同じずれが両方に入り、相殺する (E20)。ずれを補正するのでなく、比べる相手を揃える。
- `master` の許容を広げる案 (offset 50 → 約 120 ms) は採らない。録画の −80 ms と本物の +80 ms の遅延 (mut_c) が打ち消し合い、ほぼ 0 に見えて見逃す。
- ずれの平均を校正して引く案 (補正値を `baseline.json` に持つ) は、P3 では採らない。`master` × record-stream が要るのは P4 (広告) で、その時点で必要になるかを見てから決める。
- PNG を動画にまとめて `compare` に渡す案は採らない。再エンコードで SSIM が下がり、ADR-0008 の「ffmpeg 経路と混ぜない」に反する。
- `compare` を PNG に対応させる案 (cli 層で組み立てる) は採らない。比較の組み立てが cli に入り、「cli はロジックを持たない」に反する。

## 結果
- `analyze` に、`compareFramePairs(baselineDir, targetDir, times, opts)` と、映像だけの入口が増える。`compareFramesAt` と処理を共通化する。
- `baseline.json` は、捕捉方式ごとに校正した閾値を持つ (ADR-0008 のとおり)。record-stream の golden は、`baseline:update` で録り、`calibrate` で閾値を決める。
- `master` × record-stream の位置合わせは、**Q8 の残りとして P4 まで持ち越す**。

## 再評価の条件
- `master` プロファイルで録画と master を比べる必要が出たとき (P4 の広告、T-402)。そのとき、ずれの校正値を引く案を再検討する。
- 実際の対象サイトで、録画どうしのずれが 21 ms より大きくばらつくとき (Q1 の後)。
- ブラウザや `captureStream` の挙動が変わり、−80〜−100 ms のずれが消えたとき。
