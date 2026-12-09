import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-301 scenario-runner", () => {
  it.todo("TC-301-01 run:scenario が通しで動く");
  it.todo("TC-301-02 成果物が artifacts/<id>/<run-id>/ に揃う");
  it.todo("TC-301-03 終了コードが 0 / 1 / 2");
});
