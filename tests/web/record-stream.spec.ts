import { test } from "@playwright/test";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に test.fixme を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

test.describe("T-203 record-stream", () => {
  test.fixme("TC-203-01 5 秒録ると webm と wav ができ長さが 5±0.5 秒 @web", async () => {});
  test.fixme("TC-203-02 recording.webm を probe で読め映像と音声がある @web", async () => {});
  test.fixme("TC-203-03 compare(master, recording.webm) が master プロファイルで動く @web", async () => {});
});
