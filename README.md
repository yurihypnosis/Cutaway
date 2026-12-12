# Cutaway

動画と動画広告のクリエイティブが、Web 上のプレーヤーで期待どおり再生されるかを、**映像(再生秒数ごとのVRT)と音声(LUFS・無音・ずれ)** で自動検証するための実験レポ。

全体像・要件・設計・仕様・チケットは **[docs/README.md](docs/README.md)** から辿れる。

## 前提

- Node 22+、pnpm、ffmpeg (ローカルは 9.1)、Google Chrome (`channel: "chrome"` で使用)

## コマンド

```sh
pnpm install
pnpm test        # オフラインの単体テスト (ネット不要)
pnpm typecheck
pnpm test:web    # 実サイトを開くテスト (@web タグ)。手動実行のみ
pnpm report:overview # 全シナリオ (動画) のリグレッション一覧 artifacts/index.html (run:scenario のあとに自動更新)
pnpm test:report # ツールのテスト結果を reports/<run-id>/test-report.html にまとめる (-- --web で実ブラウザも)
pnpm fixtures    # 合成素材の生成 (T-101 で実装)
pnpm compare -- <baseline> <target>   # 2 つのファイルを比べる (T-110 で実装)
pnpm compare -- <baseline> <target> --align   # 開始位置を揃えた波形の残差 (audio.waveform) も測る (T-310)
```

## 進捗

フェーズと状態は [docs/04-roadmap/roadmap.md](docs/04-roadmap/roadmap.md)、チケットは [docs/04-roadmap/tickets/](docs/04-roadmap/tickets/README.md)。現在は P0 (土台とドキュメント) 完了、次は P1 (解析コア)。
