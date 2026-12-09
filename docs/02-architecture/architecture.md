# アーキテクチャ

全体の構造と層の責務。計算は [analysis-spec.md](analysis-spec.md)、データの形は [data-model.md](data-model.md)、関数とコマンドは [interfaces.md](interfaces.md)、テストは [test-strategy.md](test-strategy.md)。

## 1. 全体の流れ
```
 scenario ─────────────┐
 (対象・時刻・閾値)     │
                        ▼
 [capture]  対象プレーヤーから取り出す            ← P2 以降。P1 はファイルを直接渡す
   A. seek-sample : 時刻 t のフレーム (PNG)
   B. record-stream: 映像+音声の録画 (webm)
                        │ ファイル
                        ▼
 [analyze]  ファイルを受けて数値を返す (ネット・ブラウザを知らない)
   video : フレーム抽出 → SSIM (フレームペア) / 全フレームスキャン / 閃光マーカー
   audio : LUFS・true peak / 長さ / 無音 / オフセット・相関
   compare: 閾値と照らして 全チェックの合否を返す
                        │ metrics + result
                        ▼
 [report]   metrics.json / result.json / report.html / 終了コード
```
成果物は `artifacts/<scenario-id>/<run-id>/`、baseline は `baselines/<scenario-id>/` (data-model 2, 4)。

## 2. 層と責務
| 層 | 責務 | 場所 | チケット |
|---|---|---|---|
| analyze | ffmpeg を呼んで指標を出し、合否を決める。純粋にファイルと数値だけを扱う | `src/analyze/` | T-102〜T-112 |
| config | シナリオの型・検証、`CompareOptions` への変換 | `src/config/schema.ts` | T-110 |
| capture | 対象プレーヤーから映像・音声を取り出してファイルにする | `src/capture/` | T-202, T-203 |
| targets | 対象サイト固有の操作とセレクタ | `src/targets/web-player/` | T-201 以降 |
| report | 結果を HTML と終了コードにする | `src/report/html-report.ts` | T-303 |
| cli | コマンドの入口。引数を読み、各層を呼び、成果物を書いて終了コードを返す。ロジックは持たない | `src/cli/` | T-110, T-301, T-302 |
| scenarios | 検証ケースの宣言 | `scenarios/*.ts` | T-301 |

### 依存の向き
```
cli ─► config ─► analyze (types, thresholds, compare)
 │  │               ▲
 │  └─► report ─────┘ (型だけ)
 └────► capture ─┬─► targets      scenarios は cli が読み込むデータ
                  └─► analyze (remux.ts だけ)
```
- `analyze` は他の層を import しない (NFR-2)。型 (`CompareOptions`、`Metrics`、`Result`) は `analyze` 側で定義し、`config` と `report` がそれを参照する。
- サイト固有の知識 (クラス名・操作) は `targets` に閉じる。`capture` は `targets` の関数を呼ぶだけ。
- `capture` は、録画の後処理 (`-c copy` の詰め直し、wav の取り出し) のために `analyze/remux.ts` を import してよい (`capture` → `analyze` の一方向。ffmpeg の呼び出しを `analyze/ffmpeg.ts` に集約するため)。逆向きは不可。
- この向きにしてあるので、解析は合成素材だけでオフラインに TDD できる (test-strategy)。

## 3. キャプチャ方式 (ADR-0003)
**A. seek-sample** (本編・映像のみ・決定的、FR-11)
1. 動画を一時停止する。
2. `video.currentTime = t` にして、`seeked` と `requestVideoFrameCallback` を待つ。
3. canvas に描いて PNG にする。`frames/t-<t>.png` に保存する。

**B. record-stream** (広告・音声用・実時間、FR-12)
1. `video.captureStream()` を `MediaRecorder` に渡し、映像+音声を録る。
2. 指定秒数で止めて `recording.webm` を保存し、`ffmpeg` で `audio.wav` を取り出す。

- 広告はシークできないので B を使う。A で取れる本編でも、音声が要るときは B を使う。
- B が対象プレーヤーで使えない場合の代替の順: ① `tabCapture` 拡張 → ② ループバック音声デバイス (T-204)。
- A と B のどちらも、対象サイトが未確定 (Q1) のうちは、自前の簡易プレーヤーページで先に確かめる (T-201)。

## 4. 比較の考え方
- 映像: **フレームペア方式**。各ファイルから時刻 t のフレームを別々に抽出し、解像度を基準に合わせ、yuv420p に揃えて SSIM を測る。fps 変換はしない (ADR-0007)。
- 音声: LUFS・true peak・長さ・無音を測り、オフセットは PCM の正規化相互相関で求める (ADR-0006)。低ビットレートのような劣化は、音量でなく相関で検知する (実測 E2)。
- baseline は 2 種類: `golden` (前回の正常実行、厳しい閾値) と `master` (原本、緩い閾値)。違いは ADR-0004。
- 閾値は、既定値 (analysis-spec 5.2) で始め、同条件で 5 回録ったばらつきから校正する (T-302)。

## 5. 技術スタック
TypeScript、pnpm、vitest (単体)、Playwright (`channel: "chrome"`、実サイト)、zod (シナリオ検証)。ffmpeg / ffprobe は子プロセスで呼び、呼び出しは `src/analyze/ffmpeg.ts` に集約する (NFR-6)。Python は MVP に入れない (ADR-0006)。

## 6. どこに何が書いてあるか
| 知りたいこと | 読むもの |
|---|---|
| 何を作るか・なぜ | [overview.md](../01-overview/overview.md)、[requirements.md](../01-overview/requirements.md) |
| 計算の詳細・既定閾値 | [analysis-spec.md](analysis-spec.md) |
| JSON・フォルダの形 | [data-model.md](data-model.md) |
| 関数・コマンド | [interfaces.md](interfaces.md) |
| テストと期待値 | [test-strategy.md](test-strategy.md) |
| 判断の理由 | [decisions/](decisions/README.md) |
| 実測の数値 | [experiments.md](../03-research/experiments.md) |
