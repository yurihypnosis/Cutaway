# T-102 ffmpeg ラッパー

- フェーズ: P1
- 状態: done
- 依存: T-001
- 要件: NFR-2, NFR-6
- ADR: ADR-0002

## 目的
ffmpeg / ffprobe の呼び出しを 1 か所に集約し、エラーを 3 種類 (ENV / INPUT / EXEC) に分ける ([analysis-spec 6](../../02-architecture/analysis-spec.md))。

## 仕様
[interfaces.md](../../02-architecture/interfaces.md) の `ffmpeg.ts`: `run`、`probe`、`ffmpegVersion`。`AnalysisError` は `kind: "ENV" | "INPUT" | "EXEC"` を持つ。

## 成果物
`src/analyze/ffmpeg.ts`。

## テスト
`tests/unit/ffmpeg.test.ts` (T-101 の素材を使う)。

ケース定義: [p1-foundation.md](../../02-architecture/test-cases/p1-foundation.md#t-102-ffmpeg-wrapper) の T-102。テストファイル: `tests/unit/ffmpeg.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] `run` は `execFile` に引数配列を渡し、シェルを通さない。ファイル名に `;` や `$(...)` を含めても解釈されず、INPUT エラーになる (TC-102-10)
- [x] ffmpeg が非 0 で終了したら `EXEC` の `AnalysisError` を投げ、`args`・`exitCode`・`stderr` を持つ (TC-102-02)
- [x] ffmpeg が見つからない (PATH を空にする) と `ENV` になる (TC-102-03)
- [x] 存在しないファイルを `probe` すると `INPUT` になる (TC-102-04)
- [x] `probe(master)`: `durationSec` = 10.0 ± 0.01、映像 640x360・fps 30・300 フレーム、音声 48000Hz・2ch (TC-102-05, TC-102-06, TC-102-07)
- [x] 音声のない動画を `probe` すると `audio` が未定義、映像のない音声を `probe` すると `video` が未定義 (TC-102-08, TC-102-09)
- [x] `ffmpegVersion()` が数字.数字 で始まる文字列を返す。メジャーバージョンは固定しない (TC-102-12)
