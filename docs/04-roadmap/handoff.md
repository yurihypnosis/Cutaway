# 引き継ぎ: 次のセッションの進め方

2026-12-12 時点のスナップショット。**この日、開始位置を揃えた波形の残差 `audio.waveform` (T-310、`--align`) を足し、差分の大きさを変えた検知力の実験 (E24) をした。** その前に、P2 (捕捉スパイク) が終わり、P3 の T-301〜T-303 (シナリオ実行・baseline 運用・レポート) とテストレポート (T-305)・動画のリグレッション一覧 (T-306) も終わった。**残りは T-304 (VMAF) と、P4 以降。ffmpeg は 9.1 に上げた (E22)。実ブラウザの再確認は未了 (Q11)**。**チケットの状態の正は [tickets/README.md](tickets/README.md)**。ここには「次に何をどの順で進めるか」と、「他の文書に書いていない、これまでのセッションで分かった文脈」をまとめる。フェーズが終わるたびに、この文書を次のフェーズの入口として書き直す (古い内容は、各文書に移してから消す)。

## 1. 再開の手順
1. 読む順番: [CLAUDE.md](../../CLAUDE.md) → [docs/README.md](../README.md) → この文書 → 着手するチケット → その依存チケット → チケットの「仕様」のリンク先 → 関連 ADR。
2. 環境を確かめる。
   ```bash
   cd /Users/yamamotoyu/Documents/workspace/coding/av-regression-lab
   ffmpeg -version | head -1                                              # ffmpeg 9.1 (Homebrew)。版が変わると数値がずれる (6 節、E22)
   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --version   # 158.0.8127.108。違うと E16〜E21 の数値がずれうる
   pnpm test                      # 359 件成功 / 38 件 todo。約 60〜70 秒。結果を残すなら `pnpm test:report` (reports/<run-id>/test-report.html) (素材が無いときは +10 秒)
   pnpm typecheck                 # エラーなし
   ```
   `fixtures/` が無ければ `pnpm fixtures`。
3. git: P3 の T-301〜T-306 と ffmpeg 9.1 への更新は PR #1、レポートの設計 (T-307〜T-309) は PR #2 でマージ済み (`main`)。**T-310 と E24 は、ブランチ `feat/audio-waveform-align` の PR で出した** (`gh pr list` で確認)。コミット・プッシュ・`brew install` など外に出る操作は、頼まれるまでしない。

## 2. 現在地
| 項目 | 状態 |
|---|---|
| P0 (土台・文書・整合性テスト) | 完了 |
| P1 (解析コア) | 完了。変異素材 4 種を全て検知し、clean は合格する。`pnpm compare` の終了コードは 0 / 1 / 2 |
| P2 (捕捉スパイク) | 完了。A 方式 (`sampleFrames`、[E17](../03-research/experiments.md))、B 方式 (`recordStream`、[E18](../03-research/experiments.md))、baseline の管理方式 ([E19](../03-research/experiments.md)、[ADR-0008](../02-architecture/decisions/0008-baseline-self-managed.md)) |
| P3 | **T-301〜T-303・T-305・T-306 は完了。T-304 (VMAF) は途中** (`ffmpeg-full` は導入済み。`src/analyze/vmaf.ts` と `run` の `bin` 引数は書いたが、テスト (TC-304-01・02) と `metrics.video.vmaf` への組み込みが未了)。P3 の完了条件 (同条件 5 回で偽陽性ゼロ、mut_a / mut_c で失敗) は、ffmpeg 8.0.1 では実ブラウザで満たした ([E21](../03-research/experiments.md))。**9.1 では 2 回とも満たせず、未確認** ([E22](../03-research/experiments.md)、[Q11](../05-risks/open-questions.md)) |
| `src/` | `analyze/` (ffmpeg・映像 (`compareFramePairs` を含む)・音声・compare (`compareFrameDirs` を含む)・calibrate・remux)、`config/schema.ts` (zod、`BaselineMetaSchema`)、`capture/` (`sampleFrames`、`recordStream`)、`targets/web-player/player.ts` (`withPlayer`)、`report/html-report.ts` (`renderReport`)、`cli/` (`compare`・`run-scenario`・`baseline-update`・`calibrate`・`baseline-store`・`common`) |
| `scenarios/` | サンプル 7 つ (`fixture-file-clean` / `-mut-a` / `-mut-c`、`fixture-seek-sample` / `-mut-a`、`fixture-record-stream` / `-mut-c`)。`web` のサンプルは `pnpm serve:fixtures` を先に起動し、`baseline:update` で golden を作ってから動かす |
| `tests/web/` | `fixtures/player.html` (`?src=<名前>.mp4` で素材を切り替える)、`helpers/static-server.ts` (ポート指定可)、`capture-spike` 4 件、`seek-sample` 4 件、`record-stream` 3 件、`scenario` 2 件 (TC-301-07、TC-303-04) が緑。`ad.spec.ts` は `test.fixme` (P4) |
| 音声の整列 (T-310) | `alignWaveform` (`src/analyze/align.ts`)、`audio.waveform`、`audio.align` / `compare --align`、`residualDbMax` (golden −30 / master −20、校正の下限 −20)。TC-310-01〜17 が緑。**`doing`** (最後の [非テスト] の条件が未了。下の「現在の問題点」) |
| テスト | `pnpm test` 380 件成功・38 件 todo (P3b〜P6 のケースと、T-307〜T-309 の 31 件)、`pnpm test:web` 13 件成功 (5 件は P4 の `fixme`。TC-303-04 だけで約 2.5 分、全部で約 4 分) |
| `fixtures/` | 6 素材が生成済み (gitignore)。`pnpm fixtures` で作り直せる |

