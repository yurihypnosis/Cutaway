import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-304 vmaf", () => {
  it.todo("TC-304-01 libvmaf 対応の ffmpeg を検出できる");
  it.todo("TC-304-02 VMAF が metrics.video に入る");
});
