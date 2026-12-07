# レール生成の共通パラメータメニュー調査

調査日: 2026-12-07、担当: ローカルCodex。対象: KaizPatchX v1.10.4 / 現行SRBXのAEターゲット。

2026-12-07追記: 共通GuiScreenを土台に生成BのGキー設定画面と近似緩和曲線を実装した。[現行の操作仕様](../user-guide/builder2.md)・[緩和長と近似計算](transition-curve-design.md)を参照。以下の「未実装」は初回調査時点の記述。設定GUIの基本動作はKaiz/AEで確認済み、近似緩和曲線の実機確認とAへの展開は別途必要。

## 結論

Kaiz/AE共通の数値入力メニューは、追加Modなしで実装できる見込みが高い。既存のSRBXToolWheelと同じNashornのJava.extend(GuiScreen)を土台とし、GuiTextField/ボタン等をtarget別compatで生成する方式を推奨する。項目定義・検証・編集途中の値・反映処理はSRBX共通コードへ置く。

KaizネイティブのcustomForm JSONをSRBX車両へ追加するだけでは使えない。DataFormProviderと既存のRTMパケットに依存するためである。Kaizだけネイティブ画面、AEだけ自作画面とするより、同じ共通フォームを両環境で使う方が、入力規則・プレビュー・確定操作を統一しやすい。

本調査は一次ソース・生成API・既存SRBX実装の静的確認。新しい画面の実装、GuiTextFieldの実機入力、緩和曲線計算は未実施。現在のツールホイールの実績は画面を開く仕組みの根拠であり、数値入力画面全体の動作保証ではない。

## Kaiz DataFormで確認した仕組み

- DataFormConfigはtitle/columns/fieldsを持ち、各fieldはkey/label/row/column/columnSpan/rowSpan、または説明文textで配置を定義する。
- 型・初期値・候補・範囲はResourceConfig.DMInitValueから取得する。数値等のスカラー、BOOLEAN、候補選択、VEC、LISTがあり、suggestions/minmax/pattern等の定義を利用する。
- GuiDataFormはDataFormProviderからフォームとResourceState/DataMapの現在値を取得する。画面サイズに応じたレイアウト、スクロール、入力検証、適用/閉じる処理を持つ。ゲームを一時停止しない。
- 適用時はPacketDataFormを送信する。受信側は実際のEntity/TileEntityを座標またはEntity IDから再取得し、DataFormProviderであること、距離8m以内、権限、定義キー/型/値を検証してDataMapへ保存・同期する。
- SRBXのEntityVehicleとEntityVehicleBaseはIModelSelectorWithTypeであり、DataFormProviderを実装していない。VehicleConfig/VehicleBaseConfigにもcustomFormの定義は見つからない。RTMGuiHandlerもDataFormProviderの実体だけをGuiDataFormへ渡す。
- クライアントだけでProviderの代理オブジェクトを作っても、PacketDataFormはサーバーの実Entityを再取得するので、この制約を回避できない。ネイティブ方式をそのまま使うには本体側の対応等が必要となり、SRBXPatchの用途外拡張は行わない。
- AEの現行生成APIには同名のGuiDataForm/DataFormProviderは見当たらない。この調査ではAEにKaiz DataFormとの互換機構があるとは確認できていない。

### 一次ソース

Kaizの最新版へ追随せず、プロジェクト採用タグv1.10.4を参照した。

