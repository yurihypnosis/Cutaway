# T-203 record-stream の実装

- フェーズ: P2
- 状態: todo
- 依存: T-201
- 要件: FR-12
- ADR: ADR-0003

## 目的
広告・音声用に、実時間で映像+音声を録る。

## 仕様
[architecture 3](../../02-architecture/architecture.md) の B 方式。

## 成果物
`src/capture/record-stream.ts` の `recordStream(page, durationSec, outDir)`、`tests/web/record-stream.spec.ts` (`@web`)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-203-record-stream) の T-203。テストファイル: `tests/web/record-stream.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 5 秒録ると、`recording.webm` と `audio.wav` ができる。録画の長さは 5 ± 0.5 秒 (TC-203-01)
- [ ] `recording.webm` を T-102 の `probe` で読め、映像と音声の両方がある (TC-203-02)
- [ ] `compare(master, recording.webm)` が (`master` プロファイルで) エラーなく動く。得られた数値は [実測ログ](../../03-research/experiments.md) に、次の番号で追記する (TC-203-03)

## メモ
MediaRecorder の webm は duration を持たず、`probe` の `durationSec` が 0 になる ([E16](../../03-research/experiments.md))。`recordStream` は録画を `ffmpeg -c copy` で詰め直して duration を持たせる (`probe` は変えない)。ffmpeg の呼び出しは `src/analyze/ffmpeg.ts` に集約する決まりなので、詰め直しの置き場所と、層の依存 (capture から analyze を呼んでよいか) は、着手時に決めて確認する。
