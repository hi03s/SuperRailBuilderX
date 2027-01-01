# 開発者とローカルCodexの引継ぎ帳

最終更新: 2027-01-02（ローカルCodex、main）

## 現在の状態

- RTMR v0.3.11-beta／RTMU v1.1.1とNGTOBuilder2 v2.4.1の移植調査を完了。RTMRは既存AE経路でPoC、RTMUはGUI・ホスト・論理レール・保護、NGTO側ではBlockState配置／Undo・biome更新が主要課題。実機・実装は未実施。[調査資料](research/modern-rtm-port-investigation.md)。
- SRBX **1.1.2（protocol 6）**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、11ツール、rtm-ts 0.12.0未改変の4ターゲット構成。クライアント・サーバーは同じ1.1.2パックへ揃える。
- **2026-12-12、開発者の指示により従来の優先確認事項はすべて確認済み。** マルチプレイ撤去、生成時の長時間停止/全走査廃止、Kaiz/AEのカント道床同期、終端道床残留を含む。今回新規報告された自動保護欠落だけを別途修正し、実機確認待ちとする。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 開発用`artifacts/SuperRailBuilderX-1.1.2.zip`は長時間未接続時の分岐描画補正修正とIssue #6の予防対策・起動診断入り（177ファイル/449695 bytes、340 include参照、全件dist/readme一致、XCF/JAR/class/TS非同梱）。既存配布候補`artifacts/SuperRailBuilderX-v1.1.2.zip`（176ファイル/446515 bytes）と任意KaizパッチJARは変更していない。今回リリース操作なし。
- [Issue #6](https://github.com/hi03s/SuperRailBuilderX/issues/6): 開発者のAE 2.5.5＋NGTO2.4.0環境では診断版が17.5秒で読込完了（latest-AE2.log）。報告側の原因は未確定。SRBX公開版/診断版の内容差を先に揃え、報告側固有のJVM設定・追加Mod・ZIP名デコード異常を切り分ける。旧NGTO2.1混在の証拠はない。[比較・確認手順](research/issue6-appleextended-startup.md)。
- キーは配布ZIP内`assets/minecraft/scripts/superrailbuilderx/SRBXKeyBindings.js`を直接編集し再起動。11ツールを操作単位で独立設定し、共通ホイールはwheelに分けた。標準キー設定/config方式は不採用。編集案内はトップREADMEと同梱readme、内部情報は[実装資料](development/rail-tool-implementation.md)。
- 自動保護欠落は全走査廃止時に導入した変更記録クラスがcompat読み込み先ごとに分かれ、保護側でchanged=0となる不具合。同一エンジン内で要求スタックを共有する共通修正を全ターゲットへ反映し、全走査は戻していない。
- 全4build/21テスト群（Java8/Nashorn含む）、変更分整形・差分確認、配布物照合成功。既存JDK8で任意パッチをコンパイルし、実Kaiz JARのバイトコード/動作試験と生成JARの検証も成功。通常型生成は既知のJitPack制約のため再試行せず、既存生成済み型を使用した。
- Kaizの自由端点走行補正だけ任意パッチを使用。AE v2.5.4以降は本体対応でパッチ不要、v2.5.3以前は非対応。[案内](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・生成Aの緩和曲線・既にコアを失った残骸の一括修復は対象外。カント道床の観察者通知もツール描画範囲に限る。これらは既知の機能範囲であり、確認待ちへ戻さない。

## 作業中

- 作業なし。

## 優先確認事項

- 分岐水平補正の起動待機: Kaizの完了判定／対象取得をローカルモデル一覧へ変更し、接続前に適用する修正済み。4build、描画パッチ・Java 8/Nashorn・AE・環境切替・起動回帰成功。最新開発ZIPで15分以上メニューに留まってから接続し、以前の分岐の水平位置と`[SRBX rail patch] completed`を確認する。再発ログは`logs/`へ。[調査・確認手順](research/cant-curve-rendering.md)。
- Issue #6: 正常環境で公開版v1.1.2、報告側で診断版を比較する。正常側は診断版なので環境差だけとは判断できない。再発時は同じ起動のlatest.logと停止中の`jcmd <PID> Thread.print -l`を`logs/issue6/`へ。報告側の解決確認までは未解決を維持。
- 今回の自動保護欠落修正: 最新開発ZIPを両側へ導入し、Kaizマルチの生成直後と隣接カント/分割・移動/Undo後の保護、AEの生成・編集後の保護を確認する。実機以外の4build/全21テスト群（Java8/Nashorn含む）は成功。旧確認事項は確認済みを維持。
- ツール別キー設定: Kaiz/AEで既定操作と、1ツールだけ変更したキー・補助キー・長押し・ヘルプ・ホイールの反映を確認する。自動回帰と4buildは成功、Minecraft実機は未実施。

## 次に行うこと

1. Issue #6の起動再検証とデータ取得を行い、段階診断とスレッドダンプを突き合わせて停止箇所を特定する。Issueコメント/上流連絡は開発者に任せる。
2. 既存の自動保護・キー設定の確認待ちは維持。以前の確認済み項目は戻さない。リリースActions/Publishは待機せず、失敗や追加依頼があった場合だけ再開する。

## 双方向連絡

- リリース準備はタグpushとActions起動確認で終了し、「作業中」へActions/Publish待機を残さない。生成待ち・進捗取得・Draft/Assets確認をしない。対象タグ/URLは完了記録・履歴へ残す。
- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼されたリリース準備を行う。
- rtm-ts、参照専用ツールキット、稼働サーバー、Mod/JAR・パッチ機能を無断で変更しない。SRBXPatchは自由点接続・レール遷移の暫定補正に限定する。コミットメッセージは日本語。
- 担当名はローカルCodex。生ログは原則Gitへ保存せず、全例外を確認するまで変更/削除しない。XCFはソースへ保持して配布ZIPから除外する。

## 直近の完了

- 2027-01-02 ローカルCodex: 長時間未接続で分岐描画補正が未適用になる問題をKaizのローカルモデル取得で修正。4buildと関連回帰・Java 8/Nashorn検証、開発ZIP照合成功。Minecraft実機は確認待ち。[1月履歴](history/CODEX_HISTORY_2027-01.md)。
- 2027-01-02 ローカルCodex: 追加ログでbeta2の適用成功例も確認。未接続のSMPモデル一覧待ちが約10分で期限切れになるSRBX側の構造を実JAR・簡易試験で特定し、CrossTie直接原因という前提を更新。コード変更なし。[1月履歴](history/CODEX_HISTORY_2027-01.md)。
- 2027-01-01 ローカルCodex: RTMR／RTMUへのSRBX・NGTOBuilder2移植要件を固定版の公開ソースで比較し、具体的なAPI不足と段階的な検証手順を記録。文書のみ、ビルド・成果物変更なし。[1月履歴](history/CODEX_HISTORY_2027-01.md)。
- 2026-12-24 ローカルCodex: 正常ログとの比較でNGTO2.4.0同居・診断版起動完了を確認。公開版/診断版差、JVM設定、追加Mod/パックの切り分け順を記録。文書のみ、成果物は変更なし。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-24 ローカルCodex: Issue #6の添付ログとAE読込処理を調査。原因未確定のため、先行キー名解決の遅延と起動診断を実装し、4build/全21テスト群・開発ZIP照合成功。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-20 ローカルCodex: 1.1.2の版・本文・成果物を準備し、4build/全21テスト群・任意パッチ検証成功。`v1.1.2`の[Draft生成Actions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.2)はタグpush後の起動確認で作業を終了する。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

## 関連資料

- [文書入口](README.md)・[リリース手順](development/releasing.md)・[リリース本文](../release-notes.md)・[12月履歴](history/CODEX_HISTORY_2026-12.md)
- [カント道床同期](research/cant-curve-rendering.md)・[道床所有先](research/roadbed-ownership-investigation.md)・[生成負荷/自動保護](research/rail-break-protection.md)・[撤去調査](research/rail-delete-client-crash.md)
