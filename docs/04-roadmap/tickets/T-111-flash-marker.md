# T-111 閃光マーカーの検出

- フェーズ: P1
- 状態: done
- 依存: T-101, T-102
- 要件: FR-7
- ADR: -

## 目的
素材に埋めた閃光フレームの時刻を求め、A/V スキューの計算に使う。

## 仕様
[analysis-spec 4](../../02-architecture/analysis-spec.md): `signalstats` の YAVG ≥ 200 の最初のフレームの `pts_time` ([実測 E7](../../03-research/experiments.md))。

## 成果物
`src/analyze/align.ts` の `findMarker(file, opts?)`。A/V スキューの判定は T-110 の `compare` が行う。

## テスト
`tests/unit/marker.test.ts`。

ケース定義: [p1-compare.md](../../02-architecture/test-cases/p1-compare.md#t-111-flash-marker) の T-111。テストファイル: `tests/unit/marker.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] master、mut_b_gain、mut_c_delay、mut_d_lowbr: `findMarker` = 0.5 ± 0.034 (1 フレーム以内) (TC-111-01, TC-111-02)
- [x] 閃光のない映像 (テスト内で `testsrc2` だけから作る) は `null` (TC-111-03)
- [x] `yavgMin` を引数で変えられる (既定 200) (TC-111-04)
