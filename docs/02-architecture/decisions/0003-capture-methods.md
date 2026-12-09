# ADR-0003: キャプチャは 2 方式とフォールバック順

状態: 採用 (2026-12-09)。ただし B 方式は対象プレーヤーで未検証 (T-201)。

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
