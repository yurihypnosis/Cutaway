import { test } from "@playwright/test";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に test.fixme を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

test.describe("T-201 capture-spike", () => {
  test.fixme("TC-201-01 録画に映像と音声の両方がある @web", async () => {});
  test.fixme("TC-201-02 録画の長さが 3±0.5 秒 @web", async () => {});
  test.fixme("TC-201-03 canvas が汚染されず toDataURL が成功する @web", async () => {});
  test.fixme("TC-201-04 headed と headless の結果が記録される @web", async () => {});
});
