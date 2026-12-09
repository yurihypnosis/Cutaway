# T-201 captureStream / canvas の可否スパイク

- フェーズ: P2
- 状態: done
- 依存: T-101
- 要件: FR-12
- ADR: ADR-0003

## 目的
対象プレーヤーで、映像+音声の録画 (B 方式) と canvas 取得 (A 方式) が使えるかを確かめる。対象サイトが未確定 (Q1) なので、まず自前の簡易プレーヤーページで確かめる。

## 成果物
`tests/web/fixtures/player.html` (T-101 の `master.mp4` を `<video>` で再生する)、`tests/web/capture-spike.spec.ts` (`@web`)。結果を ADR-0003 と open-questions の Q2 に反映する。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-201-capture-spike) の T-201。テストファイル: `tests/web/capture-spike.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] `captureStream()` + `MediaRecorder` で 3 秒録ると、映像と音声の両方のストリームを持つ webm ができる (ffprobe で確認)。長さは 3 ± 0.5 秒 (TC-201-01, TC-201-02)
- [x] canvas に `video` を描いて `toDataURL` が成功する (汚染されない) (TC-201-03)
- [x] headed / headless、自動再生の可否、Chrome のバージョン、起動フラグを記録する (TC-201-04)
- [x] 結果を ADR-0003 の「結果」に追記し、Q2 の状態を更新する [非テスト]

## メモ
自前ページでは B 方式が使えたので、T-204 は不要。実際の対象サイトでの結果は、Q1 が決まった後 (T-403 の前) に確かめ、ADR-0003 の「結果」に追記する (Q2 で追う)。結果は [E16](../../03-research/experiments.md)。
