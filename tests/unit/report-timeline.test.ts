import { describe, it } from "vitest";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 設計: docs/02-architecture/report-design.md
// 着手時に it.todo を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

describe("T-309 report-timeline-evidence", () => {
  it.todo("TC-309-01 waveformPeaks が区間ごとの最小・最大を返す");
  it.todo("TC-309-02 runScenario が基準の音声と波形のピークを書く。音声のない対象では書かない");
  it.todo("TC-309-03 波形の重ね書き (基準と対象、無音区間、offset の注記)");
  it.todo("TC-309-04 時間軸の帯に、映像・無音・音のずれが同じ秒の軸で並ぶ");
  it.todo("TC-309-05 フレームの切替が CSS のラジオボタンだけでできる");
  it.todo("TC-309-06 基準と対象の音声を聞き比べられる");
  it.todo("TC-309-07 音のずれの拡大図: 立ち上がりの前後 200 ms を、基準と対象の 2 段で出す");
  it.todo("TC-309-08 失敗・ぎりぎりの秒ごとにフレームの節があり、時間軸の帯と「問題のある秒」のリンクが届く");
});
