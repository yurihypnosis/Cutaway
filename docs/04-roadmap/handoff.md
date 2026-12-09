# 引き継ぎ: 次のセッションの進め方

2026-12-09 時点のスナップショット。P2 (捕捉スパイク) が終わり、**次は P3 (シナリオ実行と baseline 運用)**。**チケットの状態の正は [tickets/README.md](tickets/README.md)**。ここには「次に何をどの順で進めるか」と、「他の文書に書いていない、これまでのセッションで分かった文脈」をまとめる。フェーズが終わるたびに、この文書を次のフェーズの入口として書き直す (古い内容は、各文書に移してから消す)。

## 1. 再開の手順
1. 読む順番: [CLAUDE.md](../../CLAUDE.md) → [docs/README.md](../README.md) → この文書 → 着手するチケット → その依存チケット → チケットの「仕様」のリンク先 → 関連 ADR。
2. 環境を確かめる。
   ```bash
   cd /Users/yamamotoyu/Documents/workspace/coding/av-regression-lab
   ffmpeg -version | head -1                                              # ffmpeg 8.0.1 (Homebrew)。上げると数値がずれる (6 節)
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --version   # 158.0.8127.108。違うと E16〜E19 の数値がずれうる
   pnpm test                      # 16 ファイル / 318 件成功 / 17 件 todo。約 60 秒 (素材が無いときは +10 秒)
   pnpm typecheck                 # エラーなし
   ```
   `fixtures/` が無ければ `pnpm fixtures`。
3. git は `main` ブランチ。P2 の完了までコミット済み (最新のコミットは `git log -1` で確認)。プッシュはしていない。コミット・プッシュ・`brew install` など外に出る操作は、頼まれるまでしない。

## 2. 現在地
| 項目 | 状態 |
|---|---|
| P0 (土台・文書・整合性テスト) | 完了 |
| P1 (解析コア) | 完了。変異素材 4 種を全て検知し、clean は合格する。`pnpm compare` の終了コードは 0 / 1 / 2 |
| P2 (捕捉スパイク) | **完了**。A 方式 (`sampleFrames`、[E17](../03-research/experiments.md))、B 方式 (`recordStream`、[E18](../03-research/experiments.md))、baseline の管理方式 ([E19](../03-research/experiments.md)、[ADR-0008](../02-architecture/decisions/0008-baseline-self-managed.md)) が決まった |
| P3 | 未着手。T-301 の依存 (T-110・T-202・T-203) は全て done で、すぐ着手できる。ただし**先に Q8・Q9 の方針をユーザーと決める** (3 節) |
| `src/` | `analyze/` (ffmpeg・映像・音声・compare・remux)、`config/schema.ts` (zod)、`cli/compare.ts`、`capture/` (`seek-sample.ts` の `sampleFrames`、`record-stream.ts` の `recordStream`)。`report/` `targets/` は空 |
| `tests/web/` | `fixtures/player.html` (自前プレーヤー)、`helpers/static-server.ts`、`capture-spike.spec.ts` (4 件)、`seek-sample.spec.ts` (4 件)、`record-stream.spec.ts` (3 件) が緑。`ad.spec.ts` は `test.fixme` (P4) |
| テスト | `pnpm test` 318 件成功、`pnpm test:web` 11 件成功 (5 件は P4 の `fixme`)。todo の 17 件は P3〜P6 のケース |
| `fixtures/` | 6 素材が生成済み (gitignore)。`pnpm fixtures` で作り直せる |

## 3. P3 を進める順番
| 順 | チケット | 内容 | 先に分かっておくこと |
|---|---|---|---|
| 0 | (決定) | Q8・Q9 の方針をユーザーと決める | 下の「決めてから着手すること」 |
| 1 | [T-301](tickets/T-301-scenario-runner.md) | シナリオランナー (`pnpm run:scenario <id>`) | テスト (`tests/unit/runner.test.ts`) は `file` ターゲットで書く (ネット不要)。`web` ターゲットのつなぎ込みは Q8・Q9 の決定に従う。ケースは Given / When / Then を先に書き足す |
| 2 | [T-302](tickets/T-302-baseline-calibration.md) | `baseline:update` と `calibrate` | T-205 (済)・T-301 が依存。閾値の校正は**捕捉方式ごと**に行う (ADR-0008) |
| 3 | [T-303](tickets/T-303-report.md) | HTML レポート。**P3 の完了条件** (clean 5 回で偽陽性ゼロ、mut_a / mut_c で失敗) | T-301 が依存 |
| 4 | [T-304](tickets/T-304-vmaf.md) | VMAF | `ffmpeg-full` の導入が要る。**インストールは先にユーザーに確認** |

