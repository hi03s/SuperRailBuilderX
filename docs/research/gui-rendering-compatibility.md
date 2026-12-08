# GUIの描画Mod互換性

> 2026-10-23 確認完了: 当時の描画Mod互換性は開発者から実機確認完了の報告を受領した。以下の2026-12-08追加変更は別途実機確認待ち。

## 解像度/GUI倍率によるホイールの判定中心ずれ（2026-12-09）

開発者から、検証環境1366×768では中央一致、SS鯖環境1920×1080ではマウス判定の回転中心が右下へ寄るとの報告。SS鯖環境のoptions.txtはGUI倍率3、Unicodeフォント強制ON。設定やModは変更していない。

SRBXは描画寸法をFontRenderer#getUnicodeFlagから独自計算していたが、GuiScreenへ渡るマウス座標と標準コントロールはMinecraft側の画面寸法を使用する。Minecraft側のUnicode判定やModによるGUI倍率がフォントのフラグと一致しない場合、描画と入力の座標系が分かれる。例えば1920×1080で描画倍率2・入力倍率3なら、見た目の中央(960,540)に対し判定中心が(1440,810)へずれる。これは原因候補の具体例で、SS環境の実測倍率や原因Modは未確定。

GUIを開いている間は、実際のGuiScreen.width/heightを共通描画の寸法にも使用する。ホイールの描画・ホバー・クリックと詳細GUIのコントロールが同じ座標系になる。GuiScreenがないHUDでは従来の計算を維持する。旧計算と異なる寸法では`[SuperRailBuilderX GUI] using screen coordinates`へdisplay/screen/computed/guiScale/fontUnicodeを記録する。同じ寸法のログは繰り返さない。

1366×768/1920×1080、GUI倍率0〜4、Minecraft側とフォント側のUnicodeフラグ不一致の20条件で、中央・全11方向の選択・ウィンドウリサイズ後の中央/ホバー/クリック一致を配布JSで確認した。旧計算へ戻すと中央テストが失敗する。実機ではSS環境で中央の変更なし、全方向の選択、中央キャンセル連続とウィンドウ変更を確認する。残る場合は発生時の解像度/GUI倍率と上記診断を含むlatest.logをlogs/へ提出する。

## 「変更なし」連続選択後の入力ロック（2026-12-08追補）

開発者がKaizで中央のままTabを離す操作を2回繰り返すと開けなくなると報告。RTM 1.7.10実JARの`DataMap#set`を確認すると、クライアントからSYNC_FLAG=1で書き込む場合はパケット送信だけを行い、手元のmapへ代入しない。ホイールを開いたときのローカルtrueが解除時の同期falseで直ちに消えず、次の描画で再び解除待ちへ入る経路がある。

解除時はローカルfalse（flag=0）を先に設定してから同期falseを送る。中央キャンセルはツール切替要求を送らず、既存の押下解除待ちとHUD継続を維持する。同期書き込みがローカルへ即時反映されない試験を追加し、中央のTab解放→再表示を100回確認した。この試験は修正を除くと失敗する。AEを含む共通コードへ適用。実機ではKaiz/AEで中央解放を連続し、再表示とHUDを確認する。異常が残る場合は操作順と新版のlatest.logをlogs/へ提出する。

## Tab高速開閉でホイールが復帰しなくなる問題（2026-12-08）

開発者から「Tab連打などでホイールが表示されなくなり、終了まで戻らない。同状態で左右クリック中はHUDも消える」と報告された。今回の再現ログは未提出のため、実際の例外の発火点は未確定。コード上では、一度のopen/draw例外でwheelDisabledを永続設定する経路と、閉じた画面のdraw/tick/key/closeが後から走り得ることを確認した。クリック中のHUD非表示は、解除待ちでツール描画全体をreturnしていた処理と整合する。

- ホイール画面の所有を追跡し、閉じた画面のコールバックを無効化する。外部画面への切替時は後始末だけを行い、別画面を閉じたりフォーカスを奪ったりしない。実画面が失われた場合もactive状態を解消する。
- 一時的なopen/draw失敗は250msの待機後に再試行できるようにし、ツール終了まで無効にしない。GLエラー後はcleanなglGetErrorを確認した境界だけでGUI描画を復帰する。閉じるAPIが失敗した場合も自分の画面だけを外して診断し、別画面は維持する。カーソル中央移動だけの失敗は画面を閉じず診断する。
- 解除待ちの入力停止と描画停止を分け、全ツールで編集だけを抑止する。最初の1フレームと押下継続中もキー/マウスの状態を更新して押下エッジを消費し、HUDを継続する。

