# av-regression-lab

動画・音声リグレッション検証の実験レポ。**最初に `docs/README.md` を読む** (概要 → 要件 → アーキテクチャ → 解析仕様 → ADR → ロードマップ → チケット)。

## 作業の進め方

- **作業を再開するときは、まず `docs/04-roadmap/handoff.md`** (次に進める順番と、決めてもらうこと)。
- 作業は `docs/04-roadmap/tickets/` のチケット単位。着手前に、対象チケット → 依存チケット → チケットの「仕様」欄のリンク先 → 関連 ADR の順に読む。
- 着手時と完了時に、チケットの状態と `tickets/README.md` の表を更新する。依存チケットが全て `done` でないと `done` にできない。
- 設計判断を変えるときは、古い ADR を消さず、新しい ADR で置き換える (`docs/02-architecture/decisions/`)。
- 分からないことは `docs/05-risks/open-questions.md` に追加する。

## ドキュメントの整合 (`pnpm test` の `tests/unit/docs.test.ts` が確認する)

- 要件の「チケット」列と、各チケットの「要件」欄を一致させる。
- 閾値や期待値を変えるときは、`docs/03-research/experiments.md` (実測) → `analysis-spec.md` 5.2 (既定閾値) → `test-strategy.md` (期待値表) → チケットの受け入れ条件、の順に同じ値へ揃える。
- ID (`T-` / `ADR-` / `FR-` / `NFR-` / `TC-`) は実在するものだけを書く。`done` のチケットに `it.todo` を残さない。リンクは相対パスで、切れさせない。
- ffmpeg のバージョンが変わって数値がずれたら、実測ログを測り直して更新する。

## 規約

- TDD: **テストケースは実装より先に `docs/02-architecture/test-cases/` で定義済み** (ID は `TC-<チケット番号>-<連番>`)。着手するチケットの `it.todo("TC-…")` を実テストに置き換えて**赤**を確認し、実装して**緑**にする。ケースを足す・変えるときは、カタログ・テストのタイトル・チケットの `(TC-…)` を揃える。
- 解析ロジックは `tests/unit/` でネット不要・合成素材 (`pnpm fixtures`) で検証する。数値はハッシュでなく範囲で判定する。「※要実測」のケースは、先に測って `experiments.md` に追記してから期待値を確定する。
- テストのタイトルの先頭に TC の ID を書く。コメントなど他の場所に ID を書かない (件数の確認が崩れる)。
- 実サイトを開くテストは `tests/web/` に置き `@web` タグを付ける。既定の `pnpm test` には含めない。
- 層の依存の向きを守る (`docs/02-architecture/architecture.md` 2)。`src/analyze/` は他の層 (config / capture / targets / report / cli) を import しない。
- 対象サイト固有のセレクタ・操作は `src/targets/web-player/` に閉じる。
- ffmpeg は子プロセスで呼ぶ。呼び出しは `src/analyze/ffmpeg.ts` に集約し、引数は配列で渡す (シェルを通さない)。
- シェルスクリプトは **bash** で書く (`#!/usr/bin/env bash`、`set -euo pipefail`)。zsh では配列が単語分割されない。
- SSIM は yuv420p に揃えて測る。fps 変換はしない (ADR-0007)。
- 相対 import には **`.ts` 拡張子**を付ける (`import { x } from "./x.ts"`)。CLI は Node 24 が `.ts` を直接実行する (tsx は使わない) ためで、`.js` と書くと実行時に解決できない。tsconfig の `allowImportingTsExtensions` と `erasableSyntaxOnly` (enum・namespace・コンストラクタの引数プロパティなど、型を消すだけでは実行できない構文を禁止) で守る。
- Python は MVP では入れない (ADR-0006 の再評価条件を満たしたら検討)。

## 置かないもの

- `.auth/` `artifacts/` `fixtures/` は gitignore 済み。コミットしない。
