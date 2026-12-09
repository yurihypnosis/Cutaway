# T-202 seek-sample の実装

- フェーズ: P2
- 状態: todo
- 依存: T-201
- 要件: FR-11
- ADR: ADR-0003

## 目的
本編の指定秒のフレームを、実時間再生に頼らず決定的に取る。

## 仕様
[architecture 3](../../02-architecture/architecture.md) の A 方式。

## 成果物
`src/capture/seek-sample.ts` の `sampleFrames(page, times, outDir)`、`tests/web/seek-sample.spec.ts` (`@web`)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-202-seek-sample) の T-202。テストファイル: `tests/web/seek-sample.spec.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [ ] 同じ t を 2 回取ると同一フレーム (T-104 の `frameSsim` ≥ 0.9999) (TC-202-01)
- [ ] `player.html` で t=0.5 を取ると閃光フレーム (YAVG ≥ 200) (TC-202-02)
- [ ] 出力 PNG のサイズが動画の解像度 (640x360) と同じ (TC-202-03)
- [ ] 9 サンプル (t=1〜9) の取得にかかった時間を記録する (実時間再生の 9 秒より短いこと) (TC-202-04)