### 決めてから着手すること
- **Q8: 録画と master の位置合わせ** ([open-questions](../05-risks/open-questions.md)、[E18](../03-research/experiments.md))。`recordStream` の録画は、最初のフレームを待ってから始めると映像が master と揃う (閃光 0.50 秒、SSIM 0.99 台) が、**音声が約 −80〜−100 ms ずれる** (`master` の `offsetMsMax` 50 ms と `avSkewMsMax` 80 ms を超える)。始め方を変えてもずれは残る。候補: (a) 閃光の位置で映像の時刻を揃えてから `compare` する、(b) 音声を `audio.offsetMs` だけずらして比べる、(c) `master` の許容を広げる。録画 (5 秒) と master (10 秒) の長さが違う場合に `audio.duration` と `audio.silence` が落ちる点も、比べ方で決める。仕様・閾値を変えるので、**実測 → 解析仕様 5.2 → テスト戦略 → チケット → カタログ → テストのタイトルの順に揃え、ADR を足す** (CLAUDE.md)。
- **Q9: seek-sample のフレーム (PNG) を `compare` にどう渡すか。** `compare` / `compareFramesAt` は動画ファイル 2 つを受け取り、ffmpeg でフレームを抽出して比べる。一方 `sampleFrames` は PNG を作る。ADR-0008 は「baseline の PNG は `sampleFrames` と同じ経路で取り、ffmpeg 抽出と混ぜない」とした (混ぜると SSIM が約 0.0055 下がる、E17)。そのため、PNG 同士を比べる入口 (例: `compareFramePairs(baselineDir, targetDir, times, opts)`) を `analyze` に足すか、別の形にするかを決める。`analyze` は他の層を import しない規則は守る。
- 上の 2 つは、ユーザーに選択肢と推奨を示して決めてもらう。決まったら open-questions を更新する。

### そのほか
- ケースの詳細は [p2-p6-outline.md](../02-architecture/test-cases/p2-p6-outline.md)。
- 実サイトを開くテストは `tests/web/` に置き、`@web` タグを付ける。既定の `pnpm test` には含めない。
- **実行の手順**: `pnpm fixtures` で素材を作ってから `pnpm test:web` (全 @web が走る。約 1 分)。**`pnpm test:web -- --grep "TC-203"` では絞れない** (スクリプトが `--grep @web` を持っているため、全件が走る)。絞るなら `pnpm exec playwright test tests/web/record-stream.spec.ts --grep TC-203` のように、ファイルを指定する。Chrome は実際に起動する (headed)。音は出ない (`--mute-audio` が既定で付く)。
- Q1 (実際の検証対象サイト) は未確定。YouTube は「イメージ」で、実行対象ではない。P2 は自前ページで進めた。実サイトでの結果は Q1 が決まってから追記する (T-403 の前)。

## 4. 1 チケットの進め方 (TDD)
手本は P1 の各テスト (例: `tests/unit/compare.test.ts`) と、P2 の `tests/web/record-stream.spec.ts`。

1. チケットを読み、`doing` にする。**チケットと [tickets/README.md](tickets/README.md) の表の両方**を直す。
2. ケース定義 ([test-cases/](../02-architecture/test-cases/README.md)) を読む。骨子だけのケースは、Given / When / Then を書き足す (表は変えない。T-202・T-203 の書き方が手本)。
3. `it.todo("TC-… …")` (Playwright は `test.fixme`) を実テストに置き換える。タイトルの**先頭**に ID を書き、コメントや `console.log` には書かない。測定の道具は `tests/unit/helpers/` (`FIX`、`makeTmpDir`、`probeRaw`、`streamMd5`、`frameYavg`、`silenceIntervals`、`ff`、`framePng`)。**テスト側の測定は `src/analyze/` に依存させない**。
4. テストを実行して**赤**を確認する (理由が「未実装」で、テストの書き間違いでないこと)。実装はまず `throw new Error("not implemented")` のスタブにする。
5. `src/` に実装して**緑**にする。`pnpm typecheck` も通す。
6. 「※要実測」のケースは、先に測って [実測ログ](../03-research/experiments.md) に次の番号 (**E20 以降**) で追記し、期待値を確定してから緑にする。測定スクリプトは scratchpad に置く (リポジトリには入れない。残す価値のある結果は実測ログに書く)。
7. 受け入れ条件に `[x]` を付け、チケットと表を `done` にする。`done` のチケットに `it.todo` や未チェックの条件が残るとテストが落ちる。
8. 数値や設計を変えたときは、**実測ログ → 解析仕様 5.2 → 期待値表 (`test-strategy.md`) → チケットの受け入れ条件 → カタログ → テストのタイトル** の順に、同じ値へ揃える (CLAUDE.md)。
9. 期待値が文書の想定と大きく食い違ったら、閾値や実装を直さず、止まって報告する。

