# データモデル

シナリオ・成果物・baseline・結果の形。計算の仕方は [analysis-spec.md](analysis-spec.md)、関数は [interfaces.md](interfaces.md)。型の定義は `src/config/schema.ts` (zod) が正で、ここはその仕様。

## 1. シナリオ (FR-9)
`scenarios/<id>.ts` が `defineScenario({...})` を export する。

| フィールド | 型 | 既定 | 意味 |
|---|---|---|---|
| `id` | string (`^[a-z0-9-]+$`) | 必須 | シナリオ ID。成果物と baseline のフォルダ名になる |
| `description` | string | - | 説明 |
| `target` | `{ kind: "file", path }` または `{ kind: "web", url, player? }` | 必須 | 対象。`file` は P1 のオフライン比較用。`web` は P2 以降 (サイトは Q1 で未確定) |
| `capture.mode` | `"seek-sample"` または `"record-stream"` | `seek-sample` | キャプチャ方式 (ADR-0003)。`target.kind = "web"` のときだけ有効 |
| `capture.durationSec` | number | - | `record-stream` で録る秒数 |
| `baseline.golden` | string | 必須 | `baselines/<id>/golden/` への相対パス |
| `baseline.master` | string | - | master のファイルへのパス (sha256 を `baseline.json` に記録) |
| `profile` | `"golden"` または `"master"` | `golden` | 既定閾値の組 (analysis-spec 5.2) |
| `video.timestamps` | `number[]` または `{ everySec: number }` | `{ everySec: 1 }` | サンプルする時刻 |
| `video.ignoreRanges` | `[from, to][]` (秒) | `[]` | サンプルしない区間 |
| `video.masks` | `{ x, y, w, h }[]` (基準の解像度の px) | `[]` | 比較から外す矩形 |
| `video.frameScan` | boolean | `false` | 全フレームスキャン (FR-3) をする |
| `audio.enabled` | boolean | `true` | 音声を比べる |
| `marker.enabled` | boolean | `false` | 閃光マーカーで A/V スキューを見る (FR-7) |
| `thresholds` | `Partial<Thresholds>` | `{}` | `profile` の既定値を上書きする |

検証ルール (T-110 の `schema.test.ts`):
- `id` が不正、`timestamps` に負の値、`ignoreRanges` の `from ≥ to`、`masks` の `w` か `h` が 0 以下は、エラーにする。
- `target.kind = "file"` のとき `capture` は指定できない。
- `thresholds` に未知のキーがあればエラーにする。

### Thresholds
`ssimMin`、`lufsDeltaMax`、`truePeakDeltaMax`、`durationTolSec`、`silenceTolMs`、`offsetMsMax`、`corrMin`、`avSkewMsMax`。意味と既定値は analysis-spec 5.2。

## 2. 成果物 (`artifacts/`、gitignore)
1 回の実行 (run) ごとに 1 フォルダ。
```
artifacts/<scenario-id>/<run-id>/        run-id = 20261209T031500Z (UTC)
├─ recording.webm        record-stream の録画 (web のとき)
├─ frames/t-0003.000.png 対象のフレーム (サンプルした時刻)
├─ baseline-frames/t-0003.000.png  基準のフレーム
├─ diff/t-0003.000.png   失敗した時刻の差分画像
├─ audio.wav             対象の音声 (元のサンプルレート。DualView / Audacity で開く用)
├─ metrics.json          測った値 (3.1)
├─ result.json           合否とチェック一覧 (3.2)
└─ report.html           人が読むレポート (T-303)
```
`compare` コマンド (シナリオなし) の出力先は `artifacts/compare-<run-id>/` で、同じ構成。

## 3. JSON
`schemaVersion` は 1。互換を壊す変更で上げる。

### 3.1 `metrics.json`
```json
{
  "schemaVersion": 1,
  "scenarioId": "fixture-delay",
  "runId": "20261209T031500Z",
  "tool": { "ffmpeg": "8.0.1", "node": "24.18.0" },
  "baseline": { "kind": "golden", "file": "fixtures/master.mp4" },
  "target": { "file": "fixtures/mut_c_delay.mp4" },
  "video": {
    "width": 640, "height": 360, "fps": 30, "durationSec": 10.0,
    "samples": [{ "t": 3.0, "frameIndex": 90, "ssim": 1.0 }],
    "frameScan": { "minSsim": 1.0, "minAtSec": 0.0, "belowThreshold": [] },
    "markerTimeSec": 0.5
  },
  "audio": {
    "integratedLufs": -21.7, "truePeakDbtp": -13.8, "durationSec": 10.0,
    "silences": [{ "startSec": 6.108, "endSec": 7.099 }],
    "offsetMs": 80.0, "corr": 0.9993
  },
  "warnings": []
}
```
- `video.frameScan` は `video.frameScan: true` のときだけ入る。`markerTimeSec` は `marker.enabled` のときだけ入る (見つからなければ `null`)。
- 数値は上の例のとおり、実測ログ E2・E3 の値と同じ意味。
- **`audio.silent`** は、基準か対象のどちらかが無音で offset / corr を測れなかったときだけ `true` で入る (`offsetMs` = 0、`corr` = 0)。`audio.corr` のチェックは `reason: "silent-input"` で失敗する。

### 3.2 `result.json`
```json
{
  "schemaVersion": 1,
  "pass": false,
  "profile": "golden",
  "checks": [
    { "id": "video.ssim@3.000", "pass": true,  "actual": 1.0,   "limit": { "min": 0.99 } },
    { "id": "audio.lufsDelta",  "pass": true,  "actual": 0.0,   "limit": { "max": 0.5 } },
    { "id": "audio.silence",    "pass": false, "actual": { "startDeltaMs": 80, "endDeltaMs": 80 },
      "limit": { "maxMs": 60 }, "reason": "silence boundary shifted" },
    { "id": "audio.offset",     "pass": false, "actual": 80.0,  "limit": { "maxAbs": 20 } }
  ],
  "warnings": []
}
```
- `pass` は全チェックが合格のとき `true`。チェック ID は analysis-spec 5.1 の一覧のみ。
- `reason` は失敗したチェックだけに付く短い英語の文字列 (`silent-input`、`marker-missing`、`silence boundary shifted` など)。

## 4. baseline (`baselines/`、P3 の T-302 で実装)
```
baselines/<scenario-id>/
├─ baseline.json     種類・作成日時・捕捉方式・取った環境 (Chrome / ffmpeg のバージョン)・校正した閾値・録画の回数
├─ golden/
│   ├─ frames/t-0003.000.png    サンプルした時刻のフレーム (seek-sample では sampleFrames で取った PNG。ffmpeg の抽出と混ぜない)
│   ├─ metrics.json             golden を録ったときの測定値
│   └─ pcm-8k-mono.wav          オフセット・相関の基準 (8kHz mono)
└─ master.json       master のファイルパスと sha256 (ファイル自体は原則コミットしない)
```
- P1 では baseline は「ファイル」で、`compare <baseline-file> <target-file>` で直接比べる。`golden/` の形式は P3 で使う (ADR-0004)。
- `baseline.json` の閾値は、同条件で 5 回録った結果から算出した値 (T-302)。無ければ analysis-spec 5.2 の既定値を使う。
- golden の更新は `baseline:update` で明示的に行い、自動では更新しない。
- baseline は自前で管理する (Playwright のスナップショットは使わない)。フレームは、比べる側と同じ経路で取る。`baseline.json` の捕捉方式と環境が、今回の実行と違うときは、警告して `baseline:update` を促す。理由は [ADR-0008](decisions/0008-baseline-self-managed.md)。
