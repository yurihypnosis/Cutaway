import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-302 baseline-calibration", () => {
  it.todo("TC-302-01 baseline:update だけが golden を書き換える");
  it.todo("TC-302-02 校正の規則どおりに閾値を保存する");
  it.todo("TC-302-03 校正値が master より緩ければ master に丸める");
  it.todo("TC-302-04 校正後に同条件 5 回が全て合格する");
});
