# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-09（ローカルCodex、main）

## 現在の状態

- SRBX **1.1.0**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、11ツール、rtm-ts 0.12.0未改変の4ターゲット構成。クライアント/サーバー両側を同一版へ更新する。protocol 4。
- **2026-12-09、開発者の指示により従来の優先確認事項はすべて解決済み。** 生成Bの設定GUI/近似緩和曲線、沿線移動/分割Ctrl操作、保護・撤去、ホイール/HUD、NGTOBuilder2同居を含む。従来チェックリストは[12月履歴](history/CODEX_HISTORY_2026-12.md)へ移動済み。
- 配布ZIP `artifacts/SuperRailBuilderX-v1.1.0.zip`、開発ZIP `artifacts/SuperRailBuilderX-1.1.0.zip`を作成。174ファイル/437668 bytes、310 include参照、全件dist一致、最新readme/protocol 4、XCF/JAR/class/TS非同梱。既存builder3系PNGも同梱。
- 全4build、21テスト群（Java8/Nashorn含む）、ダウンロード復旧6試験、任意Kaiz JAR build/テスト、変更分Prettier・ZIP照合成功。通常型生成のJitPack POM timeoutは既知制約のため再試行せず、既存の正規生成済み型を使用。全体formatには未変更ファイルの既存警告あり。
- 両環境ともツールはパッチなしで使用可能。AE v2.5.3以前とは互換性なし、AE v2.5.4以降は走行補正も本体対応。Kaizの自由端点走行補正だけ任意の`SRBXPatch-v1.0-1.7.10.jar`を使用。今回パッチ機能は未変更。[案内](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・既存の変形レール/空コアの自動修復は対象外。生成Aの緩和曲線展開は未実装。これらは機能範囲であり、解決済み不具合の再確認待ちではない。上流への連絡は開発者が担当する。

## 作業中

- 2026-12-09 ローカルCodex: SS鯖で特定プレイヤーのレール撤去がrail_changedになるログを調査し、対象同一性の判定を修正・検証して開発ZIPを更新する。
- 2026-12-09 ローカルCodex: **Actions起動済み・開発者の手動Publish報告待ち**。対象タグ`v1.1.0`。[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.0)。起動確認後は生成待ち・進捗取得・Draft/Assets確認を行わず停止する。開始記録`64f588c`。

## 優先確認事項

- なし。従来項目は2026-12-09の開発者指示ですべて解決済みへ移動した。

## 次に行うこと

1. 開発者がv1.1.0のActions結果・Draft本文・ZIP/任意Kaiz JARを確認し、手動Publishする。報告を受けてリリース作業を完了とする。
2. 失敗や追加確認の依頼があった場合だけ調査を再開する。新しい不具合は操作順・時刻と新版のログで調査し、完了済みの実機確認を未完了へ戻さない。

## 双方向連絡

- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼されたリリース準備を行う。
- rtm-ts、参照専用ツールキット、本番サーバー、Mod/JAR・パッチ機能を無断で変更しない。SRBXPatchは自由点接続・レール遷移の暫定補正に限定する。コミットメッセージは日本語。
- 実機確認は開発者、ビルド・回帰・配布物確認はローカルCodexが担当。生ログはGitへ保存せず、全例外を確認するまで変更/削除しない。XCFはソースに保持して配布ZIPから除外する。

## 直近の完了

- 2026-12-09 ローカルCodex: 開発者報告で従来優先事項をすべて完了へ移動し、v1.1.0とリリース本文/ZIPを準備。4build/全21テスト群/復旧6試験/任意Kaiz JAR/ZIP照合成功。タグpush・Actions起動確認後は手動Publish報告待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

## 関連資料

- [文書入口](README.md)・[リリース手順](development/releasing.md)・[リリース本文](../release-notes.md)
- [12月履歴](history/CODEX_HISTORY_2026-12.md)・[GUI調査](research/gui-rendering-compatibility.md)・[沿線移動設計](research/rail-mover-anchor-scaling.md)