### 現在の問題点と既知の限界 (2026-12-12)
| 区分 | 内容 | 根拠・扱い |
|---|---|---|
| 未了 | **T-310 の最後の条件**: 実ブラウザの録画 10 回以上で、ずれた回の床と校正の下限 (−20 dB) を確かめていない。標本は 5 回で、ずれた回は 1 回だけ | [E23](../03-research/experiments.md)、[Q12](../05-risks/open-questions.md)。終わるまで T-310 は `doing` |
| 未了 | T-304 (VMAF) が途中。T-307〜T-309 (レポートの比較・文脈・証拠) は未着手 | 3 節の表 |
| 録画の偽陽性 | record-stream は、校正しても `avSync.skew` の余裕が 0.6 ms。5 回の校正では揺れの幅を取りこぼす | [Q10](../05-risks/open-questions.md)、E21 |
| 録画の安定性 | 実時間の録画は、ffmpeg 9.1 で `scenario.spec.ts` が 3 回中 1 回しか通らなかった。原因は未切り分け | [Q11](../05-risks/open-questions.md)、E22 |
| **検知できない差** | (1) **音声だけが短い** (映像は元のまま。`audio.duration` が `format=duration`)、(2) 小領域の変化 (16×16 で SSIM 0.9972)、(3) サンプルの間の 1 フレーム (既定は 1 秒刻み。`--scan` が要る)、(4) 薄い全体変化 (明るさ +2%) | [E24](../03-research/experiments.md)、[Q13](../05-risks/open-questions.md)。判定を変えるので、実測 → 仕様 → 期待値表 → チケットの順 |
| 整列の限界 | 整数サンプル単位。0.5 サンプルの遅れは −24.6 dB で残る。薄いヒス (−35 dB) は AAC の床 (−36 dB) と区別できない。録画でずれた回は、整列しても −26 dB で止まる (Opus の 20 ms のフレームの区切り) | E23、[ADR-0011](../02-architecture/decisions/0011-waveform-residual-opt-in.md) |
| 整列の対象外 | `audio.silence` は整列していない (mut_c では `audio.offset` と一緒に落ちる)。映像のフレーム単位の整列は無い | ADR-0011 の「再評価の条件」 |
| レポート | `audio.waveform` の失敗は、専用の日本語の文が無く、`audio.waveform: waveform differs` と出る (`src/report/summary.ts` の `default`)。判定には影響しない | 必要なら T-307 で足す |
| 運用 | `audio.align` は既定でオフ。閾値を録画 5 回で決めたばかりのため | ADR-0011。既定にしてよいかは Q12 の後 |

