# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-09（ローカルCodex、main）

## 現在の状態
- 生成BのGキー設定GUIはKaiz/AEの基本動作確認済み。Oで正円/近似緩和入口/出口、Ctrl+Oで手持ちモデル名による軌間・速度簡易設定を追加。最短長不足を拒否し、速度限界超過を警告。新規レールのカントは0。緩和曲線と外観/音の実機再確認待ち。[説明書](user-guide/builder2.md)・[計算基準](research/transition-curve-design.md)。
- 12/06の撤去ツールクラッシュ（Kaiz compat内の未定義SRBXApiCompat参照）をAPI注入で修正。候補取得ガード/NGTLog診断と実配布JSのスコープ回帰を追加。撤去距離判定の座標変換も修正。実機再確認待ち。[資料](research/rail-delete-client-crash.md)。
- レール撤去は新旧形式の通常/自動分割/分岐に対応。旧mapVersion拒否を撤回し、分岐残存側/失敗時復元へ元版を継承。既存ハイライトの選択/ホバー表示とGUI選択数1行へ変更。全件事前検証/途中失敗復元、Undoなし。実機再確認待ち。[説明書](user-guide/rail-delete.md)。
- レール削除ツールはCキーで選択を全クリア。選択済みを赤、選択済みホバーを暗い赤、未選択ホバーを黄色で表示する。実機再確認待ち。[説明書](user-guide/rail-delete.md)。
- レール保護切替ツールを追加。通常/自動分割/旧形式を含むレールを選択し、EnterでSRBX保護を反転する。分岐はRailMap選択表示だが保護変更は所有コア単位。保護状態別ハイライトとlockingテクスチャを追加。[説明書](user-guide/rail-locking.md)。
- SRBXのサーバー処理で生成/編集した物理コアを、変更した隣接レールを含めて破壊保護する実装を追加。SRBX編集は全プレイヤー可、未編集既設は維持。移動/分割/Undoの整理・同期再試行に対応。NGTLibの別ディメンション同座標への保護波及は上流制約として残る。[資料](research/rail-break-protection.md)。
- NGTOBuilder2との同名ライブラリ競合回避のため、共通ツールキットと各ターゲットcompatを`lib_srbxtoolkit_1_0`へ改名。処理内容は変更せず、全importと生成includeを専用名へ統一。NGTOBuilder2同居の実機確認待ち。

