# 引き継ぎ: 次のセッションの進め方

2026-12-09 時点のスナップショット。**チケットの状態の正は [tickets/README.md](tickets/README.md)**。ここには「次に何をどの順で進めるか」と、「他の文書に書いていない、このセッションで分かった文脈」をまとめる。P1 が終わったら、この文書は役目を終える (内容を各文書に移して削除するか、書き直す)。

## 1. 再開の手順
1. 読む順番: [CLAUDE.md](../../CLAUDE.md) → [docs/README.md](../README.md) → この文書 → 着手するチケット → その依存チケット → チケットの「仕様」のリンク先 → 関連 ADR。
2. 環境を確かめる。
   ```bash
   cd /Users/yamamotoyu/Documents/workspace/coding/av-regression-lab
   ffmpeg -version | head -1      # ffmpeg 8.0.1 (Homebrew)。上げると数値がずれる (7 節)
   pnpm test                      # 3 ファイル / 171 件成功 / 153 件 todo。約 12 秒 (素材が無いときは +10 秒)
   pnpm typecheck                 # エラーなし
   ```
3. git は `main` ブランチで、**コミットがまだ 1 つもない**。ユーザーに頼まれるまでコミットしない ([6 節](#6-ユーザーに決めてもらうこと))。
4. 着手するチケットを決め、[4 節](#4-1-チケットの進め方-tdd) の手順で進める。

## 2. 現在地
| 項目 | 状態 |
|---|---|
| P0 (土台・文書・整合性テスト) | 完了 |
| P1 (解析コア) | 進行中。T-101 (素材) が完了。残り 11 チケット、136 ケース |
| `src/` | **空**。最初のソースは T-112 / T-102 で作る |
| テスト | 整合性テスト (`docs.test.ts`) 141 件、環境確認 (`env.test.ts`) 20 件、素材 (`fixtures.test.ts`) 10 件が成功。ケース 153 件が `it.todo`。`docs.test.ts` の件数は、Markdown が増えると増える |
| `fixtures/` | 6 素材が生成済み (gitignore)。`pnpm fixtures` で作り直せる |
| 未実施 | `zod` の導入、`compare` スクリプト、実ブラウザ系 (P2 以降) |

## 3. P1 を進める順番
依存関係は [roadmap.md](roadmap.md) の「依存関係」と、チケットの「依存」欄のとおり。次の順を勧める (上から 1 つずつ。全部で 11 チケット)。

| 順 | チケット | 内容 | ケース数 | 先に分かっておくこと |
|---|---|---|---|---|
| 1 | [T-112](tickets/T-112-types-thresholds.md) | 型と既定閾値 | 5 | 依存が無く小さい。T-105・T-109・T-110 が待っている。最初のソースファイルになる |
| 2 | [T-102](tickets/T-102-ffmpeg-wrapper.md) | ffmpeg ラッパー | 13 | 以降の全チケットが呼ぶ |
| 3 | [T-103](tickets/T-103-frame-extraction.md) | t 秒指定のフレーム抽出 | 10 | 映像の鎖の始まり |
| 4 | [T-104](tickets/T-104-video-ssim.md) | SSIM・差分画像・全フレームスキャン | 17 | 映像の中心。一番ケースが多い |
| 5 | [T-106](tickets/T-106-audio-loudness.md) | 音量 (LUFS / true peak) | 8 | 音声の 3 つ (T-106・T-107・T-108) は互いに独立 |
| 6 | [T-107](tickets/T-107-audio-silence.md) | 無音と長さ | 9 | |
| 7 | [T-108](tickets/T-108-audio-offset.md) | オフセット (相互相関) | 15 | プロトタイプがある ([7 節](#7-このセッションで分かったこと-文書の外にあった文脈)) |
| 8 | [T-105](tickets/T-105-video-mutations.md) | 映像の変異検知 | 11 | T-104 と T-112 が済んでから。`videoChecks` は純関数 |
| 9 | [T-109](tickets/T-109-audio-mutations.md) | 音声の変異検知 | 10 | T-106〜T-108 と T-112 が済んでから。**先に Q7 を決める** |
| 10 | [T-111](tickets/T-111-flash-marker.md) | 閃光マーカー | 6 | 小さい |
| 11 | [T-110](tickets/T-110-compare-facade.md) | 比較ファサード・シナリオ・`compare` コマンド | 32 | 最後。P1 の完了条件はここで確かめる |

- **P1 の完了条件** ([roadmap.md](roadmap.md)): 変異素材 4 種を全て検知し、無変異は合格する。`compare` の終了コードが 0 / 1 / 2。ケースでいうと TC-110-13 〜 TC-110-17 (統合) と TC-110-26 〜 TC-110-28 (終了コード)。
- 並行セッションは勧めない。`tickets/README.md`・`roadmap.md`・`test-cases/` を同時に書き換えるため、衝突しやすい。やるなら「映像の鎖 (T-103→T-104)」と「音声 (T-106〜T-108)」を別セッションに分け、文書は片方がまとめて更新する。
- P1 が終わったら、`roadmap.md` の P1 の状態を「完了」にする (テストが、チケットの状態との食い違いを検出する)。
- P2 (実ブラウザの捕捉スパイク) は P1 と並行できるが、Google Chrome が必要で、判断も多い。P1 を終えてから、新しいセッションで [8 節](#8-p1-の後) に進むのがよい。

## 4. 1 チケットの進め方 (TDD)
T-101 でこの流れを通した。手本は `tests/unit/fixtures.test.ts`。

1. チケットを読み、`doing` にする。**チケットと [tickets/README.md](tickets/README.md) の表の両方**を直す。
2. 該当のケース定義を読む ([test-cases/](../02-architecture/test-cases/README.md) の `p1-*.md`)。前提・操作・期待値が書いてある。
3. `tests/unit/<file>.test.ts` の `it.todo("TC-… …")` を、実テスト `it("TC-… …", () => {…})` に置き換える。
   - タイトルの**先頭**にケース ID を書く (`it.each([...])("TC-107-07 %s …")` でもよい)。コメントには ID を書かない (数え間違いの元になる)。
   - ファイル先頭の `describe("T-1xx …")` は変えない。
   - 測定の道具は `tests/unit/helpers/` にある (`FIX.master` などの素材のパス、`makeTmpDir()`、`probeRaw`、`streamMd5`、`frameYavg`、`silenceIntervals`)。「テスト内で作る素材」は [test-cases/README.md](../02-architecture/test-cases/README.md) に作り方の表がある (作って確かめ済み)。足りない道具は `helpers/media.ts` に足す。**テスト側の測定は `src/analyze/` に依存させない** (本体を直したときにテストも一緒に壊れるのを避けるため)。
   - 相対 import は `.ts` 拡張子を付ける ([7 節](#7-このセッションで分かったこと-文書の外にあった文脈))。
4. `pnpm test` で**赤**を確認する (理由が「未実装」で失敗していること。テストの書き間違いで落ちていないこと)。
5. `src/` に実装して**緑**にする。`pnpm typecheck` も通す。
6. 「※要実測」のケース (4 件。下) は、先に測って [実測ログ](../03-research/experiments.md) に次の番号 (E11 以降) で追記し、期待値を確定してから緑にする。
7. 受け入れ条件に `[x]` を付け、チケットと表を `done` にする。`done` のチケットに `it.todo` が残っていたり、条件が未チェックだったりするとテストが落ちる。
8. 数値や設計を変えたときは、**実測ログ → 解析仕様 5.2 → 期待値表 (`test-strategy.md`) → チケットの受け入れ条件 → カタログ → テストのタイトル** の順に、同じ値へ揃える (CLAUDE.md)。T-101 では、`mut_d` の測り直しでこの連鎖を通した。
9. ケースを足す・消すときは、カタログの表・テストのタイトル・チケットの `(TC-…)`・`test-cases/README.md` の件数表の 4 か所を揃える。

### 「※要実測」のケース (4 件)
| ケース | 内容 | 測るもの |
|---|---|---|
| TC-106-08 | 全無音の素材の音量 | **済 (E11)**: LUFS −70.0、true peak は −inf → 下限値 −150 にする |
| TC-107-06 | 全体が無音のときの無音区間 | **済 (E12)**: `[0, duration]` の 1 区間 |
| TC-108-09 | 600ms 遅れ (ラグの探索範囲 500ms を超える) | **済 (E13)**: offset は +500 (端)、corr は 0.935 (0.5 未満にはならない) |
| TC-108-11 | 長さが 1 秒違う素材 | **済 (E14)**: offset 0、corr 0.9996 |

## 5. チケットごとの着手メモ
仕様の詳細は各チケットと [analysis-spec.md](../02-architecture/analysis-spec.md)・[interfaces.md](../02-architecture/interfaces.md)。ここには、読んだだけでは気付きにくい点だけを書く。

- **T-112**: 型は `interfaces.md` の「types.ts と thresholds.ts」に定義がある。TC-112-01 と TC-112-02 は、テストが `analysis-spec.md` の 5.2 の表を読んで `DEFAULT_THRESHOLDS` と比べる (表の列は `golden` と `master`、行は `` `ssimMin` `` のようにバッククォート付きの名前)。TC-112-05 は `src/analyze/` の import を走査するので、ソースが増えてから意味を持つ。`erasableSyntaxOnly` のため、`enum` は使わず、文字列リテラルの合併型にする。
- **T-102**: `run` は `execFile` に引数配列を渡す。TC-102-03 (ENV) は、環境変数の `PATH` を空にした子プロセスで確かめる。TC-102-10 (シェル注入) は、**空の一時ディレクトリを cwd にして**実行し、`PWNED` が作られないことを確かめる。TC-102-13 (タイムアウト) はプロセスが残らないことまで見る。`probe` は webm では `nb_frames` と各ストリームの `duration` が `N/A` になるので、`frames` は省略可能で、長さは format の値を使う (`interfaces.md` に反映済み)。`ffmpegVersion` の条件は「数字.数字 で始まる」(メジャーバージョンは固定しない)。
- **T-103**: 規則は `-ss (t − 0.5/fps)` ([analysis-spec 1.2](../02-architecture/analysis-spec.md))。素直に `-ss t` とすると、閃光の 1 つ後のフレームが返る (E4)。TC-103-05 は、末尾を超える t が最後のフレームと一致すること。テストの測定は、PNG の YAVG に `frameYavg`、寸法に `probeRaw`、画素の一致に `streamMd5(png, "v")` がそのまま使える (新しい道具は要らないはず)。
- **T-104**: フレームは PNG にして比べる。**`ssim` のフィルタグラフの中で両方を `format=yuv420p` に揃える** ([analysis-spec 2.2](../02-architecture/analysis-spec.md) のコマンドのとおり)。PNG は RGB なので、揃えずに測ると別の値になる (7 節)。PNG ペアの値 (TC-104-02: 0.67±0.02) と、動画全体のスキャンの値 (TC-104-09: 0.668±0.02) は、同じ破壊でも少し違う。TC-104-16 と TC-104-17 の素材は、[作り方の表](../02-architecture/test-cases/README.md)にある (`between` の端に注意)。
- **T-106**: `ebur128=peak=true` の要約 (stderr) を読む。要約は小数 1 桁。精密な値が要るときは `ebur128=peak=true:metadata=1` で線形の true peak が出る (3 桁)。期待値は master が −21.7 LUFS / −13.9 dBTP (最初の測定の −13.7 から、T-101 で測り直した値)。
- **T-107**: `silencedetect=noise=-50dB:d=0.3` の stderr を読む。無音が末尾まで続く場合も `silence_end` が出る (長さの値で出る。確認済み)。`audio.duration` のチェックには T-102 の `probe` を使う。
- **T-108**: [プロトタイプ](../03-research/prototypes/xcorr-prototype.mjs)を TypeScript に直す。**`Float32Array` は子プロセスの出力 `Buffer` から作るとき、いったんコピーする** (`new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))`)。`Buffer` は小さいとプールの途中から始まり、4 の倍数でない `byteOffset` では `RangeError` になる。プロトタイプは出力が大きいので偶然動く。符号は「正 = 対象が遅れている」。性能は 10 秒 1 組で約 0.7 秒 (TC-108-08 は 3 秒以内)。
- **T-105 / T-109**: `videoChecks` と `audioChecks` は**測った値を受けて Check の配列を返す純関数**で、ffmpeg を呼ばない。境界値のケース (TC-105-10、TC-109-08 〜 TC-109-10) は、合成した値で書ける。**TC-109-04 は Q7 の影響を受ける** ([6 節](#6-ユーザーに決めてもらうこと))。
- **T-111**: YAVG ≥ 200 の最初のフレームの `pts_time`。測り方 (`signalstats` の YAVG) は `media.ts` の `frameYavg` と同じなので、参考にできる。
- **T-110**: ①`zod` を入れる (`pnpm add zod`。`package.json` には**まだ無い**)。②CLI は **`node src/cli/compare.ts`** で動かす (Node 24 が TypeScript を直接実行する。`tsx` は入れない)。`package.json` の `compare` スクリプトはそれを呼ぶ。③CLI のテスト (`compare-cli.test.ts`) は、`process.execPath` で CLI のファイルを直接起動する方が速く、`pnpm` を通さずに済む。`pnpm compare` が動くことは 1 回だけ手で確かめる。④`--json` では stdout に JSON だけを出し、人向けの出力は stderr に出す (TC-110-30)。⑤決定性のテスト (TC-110-23) は、`runId` と時刻を除いて比べる。⑥基準と対象の fps が違うとき、全フレームスキャンは例外にせず警告 `frameScan.skipped` にする (TC-110-19)。

## 6. ユーザーに決めてもらうこと
| 項目 | いつまでに | 内容 |
|---|---|---|
| **Q7**: `golden` の `truePeakDeltaMax` | **決定済み (1.5。実測ログ E11 から `DEFAULT_THRESHOLDS` まで反映済み)** | 旧: 現在 1.0。低ビットレート素材 (d) の true peak 差が +0.97 dB で、余裕が 0.03 dB しかない。1.5 に緩めるなら、実測ログ → 解析仕様 5.2 → `DEFAULT_THRESHOLDS` の順に直す (`master` の 2.0 以下ならよい)。1.0 のままなら、ffmpeg のバージョンが変わった時に TC-109-04 などが落ちうる |
| コミット | いつでも | 0 コミット。`fixtures/` `node_modules/` `artifacts/` `.auth/` は gitignore 済み。区切り (T-101 完了の今、または P1 完了) でコミットするか、ユーザーが決める。頼まれるまでコミットしない |
| 並行セッション | P1 の途中 | [3 節](#3-p1-を進める順番)の注意のとおり、勧めない |
| `ffmpeg-full` (VMAF) | T-304 | `brew install ffmpeg-full` は keg-only で、導入には確認が要る。T-304 まで不要 |
| Google Chrome | P2 | `playwright.config.ts` は `channel: "chrome"`。インストール済みかは未確認 |
| Q1: 実際の対象サイト | P4b の前 | YouTube は「イメージ」で、実行対象ではない。`src/targets/web-player/` の中身と T-403 がこれ待ち |

## 7. このセッションで分かったこと (文書の外にあった文脈)

### ユーザーについて
- **日本語で話す。**文書も日本語。
- 判断は**実測と比較で示す**。最初の計画は「他のツールも調べ、最適解で選ぶ」と差し戻された (Audacity なども調べた。結果は [tool-selection.md](../03-research/tool-selection.md))。
- **文書どうしの整合を重視する** (そのため整合性テストがある)。数値は、元になる文書を直してから、そこに依存する文書へ広げる。
- 実際の対象は YouTube ではない。YouTube 固有の文書は作らない。
- 外に出る操作 (コミット、プッシュ、`brew install` など) は、先に聞く。

### 技術の規約 (今回決めたもの)
- 相対 import は **`.ts` 拡張子**を付ける (`./x.ts`)。tsconfig は `allowImportingTsExtensions` と `erasableSyntaxOnly` を有効にしてある。CLI を Node 24 のネイティブ実行にするため (`.js` と書くと実行時に解決できない)。`enum`・`namespace`・コンストラクタの引数プロパティは使えない。
- シェルスクリプトは bash。zsh は変数を単語分割しないので、配列で渡せない (zsh でテストの一括実行を書くと壊れる)。
- 素材の `mut_d_lowbr` は `-threads 1` が必要。ABR + VBV の x264 は、スレッド数で結果が変わり、既定では毎回違う素材になる ([E1](../03-research/experiments.md))。
- `vitest` の `globalSetup` は、`scripts/make-fixtures.sh` が素材より新しいと素材を作り直す (約 10 秒)。スクリプトを直したら、数値 (実測ログ) が変わっていないかを測る。
- ffmpeg は 8.0.1 (Homebrew)。**brew には 9.1 が出ているが、上げない。**上げると AAC・x264 の結果が変わり、実測ログの数値がずれる (上げたら E1〜E3 を測り直す)。

### 測定の落とし穴 (どれも実際にはまった)
- PNG にしたフレームを `ssim` で比べるとき、**フィルタの中で `format=yuv420p` に揃えないと値が変わる** (揃えずに測って 0.80 が出た。正しくは 0.93)。
- `ffmpeg -ss t` は「t 以上の最初のフレーム」を返す。半フレーム引く規則がある (E4)。
- `between(t,a,b)` は両端を含む。30fps で `3.0667` と書くと 3 フレームになる。
- `ebur128` の要約は小数 1 桁。精密な値は `metadata=1` で取る。
- 素材の数値は、ffmpeg のバージョンや生成の細部 (スレッド数など) で動く。**テストは範囲で書き、ハッシュで判定しない** (同じ素材どうしを比べる決定性のテストだけ例外)。

### 文書の整合性テスト (`docs.test.ts`) の癖
- 表のセルに `|` を書かない (列がずれて ID を読み損ねる。絶対値は「…の絶対値」と書く)。
- 文書中の `T-nnn` `ADR-nnnn` `FR-nn` `NFR-n` `TC-nnn-nn` は、実在するものだけ。例として書く ID も実在するものにする。
- カタログの表の先頭の列は、ケース ID だけにする (他の表の先頭の列にケース ID を書くと、ケースとして数えられる)。
- フェーズの状態 (`roadmap.md`) は、範囲内のチケットの状態から決まる。チケットを `done` にしたら、`tickets/README.md` の表も揃える。

### 作業用ディレクトリは消える
前のセッションの作業ディレクトリ (`/private/tmp/claude-501/s/…/scratchpad`) は、セッション固有で、消える前提で扱う。残す価値があったものは、リポジトリに移した。
- 相互相関のプロトタイプ → [xcorr-prototype.mjs](../03-research/prototypes/xcorr-prototype.mjs) (`cd fixtures && node ../docs/03-research/prototypes/xcorr-prototype.mjs` で動く)。
- 素材の生成 → `scripts/make-fixtures.sh` (元の `master.sh` / `mut.sh` と同じコマンド。`mut_d` だけシングルスレッド)。
- テストケースの一覧 → カタログ (生成に使った一時のスクリプトは捨てた。カタログが正本)。

### 会話の履歴
経緯 (ツール選定の議論、計画の差し戻し、各実測の途中経過) を詳しく見たいときは、会話の記録が `/Users/yamamotoyu/.claude/projects/-Users-yamamotoyu-Documents-workspace-coding/8aa36e0d-fb5f-431c-9269-efdead834c9b.jsonl` にある。ただし、**判断に必要なことは全て文書にある**ので、通常は読まなくてよい。

## 8. P1 の後
詳細は [roadmap.md](roadmap.md) と各チケット。次の点だけ押さえる。

- **P2 (捕捉スパイク)**: まず [T-201](tickets/T-201-capture-spike.md) (`captureStream` と canvas の可否)。自前のプレーヤーページで試し、headed と headless の差も見る。結果で、[ADR-0003](../02-architecture/decisions/0003-capture-methods.md) と未確定事項 Q2 を更新する。[T-204](tickets/T-204-fallback-decision.md) はその結果を受けた判断のチケット。ケースの詳細は、T-201 の結果が出てから書き足す (今は骨子のみ)。
- **P3**: P1 と P2 の両方が終わってから。[T-302](tickets/T-302-baseline-calibration.md) で閾値を校正し (Q7 もここで決着)、[T-304](tickets/T-304-vmaf.md) で VMAF を足す (`ffmpeg-full` が要る)。
- **P4**: IMA サンプルタグの自前ページ (T-401・T-402) は進められる。**対象サイト上 (T-403) は Q1 の確定待ち**。
- **P5・P6**: 任意と CI。P1 の `compare` が動けば着手できる。

## 9. 困ったときの参照先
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