## 3. 次に進める順番
| 順 | チケット | 内容 | 先に分かっておくこと |
|---|---|---|---|
| 0 | (確認) | **実ブラウザの再確認** (`pnpm test:report -- --web`)。`scenario.spec.ts` が通る割合 (9.1 では 3 回中 1 回成功、E22)。[Q10](../05-risks/open-questions.md)・[Q11](../05-risks/open-questions.md) の扱い | 下の「決めてから着手すること」。通らなければ ffmpeg 9.1 の webm 抽出を疑う (E22) |
| 1a | [T-307](tickets/T-307-report-compare-view.md) → [T-308](tickets/T-308-report-run-context.md) → [T-309](tickets/T-309-report-timeline-evidence.md) | レポートの比較の見せ方 (使用率・マトリクス・履歴)、run の文脈、時間軸と波形 | 設計は済み: [report-design.md](../02-architecture/report-design.md)・[ADR-0010](../02-architecture/decisions/0010-report-display-only.md)・[見た目のモック](../03-research/prototypes/report-mock/overview.html) (一覧・run・失敗以外の 3 枚。読み手の課題は report-design.md 2a)。**判定は変えない。JS は使わない**。T-307 は追加データ不要で、すぐ着手できる。T-309 は任意 |
| 1c | [T-310](tickets/T-310-audio-waveform-align.md) | 開始位置を揃えた波形の残差 (`audio.waveform`、`--align`) | **実装とテストは済み (TC-310-01〜17 が緑)。残りは最後の [非テスト] の条件だけ**: 実ブラウザの録画を 10 回以上測り、ずれた回の床 (E23 は 5 回で −26 dB) と校正の下限 (−20 dB) を確かめる ([Q12](../05-risks/open-questions.md))。ずれの判定 (`audio.offset`・`avSync.skew`) は変えていない ([ADR-0011](../02-architecture/decisions/0011-waveform-residual-opt-in.md)) |
| 1b | [T-304](tickets/T-304-vmaf.md) | VMAF (P3b) | `ffmpeg-full` は導入済み (`/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg`、keg-only)。`detectVmaf` / `vmafScore` は `src/analyze/vmaf.ts` にあり、TC-304-01・02 を実テストにして、`compare` の `metrics.video.vmaf` に入れる |
| 2 | [T-401](tickets/T-401-ima-page.md)・[T-402](tickets/T-402-ad-metrics.md) | P4: IMA サンプルタグの自前ページ、広告の指標 | P2 が済んでいるので進められる。T-402 で `master` プロファイル × record-stream が要るなら、[Q8 の残り](../05-risks/open-questions.md) (ADR-0009 の再評価条件) を再開する。T-403 は Q1 待ち |
| 3 | P5・P6 | 任意と CI | P1 の `compare` が動くので着手できる |

### 決めてから着手すること
- **Q11: 実時間録画の実行環境** (E22)。負荷で record-stream が揺れる。`pnpm test:report -- --web` を数回回して失敗の割合を見る (負荷が高くても通る回があった)。実行環境 (専用ランナー・CI) をどうするかを決める。
- **Q10: record-stream の校正の規則** (E21)。`avSync.skew` の余裕が 0.6 ms (校正 20 ms、実測 19.4 ms)。P3 の完了条件は満たしたが、偽陽性の確率は低くない。候補は、校正の回数を増やす / `avSkewMsMax` の下限値を 20 → 40 ms に上げる / 倍率を見直す。**分析仕様 5.3 を変えるので、実測 (10 回以上) → 解析仕様 → テスト戦略 → チケット → カタログ → テストの順に揃える。**
- **Q1 (実際の対象サイト)**: P4 の T-403 と `src/targets/web-player/` のサイト固有の中身がこれ待ち。

