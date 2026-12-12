# チケット一覧

状態: `todo` / `doing` / `done`。作業を始めるとき・終えたときに、チケットの状態とこの表を更新する (整合は `tests/unit/docs.test.ts` が確認する)。

| ID | タイトル | フェーズ | 状態 | 依存 |
|---|---|---|---|---|
| [T-001](T-001-foundation.md) | 土台のセットアップ | P0 | done | - |
| [T-002](T-002-docs.md) | ドキュメント整備 | P0 | done | T-001 |
| [T-003](T-003-docs-test.md) | ドキュメント整合性テスト | P0 | done | T-002 |
| [T-101](T-101-fixtures.md) | 合成素材と変異素材の生成 | P1 | done | T-001 |
| [T-102](T-102-ffmpeg-wrapper.md) | ffmpeg ラッパー | P1 | done | T-001 |
| [T-103](T-103-frame-extraction.md) | t 秒指定のフレーム抽出 | P1 | done | T-101, T-102 |
| [T-104](T-104-video-ssim.md) | t 秒ごとの SSIM と差分画像 | P1 | done | T-103 |
| [T-105](T-105-video-mutations.md) | 映像の変異検知テスト | P1 | done | T-101, T-104, T-112 |
| [T-106](T-106-audio-loudness.md) | 音量解析 (LUFS / true peak) | P1 | done | T-101, T-102 |
| [T-107](T-107-audio-silence.md) | 無音検出と長さ | P1 | done | T-101, T-102 |
| [T-108](T-108-audio-offset.md) | オフセット推定 (相互相関) | P1 | done | T-101, T-102 |
| [T-109](T-109-audio-mutations.md) | 音声の変異検知テスト | P1 | done | T-106, T-107, T-108, T-112 |
| [T-110](T-110-compare-facade.md) | 比較ファサード、シナリオ定義、compare コマンド | P1 | done | T-105, T-109, T-111, T-112 |
| [T-111](T-111-flash-marker.md) | 閃光マーカーの検出 | P1 | done | T-101, T-102 |
| [T-112](T-112-types-thresholds.md) | 型と既定閾値 | P1 | done | T-001 |
| [T-201](T-201-capture-spike.md) | captureStream / canvas の可否スパイク | P2 | done | T-101 |
| [T-202](T-202-seek-sample.md) | seek-sample の実装 | P2 | done | T-201 |
| [T-203](T-203-record-stream.md) | record-stream の実装 | P2 | done | T-201 |
| [T-204](T-204-fallback-decision.md) | フォールバック判断 | P2 | done | T-201 |
| [T-205](T-205-baseline-store.md) | baseline 管理方式の判断 | P2 | done | T-104, T-202 |
| [T-301](T-301-scenario-runner.md) | シナリオランナー | P3 | done | T-110, T-202, T-203 |
| [T-302](T-302-baseline-calibration.md) | baseline 更新と閾値校正 | P3 | done | T-205, T-301 |
| [T-303](T-303-report.md) | HTML レポートと終了コード | P3 | done | T-301 |
| [T-304](T-304-vmaf.md) | VMAF の追加 (P3b) | P3 | todo | T-303 |
| [T-305](T-305-test-report.md) | ローカルのテストレポート (HTML) | P3 | done | T-303 |
| [T-306](T-306-regression-overview.md) | 動画のリグレッション一覧レポート | P3 | done | T-303 |
| [T-307](T-307-report-compare-view.md) | レポートの比較の見せ方 (使用率・マトリクス・履歴) | P3 | todo | T-303, T-306 |
| [T-308](T-308-report-run-context.md) | run の文脈 (検査範囲・環境) の記録と表示 | P3 | todo | T-301, T-302, T-307 |
| [T-309](T-309-report-timeline-evidence.md) | 時間軸・波形・聞き比べ (証拠の見せ方) | P3 | todo | T-308 |
| [T-310](T-310-audio-waveform-align.md) | 開始位置を揃えた波形の残差 (`audio.waveform`) | P3 | doing | T-108, T-110, T-112, T-302 |
| [T-401](T-401-ima-page.md) | IMA サンプルタグのテストページ | P4 | todo | T-203 |
| [T-402](T-402-ad-metrics.md) | 広告メトリクス | P4 | todo | T-110, T-401 |
| [T-403](T-403-ad-on-site.md) | 対象サイト上の広告検知 | P4 | todo | T-402 |
| [T-501](T-501-android-recording.md) | Android 録画の解析再利用 | P5 | todo | T-110 |
| [T-502](T-502-e2e-mobile.md) | e2e のモバイル操作の採用再評価 | P5 | todo | T-501 |
| [T-601](T-601-ci.md) | CI | P6 | todo | T-110 |

## チケットの書式
- ID は `T-<フェーズ番号><連番>` (3 桁)。フェーズは ID の百の位 (`T-1xx` は P1)。
- 見出しのあとに、フェーズ・状態・依存・要件 (FR / NFR)・ADR を書く。無いときは `-`。
- 本文は、目的 / 仕様 (該当する仕様書へのリンク) / 成果物 / テスト (ケース定義へのリンク) / 受け入れ条件 / メモ。受け入れ条件は、テストで確かめられる数値つきの形にする。
- 受け入れ条件の末尾に、対応するテストケースを `(TC-104-01, TC-104-02)` のように書く。テストにできない条件 (判断・記録・ドキュメント更新) は `[非テスト]` と書く。ケースは [test-cases/](../../02-architecture/test-cases/README.md) に定義する。
- 要件と相互に対応させる ([requirements.md](../../01-overview/requirements.md) の「チケット」列と一致させる)。
