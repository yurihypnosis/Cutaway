# 引き継ぎ: 次のセッションの進め方

2026-12-09 時点のスナップショット。P1 (解析コア) が終わり、P2 (実ブラウザの捕捉スパイク) は T-201・T-202・T-204 まで済んだ。次は T-203、そのあと T-205。**チケットの状態の正は [tickets/README.md](tickets/README.md)**。ここには「次に何をどの順で進めるか」と、「他の文書に書いていない、これまでのセッションで分かった文脈」をまとめる。P2 が終わったら、この文書は役目を終える (内容を各文書に移して消すか、書き直す)。

## 1. 再開の手順
1. 読む順番: [CLAUDE.md](../../CLAUDE.md) → [docs/README.md](../README.md) → この文書 → 着手するチケット → その依存チケット → チケットの「仕様」のリンク先 → 関連 ADR。
2. 環境を確かめる。
   ```bash
   cd /Users/yamamotoyu/Documents/workspace/coding/av-regression-lab
   ffmpeg -version | head -1      # ffmpeg 8.0.1 (Homebrew)。上げると数値がずれる (6 節)
   pnpm test                      # 16 ファイル / 316 件成功 / 17 件 todo。約 50 秒 (素材が無いときは +10 秒)
   pnpm typecheck                 # エラーなし
   ```
3. git は `main` ブランチ。P1 の完了時点でコミット済み (`P0 土台・文書と、P1 解析コア (T-101〜T-112) を実装`)。プッシュはしていない。コミット・プッシュ・`brew install` など外に出る操作は、頼まれるまでしない。

## 2. 現在地
| 項目 | 状態 |
|---|---|
| P0 (土台・文書・整合性テスト) | 完了 |
| P1 (解析コア) | 完了。変異素材 4 種を全て検知し、clean は合格する。`pnpm compare` の終了コードは 0 / 1 / 2 |
| P2 (捕捉スパイク) | 進行中。T-201 (B 方式・canvas とも使える、[E16](../03-research/experiments.md))・T-202 (seek-sample、[E17](../03-research/experiments.md))・T-204 (不要) は完了。残りは T-203・T-205 |
| `src/` | `analyze/` (ffmpeg・映像・音声・compare)、`config/schema.ts` (zod)、`cli/compare.ts`、`capture/seek-sample.ts` (`sampleFrames`)。`report/` `targets/` は空 |
| `tests/web/` | `fixtures/player.html` (自前プレーヤー。`window.spike.record` / `canvasProbe`)、`helpers/static-server.ts` (player.html と素材を同一オリジンで配る。Range 対応)、`capture-spike.spec.ts` (4 件緑)、`seek-sample.spec.ts` (4 件緑)。`record-stream` `ad` は `test.fixme` のまま |
| テスト | 316 件成功。todo の 17 件は P3〜P6 のケース |
| `fixtures/` | 6 素材が生成済み (gitignore)。`pnpm fixtures` で作り直せる |

## 3. P2 を進める順番
P2 はネット不要の P1 と違い、**実際の Chrome が要る**。Google Chrome は `/Applications/Google Chrome.app` にある (158.0.8127.108 で確認済み)。`playwright.config.ts` は `channel: "chrome"`、`headless: false`。

