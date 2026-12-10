# ドキュメント

Cutaway の全体像・要件・設計・仕様・調査・チケットをまとめたもの。人もエージェントも、ここを入口に文脈を把握する。

## 読む順
1. [01-overview/overview.md](01-overview/overview.md): 何のために、どこまでやるか。ユースケースと成功基準。
2. [01-overview/requirements.md](01-overview/requirements.md): 要件 (FR / NFR) と、実装するチケットの対応。
3. [01-overview/glossary.md](01-overview/glossary.md): 用語。
4. [02-architecture/architecture.md](02-architecture/architecture.md): 全体の流れ、層、依存の向き、キャプチャ方式。
5. [02-architecture/analysis-spec.md](02-architecture/analysis-spec.md): 計算の仕様と既定閾値 (最も詳しい)。
6. [02-architecture/data-model.md](02-architecture/data-model.md): シナリオ・成果物・baseline・JSON の形。
7. [02-architecture/interfaces.md](02-architecture/interfaces.md): コマンドとモジュールの入口。
8. [02-architecture/test-strategy.md](02-architecture/test-strategy.md): 合成素材と期待値表、テスト一覧。
9. [02-architecture/test-cases/](02-architecture/test-cases/README.md): **実装より先に定義したテストケース** (TC ID、前提・操作・期待値)。
10. [02-architecture/decisions/](02-architecture/decisions/README.md): 設計判断 (ADR 0001〜0010)。
    - レポートを作る・直すときは、[02-architecture/report-design.md](02-architecture/report-design.md) (読み手の問い・比較情報・表現) を先に読む。
11. [03-research/](03-research/tool-selection.md): ツール比較と、手元での実測。
12. [04-roadmap/roadmap.md](04-roadmap/roadmap.md) と [tickets/](04-roadmap/tickets/README.md): フェーズと作業単位。
13. [04-roadmap/handoff.md](04-roadmap/handoff.md): **作業を再開するときの手引き** (次に進める順番、決めてもらうこと、文書の外にあった文脈)。
14. [05-risks/open-questions.md](05-risks/open-questions.md): 未確定事項とリスク。

## 構造
```
docs/
├─ README.md                      入口 (このファイル)
├─ 01-overview/                   何を・なぜ
│   ├─ overview.md                目的・ユースケース・スコープ・成功基準
│   ├─ requirements.md            FR-1〜FR-18 / NFR-1〜NFR-7 とチケットの対応
│   └─ glossary.md
├─ 02-architecture/               どう作るか
│   ├─ architecture.md            層・依存・キャプチャ方式
│   ├─ analysis-spec.md           計算の仕様・既定閾値・校正
│   ├─ data-model.md              シナリオ・成果物・JSON
│   ├─ interfaces.md              コマンド・関数
│   ├─ report-design.md           レポートの情報設計 (読み手の問い・比較情報・表現)
│   ├─ test-strategy.md           合成素材・期待値・テスト一覧
│   ├─ test-cases/                テストケース定義 (TC-…)。p1-*.md、p2-p6-outline.md、README.md
│   └─ decisions/                 ADR 0001〜0010
├─ 03-research/                   調べたこと
│   ├─ tool-selection.md          ツール比較
│   ├─ experiments.md             実測ログ (E1〜E22)。数値の根拠
│   └─ prototypes/                実測に使ったプロトタイプ (xcorr-prototype.mjs)、レポートの見た目のモック (report-mock/)
├─ 04-roadmap/                    いつ・何から
│   ├─ roadmap.md
│   ├─ handoff.md                 作業を再開するときの手引き (今は P3 の入口。フェーズごとに書き直す)
│   └─ tickets/                   T-001〜 (1 件 1 ファイル)
└─ 05-risks/
    └─ open-questions.md          Q1〜Q9 とリスク
```

## 整合性のルール
- **要件 ↔ チケット**: 要件の「チケット」列と、各チケットの「要件」欄は一致させる。
- **数値の出どころ**: 閾値と期待値は [実測ログ](03-research/experiments.md) の数値から決め、analysis-spec 5.2 → test-strategy の期待値表 → チケットの受け入れ条件、の順に同じ値を使う。値を変えるときは 3 つとも直す。`T-112` のテストが analysis-spec の表とコードの値を比べる。
- **テストケース**: カタログの TC、テストのタイトル先頭の ID、チケットの受け入れ条件末尾の `(TC-…)` を一致させる。`done` のチケットに `it.todo` を残さない。
- **決定の履歴**: 判断を変えるときは古い ADR を消さず、新しい ADR で置き換える。
- **機械的な確認**: `pnpm test` の `tests/unit/docs.test.ts` が、リンク・ID の参照 (T- / ADR- / FR- / TC-)・チケット一覧・要件との対応・テストケースの対応・ロードマップの状態を確かめる。

## 作業するときの参照の仕方
- 着手前: 対象チケット → 依存チケット → 仕様 (チケットの「仕様」欄のリンク) → 関連 ADR の順に読む。
- 判断が変わったとき: ADR を新しく書き、仕様・テスト戦略・チケットを揃える。
- 分からないことが出たとき: [open-questions.md](05-risks/open-questions.md) に追加する。