配布JSの試験で100回の高速開閉、旧コールバック、画面の差替え/消失、open/draw/カーソル操作の一時失敗、GL復帰条件、マウス押下継続中のHUDと編集抑止を確認した。実機ではKaiz/AEでTab連打、Tabと左右クリックの併用、Esc/ツール切替後の再表示を確認する。再発時は発生環境・操作順と、今回版の`[SuperRailBuilderX wheel]`/`[SuperRailBuilderX GUI]`を含むlatest.logをlogs/へ提出する。失敗診断には`retry after release`、GL復帰には`rendering resumed`が出る。

## KaizPatchの手持ちアイテムがHUDに重なる問題（2026-12-08）

開発者からKaizだけ手持ちアイテムがHUDの前に出るとの報告。ワールド内の車両レンダラーからHUDを描く方式では、後から描かれる手持ちアイテムより前景へ固定できないため、Kaizだけ`RenderGameOverlayEvent.Post(ALL)`のLOWEST優先度へHUD描画を遅延する。AE/他ターゲットとGuiScreen内の詳細画面は従来経路を維持する。

Kaiz固有の`SRBXHudOverlay`をcompatから呼び、ForgeのListenerListへIEventListenerを1件だけ登録する。公開ListenerList APIとEventBusのbusID取得に使うリフレクションは実JARの署名を照合した。Launch.blackboardにJavaの共通キューを保持し、モデル/スクリプトごとにリスナーが増えないようにする。毎フレーム最後に要求されたHUDだけを描画し、描画後に消費する。250msを超えた要求と設定画面表示中の要求は破棄する。登録に失敗した場合は診断を出して従来経路へ戻す。SRBXPatch/Mod/JAR/参照ツールキットは変更しない。

配布JSのテストで遅延実行、二重登録防止、同一フレームの最新要求だけの実行、期限切れ/画面表示時の破棄を確認済み。実機では通常HUD・Tabホイール・G設定・ツール切替/再入場/リロードと手持ちアイテムの前後関係を確認する。異常時は操作手順と`[SuperRailBuilderX HUD]`/`[SuperRailBuilderX GUI]`を含むlatest.logをlogs/へ提出する。登録不可は`overlay unavailable`、描画例外は`overlay draw failed`で診断する。

## Angelica 2.2.34併用時のクラッシュ（2026-10-18）

`crash-2026-10-18_21.14.52-client.txt`では、生成AのGUI属性復元中に`GL13.glMultiTexCoord4f`が`IllegalStateException: Function is not supported`を送出した。Angelica 2.2.34が導入され、スタックにもAngelicaの描画経路がある。Distant Horizonsもログに現れるが、直接例外を起こしているのはSRBXの未対応GL関数呼び出し。

Angelica 2.2.34の公式実装を照合した。

- [GLSMRedirector](https://github.com/GTNewHorizons/Angelica/blob/2.2.34/glsm/src/main/java/com/gtnewhorizons/angelica/glsm/redirect/GLSMRedirector.java): `glMultiTexCoord2f`と`glTexCoord4f`は差し替え対象。`glMultiTexCoord4f`は対象外。
- [GLStateManager](https://github.com/GTNewHorizons/Angelica/blob/2.2.34/glsm/src/main/java/com/gtnewhorizons/angelica/glsm/GLStateManager.java): 基本テクスチャには4成分を保持するが、ライトマップの現在座標を取得するとS/TとR=0/Q=1を返す。`glMultiTexCoord2f`がそのライトマップ座標を復元する。

## SRBX側の対処

共通GUIの復元を次のように変更した。新しいバージョン固有APIやAngelica必須依存は追加していない。

1. 基本テクスチャ（unit 0）は`GL11.glTexCoord4f`で4成分を復元する。
2. R=0/Q=1の通常のライトマップは`GL13.glMultiTexCoord2f`で復元する。Angelicaでは対応済みの差し替え経路を通る。
3. 互換プロファイルで非標準のR/Qが使われている場合は既存の4成分復元を維持する。Angelica 2.2.34のライトマップ取得は常にR=0/Q=1なので、この経路には入らない。

画面の行列・テクスチャ・色・深度等を保存/復元する既存処理と、1.12.2のGlStateManagerキャッシュ同期は維持する。修正対象はSRBXパックであり、SRBXPatch JARは変更していない。

## 検証と残件

4成分multitexture関数が未対応例外を投げる状況をテストで再現し、対応済み関数だけで復元が完了することを確認した。従来の非標準4成分復元、GUIのON/OFF、描画中の例外・GLエラー、繰り返し復元、全ツールGUIとホイール、1.12.2キャッシュ同期も回帰確認した。全4ターゲットbuildとJava8 Nashorn実行は成功。

Angelica入りの実機で、各ツールGUIとTABホイールの開閉後にクラッシュがなく、レール・文字・明るさが正常であることを再確認する。問題が残る場合は操作順と`logs/latest.log`を保存する。生クラッシュレポートは再確認までローカル保持し、Gitには保存しない。