### そのほか
- ケースの詳細は [p2-p6-outline.md](../02-architecture/test-cases/p2-p6-outline.md)。
- 実サイトを開くテストは `tests/web/` に置き、`@web` タグを付ける。既定の `pnpm test` には含めない。
- **実行の手順**: `pnpm fixtures` で素材を作ってから `pnpm test:web` (全 @web が走る。約 4 分)。**`pnpm test:web -- --grep "TC-203"` では絞れない** (スクリプトが `--grep @web` を持っているため、全件が走る)。絞るなら `pnpm exec playwright test tests/web/record-stream.spec.ts --grep TC-203` のように、ファイルを指定する。Chrome は実際に起動する (headed)。音は出ない (`--mute-audio` が既定で付く)。
- Q1 (実際の検証対象サイト) は未確定。YouTube は「イメージ」で、実行対象ではない。P2・P3 は自前ページで進めた。実サイトでの結果は Q1 が決まってから追記する (T-403 の前)。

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
| `ffmpeg-full` (VMAF) | T-304 | `brew install ffmpeg-full` は keg-only で、導入には確認が要る |
| Q10: 校正の規則 | P4 の前 | 3 節。回数・下限値・倍率の見直し。分析仕様 5.3 を変える |
| Q8 の残り: `master` × record-stream | P4 の T-402 で要るとき | ADR-0009 の再評価条件。ずれの校正値を引く案など |
| Q1: 実際の対象サイト | P4 の前 | `src/targets/web-player/` の中身と T-403 がこれ待ち |
| テスト時間 | 任意 | `pnpm test` が約 70 秒 (P3 で +15 秒)。シナリオを通しで動かすテスト (T-301〜T-303) が各 10〜30 秒。`file` ターゲットの `runScenario` の測定結果を共有すれば短くできる |
| コミット・プッシュ | 任意 | P3 の変更は未コミット。リモートの有無は未確認。頼まれるまでしない |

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
- ffmpeg は **9.1** (Homebrew)。2026-12-10 に `brew install ffmpeg-full` (T-304) が x265 を 4.1 → 4.3 に更新し、8.0.1 が起動しなくなったため、`brew reinstall ffmpeg` で上げた ([E22](../03-research/experiments.md))。動いたのは mut_d (24kbps AAC) の音声だけ (LUFS 差 −0.455、corr 0.979)。**`brew install` の前は `brew install --dry-run` で、更新される依存を確認する。** `ffmpeg-full` (libvmaf 入り、keg-only) は `/opt/homebrew/opt/ffmpeg-full/bin/ffmpeg` にあり、VMAF だけがこれを使う (`CUTAWAY_FFMPEG_VMAF` で変えられる)。
- 素材の `mut_d_lowbr` は `-threads 1` が必要。ABR + VBV の x264 は、スレッド数で結果が変わる ([E1](../03-research/experiments.md))。
- `vitest` の `globalSetup` は、`scripts/make-fixtures.sh` が素材より新しいと素材を作り直す (約 10 秒)。
- **シナリオと baseline (P3)**: `baseline.golden` は `baselines/<id>/` からの相対パス (`file` ターゲットでは基準のファイル)。`baseline.json` は golden の持ち主のフォルダ (`baselines/<持ち主の id>/`) に置き、別のシナリオが `../<持ち主の id>/golden` で共有できる。`baseline:update` は自分のフォルダの中の golden だけ書き換える。golden は「比べる側と同じ経路」で取る ([ADR-0008](../02-architecture/decisions/0008-baseline-self-managed.md)・[ADR-0009](../02-architecture/decisions/0009-same-path-baseline-alignment.md))。record-stream の録画のずれ (音声 −80〜−100 ms) は、録画の golden と比べて相殺する。**`master` プロファイルで録画と master のファイルを比べる使い方は、まだ扱わない。**
- **CLI の試し方**: `node src/cli/run-scenario.ts <id> --scenarios <dir> --baselines <dir> --artifacts <dir>` のように、置き場を指定できる (テストが一時ディレクトリで使う)。bash の配列で渡す (zsh は `$O` を単語分割しない)。
- **Playwright は動的 import**: `targets/web-player/player.ts` が、ブラウザを使うときだけ `@playwright/test` を読み込む。`file` ターゲットの実行と単体テストは、Playwright を読み込まない。
- 層の依存: `capture` は `analyze/remux.ts` を import してよい (一方向。ffmpeg の呼び出しを `analyze/ffmpeg.ts` に集約するため)。`analyze` は他の層を import しない ([architecture 2](../02-architecture/architecture.md))。

