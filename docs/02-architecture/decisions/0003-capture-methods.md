# ADR-0003: キャプチャは 2 方式とフォールバック順

状態: 採用 (2026-12-09)。B 方式は自前ページで検証済み (T-201、[E16](../../03-research/experiments.md))。対象サイト上は未検証 (Q1 の後)。

## コンテキスト
本編はシークして 1 フレームずつ取れるが、広告はシークできない場合がある。音声も取りたい。

## 決定
- A. seek-sample: `currentTime = t` → `seeked` + `requestVideoFrameCallback` → canvas。本編・映像用。
- B. record-stream: `captureStream()` + `MediaRecorder`。広告・音声用。
- B が使えないときの順: ① `tabCapture` 拡張 (`puppeteer-stream` 方式) → ② ループバック音声デバイス (BlackHole 等)。

## 理由
- A は実時間再生に依存せず決定的。
- B は仮想デバイスが要らず、映像と音声が同じ録画で揃う。
- ② は手元に未導入で、システム変更を伴うので最後にする。

## 再評価の条件
T-201 のスパイクで B が使えないと分かったとき。canvas が汚染される (DRM・クロスオリジン) と分かったとき。

## 結果 (T-201、2026-12-09)
自前の `player.html` (同一オリジンの HTTP サーバ、`master.mp4`)、Google Chrome 158.0.8127.108 で測った。数値は [E16](../../03-research/experiments.md)。
- **B 方式は使える。** headed・headless とも、`captureStream()` + `MediaRecorder` で映像と音声が 1 つの webm (VP9 / Opus) に入る。音声は無音ではなく、`muted` でも録れる。決定の内容 (2 方式とフォールバックの順) は変えない。フォールバック (`tabCapture`・ループバック) は、自前ページでは不要 ([T-204](../../04-roadmap/tickets/T-204-fallback-decision.md))。
- **A 方式 (canvas) も使える。** 同一オリジンなら `toDataURL` は汚染されない。
- **MediaRecorder の webm には duration が無い。** `probe` の `durationSec` は 0 になる。`recordStream` が録画を `ffmpeg -c copy` で詰め直して duration を持たせる (`probe` は変えない)。[T-203](../../04-roadmap/tickets/T-203-record-stream.md) で実装する。
- **A 方式の実装 (T-202、[E17](../../03-research/experiments.md)):** `sampleFrames` は seek の前に `requestVideoFrameCallback` を張ると決定的に取れ、9 サンプルが 0.2 秒未満。Chrome の canvas と ffmpeg のフレームは SSIM 0.9945 で、完全には一致しない。
- **未確認:** 対象サイト上、クロスオリジンや DRM の動画での canvas の汚染、`file://` での挙動。Q1 が決まったら、T-403 の前に確かめて、ここに追記する。
