# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-06（ローカルCodex、main）

## 現在の状態
- SRBXのサーバー処理で生成/編集した物理コアを、変更した隣接レールを含めて破壊保護する実装を追加。SRBX編集は全プレイヤー可、未編集既設は維持。移動/分割/Undoの整理・同期再試行に対応。NGTLibの別ディメンション同座標への保護波及は上流制約として残る。[資料](research/rail-break-protection.md)。
- NGTOBuilder2との同名ライブラリ競合回避のため、共通ツールキットと各ターゲットcompatを`lib_srbxtoolkit_1_0`へ改名。処理内容は変更せず、全importと生成includeを専用名へ統一。NGTOBuilder2同居の実機確認待ち。

- SRBX **1.0.0**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、rtm-ts 0.12.0未改変の4ターゲット構成。AE v2.5.3以前とは互換性なし。
- **2026-10-24、開発者から全問題の解決・実機確認完了の報告を受領済み。** AE/Kaizのシングル・マルチ、生成・分割・移動・接続カント/Undo・表示/再入場・ツール切り替え・版照合を含み、過去の再確認事項は完了扱い。
- AE専用サーバーのITooltipFlag、Kaiz切り替えのIModelNGT、渡り線失敗後のnull参照をSRBX側で回避・修正。上流報告用の原因は[専用サーバー調査](research/dedicated-server-side-api.md)と[渡り線調査](research/crossover-client-result-crash.md)へ集約。Mod/JAR・参照ツールキット・SRBXPatchは未改変。
- 全9ツールで両側の版/プロトコル/接続応答を照合し、不一致・確認不能なら編集/Undo/切り替えを停止。起動直後の応答待ちは無通知、Q終了は維持。[設計](development/client-server-version-guard.md)。
- 両環境ともツールはパッチなしで使用可能。AEは走行補正も本体対応でパッチ不要。Kaizの自由端点走行補正には任意のSRBXPatch v1.0を使用。[任意パッチ](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・既存の変形レール/空コアの自動修復は対象外。上流の既知の形状判定/描画問題は[報告資料](research/kaizpatch-crossover-and-render-errors.md)を保持し、パッチへ用途外機能は追加しない。
- v0.4.0はGitHubで公開済みと確認。1.0.0本文は0.4.0以降の変更だけを、前回同様「追加・操作変更」「主な不具合修正」「配布物・導入方法」の3章へ整理。[本文](../release-notes.md)。
- 開発ZIP `SuperRailBuilderX-1.0.0.zip`をライブラリ専用名対応で更新（134ファイル/351785 bytes、全件dist一致、233 include参照の存在確認、XCF/JAR/class非同梱）。`-v1.0.0.zip`など過去配布ZIPとパッチJARは未変更。
- 2026-10-24時点で全4build、関連14テストスクリプト群、Java8/Nashorn、変更分Prettier・ZIP照合成功。通常型生成のJitPack POM timeoutは既知制約のため再試行せず、既存の正規生成済み型を使用。全体formatには以前から未変更19ファイルの警告あり。
- docs/user-guideは9ツールの説明書だけを配置。[文書入口](README.md)。

## 作業中

- 2026-12-06 ローカルCodex: SRBXで生成/編集した全対象（変更した隣接レールを含む）の破壊保護と、複数選択・分岐RailMap単位の撤去ツールを実装する。SRBX編集は全プレイヤーに許可。保護と撤去を別コミットに分け、撤去側へrail_delete系テクスチャを含め、回帰・4ターゲットbuild・開発ZIPを確認する。既存button_template.xcfの変更を保持する。

- 2026-10-24 ローカルCodex: **Actions起動済み・開発者の手動Publish報告待ち**。対象タグ`v1.0.0`。[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.0.0)。起動確認後は生成待ち・進捗取得・Draft/Assets確認を行わず停止する。開始記録8cbe948。

## 優先確認事項
- 保護機能の実機確認待ち。Kaiz/AEの両側を同一開発ZIPへ揃え、通常クリック破壊防止・他プレイヤーのSRBX編集・隣接カント・自動分割全区間・移動/Undo/再起動保存を確認する。再発は操作順と時刻、latest.logをlogs/へ提出する。
- ライブラリ改名版の開発ZIPで、NGTOBuilder2同居時のKaiz/AEのツール起動・カーソル描画・基本操作を実機確認する。クライアント/サーバー双方の旧SRBXを取り除き、同じ開発ZIPへ揃える。再発時は操作順・時刻とクライアントのlatest.log/クラッシュレポートを`logs/`へ格納して知らせる。

- 開発者が1.0.0のActions結果・Draft本文とZIP/任意Kaiz JARを確認し、手動Publishを報告する。報告を受けてリリース作業を完了とする。10月時点の実機確認事項は完了済み。
- AE/Kaiz本体のSideOnly型宣言に関する上流連絡は開発者に任せる。SRBXの回避は実機確認済みで、リリースの阻害事項ではない。

## 次に行うこと

1. 今回のライブラリ改名版はNGTOBuilder2同居で実機確認する。開発者から手動Publishの報告を受けたら1.0.0の公開完了を記録する。Actions失敗や追加確認の依頼があった場合だけ調査を再開する。
2. 新しい不具合は操作順・時刻と新しいログで調査する。完了済みの実機確認を未完了として再掲しない。

## 双方向連絡

- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼された手動Publish用のリリース準備を行う。
- rtm-ts、参照専用ツールキット、本番サーバー、Mod/JAR・パッチソースを変更しない。コミットメッセージは日本語。
- 実機確認は開発者、ビルド・回帰・配布物確認はローカルCodexが担当。生ログはGitへ保存しない。報告に必要なスタックを確認した上で整理する。
- ユーザー作業中のbutton_template.xcf変更とgui_base.xcfは保持し、コミット/配布物へ含めない。

## 直近の完了
- 2026-12-06 ローカルCodex: 全編集要求の物理コア差分と明示更新先へ破壊保護を追加。保護/セッション回帰成功、実機確認待ち。撤去ツール追加は続行中。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: RTM両版・Kaiz・AEの実JARで手動破壊防止を確認し、SRBXの公開APIによる保護設定案を整理。静的照合成功、実装/実機試験なし。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-02 ローカルCodex: ライブラリを`lib_srbxtoolkit_1_0`へ改名。4ターゲットbuild、dispatch/input/GUI回帰、改名前後の処理同一性とZIP照合成功。開発ZIP更新、同居実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

- 2026-10-24 ローカルCodex: 全問題の実機確認完了と0.4.0公開済みを反映し、1.0.0の版表記・利用者向け本文・成果物を準備。全4build/関連回帰/ZIP照合成功。タグpush・Actions起動確認で停止し、手動Publish報告待ち。[10月履歴](history/CODEX_HISTORY_2026-10.md)。

## 関連資料

- [利用者向け説明書](README.md#利用者向け)・[リリース手順](development/releasing.md)
- [共通レール生成](development/rail-generation-and-free-positioning.md)・[SRBXPatch開発](development/srbxpatch.md)
- [自由端点/台車遷移](research/rail-transition-research.md)・[道床/CrossTie](research/roadbed-ownership-investigation.md)
- [10月履歴](history/CODEX_HISTORY_2026-10.md)・[9月履歴](history/CODEX_HISTORY_2026-09.md)
