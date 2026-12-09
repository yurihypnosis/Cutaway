import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-303 report", () => {
  it.todo("TC-303-01 report.html に合否・チェック一覧・差分画像・録画リンクがある");
  it.todo("TC-303-02 失敗したチェックが先頭に並ぶ");
  it.todo("TC-303-03 同条件 5 回で偽陽性ゼロ、差し替えた動画で失敗する");
});
