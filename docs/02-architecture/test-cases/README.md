# テストケース

実装より先に定義したテストケースの一覧。TDD の「先にテスト」のための仕様で、各ケースは `tests/` 配下の `it.todo` (または Playwright の `test.fixme`) と 1 対 1 に対応する。

## ID の規則
- `TC-<チケット番号3桁>-<連番2桁>` (例: `TC-104-03` は T-104 の 3 番目)。ID からチケットが分かる。連番はチケット内で通し (T-110 は 3 つのテストファイルにまたがって 01〜32)。
- ケースの定義はこのフォルダの表、テストのタイトルは `"TC-104-03 …"` のように **ID を文字列リテラルの先頭**に置く。コメントなどに ID を書かない (数え間違いの元になる)。
- チケットの受け入れ条件は、末尾に `(TC-104-01, TC-104-02)` のように対応するケースを書く。テストにできない条件 (判断・記録・ドキュメント更新) は `[非テスト]` と書く。
- 対応は `tests/unit/docs.test.ts` が機械的に確認する (下の「整合性の確認」)。

## 種別
| 種別 | 意味 |
|---|---|
| 正常 | 期待どおりの入力で、期待どおりに動く |
| 異常 | 不正な入力・環境で、決められたエラーになる (`ENV` / `INPUT` / `EXEC`) |
| 境界 | 閾値ちょうど、範囲の端、空、最後のフレームなど |
| 回帰 | 合成素材の劣化 (変異) を検知できる / 無変異は合格する |
| 決定性 | 同じ入力から同じ結果が出る (NFR-1) |
| 性能 | 時間の上限 (NFR-3) |
| 安全 | シェル注入など (NFR-6) |

## 数値の扱い
期待値は [実測ログ](../../03-research/experiments.md) の数値の**範囲**で書く。ハッシュでは判定しない (ffmpeg のバージョンで動くため。ストリームの md5 は「同じ素材どうし」を比べる決定性のテストだけで使う)。実測前で確定できないケースは「※要実測」とし、実装時に測って実測ログ (E11 以降) に追記してから期待値を確定する。

## TDD の流れ
1. **定義済み**: ケースが表にあり、テストは `it.todo("TC-… …")` (スイートは緑のまま、todo として件数が出る)。
2. **赤**: チケットに着手するとき、そのチケットの `it.todo` を実テスト `it("TC-… …", () => {…})` に置き換える。実装がないので失敗する。
3. **緑**: 実装して通す。受け入れ条件のチェックを付ける。
4. **完了**: チケットを `done` にする。`done` のチケットに `it.todo` が残っていたり、条件が未チェックだったりすると、テストが落ちる。

## 共通ヘルパー
解析本体 (`src/analyze/`) に依存しない小さな測定道具。本体より先にテストを書くため、テストの測定は本体と独立にしてある。

| ファイル | 役割 | 状態 |
|---|---|---|
| `tests/unit/helpers/global-setup.ts` | vitest の `globalSetup`。素材が欠けている・`scripts/make-fixtures.sh` が素材より新しいときだけ生成する (全テストで 1 回、約 10 秒) | T-101 で作成済み |
| `tests/unit/helpers/fixtures.ts` | 素材のパス (`FIX.master` `FIX.mutA` など)、`makeTmpDir()` | T-101 で作成済み |
| `tests/unit/helpers/media.ts` | `probeRaw` (ffprobe の JSON)、`streamMd5` (映像 / 音声ストリームの md5)、`frameYavg` (全フレームの pts と YAVG)、`silenceIntervals` (silencedetect の区間) | T-101 で作成済み。以降のチケットで足す (下) |

`media.ts` に足していくもの: PNG の YAVG と寸法 (T-103)、PNG 同士の画素比較 (T-103)、下の「テスト内で作る素材」の作り手。足したものは、このファイルの表を更新する。

### テスト内で作る素材
カタログに「テスト内で作る」とある素材。ffmpeg で `makeTmpDir()` の下に作る。`-fflags +bitexact -flags:v +bitexact -flags:a +bitexact -map_metadata -1` を付け、同じファイルで何度も使うテストは `beforeAll` で 1 回だけ作る。作る関数は `media.ts` に置き、複数のテストファイルで使うものは共有する。

