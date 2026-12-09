import { test } from "@playwright/test";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に test.fixme を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

test.describe("T-202 seek-sample", () => {
  test.fixme("TC-202-01 同じ t を 2 回取ると同一フレーム @web", async () => {});
  test.fixme("TC-202-02 t=0.5 が閃光フレーム @web", async () => {});
  test.fixme("TC-202-03 PNG が動画の解像度 640x360 @web", async () => {});
  test.fixme("TC-202-04 9 サンプルが実時間 9 秒より速い @web", async () => {});
});
