# ツール選定

調査日: 2026-12-09。判断の根拠と再評価条件を残す。手元で測った数値は [experiments.md](experiments.md)、決定は [ADR](../02-architecture/decisions/README.md)。
役割ごとに、CI で回せるか・保守状況・手元環境との相性で決めた。

| 役割 | 候補 | 判定 | 理由 |
|---|---|---|---|
| 映像比較 | **ffmpeg `ssim`** (判定)。`psnr` / `xpsnr` は計算しない | **採用 (MVP)** | ローカル ffmpeg 8.0.1 に既にある。CLIでCIに乗る。yuv420p に揃えて測る (ADR-0007)。 |
| 映像比較 | VMAF (Netflix, ★5.7k) + `ffmpeg-quality-metrics` (MIT, 3.14.0, 活発) | **P3b で追加** | 圧縮劣化の知覚品質なので「master vs 配信側の再エンコード」の品質確認に向く。ただし**手元の ffmpeg は libvmaf 非対応**、brew の ffmpeg 依存にも vmaf なし (`libvmaf` 3.2.1 の formula は存在)。導入方法は P0 で確認済み: `brew install ffmpeg-full` が libvmaf に依存 (keg-only)。導入は P3b。 |
| フレーム差分 | pixelmatch / odiff / Playwright `toHaveScreenshot` | P2で再評価 | Playwright標準のスナップショットなら baseline更新・差分画像・マスクが無料で付くが、画素比較なので配信側の再エンコードのノイズに弱い可能性。SSIMと比べて決める。 |
| 音声: 音量・無音・長さ | **ffmpeg `ebur128` / `silencedetect` / ffprobe** | **採用 (MVP)** | LUFS・true peak・無音・長さが取れる。追加依存なし。低ビットレートは音量が動かない (実測 E2) ので、相関と併用する。`astats` は使わない。`apsnr` は区別できず不採用 (実測 E10)。 |
| 音声: ずれ(オフセット) | ffmpeg `axcorrelate` / BBC `audio-offset-finder` (Apache-2.0, ★240) / audalign | **MVPは自前の相互相関(TS)** | `axcorrelate` は相関を音声ストリームで返すだけでオフセット抽出が面倒。`audio-offset-finder` はPythonで依存が増える。TS で PCM(8kHz mono) の正規化相互相関 (±500ms の総当たり) を実装した試作で、80ms 遅延を +80ms と正確に推定できた (実測 E9)。精度不足なら audio-offset-finder に差し替える (ADR-0006)。 |
| 音声: 総合diff | `sounddiff` (PyPI 0.2.1, JSON出力あり) | **採用しない (比較参照のみ)** | 新しく、所有者表記が PyPI と GitHub 経由で食い違い、license メタ情報が空。重要な依存にしない。P1で自前結果との突き合わせにだけ使うか検討。 |
| 音声: 知覚品質 | ViSQOL | **後回し** | 圧縮品質の推定向き。回帰(ずれ・音量)検知には不向きで、ビルドも重い。 |
| 音声: 内容一致 | chromaprint (fpcalc)、faster-whisper | **後回し (将来)** | 再エンコードに強い指紋照合、広告ナレーションの文字起こし比較。必要になってから。 |
| 人が見る | **DualView** (MIT, 動画/音声の並列比較) + **Audacity** | **補助として採用 (コード依存なし)** | Audacity は headless 不可で、GUI起動が必須、ダイアログで自動化が止まり、公式も mod-script-pipe の安全性を警告 → 自動化エンジンには不適。スペクトログラム/波形の重ね合わせを人が確認する用途に限定。 |
| ブラウザ捕捉 | **Playwright (`channel:'chrome'`)** + ページ内 `captureStream`+`MediaRecorder` | **採用** | 仮想デバイス不要。ただし **対象プレーヤーで動くか未確認**。 |
| ブラウザ捕捉 | `puppeteer-stream` (MIT, ★461, 活発) / Chrome拡張 `tabCapture` | フォールバック① | 確実に音声を録れるが拡張経由でPuppeteer前提。captureStreamが駄目な場合に Playwright の persistent context + 拡張読み込みで再現。 |
| ブラウザ捕捉 | BlackHole 等のループバック | フォールバック② | 手元に未導入 (`/Library/Audio/Plug-Ins/HAL` が空)。システム変更を伴うので最後の手段。 |
| 広告テスト素材 | **Google IMA 公式サンプルタグ** (`single_preroll_skippable` 等) | **P4a で採用** | 公式のテスト用タグ。自前のテストページで再生すれば、本番の広告配信にインプレッションを積まずに、広告用の解析パイプラインを検証できる。 |
| 自動化 | e2e (e2e-inc/e2e) | **MVPでは不採用、P5で再評価** | web側は内部でPlaywrightなので、動画プレーヤーのように操作が少ない対象では agent.act の非決定性と依存が余計。Android/iOSアプリ操作で価値が出る。 |