### 測定の落とし穴 (どれも実際にはまった)
- PNG にしたフレームを `ssim` で比べるとき、**フィルタの中で `format=yuv420p` に揃える**。揃えないと値が変わる (E5)。
- PNG ペアの SSIM は、低ビットレートでは全フレーム stats より**約 0.015 高い** (E15)。判定は PNG ペアの値で書く。
- `ffmpeg -ss t` は「t 以上の最初のフレーム」を返す。半フレーム引く規則がある (E4)。範囲外の t は出力が空になるので、最後のフレームに丸める。
- `between(t,a,b)` は両端を含む。30fps で `3.0667` と書くと 3 フレームになる。
- `ebur128` の Summary は小数 1 桁で、差を取ると丸めが判定に混ざる。`metadata=1` で測る。全無音の true peak は `−inf` になるので、下限値 −150 dBTP にする (E11)。
- 合成素材の音声は 440Hz のサイン波が優勢で、真のラグ以外でも相関が 0.9 前後になる (E13)。実素材での精度は Q6。
- **実時間の上限を持つテストは、CPU の取り合いで落ちる。** TC-108-08 (`estimateOffset`) は単独で 0.66 秒、`pnpm test` の中では 1.3〜4 秒に伸びるので、上限を 3 秒 → 10 秒にした (E9)。TC-110 の `compare` も 10 秒の上限を持つ。ffmpeg を使うテストを足すときは、並行で走る既存の時間制限テストへの影響を見る。シナリオを通しで動かすテスト (T-301〜T-303) は重いので、`vitest.config.ts` の `testTimeout` を 120 秒にした。
- 閾値ちょうどの値は、浮動小数の誤差 (`(6.06 − 6.0) × 1000` が 60.00000000000007) で落ちる。差は 6 桁に丸めてから比べる。
- Node の `Buffer` から `Float32Array` を作るときは、いったんコピーする (`byteOffset` が 4 の倍数でないと `RangeError`)。PCM のようなバイナリは `runBinary` で受ける (`run` は UTF-8 の文字列にするので壊れる)。
- 素材の数値は、ffmpeg のバージョンや生成の細部で動く。**テストは範囲で書き、ハッシュで判定しない**。
- **実ブラウザ (P2)**:
  - `file://` ではなく HTTP で配る。data URL の `split(",")` は mimeType (`codecs=vp9,opus`) のカンマで壊れる (`;base64,` で分ける)。webm の長さは、デコード (`ffmpeg -f null` の time=) か、詰め直した後の `probe` で測る。
  - MediaRecorder の webm は duration を持たず、`probe` が 0 を返す。`recordStream` が `ffmpeg -c copy` で詰め直す (E16、E18)。
  - `requestVideoFrameCallback` は seek の**前**に張る (`seeked` の後では取りこぼす、E17)。
  - 録画は、`play()` が解決した直後に始めると映像が約 0.1 秒遅れる。最初の rVFC を待ってから始めると映像は揃うが、音声が約 −80〜−100 ms ずれる (E18、Q8)。
  - Chrome の canvas と ffmpeg のフレームは SSIM 0.9945 で一致しない (E17)。baseline は比べる側と同じ経路で取る (ADR-0008)。同じ環境で A 方式を取り直すと、画素単位で一致する (E19)。
  - 並列にしない (`workers: 1`)。負荷で再生がずれ、録画が不安定になる。`calibrate` も、実行を 1 つずつ順番に行う。
  - record-stream の録画どうしは、`audio.offsetMs` が 0 / ±21.4 ms、`avSync.skew` が −20.4〜+19.4 ms 揺れる (E20、E21)。既定の `golden` 閾値 (offset 20 ms) だと偽陽性になるので、校正してから使う。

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
- **P3 の残り**: T-304 (VMAF)。`ffmpeg-full` の導入が先。
- **P4**: IMA サンプルタグの自前ページ (T-401・T-402) は進められる。**対象サイト上 (T-403) は Q1 の確定待ち**。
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
