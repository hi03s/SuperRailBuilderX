# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-20（ローカルCodex、main）

## 現在の状態

- SRBX **1.1.2（protocol 6）**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、11ツール、rtm-ts 0.12.0未改変の4ターゲット構成。クライアント・サーバーは同じ1.1.2パックへ揃える。
- **2026-12-12、開発者の指示により従来の優先確認事項はすべて確認済み。** マルチプレイ撤去、生成時の長時間停止/全走査廃止、Kaiz/AEのカント道床同期、終端道床残留を含む。今回新規報告された自動保護欠落だけを別途修正し、実機確認待ちとする。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 開発用`artifacts/SuperRailBuilderX-1.1.2.zip`と配布候補`artifacts/SuperRailBuilderX-v1.1.2.zip`は自動保護修正とツール別キー設定を反映（両方176ファイル/446515 bytes、321 include参照、全件dist/同梱readme一致、XCF/JAR/class/TS非同梱）。任意Kaiz用`SRBXPatch-v1.0-1.7.10.jar`は再ビルド/実Kaiz検証済み、内容不変。旧1.1.1の開発ZIPは整理し、旧配布候補と利用者編集JSは維持した。
- キーは配布ZIP内`assets/minecraft/scripts/superrailbuilderx/SRBXKeyBindings.js`を直接編集し再起動。11ツールを操作単位で独立設定し、共通ホイールはwheelに分けた。標準キー設定/config方式は不採用。編集案内はトップREADMEと同梱readme、内部情報は[実装資料](development/rail-tool-implementation.md)。
- 自動保護欠落は全走査廃止時に導入した変更記録クラスがcompat読み込み先ごとに分かれ、保護側でchanged=0となる不具合。同一エンジン内で要求スタックを共有する共通修正を全ターゲットへ反映し、全走査は戻していない。
- 全4build/21テスト群（Java8/Nashorn含む）、変更分整形・差分確認、配布物照合成功。既存JDK8で任意パッチをコンパイルし、実Kaiz JARのバイトコード/動作試験と生成JARの検証も成功。通常型生成は既知のJitPack制約のため再試行せず、既存生成済み型を使用した。
- Kaizの自由端点走行補正だけ任意パッチを使用。AE v2.5.4以降は本体対応でパッチ不要、v2.5.3以前は非対応。[案内](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・生成Aの緩和曲線・既にコアを失った残骸の一括修復は対象外。カント道床の観察者通知もツール描画範囲に限る。これらは既知の機能範囲であり、確認待ちへ戻さない。

## 作業中

- 2026-12-24 ローカルCodex: [Issue #6](https://github.com/hi03s/SuperRailBuilderX/issues/6)の報告と関連処理を調査し、修正・回帰検証・開発ZIP更新を行う。

## 優先確認事項

- 今回の自動保護欠落修正: 最新開発ZIPを両側へ導入し、Kaizマルチの生成直後と隣接カント/分割・移動/Undo後の保護、AEの生成・編集後の保護を確認する。実機以外の4build/全21テスト群（Java8/Nashorn含む）は成功。旧確認事項は確認済みを維持。
- ツール別キー設定: Kaiz/AEで既定操作と、1ツールだけ変更したキー・補助キー・長押し・ヘルプ・ホイールの反映を確認する。自動回帰と4buildは成功、Minecraft実機は未実施。

## 次に行うこと

1. 自動保護修正版の実機確認を行う。修正前に無保護で生成されたレールは保護ツールで保護する。再発時は操作順・時刻とサーバーのperformance行/例外を含む最新ログを`logs/SS鯖`へ提出する。
2. 1.1.2のDraft生成はタグ`v1.1.2`の[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.2)へ委任する。タグpush後の起動確認でCodex作業を終了し、生成/Publishを待機しない。公開は開発者の手動操作で、完了報告は不要。

## 双方向連絡

- リリース準備はタグpushとActions起動確認で終了し、「作業中」へActions/Publish待機を残さない。生成待ち・進捗取得・Draft/Assets確認をしない。対象タグ/URLは完了記録・履歴へ残す。
- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼されたリリース準備を行う。
- rtm-ts、参照専用ツールキット、稼働サーバー、Mod/JAR・パッチ機能を無断で変更しない。SRBXPatchは自由点接続・レール遷移の暫定補正に限定する。コミットメッセージは日本語。
- 担当名はローカルCodex。生ログは原則Gitへ保存せず、全例外を確認するまで変更/削除しない。XCFはソースへ保持して配布ZIPから除外する。

## 直近の完了

- 2026-12-20 ローカルCodex: 1.1.2の版・本文・成果物を準備し、4build/全21テスト群・任意パッチ検証成功。`v1.1.2`の[Draft生成Actions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.2)はタグpush後の起動確認で作業を終了する。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-20 ローカルCodex: ツール別の操作キーを編集用JSへ集約し、長押し・補助キー・表示・ホイールを追従。4build/全21テスト群と開発ZIP照合成功。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-12 ローカルCodex: compatスコープ間で変更記録が分離する自動保護欠落を修正。旧ビルドで失敗する配布JS回帰とJava8/Nashorn試験を追加し、4build/全21テスト群・開発ZIP照合成功。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-12 ローカルCodex: 優先事項を確認済みへ整理し、1.1.1の本文・成果物・検証を準備。Draft生成は`v1.1.1`タグの[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.1)へ委任し、起動確認で終了する運用へ変更。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

## 関連資料

- [文書入口](README.md)・[リリース手順](development/releasing.md)・[リリース本文](../release-notes.md)・[12月履歴](history/CODEX_HISTORY_2026-12.md)
- [カント道床同期](research/cant-curve-rendering.md)・[道床所有先](research/roadbed-ownership-investigation.md)・[生成負荷/自動保護](research/rail-break-protection.md)・[撤去調査](research/rail-delete-client-crash.md)
