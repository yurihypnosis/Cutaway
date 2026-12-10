# T-301 シナリオランナー

- フェーズ: P3
- 状態: done
- 依存: T-110, T-202, T-203
- 要件: FR-13
- ADR: ADR-0009

## 目的
シナリオを読み、捕捉 → 解析 → 比較を通しで実行する。

## 成果物
`src/cli/run-scenario.ts`、`package.json` の `run:scenario` と `serve:fixtures`、`scenarios/` のサンプル (自前プレーヤーページ + `master.mp4`)、`src/analyze/video-compare.ts` の `compareFramePairs` と `src/analyze/compare.ts` の `compareFrameDirs` ([ADR-0009](../../02-architecture/decisions/0009-same-path-baseline-alignment.md))、`src/targets/web-player/player.ts` (最小)。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-301-scenario-runner) の T-301。テストファイル: `tests/unit/runner.test.ts`、`tests/web/scenario.spec.ts` (`@web`)。

## 受け入れ条件
- [x] `pnpm run:scenario <id>` が通しで動く (TC-301-01)
- [x] [data-model 2](../../02-architecture/data-model.md) のとおり `artifacts/<id>/<run-id>/` に `metrics.json`・`result.json`・`frames/`・`diff/` が出る (TC-301-02)
- [x] 終了コードは 0 / 1 / 2 ([interfaces 1](../../02-architecture/interfaces.md))。ランナーは `baselines/` を書き換えない (TC-301-03)
- [x] `compareFramePairs` が PNG のペアで比べ、閾値割れの時刻の差分画像を保存する (TC-301-04)
- [x] 映像だけの入口 `compareFrameDirs` が、音声のチェックなしの `Metrics` / `Result` を返す (TC-301-05)
- [x] PNG が欠けているときは `INPUT` エラーになる (TC-301-06)
- [x] `web` ターゲット (seek-sample と record-stream) のシナリオが通しで動く (TC-301-07)

## メモ
Q8・Q9 は [ADR-0009](../../02-architecture/decisions/0009-same-path-baseline-alignment.md) で決めた ([E20](../../03-research/experiments.md))。record-stream の golden は録画 (`golden/recording.webm`) で、録画のずれは同じ経路の golden と比べて相殺する。`master` プロファイルで録画と master のファイルを比べる使い方は扱わない ([Q8](../../05-risks/open-questions.md) の残り)。seek-sample の golden は `golden/frames/*.png` で、`compareFrameDirs` で比べる。`baseline.golden` は `baselines/<id>/` からの相対パス (`file` ターゲットでは基準のファイル)。record-stream の golden は、校正 (T-302) の前だと既定の `golden` 閾値で offset が不安定 (E20) なので、T-301 のテストはシナリオの `thresholds` で緩める。
