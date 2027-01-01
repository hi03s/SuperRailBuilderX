# RTMR・RTMUへのSRBX／NGTOBuilder2移植調査

調査日: 2027-01-01 / 担当: ローカルCodex

## 結論と対象版

**RTMRは既存AE経路での動作確認から始める価値がある。RTMUは専用のGUI・ホスト・レールcompatが必要で、とくに現行のレール保護をそのまま移植できない。** どちらもTypeScriptの計算処理を全面的に書き直す必要はないが、「旧モデルパック対応」と「SRBX／NGTOBuilder2の全機能対応」は区別する。

今回は公開ソースとローカルSRBXを比較した調査であり、Minecraft上での動作確認、ターゲット追加、Mod・rtm-ts・他リポジトリの変更は行っていない。以下の「確認済み」はソースの実装確認を意味する。

| 対象                                                                              | 固定した版／コミット                                      | ローダーとJavaの確認範囲                                                 |
| --------------------------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------------------------------------ |
| SRBX                                                                              | 調査開始前 `0a66b9d` / 1.1.2、protocol 6                  | 既存4ターゲット、rtm-ts 0.12.0                                           |
| [RTMR](https://github.com/C-TREC/RealTrainMod-Reborn/releases/tag/v0.3.11-beta)   | v0.3.11-beta / `889c89cfd62d81ebf55edfd42a0fc73ab14619a3` | MC 1.20.1、Fabric／Forge。公式案内ではNeoForge 1.20.1も対象。Java 17以降 |
| [RTMU](https://github.com/325-Sunnygo/RealTrainModUnofficial/releases/tag/v1.1.1) | v1.1.1 / `8f033ceece2d22787d6b460dfebef280da7528cc`       | MC 1.21.1、NeoForge／Fabric。ビルドのJava toolchainは21                  |
| [NGTOBuilder2](https://github.com/hi03s/NGTOBuilder2/releases/tag/v2.4.1)         | v2.4.1 / `5933843e3823702d0609c9132f3156b7f9a2242b`       | 配布元hi03sの4ターゲット構成、rtm-ts 0.11.0                              |

RTMRのJava要件は[導入資料](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/docs/ja_jp/install.md)、RTMUのtoolchainは[NeoForge用build.gradle](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/gradle/neoforge/build.gradle)で確認した。Java 25推奨という第三者情報を、両Modの必須条件とは扱わない。RTMUの検索結果に残る旧版1.0.xのエンジン・対応ローダー情報は今回の基準にしていない。

NGTOBuilder2はKai-Z-JPの公開フォークではなく、READMEが配布元として案内するhi03sのv2.4.1を基準にした。フォークの旧単一ターゲット構成やpackage.jsonの版番号を、現行配布版の仕様と混同しない。

## 共通して必要になる境界整理

### 実行環境の判定

SRBXとNGTOBuilder2は、`RTMCore.VERSION`に`KaizPatch`が含まれるか、旧LoaderがAEを検出するかでcompatを選ぶ。

- RTMRの通常の`RTMCore.VERSION`は旧RTM互換の`2.4.24`。`RTMR_VERSION`が別にある。旧Loader互換は`appleextended`と`applelib`のどちらもtrueを返すため、現行設定では両パックとも**AE経路が選ばれる見込み**。
- RTMRにはパックごとのKaizPatchX persona設定があり、VERSIONにKaizPatch表記を加えられる。これをSRBX／NGTOBuilder2へ適用すると、先に評価されるKaiz経路へ変わる可能性がある。設定を無条件に勧めない。
- RTMUのVERSIONは`1.7.10.41 KaizPatchX/remaster-1.21.1`。現行設定は**Kaiz経路を選ぶ**が、実際はMC 1.21.1であり、1.7.10用の全APIが成立するわけではない。

正式ターゲットを追加する場合は、`rtmr`／`rtmu`の識別を旧分岐より先に行う。クライアント専用クラスを専用サーバーでロードせず、固有の公開クラス・版フィールド・必要な機能の有無を組み合わせる。未知の環境を黙って旧compatへ落とす方式は避ける。

根拠: [RTMR RTMCore](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/jp/ngt/rtm/RTMCore.java)、[RTMR旧Loader](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/tw/com/c_trec/rtmr/compat/script/shim/LegacyForgeLoader.java)、[PackPersona](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/tw/com/c_trec/rtmr/compat/script/PackPersona.java)、[RTMU RTMCore](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/rtm/RTMCore.java)。

### スクリプト・型・ビルド

両Modとも外部Nashornを内蔵し、旧名の`Packages`／Java相互運用とincludeの互換処理を持つ。SRBXのES5出力を捨てたり、別言語へ移したりすることは最初の条件ではない。RTMRにはfixRTM由来のNashorn／Sai選択があるため、まずNashornで成立させ、Saiは別の検証対象にする。

ただし、次は別途確認・改修が必要になる。

1. `Java.extend`、`instanceof`、Java配列、オーバーロード、`Function("return this")()`による共有状態が、各エンジン・includeスコープで同じ意味になるか。
2. 旧名を受け付けるリンカーと、`Class.forName`・MethodHandles・メソッド名文字列での反射の差。クラス名が解決できても旧Java型やシグネチャまで一致するとは限らない。
3. クライアント専用型をサーバー側の共通初期化で解決しないこと。既存の公開メタデータだけを取得する対策も維持する。
4. include展開量・起動時間・再読込。現行の大型スクリプトがロードできるかを、ツール操作とは別に測る。

ローカルのrtm-ts 0.12.0は、型生成にGTNHGradle／RetroFuturaGradleとMCP→SRGの生成を使っている。**rtmx.jsonのMinecraft番号だけを1.20.1／1.21.1へ変えて型生成できる構成ではない。** multi-targetのTSビルド機構と、Minecraft JARの取得・型抽出・名前変換は分けて考える。

- 最初の既存ZIPによるPoCでは、rtm-tsの変更は不要。
- 新ターゲットを作る段階では、Mojang名／Fabricの実行時名と、Mod側の旧名リンカーのどちらを使用するか決める。旧SRG変換を現行APIへ無条件に適用しない。
- 検証済みの互換APIを宣言する方式、またはmodern環境用の独立した型抽出工程が候補。rtm-ts自体のmodern対応は別作業として合意する。既存ターゲット用の生成済み型や設定を上書きしない。

根拠: [RTMR ScriptUtil](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/jp/ngt/ngtlib/io/ScriptUtil.java)、[RTMR実行モード](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/kotlin/tw/com/c_trec/rtmr/fixrtm/scripting/FIXScriptUtilLoad.kt)、[RTMU PackScriptEngine](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/com/portofino/realtrainmodunofficial/script/PackScriptEngine.java)、[LegacyScope](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/com/portofino/realtrainmodunofficial/script/LegacyScope.java)。

### 入力・GUI・描画

| 項目          | RTMR                                                          | RTMU                                                          | パック側の対応                                                            |
| ------------- | ------------------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| キー・マウス  | LWJGL2互換をGLFWへ接続                                        | 同様の旧キー番号・ポーリング互換あり                          | 押下判定を活用し、フォーカス・左右CTRL・再開時の解除を検証                |
| ホイールGUI   | 旧GuiScreenのコンストラクター・描画・入力コールバック互換あり | 旧GuiScreenは現行Screenへの名前対応。旧画面と同じ実装ではない | RTMRは既存画面でPoC。RTMUは画面生成・終了・render／入力イベントをcompat化 |
| 詳細GUIの部品 | GuiButton／GuiTextField互換あり                               | GuiTextFieldはEditBoxへの対応。旧引数・メソッドは同一ではない | RTMU用の部品生成、数値入力、フォーカス、クリック音の実装が必要            |
| GL描画        | 固定機能GLの互換層あり                                        | GL11／13／14 facade、行列・描画記録／再生あり                 | 全描画を書き直す前にHUD・ハイライト・プレビューを個別に確認               |

RTMUは「旧GUI名が一切ない」のではなく、**名前が現行クラスへ対応していても、旧GUIの作り方が成立しない**ことが問題。現行SRBX／NGTOBuilder2の`Java.extend(GuiScreen, {...})`と引数なしの画面生成、旧名の`drawScreen/keyTyped`だけでは、現行Screenのコンストラクター・イベント体系に対応できない。旧`GuiButton`相当の互換実装も今回の表では確認できなかった。

SRBXでは`SRBXToolWheel`・`SRBXBuilderSettingsGui`内の画面生成をtarget compatへ出し、`SRBXParameterFormCompat`の部品境界を拡張するのが候補。NGTOBuilder2でも`NGTOToolWheel`に同じ境界が必要になる。SRBX参照専用ツールキットは変更せず、SRBX固有ディレクトリのラッパーで対応する。

画面サイズ、GUIスケール、HiDPI、フルスクリーン、Tab中央解除の連打、手持ちアイテムとの前後関係を確認する。RTMUのMouse互換にはカーソル中央移動が見当たらず、ホイールの開始点処理も確認が必要。`getDWheel()`は0固定だが、今回確認した現行SRBXの操作経路はこれを使用しておらず、この一点を直ちに全ツールの障害とは扱わない。

固定機能GLを直接modern OpenGLへ置き換えることは必須と断定しない。両Modの互換層が処理する行列・テクスチャ・状態復元と、SRBX独自のGL状態保存が整合するかを先に調べる。必要な箇所をGuiGraphics／RenderSystem等へ適応し、描画スレッド内で実行する。

根拠: [RTMRのSRBX向けGUI互換登録](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/tw/com/c_trec/rtmr/compat/script/LegacyMappingsClient.java)、[RTMR GuiScreen](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/tw/com/c_trec/rtmr/compat/gui/GuiScreen.java)、[RTMU旧型対応表](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/com/portofino/realtrainmodunofficial/script/legacy/GeneratedClientTypes.java)、[RTMU GL11Facade](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/ngtlib/renderer/GL11Facade.java)、[RTMU Mouse](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/mccompat/input/Mouse.java)。

### 高さ・ブロック状態

modern環境では、旧来の`0 <= Y < 256`固定の判定を、対象ディメンションの最小／最大建築高度による判定へ置き換える必要がある。NGTOBuilder2のTileEntity配置・ワイヤー接続等に固定判定が残る。負Yと256以上の高さを検証し、下限・上限はOverworldの値に決め打ちしない。SRBXの同梱参照ツールキットにも同様のBlockBuilderがあるが、今回確認したSRBX固有ツールからの呼出しは見つからず、このファイルの存在だけを理由に改修しない。必要になった場合も参照専用ツールキットを編集せず、固有ラッパーまたはmodern用配置処理を使う。

旧block＋metadataだけで、modernのBlockState・レジストリ・NBTを完全に保存できるとは限らない。向き・ハーフ・積雪層・水没状態・BlockEntityデータを含む配置／Undoは、状態を失わないAPIをtarget compatに用意する。名前変換が成功することだけで配置結果を合格にしない。

## SRBX固有の改修・確認

| 機能                           | RTMR                                                       | RTMU                                                                                                 |
| ------------------------------ | ---------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| 自動車モデルを使うツールホスト | EntityCar→EntityVehicleを維持。サーバーonUpdate経路あり    | 実際のホストはCarEntity。旧EntityVehicleとは別系統。Java型境界とモデル変更処理を専用compat化する候補 |
| 要求／応答                     | DataMapの文字列・Boolean、保存／同期フラグあり             | 同様のDataMapと双方向payloadあり                                                                     |
| 曲線生成・カント等             | RailPosition、RailMap、RailMakerの実処理あり               | 同様の形状・配置APIの実処理あり                                                                      |
| 分割された論理レール           | AE系の論理端点・グループ・一括撤去／移動APIあり            | Section系の旧名はあるが、コア同一性がthis一致等の実装。Kaiz／AEと同等とは扱えない                    |
| 保護                           | ProtectionManager・保存・同期・サーバー破壊取消の経路あり  | 既存SRBXが使うProtectionManager／PacketProtectionがなく、lock／unlockは状態を書き換えない            |
| NBT／Undo                      | 旧保存APIを維持。sectionや現行BlockStateとの整合性は要検証 | registryAccessを用いた保存／読込互換あり。world未設定等で処理省略もあり、復元結果を検証する          |
| カント道床同期                 | AE実装を再利用できる候補だが、高さ補正差を要確認           | sendBlockUpdated・道床再構築APIあり。レール線形・当たり判定・モデルの同期をまとめて確認              |
| 自由端点走行                   | AE系のFreeEndpointRailResolverを内蔵                       | 別途、接続点・重複レールでの走行確認が必要                                                           |

### RTMR

公開ソースにSRBXを明記した旧GUI互換と、レール論理グループAPIがある。`ProtectionManager`に加え、Fabric／Forgeの破壊イベントから保護判定へ到達することも確認した。現行の「変更したレールだけ保護」「保護してもSRBXでは誰でも編集可」という方針を維持できる下地がある。

ただし、無改修の全機能対応を保証する証拠ではない。とくに次を確認する。

- AE用の高さ・道床補正を二重に適用しない。RTMRには独自の道床高さ補正がある。
- 生成・分割・移動・カント・分岐片側撤去・Undoが、論理グループ全体を一貫して扱うか。
- DataMapの同値再送抑制が、連続した同じ操作要求に影響しないか。
- 通常設定でAE経路に入ることをクライアント／専用サーバー両方で確認する。

旧SRBXPatch JARは持ち込まない。本体の自由点解決を先に確認し、補正が必要な場合も別件として原因・再現条件を整理する。

根拠: [RTMRコア編集API](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/jp/ngt/rtm/rail/TileEntityLargeRailCore.java)、[ProtectionManager](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/jp/ngt/ngtlib/protection/ProtectionManager.java)、[保護イベント登録](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/jp/ngt/ngtlib/event/NGTEventHandler.java)、[Fabric側イベント](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/fabric/src/main/java/tw/com/c_trec/rtmr/platform/fabric/FabricPlatformEvents.java)、[Forge側イベント](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/forge/src/main/java/tw/com/c_trec/rtmr/platform/forge/ForgePlatformEvents.java)。

### RTMU

最も明確な不足は保護。`TileEntityLargeRailBase.lock/unlock`がtrueを返すことと、実際に素手破壊を止めることは同義ではない。**保存フラグや赤いハイライトだけを追加して、保護に対応したと判定しない。** サーバーで破壊を取り消す経路と、保護状態の保存／同期を確保する必要がある。利用可能なイベントAPIからスクリプトで成立するか、上流のAPI追加が必要かは未確認。

レール編集は、RTMU用のコア／Section識別、グループ取得、配置・撤去、同期、Undoのcompatを作る。通常レールが生成できても、分割・分岐・移動・保護まで共通化できたとは扱わない。`CarEntity`のモデル・DataMap APIと、旧EntityVehicleを要求するJavaメソッドの差も解消する。

またRTMUの`RailMap.breakRail()`には、線形を囲む矩形＋余白内のチャンクのBlockEntityを調べる残留道床回収処理がある。全ワールド走査ではないが、長い斜め線形では広くなる。SRBX側で全レール走査を復活させず、ロード済み範囲・100m直線と長い斜め線形の撤去時間・チャンク読み込みを測る。

根拠: [CarEntity](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/com/portofino/realtrainmodunofficial/entity/CarEntity.java)、[lock／unlock](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/rtm/rail/TileEntityLargeRailBase.java)、[コアAPI](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/rtm/rail/TileEntityLargeRailCore.java)、[RailMapと撤去](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/rtm/rail/util/RailMap.java)、[NBT互換](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/mccompat/tileentity/TileEntityCompat.java)。

## NGTOBuilder2の追加確認範囲

v2.4.1はSRBXと同じ4ターゲット構成で、独自の`lib_ngtobuilder2`とホイールGUIを持つ。環境判定・モデルホスト・DataMap・GL描画・専用サーバー型解決に関する確認は、両パックに必要。NGTOBuilder2ではさらに、地面／山脈／草木／積雪、NGTOミニチュア配置、ワイヤー／碍子、ブロック回転・Undoを分けて評価する。

| 機能                           | RTMR                                             | RTMU                                                                            | 必要な作業                                                                          |
| ------------------------------ | ------------------------------------------------ | ------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| 通常ブロック配置・回転・Undo   | 旧metadataの互換処理があるが全状態の往復は要検証 | BlockUtil.setBlockがmetadataを使わずdefaultBlockStateを配置。getMetadataは0固定 | RTMUではBlockStateを保持・比較・配置・復元するcompatが必要                          |
| ミニチュア／NGTO配置           | BlockSet／NGTObject／ItemMiniatureの実体あり     | 同様の基盤あり                                                                  | 現代の状態・NBT・変換後のブロックID・回転を確認。NGTO形式対応だけで配置対応としない |
| 碍子・ワイヤー                 | 旧コネクターAPIを維持する候補                    | 現行InstalledObjectBlockEntity側にも接続処理あり                                | target側で接続先・オフセット・NBT・同期を扱い、Undoの接続解除も確認                 |
| 草木・積雪・高さ               | 旧範囲固定のパック側処理が残る                   | 同左。加えてmetadata配置の問題が層・上下ブロック・向きへ影響                    | 高度判定と、現行植物・雪のproperty処理を改修                                        |
| 積雪ブラシのバイオーム塗替え   | 旧配列の変更をmodernセルへ反映する互換実装あり   | 旧配列はキャッシュ。markDirty相当は保存フラグのみで実biomeへ反映しない          | RTMUで現行biomeセルの更新・同期・Undoを実装。RTMRもセル単位と旧列単位の差を検証     |
| NGTOプレビュー・描画キャッシュ | 旧描画互換でPoC                                  | GLHelperの記録／再生とNGTObjectRendererは実装あり                               | RTMUでモデル取得と描画範囲の差を補う。キャッシュの全撤廃は必須としない              |

### RTMUで確定したNGTOBuilder2側の不一致

- **配置・Undoの状態消失:** `BlockBuilder`はBlockSetのblock／metadataを取り出し、既設ブロックとの同値判定・配置に使用する。一方RTMUのBlockUtilは上表の実装なので、向きや積雪層等が消えたり、同じblockの状態変更を無視したりする構造になる。RTMUのBlockSetにはstate／toBlockState等の下地があり、それを使うmodern配置・Undo経路が候補。
- **モデル取得:** 1.12描画compatの`modelSet.modelObj`を前提にできない。RTMUの実際のModelObject／renderer取得方法へ差し替える。PartsRenderer側の公開アクセサーを優先し、反射依存を減らす。
- **レール部品プレビュー:** 現在は`shouldRenderObject`をint・int引数で完全一致の反射検索するが、RTMUはdouble・double。専用compatで正しい署名を扱わないと部品が描画されない。
- **NGTOプレビューの範囲:** RTMUのNGTRendererは通常ブロックを描くが、旧呼出しのworld／passを使用せず、負Yを0へ丸める。TileEntity／Entity描画の旧APIには空実装がある。透過・負Y・BlockEntityの外観を完全再現できるとは宣言しない。
- **バイオーム:** 旧256要素配列への代入とチャンク再送だけでは現代biomeが変わらない。状態保存・セル更新・送信をまとめた専用処理が必要。

これらはSRBXのレール保護不足とは別の問題であり、NGTOBuilder2の修正だけでRTMU側のすべての不足が埋まるとは限らない。未提供の描画機能・サーバー機能はAPI不足として整理し、上流への連絡は開発者へ任せる。

### RTMRで先に確認できること

NGTOBuilder2 AE compatが使用する旧`jp.apple.rail`のSectionCore等にも、RTMRのLegacyMappingsに別名登録がある。旧パッケージ名の違いだけで非対応と判断する必要はない。ブロック配置・ミニチュア・ワイヤー・プレビューを既存ZIPで順番に確認し、問題が出た箇所を専用compatへ分離する。

積雪ブラシの旧バイオーム配列はRTMR側で現代の4×4×4セルへ反映される。旧1m列単位の保存／Undoで、隣接セルや想定外の高さまで変更しないかを確認する。NGTOBuilder2 v2.4.1の配置はtickで分割して進める構成で、新規Threadから一括変更する処理へ置き換える必要はない。地面／山脈の上限撤廃により大規模操作もあり得るため、時間配分・中止・レール上の空間確保・Undoメモリは専用サーバーでも測る。

ソース入口: [rtmx.json](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/rtmx.json)、[NGTOToolWheel](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/src/common/assets/minecraft/scripts/ngtobuilder2/NGTOToolWheel.ts)、[NGTOプレビュー](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/src/common/assets/minecraft/scripts/lib_ngtobuilder2/lib_NGTOBuilderUtilClient.ts)、[1.12描画compat](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/src/mc1122/assets/minecraft/scripts/lib_ngtobuilder2/lib_RTMApiCompatClient.compat.ts)。

追加根拠: [NGTOBuilder2 BlockBuilder](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/src/common/assets/minecraft/scripts/lib_ngtobuilder2/lib_BlockBuilder.ts)、[NGTOBuilder2 1.12配置compat](https://github.com/hi03s/NGTOBuilder2/blob/v2.4.1/src/mc1122/assets/minecraft/scripts/lib_ngtobuilder2/lib_RTMApiCompat.compat.ts)、[RTMU BlockUtil](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/ngtlib/block/BlockUtil.java)、[RTMU ChunkCompat](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/mccompat/ChunkCompat.java)、[RTMU NGTRenderer](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/ngtlib/renderer/NGTRenderer.java)、[RTMU RailPartsRenderer](https://github.com/325-Sunnygo/RealTrainModUnofficial/blob/v1.1.1/neoforge/src/main/java/jp/ngt/rtm/render/RailPartsRenderer.java)、[RTMR旧名登録](https://github.com/C-TREC/RealTrainMod-Reborn/blob/v0.3.11-beta/common/src/main/java/tw/com/c_trec/rtmr/compat/script/LegacyMappings.java)。

## 推奨する進め方と合格条件

1. **RTMRで現行パックのPoC。** 新規テストワールドで、版・選択されたcompat・Nashorn実行・ツールモデルの読込・操作要求の往復を確認する。SRBXとNGTOBuilder2を別々に確認し、その後同居させる。配布ZIPのまま動く箇所を先に確定する。
2. **画面とホストの境界を整える。** RTMRで不足した箇所を補い、必要なら専用ターゲットを追加。RTMUではScreen生成／イベント・ボタン／入力欄・カーソル制御・CarEntityホストを優先する。計測やHUD表示だけで書込機能の可否を判断しない。
3. **ワールド変更を段階的に検証。** SRBXは短い通常直線→曲線／カント→分割／分岐／移動／Undo。NGTOBuilder2は少量の通常ブロック→ミニチュア→碍子／ワイヤー→地形の順。保護と撤去はサーバー上の結果まで検証する。
4. **各ローダーの専用サーバーを確認。** 同一版の両側導入で、非OPを含む2プレイヤー、別人編集・撤去、同時要求、距離超過、アンロード、退出／再接続を確認する。既存の対象・距離・版・占有の再検証を維持する。
5. **既存4ターゲットへ回帰。** 該当する自動テスト・ビルド・ZIP照合に加え、Kaiz／AEで現行操作を確認する。modern版の成功で従来版の互換性を代替しない。

RTMUの保護API不足、各ローダーの実行時名前解決、論理レール／Undoの実機結果を解消するまでは「全機能対応」としない。NGTOBuilder2とSRBXは別々に対応判定し、共通部分の移植方針を揃える。ライブラリ名は引き続き分離し、共用フォルダへ戻さない。

導入先も異なる。RTMRの現行案内は`resourcepacks/rtm`で有効化、RTMUはモデルパックZIPを`mods`へ置く方式。対応が決まった段階で、それぞれのREADME／同梱readmeに対象Mod版・ローダー・導入先・未対応機能を記載する。今回は既存の対応宣言や成果物を変更していない。
