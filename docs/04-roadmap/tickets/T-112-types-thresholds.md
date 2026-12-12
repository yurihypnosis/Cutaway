# T-112 型と既定閾値

- フェーズ: P1
- 状態: done
- 依存: T-001
- 要件: FR-8
- ADR: ADR-0002

## 目的
解析層の共通の型と、既定閾値を 1 か所に置く。ドキュメントの表とコードの値が食い違わないようにする。

## 仕様
[interfaces.md](../../02-architecture/interfaces.md) の `types.ts` / `thresholds.ts`、[analysis-spec 5.2](../../02-architecture/analysis-spec.md) の表。

## 成果物
`src/analyze/types.ts` (`Profile`、`Thresholds`、`CompareOptions`、`Check`、`FrameSample`、`FrameScan`、`Metrics`、`Result` など)、`src/analyze/thresholds.ts` (`DEFAULT_THRESHOLDS`)。

## テスト
`tests/unit/thresholds.test.ts`。

ケース定義: [p1-compare.md](../../02-architecture/test-cases/p1-compare.md#t-112-types-thresholds) の T-112。テストファイル: `tests/unit/thresholds.test.ts`。ケースは `it.todo` (Playwright は `test.fixme`) として定義済み。着手時に実テストへ置き換える。

## 受け入れ条件
- [x] `DEFAULT_THRESHOLDS.golden` / `.master` の 9 つの値が、analysis-spec 5.2 の表と一致する (テストがドキュメントの表を読んで比べる) (TC-112-01, TC-112-02)
- [x] `golden` の各閾値は、`master` と同じかそれより厳しい (下限は大きく、上限は小さい) (TC-112-03)
- [x] 型は他の層を import しない (NFR-2) (TC-112-05)
