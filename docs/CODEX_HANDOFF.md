# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-12（ローカルCodex、main）

## 現在の状態

- SRBX **1.1.1（protocol 6）**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、11ツール、rtm-ts 0.12.0未改変の4ターゲット構成。クライアント・サーバーは同じ1.1.1パックへ揃える。
- **2026-12-12、開発者の指示により優先確認事項はすべて確認済み。** マルチプレイ撤去、生成時の長時間停止/全走査廃止、Kaiz/AEのカント道床同期、終端道床残留を含む。以前の実機確認待ち/ログ待ちは残件から除き、[12月履歴](history/CODEX_HISTORY_2026-12.md)へ記録した。
- 配布候補は`artifacts/SuperRailBuilderX-v1.1.1.zip`、開発用は`artifacts/SuperRailBuilderX-1.1.1.zip`。両方175ファイル/443394 bytes、318 include参照、全件dist/同梱readme一致、XCF/JAR/class/TS非同梱。任意Kaiz用`SRBXPatch-v1.0-1.7.10.jar`も再ビルド済み。旧1.1.0のローカル検証ZIPは整理した。
- 全4build/21テスト群（Java8/Nashorn含む）、変更分整形・差分確認、配布物照合成功。既存JDK8で任意パッチをコンパイルし、実Kaiz JARのバイトコード/動作試験と生成JARの検証も成功。通常型生成は既知のJitPack制約のため再試行せず、既存生成済み型を使用した。
- Kaizの自由端点走行補正だけ任意パッチを使用。AE v2.5.4以降は本体対応でパッチ不要、v2.5.3以前は非対応。[案内](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・生成Aの緩和曲線・既にコアを失った残骸の一括修復は対象外。カント道床の観察者通知もツール描画範囲に限る。これらは既知の機能範囲であり、確認待ちへ戻さない。

## 作業中

- 2026-12-12 ローカルCodex: KaizPatch/マルチ環境で生成レールの初期保護が付かない新規報告を調査し、必要な修正・回帰・開発ZIP更新を行う。稼働サーバーは参照のみ。

## 優先確認事項

- なし。2026-12-12の開発者指示によりすべて確認済み。

## 次に行うこと

1. Draftの公開は開発者が手動で行う。Publish完了報告は不要で、Codexは待機しない。
2. 失敗や追加確認の依頼があった場合だけ調査を再開する。新規不具合は操作順・時刻と最新ログで調べ、完了した確認を自動で未確認へ戻さない。

## 双方向連絡

- リリース準備はタグpushとActions起動確認で終了し、「作業中」へActions/Publish待機を残さない。生成待ち・進捗取得・Draft/Assets確認をしない。対象タグ/URLは完了記録・履歴へ残す。
- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼されたリリース準備を行う。
- rtm-ts、参照専用ツールキット、稼働サーバー、Mod/JAR・パッチ機能を無断で変更しない。SRBXPatchは自由点接続・レール遷移の暫定補正に限定する。コミットメッセージは日本語。
- 担当名はローカルCodex。生ログは原則Gitへ保存せず、全例外を確認するまで変更/削除しない。XCFはソースへ保持して配布ZIPから除外する。

## 直近の完了

- 2026-12-12 ローカルCodex: 優先事項を確認済みへ整理し、1.1.1の本文・成果物・検証を準備。Draft生成は`v1.1.1`タグの[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.1)へ委任し、起動確認で終了する運用へ変更。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

## 関連資料

- [文書入口](README.md)・[リリース手順](development/releasing.md)・[リリース本文](../release-notes.md)・[12月履歴](history/CODEX_HISTORY_2026-12.md)
- [カント道床同期](research/cant-curve-rendering.md)・[道床所有先](research/roadbed-ownership-investigation.md)・[生成負荷/自動保護](research/rail-break-protection.md)・[撤去調査](research/rail-delete-client-crash.md)