## 5. ユーザーに決めてもらうこと
| 項目 | いつまでに | 内容 |
|---|---|---|
| Q8: 録画と master の位置合わせ | T-301 の前 | 3 節。候補 (a)(b)(c)。ADR を足す |
| Q9: PNG を `compare` に渡す形 | T-301 の前 | 3 節。`analyze` に PNG ペアの入口を足すか |
| Q1: 実際の対象サイト | P4 の前 | `src/targets/web-player/` の中身と T-403 がこれ待ち |
| `ffmpeg-full` (VMAF) | T-304 | `brew install ffmpeg-full` は keg-only で、導入には確認が要る。P3 の T-301〜T-303 まで不要 |
| テスト時間 | 任意 | `pnpm test` が約 60 秒。`compare` の統合テスト (約 35 秒) で測定結果を共有すれば短くできる |
| プッシュ | 任意 | リモートの有無は未確認。頼まれるまでしない |

## 6. これまでのセッションで分かったこと (文書の外にあった文脈)

### ユーザーについて
- **日本語で話す。**文書も日本語。簡潔に。
- 判断は**実測と比較で示す**。他の選択肢も調べ、根拠を数字で見せる。選択肢は記号 (A / B / C) で示し、推奨を添えると、記号 1 文字で答えてくれる。
- **文書どうしの整合を重視する** (そのため整合性テストがある)。数値は、元になる文書を直してから、そこに依存する文書へ広げる。
- 実際の対象は YouTube ではない。YouTube 固有の文書は作らない。
- 外に出る操作 (コミット、プッシュ、`brew install` など) は、先に聞く。仕様・設計を変えるとき (ADR を足す・既存の判断を覆す)、期待値が想定と大きく食い違ったとき、同じ失敗に 3 回当たったときは、止まって確認する。
- 依頼文 (貼り付けたプロンプト) の一部が、文字化けや欠落をしていることがある。欠けた箇所は、文脈から解釈した内容を先に書き出して進め、違えば止まって聞く。

### 技術の規約
- 相対 import は **`.ts` 拡張子**を付ける (`./x.ts`)。`enum`・`namespace`・コンストラクタの引数プロパティは使えない (`erasableSyntaxOnly`)。CLI は `node src/cli/compare.ts` で動く (Node 24 が TypeScript を直接実行する。`tsx` は使わない)。`import.meta.main` を使うので Node 24.2 以上。
- シェルスクリプトは bash。zsh は変数を単語分割しない。**zsh には `PIPESTATUS` がない** (終了コードは pipe を通さずに読む)。
- `pnpm compare -- <baseline> <target> --scan` のように、`--` のあとにオプションを書いても動く (CLI が先頭の `--` を取り除く)。成果物は `--out` か `artifacts/compare-<run-id>/` に出る。
- ffmpeg は 8.0.1 (Homebrew)。**brew には 9.1 が出ているが、上げない。**上げると AAC・x264 の結果が変わり、実測ログの数値がずれる (上げたら E1〜E19 を測り直す)。
- 素材の `mut_d_lowbr` は `-threads 1` が必要。ABR + VBV の x264 は、スレッド数で結果が変わる ([E1](../03-research/experiments.md))。
- `vitest` の `globalSetup` は、`scripts/make-fixtures.sh` が素材より新しいと素材を作り直す (約 10 秒)。
- 層の依存: `capture` は `analyze/remux.ts` を import してよい (一方向。ffmpeg の呼び出しを `analyze/ffmpeg.ts` に集約するため)。`analyze` は他の層を import しない ([architecture 2](../02-architecture/architecture.md))。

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
- **実ブラウザ (P2)**:
  - `file://` ではなく HTTP で配る。data URL の `split(",")` は mimeType (`codecs=vp9,opus`) のカンマで壊れる (`;base64,` で分ける)。webm の長さは、デコード (`ffmpeg -f null` の time=) か、詰め直した後の `probe` で測る。
  - MediaRecorder の webm は duration を持たず、`probe` が 0 を返す。`recordStream` が `ffmpeg -c copy` で詰め直す (E16、E18)。
  - `requestVideoFrameCallback` は seek の**前**に張る (`seeked` の後では取りこぼす、E17)。
  - 録画は、`play()` が解決した直後に始めると映像が約 0.1 秒遅れる。最初の rVFC を待ってから始めると映像は揃うが、音声が約 −80〜−100 ms ずれる (E18、Q8)。
  - Chrome の canvas と ffmpeg のフレームは SSIM 0.9945 で一致しない (E17)。baseline は比べる側と同じ経路で取る (ADR-0008)。同じ環境で A 方式を取り直すと、画素単位で一致する (E19)。
  - 並列にしない (`workers: 1`)。負荷で再生がずれ、録画が不安定になる。

