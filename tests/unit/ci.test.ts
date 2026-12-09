import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-601 ci", () => {
  it.todo("TC-601-01 CI の設定が pnpm test と typecheck を実行する");
  it.todo("TC-601-02 @web のテストは既定では回らない");
});
