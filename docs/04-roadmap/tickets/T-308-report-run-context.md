# T-308 run の文脈 (検査範囲・環境) の記録と表示

- フェーズ: P3
- 状態: todo
- 依存: T-301, T-302, T-307
- 要件: FR-15
- ADR: ADR-0010

## 目的
「その失敗はツールのぶれではないか」「合格は何を見た上での合格か」に答える。run ごとに、検査範囲と環境を `run.json` に残し、レポートに出す。基準の音声の測定値も記録して、音量・ピーク・長さの「基準」と差の符号を出せるようにする。設計は [report-design.md](../../02-architecture/report-design.md) の 3.4・5 節。

## 仕様
- **`run.json`** (run のフォルダ、`schemaVersion` 1): シナリオの写し (捕捉方式・解決したサンプル秒・除外・マスク・全フレーム走査・音声・マーカー・プロファイル・実効の閾値)、環境 (Node・ffmpeg・Chrome の版、CPU 数、load average の開始と終了)、baseline の環境 (`baseline.json` の版と取得日時)。形は zod の `RunMetaSchema` (`src/config/schema.ts`) で定義する。書くのは `runScenario` (`src/cli/` から呼ぶ。ロジックは `src/capture/` 側の既存の流れに沿う)。
- **`metrics.json` の `baseline.audio`**: 基準の音量・true peak・長さ。オプションの項目 (`schemaVersion` は 1 のまま。無くても読める)。`src/analyze/` で、基準を測ったときの値をそのまま載せる。判定は変えない。[data-model.md](../../02-architecture/data-model.md) 3.1 に追記する。
- **レポートの節**: 検査範囲 (見逃しの注意を含む)、環境 (版・捕捉方式・load)、環境差・負荷の警告。判定は変えない。
- 高負荷のとき、T-307 の次の手に `rerunFirst` を渡す (先頭が「もう一度回す」になる)。`run.json` が無い・壊れた run は「記録なし」「読めない」と書き、環境と検査範囲が分からないことを伝える。
- **古い run**: `run.json` が無い・壊れていても、レポートは出る ("記録なし" / "読めない")。

## 成果物
`src/config/schema.ts` (`RunMetaSchema`)、`src/cli/run-scenario.ts` と runner の拡張、`src/analyze/` の `baseline.audio`、`src/report/html-report.ts` の拡張。

## テスト
ケース定義: [p2-p6-outline.md](../../02-architecture/test-cases/p2-p6-outline.md#t-308-report-run-context) の T-308。テストファイル: `tests/unit/report-context.test.ts`。

## 受け入れ条件
- [ ] `runScenario` が `run.json` を書き、スキーマで読める (TC-308-01)
- [ ] 検査範囲の文が出る。全フレーム走査なし・音声なしの注意が出る (TC-308-02)
- [ ] baseline の環境との差が警告になる。同じなら出ない。記録が無ければ「記録なし」(TC-308-03)
- [ ] load average が CPU 数以上なら「負荷が高い」。境界は CPU 数ちょうど。出ているときは次の手の先頭が「もう一度回す」 (TC-308-04)
- [ ] `run.json` が無い・壊れた run でも、レポートは出る (TC-308-05)
- [ ] `metrics.json` に `baseline.audio` が入り、基準と差の符号に使われる。無い `metrics.json` も読める (TC-308-06)
- [ ] 実ブラウザの run (`pnpm test:web` の `scenario.spec.ts`) で、Chrome の版と load が `run.json` に入ることを確かめる [非テスト]

## メモ
- 「負荷が高い」の基準 (load ≥ CPU 数) は仮。E22 で load 12 前後で record-stream が揺れた。実測を見て決め直すときは、[Q11](../../05-risks/open-questions.md) に書く。
- Chrome の版の取り方は、既存の `baseline.json` の環境の取り方に合わせる (T-302)。
- `analyze` の変更は `baseline.audio` の記録だけ。他の層を import しない規則は守る。
