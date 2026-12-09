import { test } from "@playwright/test";

// ケース定義: docs/02-architecture/test-cases/p2-p6-outline.md
// 着手時に test.fixme を実テストに置き換える (赤 → 緑)。ID は文字列リテラルの先頭にだけ書く。

test.describe("T-401 ima-page", () => {
  test.fixme("TC-401-01 IMA サンプルタグのページで広告が再生され録れる @web", async () => {});
  test.fixme("TC-401-02 広告が出ない場合 (空の VAST) を検知できる @web", async () => {});
});

test.describe("T-402 ad-metrics", () => {
  test.fixme("TC-402-01 広告の長さとスキップ出現秒を数値で取り基準と比べる @web", async () => {});
  test.fixme("TC-402-02 広告の LUFS と t 秒ごとの SSIM を比べる @web", async () => {});
});

test.describe("T-403 ad-on-site", () => {
  test.fixme("TC-403-02 実際の対象サイトで広告を検知できる @web (Q1 の確定後)", async () => {});
});
