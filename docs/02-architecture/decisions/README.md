# 設計判断 (ADR)

1 判断 1 ファイル。状態は `採用` / `置換` / `提案`。判断を変えるときは古い ADR を消さず、新しい ADR で置き換える。

| ID | 判断 | 状態 |
|---|---|---|
| [0001](0001-playwright-direct.md) | Web の操作と捕捉は Playwright を直接使い、e2e は MVP で採用しない | 採用 |
| [0002](0002-ffmpeg-comparison-engine.md) | 比較エンジンは ffmpeg。VMAF は後段で追加 | 採用 |
| [0003](0003-capture-methods.md) | キャプチャは 2 方式 (seek-sample / record-stream) とフォールバック順 | 採用 |
| [0004](0004-two-baselines.md) | baseline は golden と master の 2 種類 | 採用 |
| [0005](0005-manual-aids.md) | DualView と Audacity は人の目視の補助に限る | 採用 |
| [0006](0006-typescript-only-mvp.md) | MVP は TypeScript のみ。Python を入れない | 採用 |
| [0007](0007-frame-pair-ssim.md) | SSIM はフレームペア方式で、yuv420p に揃えて測る | 採用 |
| [0008](0008-baseline-self-managed.md) | baseline は自前で管理し、判定の主指標は SSIM のまま (Playwright のスナップショットは使わない) | 採用 |
| [0009](0009-same-path-baseline-alignment.md) | 録画のずれは同じ経路の golden で相殺し、seek-sample の PNG は PNG ペアで比べる | 採用 |
| [0010](0010-report-display-only.md) | レポートは判定を変えず、使用率は表示専用にする。JavaScript は使わない | 採用 |
| [0011](0011-waveform-residual-opt-in.md) | 開始位置のずれを引いた後の波形の残差を、オプトインの判定 `audio.waveform` として足す | 採用 |

書式: コンテキスト / 決定 / 理由 / 結果 / 再評価の条件。