- [DataFormProvider](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/DataFormProvider.kt)、[GuiDataForm](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/gui/GuiDataForm.kt)
- [DataFormConfig](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/cfg/DataFormConfig.kt)、[DataFormValidator](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/cfg/DataFormValidator.kt)
- [PacketDataForm](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/network/PacketDataForm.kt)、[ResourceConfig.DMInitValue](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/cfg/ResourceConfig.java)
- [EntityVehicleBase](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/entity/vehicle/EntityVehicleBase.java)、[EntityVehicle](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/entity/vehicle/EntityVehicle.java)、[VehicleBaseConfig](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/cfg/VehicleBaseConfig.java)、[VehicleConfig](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/modelpack/cfg/VehicleConfig.java)
- [RTMGuiHandler](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/gui/RTMGuiHandler.java)、[ScalarFormComponent](https://github.com/Kai-Z-JP/KaizPatchX/blob/v1.10.4/src/main/java/jp/ngt/rtm/gui/dataform/ScalarFormComponent.kt)

ローカル照合: generated/{kaizpatch,appleextended}/typingsのnet_minecraft_client_gui、jp_ngt_ngtlib_gui、jp_ngt_rtm_modelpack/cfg、jp_ngt_rtm_entity_vehicle各宣言。生成物は参照のみとし変更しない。

## SRBXでの実装候補

| 方式                            | Kaiz                         | AE            | 判断                                                         |
| ------------------------------- | ---------------------------- | ------------- | ------------------------------------------------------------ |
| KaizのcustomForm JSONを直接利用 | 現ツール車両はProvider非対応 | 同等API未確認 | 現状のSRBXパックだけでは採用しない                           |
| GuiScreen + 共通項目定義        | ホイールに実績あり           | 同左          | 推奨。数値部品の追加検証が必要                               |
| 既存HUD上で独自テキスト入力     | 描画可能                     | 描画可能      | フォーカス、カーソル、クリップボード等を自作する負担が大きい |

実装候補名はSRBXParameterForm/クライアント専用SRBXParameterFormCompat等。共通に項目のid、種類、表示名、単位、初期値、上下限、候補、編集可否、依存項目検証を置く。これらは提案であり既存APIではない。

GuiTextFieldのコンストラクタは1.7.10では(FontRenderer,x,y,w,h)、1.12.2では(id,FontRenderer,x,y,w,h)。マウス入力の戻り値、座標フィールド等にも差があるので、共通処理が直接バージョン差へ依存しないようcompatへ包む。NGTLibのGuiScreenCustom/GuiTextFieldCustomも両側にあるが、同一シグネチャとは限らず、採用する場合も同様に包む。

### ホイールを土台に入力ボックスとボタンを作れるか

API上は可能。ホイールで再利用するのは円形レイアウトそのものではなく、Java.extendでGuiScreenを作成し、Minecraftへ表示してイベントを受け取る仕組みである。その上へ標準のGuiTextField/GuiButtonを配置する。DataFormのScalarFormComponentもGuiTextFieldやGuiButtonを利用しており、SRBX側で同種の部品を組み合わせることは可能と判断する。

| 画面イベント | 追加する処理                                                                 |
| ------------ | ---------------------------------------------------------------------------- |
| initGui      | 入力欄・ボタンを生成して現在のdraftを設定。リサイズでは値を維持              |
| drawScreen   | 背景、ラベル、単位、入力欄、ボタン、エラーを描画                             |
| mouseClicked | 入力欄へクリックを渡してフォーカス変更。ボタンの押下を判定                   |
| keyTyped     | フォーカス中の欄へtextboxKeyTypedを転送。Tab/Enter/Escは画面内の意味に分ける |
| updateScreen | updateCursorCounterでカーソル点滅等を更新                                    |
| onGuiClosed  | キーリピート設定と入力状態を片付け、ワールドへの押下持越しを防ぐ             |

「画面に箱を描く」だけでは編集可能にならない。既存のホイールには文字入力のフォーカス管理がないので、上記のイベント転送を追加する。ボタンも同様に、表示と押下時の処理をセットで用意する。標準部品を使うことで文字カーソル、選択範囲、Backspace、貼付等を再利用し、ドロップダウンや数値ステッパーは標準ボタン等を組み合わせて必要範囲を作る。IMEについては環境差があるため動作確認対象とする。

例えば「設計速度の数値欄」「軌間の候補ボタン」「半径・長さの数値欄」「反映して戻る/キャンセル」を同じ画面に配置できる構成を目指せる。Kaiz DataFormクラスの継承・移植を前提とせず、共通の小さなフォーム部品群をSRBX内に作る。追加ModやSRBXPatchの拡張は不要な方針で進められるが、未実装のため実機での部品操作は今後の検証事項である。

既存SRBXToolWheelはGuiScreenの開閉に加え、開発名/SRG名の両コールバック、非ポーズ、閉じた後の入力解除待ちを実装している。新画面でもinitGui/drawScreen/keyTyped/mouseClicked/updateScreen/onGuiClosed等の実行時名を確認する。GuiTextFieldではフォーカス、Tab移動、矢印、貼付、Backspace、キーリピート、画面リサイズ後の値保持を検証する。GL状態は既存の[GUI互換性対策](gui-rendering-compatibility.md)を踏襲する。

## 生成A/Bに入れる操作案

追加キーは設定画面を開く1つに集約する。候補はM（現在の生成A/Bに登録なし、実装時に他Modとの競合確認）。既存ショートカットは微調整用に維持する。

1. Mで「線形設定」を開く。ツールの現在値をコピーした編集用draftを表示する。
2. 設計速度、軌間、形状、半径、長さ等をテキスト入力/候補ボタンで変更する。変更できない項目は理由付きで読み取り専用にする。
3. 「反映して戻る」でdraftをまとめてクライアントの設定へ反映し、プレビューを再計算する。Esc/キャンセルでは元値を維持する。
4. ワールド画面でプレビューを確認し、従来のEnterで生成する。画面内のEnterは設定反映までで、線路は生成しない。

画面内ではTabは入力欄移動として使い、ツールホイールは開かない。Q等の文字入力をツール終了キーとして扱わない。閉じる際にEnter・M・マウス等の押下を解除するまでワールド側入力を待機し、二重生成/選択変更を防ぐ。サーバー適用待ち、別GUI表示中、版不一致時は設定画面を開かない。対象Entity消滅・モデル変更・ワールド終了時はdraftを破棄する。

初版では入力途中のプレビューへ逐次反映せず、設定反映後に再計算する方が既存操作へ統合しやすい。将来リアルタイムプレビューを追加する場合も、実設定とdraftを分け、キャンセルで確実に戻す。

## 項目と線形の制約

| 項目          | 入力/表示案                                                    | 現状と注意                                                                                  |
| ------------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 設計速度      | km/hの数値                                                     | カント整形の現行0〜999を参考にする。列車Entityの走行速度設定とは別物                        |
| 軌間/設計種別 | 1067、1372、1435在来、1435新幹線、1000モノレール等のプリセット | カント整形と同じ定義を共有。1435でも許容カントが異なるため数値だけの共有では不足            |
| 線形モード    | 直線/円曲線/疑似緩和曲線                                       | 疑似緩和曲線は未実装。初版GUIで未実装機能を有効にしない                                     |
| 曲線半径      | mの直接入力 + 左/右 + 直線指定                                 | 現行コードは10000を直線扱いする。10000m以上の有限半径を入力可能にするなら内部表現の改修が先 |
| 長さ          | mの数値                                                        | Bの現行操作は1〜512m、0.1m刻み。GUIも既存範囲に合わせる。渡り線の下限30mとは分ける          |
| 最短緩和長    | 計算結果の読み取り専用表示                                     | 設計条件を確定してから算出。下限を満たさない入力は理由表示で反映不可                        |
| 算出値        | 終点位置・終点方向・推定実長等                                 | 手入力値と算出値を明確に区別する                                                            |

ここで「レール幅」はカント整形に合わせて軌間mmの意味を想定する。道床幅、複線間隔、モデルメッシュの拡縮とは別。設計軌間を変更しても選択したレールモデルの見た目は自動変更されない。実装時には手持ち/接続元から選ばれるモデルとの整合を説明する。

生成A/Bは別々の描画スクリプトではなく、両モデルJSONがrender_builder1/server_builder1を共有し、モデル名でモードを切り替えている。共通フォームを1箇所から開き、A/Bに応じて項目を出し分ける構成が合う。

生成Bは始点・方向から半径/長さを与えて終点を計算するので、直接入力と相性がよい。生成Aは両端固定のため、半径・長さ・端点・接線をすべて独立に指定できるとは限らない。Aでは当面「求まる半径/長さは表示」「自由端を動かすモードだけ編集」等に分ける。フォームを作るだけで幾何条件の矛盾は解消しない。

「直接編集」は生成前の設定値編集と既設レールの編集を分ける。今回の案は前者。既設レールの長さ/半径変更には接続、全セクション、道床、カント、保護、Undoを含む別の生成し直し手順が必要で、GUI追加だけで実現した扱いにはしない。

## 緩和曲線の設定へ拡張するとき

速度・軌間・R・Lを入力するUIは作れるが、それだけで最短長の設計基準が自動的に決まるわけではない。許容カント、カント変化、乗り心地の条件等をどの規則で採用するかを先に定義する。現行のカント整形式をそのまま緩和長の式とみなさない。

直線から半径Rへ移る標準クロソイドの基準ではL=A²/|R|という関係があるが、Aの採用基準は別途必要。プリセット基準から求めた下限とユーザー入力Lの関係を示す。下限が既存の生成上限512mを超える場合は拒否理由を表示し、上限拡張や複数区間生成は別途設計する。

終点位置・方向をクロソイドから求めて1本の3次ベジェで結んでも、全区間の曲率変化がクロソイドになるとは限らない。端点接線・曲率・制御点の決め方、ベジェ実長と入力Lの差、カントの割当を計算層で検証する。GUIには少なくとも「疑似」の区別と入力長/実長の扱いを明記する。

## 状態・同期・検証

- フォームdraftと確定設定はクライアントで管理し、数値1文字の編集ごとにパケットを送らない。設定画面の反映だけではワールドを書き換えない。
- 生成時に速度・軌間プリセットID・線形モード・R・Lを既存の版照合付き要求へ載せる。サーバーは型/有限性/範囲/プリセット/対象・距離/幾何条件を再検証し、最短長等の重要な派生値は再計算する。
- 任意JSONをDataMap.setStringへ直接入れず既存のNGTOBuilderUtil.sendJsonData/getJsonData等の通信規約を利用する。DataMapのカンマ区切りによる欠落を再発させない。
- 新旧の要求解釈が変わる場合は版/プロトコルの更新方針も決める。新規の設定専用要求を作るならSRBX_TOOL_REQUESTS、ツール切替/版照合/回帰へ登録する。
- 設定保持は初版ではセッション中を基本にする。A/B・カント整形間の共通値や、ワールド/プレイヤーをまたぐ永続設定は保存先とキーを別途決める。仮の車両DataMapへ保存するだけで恒久的な個人設定になるとはみなさない。

推奨着手順は「共通フォームと速度/軌間」→「Bの既存R/L直接入力」→「Aの編集可能条件」→「疑似緩和曲線の計算と最短長基準」。検証は両環境で数値入力・IME/貼付・小数/不正値・GuiScale/リサイズ・文字入力中のキー隔離・閉じた直後の誤生成・他プレイヤー/専用サーバー・版不一致・生成/Undo/保護を確認する。SRBXPatchや参照専用ツールキットの変更は不要な構成を維持する。