| 素材 | 作り方 (master から) | 使うケース |
|---|---|---|
| 音声のない動画 | `-an -c:v copy` | TC-102-08, TC-106-06, TC-107-08 |
| 映像のない音声ファイル | `-vn -c:a copy` (`.m4a`) | TC-102-09, TC-111-06 |
| 空白・日本語のファイル名のコピー | `my video 日本語.mp4` にコピー | TC-102-11 |
| 320x180 に縮小した動画 | `-vf scale=320:180` | TC-104-08, TC-104-12 |
| 25fps に変換した動画 | `-vf fps=25` | TC-104-11, TC-110-19 |
| 連続 2 フレームを赤にした動画 (t=3.0 から) | `drawbox` の `enable='between(t,3.0,3.0666)'` | TC-104-16 |
| 離れた 2 か所を赤にした動画 (t=3.0 の 2 フレームと t=6.0 の 1 フレーム) | `drawbox` の `enable='between(t,3.0,3.0666)+between(t,6.0,6.0333)'` | TC-104-17 |
| 閃光のない動画 | `testsrc2=size=640x360:rate=30:duration=10` だけ | TC-110-21, TC-111-03 |
| 閃光が 2 つの動画 (t=0.5 と t=5.0) | 閃光のない動画に `drawbox` を 2 回 | TC-111-05 |
| 全区間が無音の音声 | `anullsrc=r=48000:cl=stereo` を 10 秒 | TC-106-08, TC-107-06, TC-109-06 |
| 8 秒以降が無音 (末尾無音) | master の音声に `volume=0:enable='gte(t,8)'` | TC-107-04 |
| 440Hz のサイン波だけの音声 | `sine=frequency=440` を 10 秒 | TC-107-05 |
| 0.2 秒だけ無音の音声 | サイン波に `volume=0:enable='between(t,4,4.2)'` | TC-107-07 |
| 先頭 1 秒が無音の音声 | サイン波に `volume=0:enable='lt(t,1)'` | TC-107-09 |
| 600ms 遅らせた音声 | `adelay=600:all=1,atrim=0:10` | TC-108-09 |
| 先頭を 80ms 削った音声 (80ms 早い) | `atrim=start=0.08,asetpts=PTS-STARTPTS` | TC-108-10 |
| 9 秒に切った音声 | `-t 9` | TC-108-11 |
| 44.1kHz にした音声 | `-ar 44100` | TC-108-15 |
| 長く走る ffmpeg (timeout 用) | `-f lavfi -i testsrc2 -t 60 -f null -` (素材ではなく引数) | TC-102-13 |

- `between(t,a,b)` は両端を含む。30fps で 1 フレームだけ選ぶなら終端を `a + 0.0333`、2 フレームなら `a + 0.0666` と、1/fps の倍数より少し小さく書く (`3.0667` と書くと 3 フレームになる。確認済み)。
- 作り方は、上の表のとおりで実際に作って測った (閃光 2 つは t=0.5 と 5.0、赤 2 フレームは n=91・92、末尾無音は 8.0〜10.0 など)。
- TC-108-07 の「全無音の PCM」は、素材を作らず `new Float32Array(80000)` でよい。

## 件数
P1 (T-101〜T-112) は 145 件、P2 以降の骨子は 98 件、合計 243 件。

| チケット | 件数 | テストファイル | 定義 |
|---|---|---|---|
| T-101 | 9 | `fixtures.test.ts` | [p1-foundation.md](p1-foundation.md) |
| T-102 | 13 | `ffmpeg.test.ts` | [p1-foundation.md](p1-foundation.md) |
| T-103 | 10 | `frames.test.ts` | [p1-video.md](p1-video.md) |
| T-104 | 17 | `video-compare.test.ts` | [p1-video.md](p1-video.md) |
| T-105 | 11 | `video-mutations.test.ts` | [p1-video.md](p1-video.md) |
| T-106 | 8 | `loudness.test.ts` | [p1-audio.md](p1-audio.md) |
| T-107 | 9 | `silence.test.ts` | [p1-audio.md](p1-audio.md) |
| T-108 | 15 | `align.test.ts` | [p1-audio.md](p1-audio.md) |
| T-109 | 10 | `audio-mutations.test.ts` | [p1-audio.md](p1-audio.md) |
| T-110 | 32 | `schema.test.ts`、`compare.test.ts`、`compare-cli.test.ts` | [p1-compare.md](p1-compare.md) |
| T-111 | 6 | `marker.test.ts` | [p1-compare.md](p1-compare.md) |
| T-112 | 5 | `thresholds.test.ts` | [p1-compare.md](p1-compare.md) |
| T-201 | 4 | `capture-spike.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-202 | 4 | `seek-sample.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-203 | 3 | `record-stream.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-301 | 7 | `runner.test.ts`、`scenario.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-302 | 5 | `calibrate.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-303 | 4 | `report.test.ts`、`scenario.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-304 | 2 | `vmaf.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-305 | 5 | `testreport.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-306 | 6 | `overview.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-307 | 17 | `report-compare.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-308 | 6 | `report-context.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-309 | 8 | `report-timeline.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-310 | 17 | `waveform.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-401 | 2 | `ad.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-402 | 2 | `ad.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-403 | 2 | `targets.test.ts`、`ad.spec.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-501 | 2 | `android.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |
| T-601 | 2 | `ci.test.ts` | [p2-p6-outline.md](p2-p6-outline.md) |

## 文書
| ファイル | 内容 |
|---|---|
| [p1-foundation.md](p1-foundation.md) | T-101 素材、T-102 ffmpeg ラッパー |
| [p1-video.md](p1-video.md) | T-103 フレーム抽出、T-104 SSIM、T-105 映像の変異 |
| [p1-audio.md](p1-audio.md) | T-106 音量、T-107 無音、T-108 オフセット、T-109 音声の変異 |
| [p1-compare.md](p1-compare.md) | T-110 比較ファサードと CLI、T-111 マーカー、T-112 既定閾値 |
| [p2-p6-outline.md](p2-p6-outline.md) | P2 以降の骨子 |

## 整合性の確認
`tests/unit/docs.test.ts` が次を確かめる。
- カタログの全ケースが、テストのタイトルにちょうど 1 回ある。テストにあるケースは全てカタログにある。ID の重複がない。
- ケースの ID が属するチケットが実在する。
- P1 以降のチケットの受け入れ条件は、全て自分のチケットのケースを引くか `[非テスト]`。「AC」のケースは、どれかの条件から引かれている。
- `done` のチケットは、全条件がチェック済みで、`it.todo` / `test.fixme` が残っていない。
- この README の件数表が、カタログの実数と一致する。