### 文書の整合性テスト (`docs.test.ts`) の癖
- 表のセルに `|` を書かない (列がずれて ID を読み損ねる。絶対値は「…の絶対値」と書く)。
- 文書中の `T-nnn` `ADR-nnnn` `FR-nn` `NFR-n` `TC-nnn-nn` は、実在するものだけ。例として書く ID も実在するものにする。
- カタログの表の先頭の列は、ケース ID だけにする。
- フェーズの状態 (`roadmap.md`) は、範囲内のチケットの状態から決まる。チケットを `done` にしたら、`tickets/README.md` の表と `roadmap.md` も揃える。
- テストのタイトルの先頭の ID は文字列リテラルの先頭にだけ書く。`console.log` やコメントに TC の ID を書くと件数が崩れる。

### 作業用ディレクトリは消える
セッションの作業ディレクトリ (`/private/tmp/claude-501/s/…/scratchpad`) は、セッション固有で、消える前提で扱う。残す価値があるものは、リポジトリに移す (または実測ログに数値を書く)。P2 の診断スクリプト (録画の位置のずれ、E19 の測定) は、結果を E18・E19 に書いたので、リポジトリには残していない。相互相関のプロトタイプは [xcorr-prototype.mjs](../03-research/prototypes/xcorr-prototype.mjs) に残してある (本体は `src/analyze/align.ts`)。

## 7. P3 の後
詳細は [roadmap.md](roadmap.md) と各チケット。
- **P3 の完了条件**: 同条件 5 回で偽陽性ゼロ、差し替えた動画で失敗する (TC-303-03)。そのあと T-304 で VMAF を足す。
- **P4**: IMA サンプルタグの自前ページ (T-401・T-402) は P2 が済んだので進められる。**対象サイト上 (T-403) は Q1 の確定待ち**。
- **P5・P6**: 任意と CI。P1 の `compare` が動くので着手できる。

## 8. 困ったときの参照先
| 知りたいこと | 場所 |
|---|---|
| 全体像・用語・要件 | [overview.md](../01-overview/overview.md)・[glossary.md](../01-overview/glossary.md)・[requirements.md](../01-overview/requirements.md) |
| 層の構成・依存の向き | [architecture.md](../02-architecture/architecture.md) |
| 計算の仕方・既定閾値 | [analysis-spec.md](../02-architecture/analysis-spec.md) |
| 関数の形 | [interfaces.md](../02-architecture/interfaces.md) |
| 成果物・シナリオ・baseline の形 | [data-model.md](../02-architecture/data-model.md) |
| 素材の仕様・期待値表 | [test-strategy.md](../02-architecture/test-strategy.md) |
| テストケース | [test-cases/](../02-architecture/test-cases/README.md) |
| 設計判断の理由 | [decisions/](../02-architecture/decisions/README.md) |
| 実測の数値 | [experiments.md](../03-research/experiments.md) |
| ツールを選んだ理由 | [tool-selection.md](../03-research/tool-selection.md) |
| 未確定事項 | [open-questions.md](../05-risks/open-questions.md) |