| 順 | チケット | 内容 | 先に分かっておくこと |
|---|---|---|---|
| 1 (済) | [T-201](tickets/T-201-capture-spike.md) | `captureStream` と canvas の可否 | 自前の `tests/web/fixtures/player.html` で `master.mp4` を再生して試す。headed と headless の差、自動再生の可否、Chrome のバージョン、起動フラグも記録する。結果で [ADR-0003](../02-architecture/decisions/0003-capture-methods.md) と Q2 を更新する |
| 2 (済) | [T-204](tickets/T-204-fallback-decision.md) | フォールバック判断 | 不要で閉じた (B 方式が使えたため) |
| 3 (T-202 済) | [T-202](tickets/T-202-seek-sample.md) / [T-203](tickets/T-203-record-stream.md) | seek-sample (済) と record-stream の実装 | ケースの Given / When / Then を書き足してから TDD (今は骨子のみ)。**T-203: MediaRecorder の webm は duration が無く `probe` が 0 を返す。`recordStream` が `ffmpeg -c copy` で詰め直す方針 (承認済み)。ffmpeg の呼び出しの置き場所と、capture → analyze の依存は、着手時に決めて確認する** |
| 4 | [T-205](tickets/T-205-baseline-store.md) | baseline 管理方式の判断 | T-104 と T-202 が済んでから。同じ動画を 5 回取って、画素比較と SSIM のぶれを実測する (Q4) |

- ケースの詳細は [p2-p6-outline.md](../02-architecture/test-cases/p2-p6-outline.md)。「実ブラウザ系は T-201 で可否が分かってから書き足す」方針。
- 実サイトを開くテストは `tests/web/` に置き、`@web` タグを付ける。既定の `pnpm test` には含めない (`pnpm test:web` で手動実行)。
- **実行の手順**: `pnpm fixtures` で素材を作ってから `pnpm test:web`。`pnpm test:web -- --grep "TC-202"` のように絞れる (Playwright 直接なら `pnpm exec playwright test tests/web/<file> --grep @web`)。Chrome が実際に起動して音声も出る設定ではない (`--mute-audio` が既定で付く)。
- **T-201 で分かった罠**: `file://` ではなく HTTP で配る。data URL の `split(",")` は mimeType (`codecs=vp9,opus`) のカンマで壊れる (`;base64,` で分ける)。webm の長さはデコード (`ffmpeg -f null` の time=) で測る。
- **T-202 で分かった罠 ([E17](../03-research/experiments.md))**: `requestVideoFrameCallback` は seek の**前**に張る (`seeked` の後では取りこぼす)。Chrome の canvas と ffmpeg のフレームは SSIM 0.9945 で一致しない。baseline は `sampleFrames` と同じ経路で取る前提で T-205 を判断する。テストの `console.log` などに TC の ID を書かない (件数の確認が崩れる)。
- **T-203 の決定済み事項**: ffmpeg の呼び出しは `src/analyze/remux.ts` (新規。`remuxCopy`・`extractWav`) に置き、`src/capture/` がそれを import する (capture → analyze の一方向。`architecture.md` 2 の依存図に矢印を足す)。T-205 の実測は A 方式 (`sampleFrames`) の PNG を 5 回取る。実測ログは実行順に E18 (T-203)・E19 (T-205)。
- Q1 (実際の検証対象サイト) は未確定。YouTube は「イメージ」で、実行対象ではない。P2 は自前ページで進め、実サイトでの結果は Q1 が決まってから追記する (T-403 の前)。

## 4. 1 チケットの進め方 (TDD)
手本は P1 の各テスト (例: `tests/unit/compare.test.ts`)。

1. チケットを読み、`doing` にする。**チケットと [tickets/README.md](tickets/README.md) の表の両方**を直す。
2. ケース定義 ([test-cases/](../02-architecture/test-cases/README.md)) を読む。
3. `it.todo("TC-… …")` を実テストに置き換える。タイトルの**先頭**に ID を書き、コメントには書かない。測定の道具は `tests/unit/helpers/` (`FIX`、`makeTmpDir`、`probeRaw`、`streamMd5`、`frameYavg`、`silenceIntervals`、`ff`、`framePng`)。**テスト側の測定は `src/analyze/` に依存させない**。
4. `pnpm test` で**赤**を確認する (理由が「未実装」で、テストの書き間違いでないこと)。
5. `src/` に実装して**緑**にする。`pnpm typecheck` も通す。
6. 「※要実測」のケースは、先に測って [実測ログ](../03-research/experiments.md) に次の番号 (**E16 以降**) で追記し、期待値を確定してから緑にする。
7. 受け入れ条件に `[x]` を付け、チケットと表を `done` にする。`done` のチケットに `it.todo` や未チェックの条件が残るとテストが落ちる。
8. 数値や設計を変えたときは、**実測ログ → 解析仕様 5.2 → 期待値表 (`test-strategy.md`) → チケットの受け入れ条件 → カタログ → テストのタイトル** の順に、同じ値へ揃える (CLAUDE.md)。

