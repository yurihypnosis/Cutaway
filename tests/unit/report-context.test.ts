import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 設計: docs/02-architecture/report-design.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-308 report-run-context", () => {
  it.todo("TC-308-01 runScenario が run.json を書き、スキーマで読める");
  it.todo("TC-308-02 検査範囲の文が出る。全フレーム走査なし・音声なしの注意が出る");
  it.todo("TC-308-03 baseline の環境との差が警告になる。同じなら出ない");
  it.todo("TC-308-04 load average が CPU 数以上なら「負荷が高い」(境界は CPU 数ちょうど)");
  it.todo("TC-308-05 run.json が無い・壊れた run でもレポートは出る");
  it.todo("TC-308-06 metrics.json に baseline.audio が入り、無い metrics.json も読める");
});
