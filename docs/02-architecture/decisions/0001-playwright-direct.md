# ADR-0001: Playwright を直接使い、e2e は MVP で採用しない

状態: 採用 (2026-12-09)

## コンテキスト
e2e (e2e-inc/e2e, Apache-2.0) は、自然言語のゴールをエージェントが実行する E2E フレームワークで、web / iOS / Android に対応する。web では内部で Playwright を使う。

## 決定
Web の操作と捕捉は `@playwright/test` を直接使う。e2e は MVP では使わない。

## 理由
- 動画プレーヤーの操作 (開く・再生・一時停止・シーク) は少なく決定的で、エージェントによる操作が要らない。
- `agent.act` は非決定的で、依存も増える。リグレッション検証では結果が毎回同じであることが重要。
- e2e の web 側は Playwright なので、後から載せ替えても失うものが少ない。

## 結果
`playwright.config.ts` と `tests/web/*.spec.ts` で完結する。

## 再評価の条件
Android / iOS アプリの操作が必要になったとき (T-502)。