- SRBX **1.0.0**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、rtm-ts 0.12.0未改変の4ターゲット構成。AE v2.5.3以前とは互換性なし。
- **2026-10-24、開発者から全問題の解決・実機確認完了の報告を受領済み。** AE/Kaizのシングル・マルチ、生成・分割・移動・接続カント/Undo・表示/再入場・ツール切り替え・版照合を含み、過去の再確認事項は完了扱い。
- AE専用サーバーのITooltipFlag、Kaiz切り替えのIModelNGT、渡り線失敗後のnull参照をSRBX側で回避・修正。上流報告用の原因は[専用サーバー調査](research/dedicated-server-side-api.md)と[渡り線調査](research/crossover-client-result-crash.md)へ集約。Mod/JAR・参照ツールキット・SRBXPatchは未改変。
- 全10ツールで両側の版/プロトコル/接続応答を照合（protocol 4）し、不一致・確認不能なら編集/Undo/切り替えを停止。起動直後の応答待ちは無通知、Q終了は維持。[設計](development/client-server-version-guard.md)。
- 両環境ともツールはパッチなしで使用可能。AEは走行補正も本体対応でパッチ不要。Kaizの自由端点走行補正には任意のSRBXPatch v1.0を使用。[任意パッチ](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・既存の変形レール/空コアの自動修復は対象外。上流の既知の形状判定/描画問題は[報告資料](research/kaizpatch-crossover-and-render-errors.md)を保持し、パッチへ用途外機能は追加しない。
- v0.4.0はGitHubで公開済みと確認。1.0.0本文は0.4.0以降の変更だけを、前回同様「追加・操作変更」「主な不具合修正」「配布物・導入方法」の3章へ整理。[本文](../release-notes.md)。
- 開発ZIP `SuperRailBuilderX-1.0.0.zip`をGUI寸法の統一/ホイール判定中心ずれ修正版へ更新（174ファイル/437669 bytes、全件dist一致、310 include参照、最新readme/protocol 4、XCF/JAR/class非同梱）。既存builder3系PNGも同梱。
- ActionsのForge 1.12.2依存JAR読取タイムアウトに対し、検証付き再試行と通常/リリースworkflowの依存キャッシュを追加。ローカルのダウンロード復旧6試験/両パッチbuild・テスト成功。GitHub上の再実行結果は未確認。
- 2026-12-09時点で全4build、21テスト群、Java8/Nashorn、変更分Prettier・ZIP照合成功。通常型生成のJitPack POM timeoutは既知制約のため再試行せず、既存の正規生成済み型を使用。全体formatには以前から未変更19ファイルの警告あり。
- docs/user-guideは10ツールの説明書だけを配置。[文書入口](README.md)。

## 作業中

- 2026-12-09 ローカルCodex: 開発者の全優先確認事項解決済み報告を反映し、v1.1.0への更新・リリース本文/成果物検証・タグpush・ドラフト生成Actionsの起動確認を行う。
- 2026-10-24 ローカルCodex: **Actions起動済み・開発者の手動Publish報告待ち**。対象タグ`v1.0.0`。[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.0.0)。起動確認後は生成待ち・進捗取得・Draft/Assets確認を行わず停止する。開始記録8cbe948。

## 優先確認事項
- SS鯖環境のホイール中心ずれに対し、描画寸法を実GuiScreenへ統一。1366×768/1920×1080・GUI倍率0〜4・Unicode不一致20条件で中心/11方向/リサイズ後のホバーとクリック一致を検証。SS環境で中央・各方向・連続キャンセル・リサイズとG詳細GUIを実機確認する。原因Mod/実測倍率差は未確定。残る場合は解像度/GUI倍率と`[SuperRailBuilderX GUI] using screen coordinates`を含むlatest.logをlogs/へ提出。[調査](research/gui-rendering-compatibility.md)。
- Kaizの中央「変更なし」をTab解放で連続選択する再報告に対し、DataMapの同期書込みでは手元の値が変わらない仕様を確認し、入力ロックをローカルで即時解除。遅延同期で100回の中央解放/再表示を回帰確認。Kaiz/AEで中央キャンセル連続・Tab連打・左右クリック併用・Esc・別GUI・ツール切替後の再表示/HUDを実機確認する。再発時は環境・操作順と新版の`[SuperRailBuilderX wheel]`/`[SuperRailBuilderX GUI]`を含むlatest.logをlogs/へ提出。[調査・復帰処理](research/gui-rendering-compatibility.md)。
- Ctrl沿線移動は、元の2本の経路へ近づける接線/勾配/両端アンカー調整を実装済み。通常の端点移動は従来の値保持。Kaiz/AE双方をprotocol 4へ更新し、直線/曲線・異なる半径の曲線・勾配・カント・通常/自動分割レールで0.1〜1m程度の移動とプレビュー/走行/Undo/再入場を確認する。分岐、短縮後1m未満、大きな誤差/折り返しは拒否。異常時は設定・操作順と`[SuperRailBuilderX slide]`を含む両側latest.logをlogs/へ提出。[設計](research/rail-mover-anchor-scaling.md)。
- 緩和生成成功後だけ正円へ戻ること、移動で2本の接続点を選んだ後のCtrl中レール上スナップ/解除/移動/Undo、分割の未選択時Ctrl中点/右クリック確定をKaiz/AEで確認する。
- KaizのHUDをPost(ALL)へ遅延描画する実装を追加。手持ちアイテムとの前後関係、Tabホイール、G詳細GUI、切替/再入場/リロードを実機確認する。AEの経路は維持。異常時は操作順と`[SuperRailBuilderX HUD]`/`[SuperRailBuilderX GUI]`を含むlatest.logをlogs/へ提出する。[設計・診断](research/gui-rendering-compatibility.md)。
- Ctrl+Oの正円→緩和自動選択をKaiz/AEで確認する。自由点/未選択/直線接続（接続端付近10000m以上）は入口、曲線接続は出口。既選択の入口/出口は維持。左右・両端接続、速度/最短長調整と組み合わせて確認する。
- 生成Bの詳細GUIで4行目左列「緩和曲線長／長さを調整」を確認する。画面内の速度・種類・半径から最短長が線路長へ入り、キャンセルなら破棄、適用なら反映されること、直線時は維持、512m超過時は理由表示、全ボタンが画面内へ収まることをKaiz/AEで確認する。

- 生成Bの基本動作はKaiz/AEで確認済み。外観・音と、全幅/列間余白の縮小、キャンセル/適用だけさらに2/3幅で列中央に配置されることを再確認する。異常時は`[SuperRailBuilderX settings]`を含むlatest.logと画面状態を報告する。

- 生成Bの緩和入口/出口を左右両方向・自由始点/既設端点で確認する。1067mm/R500/100km/hは105m未満で長さ赤・生成拒否、十分長く速度限界超過なら速度赤でも生成可能。Ctrl+Oは手持ちなし/名前不一致でもゲージだけ保持し無通知で速度と曲線の最短長を調整する（直線の長さは保持）。生成カント0、既設カント維持も確認する。両側をprotocol 4の最新ZIPへ揃え、異常時は操作順・設定と両側latest.logをlogs/へ提出する。
- 緩和長はJR在来線の参考係数を用いた全種類共通のSRBX簡易基準。設計速度の赤表示は最大カント・カント不足0mmの速度を上限へ変更済み（+90mm基準は撤回）。速度超過だけでは生成を拒否しない。Kaiz/AEで1067mm/R500mの79km/hが通常色、80km/hが赤になることを確認する。生成Aへの展開とAの拘束条件は未着手。[計算基準](research/transition-curve-design.md)・[メニュー調査](research/rail-parameter-menu.md)。

- 2026-12-07、AEの保護切替・強調表示解決とKaizの切替成功を受領。Kaiz表示欠落は近隣の不完全グループが同期全体を中断する問題として修正。AEにも同じ波及性があるため共通処理で対応済み。最新ZIPでKaiz強調表示を再確認する。

- 保護切替ツールで新旧レール、分岐片側選択時の全体反転、指定色の優先表示、他プレイヤーからの切替を実機確認する。異常時は操作手順と両側latest.logをlogs/へ提出する。
- 撤去修正ZIPを両側へ入れ、新規敷設/既設旧形式の通常・自動分割・分岐でハイライト、GUI選択数1行、複数/分岐片側撤去と残存形状を再確認する。異常時は操作順・時刻、新しい両側latest.log/クラッシュレポートをlogs/へ提出。[手順](research/rail-delete-client-crash.md#再確認手順)。
- 撤去ツールを実機確認する。通常/自動分割の複数撤去、RP3/4点分岐の片側/全体撤去、残存側の形状/モデル/信号/サブレール/保護、交差相手の保持、再入場表示、失敗時復元をKaiz/AEで確認。異常時は操作順・時刻とlatest.log/クラッシュレポートをlogs/へ。
- 2026-12-06、生成/分割/編集で素手破壊防止が有効との実機報告を受領済み。未報告の他プレイヤー編集・隣接カント・全セクション・移動Undo/再起動保存は継続確認項目とする。
- ライブラリ改名版の開発ZIPで、NGTOBuilder2同居時のKaiz/AEのツール起動・カーソル描画・基本操作を実機確認する。クライアント/サーバー双方の旧SRBXを取り除き、同じ開発ZIPへ揃える。再発時は操作順・時刻とクライアントのlatest.log/クラッシュレポートを`logs/`へ格納して知らせる。

- 開発者が1.0.0のActions結果・Draft本文とZIP/任意Kaiz JARを確認し、手動Publishを報告する。報告を受けてリリース作業を完了とする。10月時点の実機確認事項は完了済み。
- AE/Kaiz本体のSideOnly型宣言に関する上流連絡は開発者に任せる。SRBXの回避は実機確認済みで、リリースの阻害事項ではない。

## 次に行うこと

1. 最新の近似緩和曲線/保護・撤去版を両側へ入れ、上記実機確認とNGTOBuilder2同居を確認する。開発者から手動Publishの報告を受けたら1.0.0の公開完了を記録する。Actions失敗や追加確認の依頼があった場合だけ調査を再開する。
2. 新しい不具合は操作順・時刻と新しいログで調査する。完了済みの実機確認を未完了として再掲しない。

## 双方向連絡

- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼された手動Publish用のリリース準備を行う。
- rtm-ts、参照専用ツールキット、本番サーバー、Mod/JAR・パッチソースを変更しない。コミットメッセージは日本語。
- 実機確認は開発者、ビルド・回帰・配布物確認はローカルCodexが担当。生ログはGitへ保存しない。報告に必要なスタックを確認した上で整理する。
- 撤去ツールとrail_delete系PNG3枚を同じコミットへ含める。既存button_template.xcf変更は自動承認レビューによりコミット対象から除外し、作業ツリーに保持。XCFは開発ZIPへ含めない。gui_base.xcfも保持。

## 直近の完了
- 2026-12-09 ローカルCodex: ホイールの描画と入力でGUI寸法を統一し、解像度/Unicode/GUI倍率による中心ずれを修正。4build/全21テスト群/20条件の座標回帰/ZIP照合成功、SS環境の実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: 中央キャンセル連続後の入力ロックをローカル即時解除で修正し、ActionsのForge取得タイムアウトへ再試行/検証付き保存/キャッシュを追加。4build/全21テスト群/復旧6試験/両パッチbuild・テスト/ZIP照合成功。実機・GitHub再実行結果は未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: ホイール高速開閉の復帰不能経路を修正し、入力解除待ちとHUD描画を分離。100回の開閉/旧コールバック/一時失敗/復帰とHUD継続を回帰確認。4build/全21テスト群/ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: Ctrl沿線移動で元経路へ近づける接線/勾配/両端アンカー調整と実RailMapプレビュー、独立再計算・両端Undo・失敗時復元を追加。4build/全21テスト群/174ファイルZIP照合成功、実機未確認。protocol 4。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: 端点移動時のアンカー長保持をKaiz/AEで確認。水平弦長比と仮弧長比を数値比較し、補正案・Undo/線形維持の制限を整理。文書のみ、コード/ZIP変更なし。[検討](research/rail-mover-anchor-scaling.md)・[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: 緩和生成成功後の正円復帰、Kaiz HUDの遅延描画、移動Ctrlレール上/分割Ctrl中点スナップを追加。4build/全20テスト群/172ファイルZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: 設計速度の超過表示を最大カント・カント不足0mmへ変更。4build/関連3テスト群/ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-08 ローカルCodex: Ctrl+Oで正円選択時に起点から緩和種類を自動選択。接続端付近の半径で入口/出口を判定し、既選択は維持。4build/関連3テスト群/ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 詳細GUIへ緩和長調整行を追加。GUIの現在入力で最短長を線路長欄へ反映し、直線維持/512m超過ガードを追加。4build/関連3テスト群/ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: Ctrl+Oを無通知の速度・最短長調整へ変更。手持ちなし/名前不一致はゲージ保持、直線は長さ保持。4build/関連5テスト群/ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 生成Bの1本ベジェ緩和入口/出口、O/Ctrl+O、最短長拒否・速度警告を実装。全4build/19テスト群/171ファイルZIP照合成功。protocol 3、実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 通常部品サイズを維持して設定GUI全幅/列間余白を縮小。キャンセル/適用のみさらに2/3幅で中央配置。4build/設定・GUI・include回帰/169ファイルZIP照合成功、実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 設定GUIを標準ボタン/クリック音と9分割背景へ更新し、名称グレー/部品幅2/3へ変更。4build/18テスト群/169ファイルZIP・296 include照合成功。外観・音の実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 生成BのGキー設定GUIとHUDを追加。全4build/18テスト群/166ファイルZIP・296 include照合成功、実機未確認。曲線種類は仮選択で正円生成を維持。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: CustomForm/共通入力画面を調査。GuiScreenにGuiTextField/GuiButtonを配置する方式を推奨し、生成A/Bへの設定入力案・compat差・線形制約を整理。実装/実機なし。[調査](research/rail-parameter-menu.md)・[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: Actionsの型生成前にJava 8/25を導入し、Gradleツールチェーン探索を明示。通常/リリース両workflowの構文・整形・差分確認成功。CI実行結果はpush後に確認、SRBX本体/配布ZIP変更なし。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: 不完全な近隣グループがあっても保護表示の同期を継続するよう修正。AE/Kaiz双方の波及回帰、4build/関連4テスト群/ZIP照合成功。AE既存表示の解決報告を反映。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-07 ローカルCodex: Kaizの型絞込後API未変換とAEのDataMapカンマによるJSON欠落を修正。生成JSのSRG呼出実行/区切り通信回帰、4build/全17テスト群/ZIP照合成功。実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: AE/Kaiz保護切替を全物理セクション一括処理へ修正し、形状編集の自動再保護経路から分離。変更後検証/失敗時復元を追加。4build/17テスト群成功、実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: 保護解除後の赤表示残留に対し、サーバー保護状態を切替直後/1秒ごとに同期して全ハイライト判定を統一。4build/関連4テスト群/159ファイルZIP照合成功、実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: 保護切替ツールの欠落していた車両モデルJSONを追加し、locking画像・クライアント/サーバーの登録を接続。4build/関連3テスト群/159ファイルZIP照合成功。実機起動・表示待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: レール保護切替ツールを追加。分岐をコア単位で反転し、新旧形式/保護状態別ハイライト、lockingテクスチャに対応。4build/全17テスト群/ZIP照合成功、実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: レール削除ツールへCキーの選択クリアと赤系ハイライトを追加。4build/全16テスト群/ZIP照合成功、実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: 新旧レールの撤去拒否を撤回し、残存側/復元の版保持、既存ハイライト流用、GUI選択数だけの表示を実装。4build/全16テスト群/ZIP照合成功、実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: 撤去compatの参照クラッシュと距離判定を修正し、素手保護の実機成功を反映。4build/全16テスト群/開発ZIP照合成功、撤去の実機再確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: 保護機能（d255d93）と撤去ツール/テクスチャを別コミットで実装。4build・16テスト群・Java8/Nashorn・開発ZIP照合成功、実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-06 ローカルCodex: RTM両版・Kaiz・AEの実JARで手動破壊防止を確認し、SRBXの公開APIによる保護設定案を整理。静的照合成功、実装/実機試験なし。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-02 ローカルCodex: ライブラリを`lib_srbxtoolkit_1_0`へ改名。4ターゲットbuild、dispatch/input/GUI回帰、改名前後の処理同一性とZIP照合成功。開発ZIP更新、同居実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

- 2026-10-24 ローカルCodex: 全問題の実機確認完了と0.4.0公開済みを反映し、1.0.0の版表記・利用者向け本文・成果物を準備。全4build/関連回帰/ZIP照合成功。タグpush・Actions起動確認で停止し、手動Publish報告待ち。[10月履歴](history/CODEX_HISTORY_2026-10.md)。

## 関連資料

- [利用者向け説明書](README.md#利用者向け)・[リリース手順](development/releasing.md)
- [共通レール生成](development/rail-generation-and-free-positioning.md)・[SRBXPatch開発](development/srbxpatch.md)
- [自由端点/台車遷移](research/rail-transition-research.md)・[道床/CrossTie](research/roadbed-ownership-investigation.md)
- [10月履歴](history/CODEX_HISTORY_2026-10.md)・[9月履歴](history/CODEX_HISTORY_2026-09.md)