## 5. ユーザーに決めてもらうこと
| 項目 | いつまでに | 内容 |
|---|---|---|
| Q1: 実際の対象サイト | P4 の前 | `src/targets/web-player/` の中身と T-403 がこれ待ち |
| Google Chrome のバージョン | T-201 | インストール済みだがバージョンは未確認。T-201 で記録する |
| `ffmpeg-full` (VMAF) | T-304 | `brew install ffmpeg-full` は keg-only で、導入には確認が要る。P3 まで不要 |
| テスト時間 | 任意 | `pnpm test` が約 50 秒。`compare` の統合テスト (約 35 秒) で測定結果を共有すれば短くできる |
| プッシュ | 任意 | リモートの有無は未確認。頼まれるまでしない |

## 6. これまでのセッションで分かったこと (文書の外にあった文脈)

### ユーザーについて
- **日本語で話す。**文書も日本語。簡潔に。
- 判断は**実測と比較で示す**。他の選択肢も調べ、根拠を数字で見せる。
- **文書どうしの整合を重視する** (そのため整合性テストがある)。数値は、元になる文書を直してから、そこに依存する文書へ広げる。
- 実際の対象は YouTube ではない。YouTube 固有の文書は作らない。
- 外に出る操作 (コミット、プッシュ、`brew install` など) は、先に聞く。仕様・設計を変えるとき、期待値が想定と大きく食い違ったとき、同じ失敗に 3 回当たったときは、止まって確認する。

### 技術の規約
- 相対 import は **`.ts` 拡張子**を付ける (`./x.ts`)。`enum`・`namespace`・コンストラクタの引数プロパティは使えない (`erasableSyntaxOnly`)。CLI は `node src/cli/compare.ts` で動く (Node 24 が TypeScript を直接実行する。`tsx` は使わない)。`import.meta.main` を使うので Node 24.2 以上。
- シェルスクリプトは bash。zsh は変数を単語分割しない。**zsh には `PIPESTATUS` がない** (終了コードは pipe を通さずに読む)。
- `pnpm compare -- <baseline> <target> --scan` のように、`--` のあとにオプションを書いても動く (CLI が先頭の `--` を取り除く)。成果物は `--out` か `artifacts/compare-<run-id>/` に出る。
- ffmpeg は 8.0.1 (Homebrew)。**brew には 9.1 が出ているが、上げない。**上げると AAC・x264 の結果が変わり、実測ログの数値がずれる (上げたら E1〜E15 を測り直す)。
- 素材の `mut_d_lowbr` は `-threads 1` が必要。ABR + VBV の x264 は、スレッド数で結果が変わる ([E1](../03-research/experiments.md))。
- `vitest` の `globalSetup` は、`scripts/make-fixtures.sh` が素材より新しいと素材を作り直す (約 10 秒)。

### 測定の落とし穴 (どれも実際にはまった)
- PNG にしたフレームを `ssim` で比べるとき、**フィルタの中で `format=yuv420p` に揃える**。揃えないと値が変わる (E5)。
- PNG ペアの SSIM は、低ビットレートでは全フレーム stats より**約 0.015 高い** (E15)。判定は PNG ペアの値で書く。
- `ffmpeg -ss t` は「t 以上の最初のフレーム」を返す。半フレーム引く規則がある (E4)。範囲外の t は出力が空になるので、最後のフレームに丸める。
- `between(t,a,b)` は両端を含む。30fps で `3.0667` と書くと 3 フレームになる。
- `ebur128` の Summary は小数 1 桁で、差を取ると丸めが判定に混ざる。`metadata=1` で測る。全無音の true peak は `−inf` になるので、下限値 −150 dBTP にする (E11)。
- 合成素材の音声は 440Hz のサイン波が優勢で、真のラグ以外でも相関が 0.9 前後になる (E13)。実素材での精度は Q6。
- 閾値ちょうどの値は、浮動小数の誤差 (`(6.06 − 6.0) × 1000` が 60.00000000000007) で落ちる。差は 6 桁に丸めてから比べる。
- Node の `Buffer` から `Float32Array` を作るときは、いったんコピーする (`byteOffset` が 4 の倍数でないと `RangeError`)。PCM のようなバイナリは `runBinary` で受ける (`run` は UTF-8 の文字列にするので壊れる)。
- 素材の数値は、ffmpeg のバージョンや生成の細部で動く。**テストは範囲で書き、ハッシュで判定しない**。

### 文書の整合性テスト (`docs.test.ts`) の癖
- 表のセルに `|` を書かない (列がずれて ID を読み損ねる。絶対値は「…の絶対値」と書く)。
- 文書中の `T-nnn` `ADR-nnnn` `FR-nn` `NFR-n` `TC-nnn-nn` は、実在するものだけ。例として書く ID も実在するものにする。
- カタログの表の先頭の列は、ケース ID だけにする。
- フェーズの状態 (`roadmap.md`) は、範囲内のチケットの状態から決まる。チケットを `done` にしたら、`tickets/README.md` の表も揃える。

### 作業用ディレクトリは消える
セッションの作業ディレクトリ (`/private/tmp/claude-501/s/…/scratchpad`) は、セッション固有で、消える前提で扱う。残す価値があるものは、リポジトリに移す。相互相関のプロトタイプは [xcorr-prototype.mjs](../03-research/prototypes/xcorr-prototype.mjs) に残してある (本体は `src/analyze/align.ts`)。

## 7. P2 の後
詳細は [roadmap.md](roadmap.md) と各チケット。
- **P3**: P1 と P2 の両方が終わってから。[T-302](tickets/T-302-baseline-calibration.md) で閾値を校正し (Q7 の残り、master の `ssimMin` の妥当性もここ)、[T-304](tickets/T-304-vmaf.md) で VMAF を足す (`ffmpeg-full` が要る)。
- **P4**: IMA サンプルタグの自前ページ (T-401・T-402) は進められる。**対象サイト上 (T-403) は Q1 の確定待ち**。
- **P5・P6**: 任意と CI。P1 の `compare` が動くので着手できる。

## 8. 困ったときの参照先
| 知りたいこと | 場所 |
|---|---|
| 全体像・用語・要件 | [overview.md](../01-overview/overview.md)・[glossary.md](../01-overview/glossary.md)・[requirements.md](../01-overview/requirements.md) |
| 層の構成・依存の向き | [architecture.md](../02-architecture/architecture.md) |
| 計算の仕方・既定閾値 | [analysis-spec.md](../02-architecture/analysis-spec.md) |
| 関数の形 | [interfaces.md](../02-architecture/interfaces.md) |
| 成果物・シナリオの形 | [data-model.md](../02-architecture/data-model.md) |
| 素材の仕様・期待値表 | [test-strategy.md](../02-architecture/test-strategy.md) |
| テストケース | [test-cases/](../02-architecture/test-cases/README.md) |
| 設計判断の理由 | [decisions/](../02-architecture/decisions/README.md) |
| 実測の数値 | [experiments.md](../03-research/experiments.md) |
| ツールを選んだ理由 | [tool-selection.md](../03-research/tool-selection.md) |
| 未確定事項 | [open-questions.md](../05-risks/open-questions.md) |
