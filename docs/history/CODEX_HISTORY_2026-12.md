# 2026年12月の作業履歴

## 2026-12-07 ローカルCodex: 生成BのGキー3列設定GUIとパラメータHUD

- 開始記録`f774d32`。生成BだけでGキーから開く非ポーズのGuiScreenを追加。上中央の名称と下部コントロールを3列×3段、最終段にキャンセル/空欄/適用を配置。GuiTextFieldの生成・クリック・char入力は全4targetのclient compatへ分離し、背景/文字は既存GUIのGL状態隔離を利用する。
- 数値は半径1〜9999/縦半径1000〜9000/速度1〜999の整数、長さ1.00〜512.00（小数第2位まで）、勾配/始点選択高さ±100を検証。直線は∞/無効入力欄とし、有限半径を別保持。速度100km/h・1067mm・正円を初期値とする。高さは既存1/16m刻みを失わずmで編集する。
- 方向L/R/直線、曲線種類正円/緩和入口/出口、指定5種のレール種類を切替。曲線種類/速度/レール種類は仮設定でサーバーの生成計算へは送らず、正円を維持。画面にその旨を表示し、HUDへ横4縦2の曲線種類アイコン行とカント整形と同じ速度/レール種類行を追加。生成A/渡り線にはメニューや追加行を表示しない。
- draftを適用時のみ反映し、キャンセル/Escでは破棄。Tab/Shift+Tab、リサイズ保持、ホスト/モデル消失時の中断、開閉失敗ガードを追加。画面内Enterは設定反映だけで、全キー/マウスを離すまでワールド操作を遮断する。適用では既存の地上合わせ・キーリピート等をリセットしてプレビューを更新。設定は使用セッションのみ、Ctrl+Cで初期化。
- 実配布JSの検証で、char引数のtextboxKeyTypedが自動SRG変換されないことを検出。compatでfunc_146201_a/開発名を明示解決。日本語・∞はAEの入れ子include置換に耐える文字コード生成にした。純粋モジュールのCommonJS exports参照、Matcher置換のドル記号問題も生成JS回帰で検出・修正し、rtm-ts/参照ツールキットは未変更。
- 検証: 全4build成功（最終新規警告なし）、全18テスト群成功。新規builder-settingsで範囲/不正値、実画面コールバックの3列操作、半径保持、編集/リサイズ/適用/キャンセル、文字入力中QとTab、入力持越し防止、モデル変更、AE include展開、全targetの実行時APIだけを持つテキスト欄を検証。生成BのGハンドラ/HUD/既存幾何回帰も更新。新規テストは通常Actionsに登録。変更コードPrettier/差分チェック成功。
- 開発ZIP: 166ファイル/412105 bytes、296 include先存在・全件dist一致・最新readme同梱確認。SHA-256 `9f512d6eda06b3848db28599d9bc498ca3f76935bf1dc2f75fee39651ebe7f30`。XCF/JAR/class/TS/作業中builder3非同梱、既存button_rail_delete変更はHEAD版を配布へ使用。ユーザー画像変更は保持しコミット対象外。
- Minecraft実機の見た目/文字入力は未確認。両側の旧ZIPを置換し、Kaiz/AEで3列配置・日本語/∞、全入力欄・方向/種類切替、範囲外、キャンセル/適用、HUD、プレビュー/生成/Undo、GuiScale/リサイズ、閉じた後の誤生成がないことを確認する。異常時は操作時刻・画面状態と両側latest.log（settings接頭辞）をlogs/へ提出。

## 2026-12-07 ローカルCodex: 共通数値入力メニューとKaiz DataFormを調査

- 開始記録`9c0ee12`。前作業のActions修正`22c5d0c`は開発者からビルド完了報告を受領済み。今回は調査のみ。
- KaizPatchX v1.10.4タグのGuiDataForm/Config/Validator/Packet/Providerと車両型の一次ソース、Kaiz/AE生成API、SRBXToolWheel/render_builder1/render_cant_formatterを確認。SRBX車両はDataFormProviderではなく、ネイティブcustomForm追加だけでは対応しない。AEに同名互換機構は確認できていない。
- ホイールのJava.extend(GuiScreen)を土台に、GuiTextField/GuiButtonをtarget別compatで生成する共通フォーム方式を推奨。ユーザーの追加質問に合わせ、箱の描画だけでなくフォーカス、キー転送、クリック、カーソル更新、閉じた後の入力遮断まで必要な処理を整理した。
- 速度/軌間/R/Lの設定画面案、A/B共有スクリプト、直線半径10000の既存表現、Bの1〜512m、Aの端点固定条件、設計軌間と見た目幅の区別、疑似緩和曲線の最短長基準とベジェ実長の課題を調査資料へ記載。docs/READMEにリンクを追加。
- 検証: 一次ソース/型宣言/既存コードの照合、新規資料Prettier、git diff --check。フォーム実装・GUI実機・線形計算試験は未実施。本体変更なしのためbuild/開発ZIP更新なし。既存ユーザー画像変更を保持。

## 2026-12-07 ローカルCodex: Actionsの型生成用Java 8不足を修正

- 開始記録`2a9911d`。ユーザー依頼で[失敗実行47665719912](https://github.com/hi03s/SuperRailBuilderX/actions/runs/47665719912)のジョブログを確認。Install and generate model pack typesでcompileMcLauncherJavaがJava 8ツールチェーンを発見できず停止していた。Java 25でGradleを起動する構成に対し、Java 8導入が型生成より後だった。レール回帰テストへ到達する前の失敗。
- free-endpoint-mod.yml/release.ymlとも型生成前にJava 8→25の順でsetup-javaを実行し、Gradle起動用JAVA_HOMEを25に維持。Gradleユーザープロパティorg.gradle.java.installations.fromEnvにJAVA_HOME_8_X64/JAVA_HOME_25_X64を登録し、両JDKの実行ファイル存在も事前検査する。通常CI後半のJava 8/Nashornテスト環境は維持。
- 検証: 両YAMLをPrettierで解析・整形確認成功、git diff --check成功。ローカルの生成再実行は既知の外部依存取得制約に従い省略。実際のLinuxツールチェーン解決はpush後のActionsで確認する。SRBX本体/ツールキット/Modは未変更のため開発ZIP再生成なし。

## 2026-12-07 ローカルCodex: 不完全な近隣グループによる保護表示同期の全体停止を修正

- 開始記録`25843cc`。latest-KaizPatch2.logにdisplay sync deferred: rail_group_changed_or_unloadedが繰り返され、切替result=okは成立していた。表示用の近隣112m検索で1グループの取得失敗が同期全体を中断していた。AEの強調表示は解決報告を受領したが、同じ共通処理を使うため同条件で波及し得ることを確認し同時対応。
- 表示用グループ取得だけをレールごとにガードし、不完全グループは代表コアの既知の保護状態を表示して他レールの同期を続行。display group incomplete診断には代表コア座標と理由を記録する。ワールド変更時の全セクション検証・未ロード拒否は維持。
- AE/Kaiz実compatのグループ取得処理と生成済みsyncProtectionを組み合わせ、不完全な隣接グループ→正常なロック済みグループの順でも同期が成立する回帰を追加。代表コア保護の表示維持、診断出力、カンマ区切り通信経由のJSON復元も確認。4ターゲットbuild、rail-locking/rail-protection/version-guard/runtime-dispatch成功。実機未実施。
- ZIPを159ファイル/401700 bytesへ更新し全件dist一致、最新readme/スクリプト同梱、XCF/JAR/class/TS/作業中builder3非同梱を確認。SHA-256 `b6dd74e4e381045ad7ac2e5e61e133d79c58d5bcc3e6d8fdf681f758ec038818`。ユーザーの既存画像変更と原ログは保持しGitへ追加しない。
- 両側ZIP更新後、Kaizの近隣ロック赤表示・ホバー濃い黄緑・解除後消灯を再確認する。AEも部分未ロードの長いレールが近隣にある条件で表示維持を確認可能。再発時は操作時刻と新しい両側latest.logをlogs/へ提出。

## 2026-12-07 ローカルCodex: Kaizの実行時API変換とAE保護表示の同期破損を修正

- 開始記録`79e467a`。提出されたlatest-KaizPatch.logでgetRailProtectionCores内の未変換getWorldObj呼出を確認。SectionCore型への絞込で型生成のバニラ名変換が失われたため、絞込前にWorldを取得するよう変更。生成JSがfunc_145831_wを呼ぶことと、その実行時APIだけを持つ対象で正常動作することを回帰へ追加した。従来のソース単体モックは開発名も提供していたため、この実行時不具合を検出できていなかった。
- AEログでclient rail lookup failedのSyntaxErrorと、受信JSONが座標の最初のカンマ位置で切れたことを確認。DataMapの区切り文字を含む生JSON送信が原因。保護状態のJSONをURIエンコードして送信し、クライアントでデコードする。カンマ区切り通信を模した回帰で初期ロック/解除/再ロック/解除が反映されることを確認。今回のAEログでは切替自体の成功も記録され、強調表示の問題と区別した。
- 4ターゲットbuild、全17テスト群（Java8/Nashorn含む）、変更ファイルPrettier、差分確認成功。159ファイルの開発ZIPを更新して全件dist一致、最新readme/モデル/スクリプト同梱、XCF/JAR/class/TS/作業中builder3非同梱確認。既存ユーザー画像変更は保持。
- 実機未実施。両側を最新ZIPへ揃え、Kaiz自動分割レールの切替エラー解消と全区間での保護変更、AEの近隣赤/ロック済み黄緑ホバー/解除後ピンクを確認する。再発時は操作時刻と両側latest.logをlogs/へ提出。原ログは再確認との照合・他Mod起動例外の調査用として変更せず保持し、Gitへ追加しない。

## 2026-12-06 ローカルCodex: AE/Kaizの保護切替対象と再保護経路を修正

- 開始記録`7549ef4`。AEで成功表示しても保護不変、Kaizでは表示だけ変わり破壊不可のレールがあるとの報告。生成時は全物理コアを保護する一方、切替は代表コアのみだったため、セクション側の保護が残り得た。また保護切替を形状編集用Session.runで囲んでおり、NBT差分検出による再保護の経路が存在した。実機AEでの差分検出発生そのものは未確認。
- ターゲットcompatへ物理グループ取得APIを追加し、Kaiz/AEの全セクションについて座標・論理キーを再検証。未ロード/別グループなら変更前に停止。通常RTMは単一コアのまま。部分保護は全解除へ統一し、分岐の各RailMap選択が同じ保護対象へ重複適用されないことを維持。
- 保護切替は形状差分の監視対象から除外。全物理コアへ同じON/OFFを設定し、書込後の実保護データが期待値と一致した場合だけ成功。失敗は全コアのスナップショットを復元し、`[SuperRailBuilderX locking] transaction failed`を出力。表示もグループ内の保護有無を集約する。
- 回帰: 全解除/再ロック/部分保護/失敗時復元、AE/Kaiz実compatグループ取得と未ロード拒否を追加。4build/全17テスト群成功。version-guard回帰の旧10モデル固定期待で失敗したため、11モデルと保護切替ルートを検証するよう補完し再実行成功。差分確認成功。変更スクリプト・同梱readmeを含む159ファイルZIPを更新し全件dist照合、XCF/JAR/class/TS/作業中builder3非同梱確認。既存ユーザー画像は保持。
- 実機未実施。両側ZIP更新後、AE/Kaizそれぞれ通常・自動分割・分岐で解除後に全セクションの破壊が可能か、再ロックで拒否されるかを確認する。再発時はレール種別/長さ/操作時刻と両側latest.logをlogs/へ提出する。診断出力から変更失敗/対象未ロード/再保護を切り分ける。

## 2026-12-06 ローカルCodex: 保護解除後の赤ハイライト残留への対応

- 開始記録`7cce499`。生成時から保護されたレールを解除すると、破壊保護は解除されても赤表示が残るとの報告。色判定はクライアントNGTLibの保護マップを参照していた。標準PacketProtectionの解除経路は確認できるが、実機でのクライアント側残留の根本原因は未確定。
- 表示をサーバー側の保護データに基づくスナップショットへ変更。ホスト付近112mのロード済み候補について切替直後と20tickごとに同期し、近隣/選択/ホバーすべてを同じ状態で判定する。初回同期前は未表示。他プレイヤーの変更は次回同期で反映。同期取得失敗はガードし、`[SuperRailBuilderX locking] display sync deferred`診断を出力する。
- 初期保護→解除→再保護→解除のサーバー同期とクライアント判定回帰を追加。4ターゲットbuild、rail-locking/rail-protection/runtime-dispatch/inputの4テスト群、差分確認成功。テスト用NBT/Java Mapモックを生成JSに合わせて補完した。
- 開発ZIP: 159ファイル/400593 bytes、SHA-256 `b0a21437d91770711a069270808af3b1b5f7ed09d50349bad5b8b08d343d5f3e`。全件dist一致、最新スクリプト/readme同梱、編集データ/作業中builder3は除外。既存ユーザー画像変更は保持。
- 実機未実施。両側ZIPを更新し、生成直後の保護レール解除後に赤表示が消えること、ホバーがピンクになること、他プレイヤー切替が約1秒で反映されることを確認する。残留時は操作時刻・レール種別・両側latest.logをlogs/へ提出する。

## 2026-12-06 ローカルCodex: 保護切替ツールの車両モデル定義漏れを修正

- 開始記録`dde3788`をpush後に着手。前回はツールホイールにRailLockingを登録した一方、RTMが実体を生成するModelVehicle JSONを追加していなかった。スクリプトや画像の存在確認だけでは登録漏れを検出できていなかった。
- 削除ツールを基準に`ModelVehicle_SuperRailBuilderX_RailLocking.json`を追加。既存builder1.mqoを使用し、mat1/mat2へlocking.pngを割当。button_locking/icon_lockingとrender_rail_locking/server_rail_lockingを接続した。
- 保護ツール回帰へ、ビルド済みモデルJSONの名前・各参照の接続・実ファイル存在確認を追加。4ターゲットbuild、rail-locking/input/model-lookupテスト群、変更ファイルPrettier、差分確認成功。model-lookupは初回Java 21指定で失敗後、JAVA8_HOMEへ既存JDK 8を指定して成功。
- 開発ZIP更新: 159ファイル/400156 bytes、SHA-256 `b52cad49b037bf704c02ad843bd5a4e6dd88ef2a08ddf11c3663b49475302f4c`。全件dist一致、モデルJSON同梱、XCF/JAR/class/TS/builder3非同梱。既存ユーザー画像変更は保持しコミット対象外。Minecraft実機の起動・表示は未実施。両側の旧開発ZIPを置き換え、保護ツールのアイテム表示・ホイールからの切替・本体テクスチャ・操作を確認する。

## 2026-12-02 ローカルCodex: NGTOBuilder2とのライブラリ競合回避

- 開発者の依頼により、共通・KaizPatch・mc1710・mc1122の計24ツールキットファイルを`lib_hi03toolkit_1_0`から`lib_srbxtoolkit_1_0`へ移動。AppleExtendedは従来どおりmc1122 compatへのフォールバックを使用する。
- 全importとテストのパス/生成compat識別子を更新。既存dispatch回帰へライブラリのサーバー/クライアントcompatを追加し、全ターゲットの選択とフォールバックを確認した。全TypeScriptソースを開始時点と比較し、フォルダ名の参照置換以外に処理変更がないことを確認した。
- AGENTS.mdの配置ルール、トップREADME、同梱readme、Issue #3の調査資料を更新。調査資料では旧更新案内を過去の方針として区別した。
- 開始コミット: `640e22b`（push成功後に本作業開始）。着手時に既存のテクスチャ更新コミット`7fcb66a`が未pushだったため、開始記録とともに既存mainへ同期。テクスチャには追加変更なし。
- 実施検証: `pnpm build`（4ターゲット成功）、`pnpm test:runtime-dispatch`、`pnpm test:input`、`pnpm test:gui`。変更ファイルのPrettier確認は既存3ファイルの警告があり、開始時点でも同じ警告が出ることを確認した。その他の対象は整形成功。既知の型生成制約に従い`pnpm gen`は再実行せず、生成済み型を使用した。
- `artifacts/SuperRailBuilderX-1.0.0.zip`を更新（134ファイル/351785 bytes、SHA-256 `e732df4922572c35a975eb5dc17f90313b74325421ed47ba3cbb4965411b3795`）。全内容がdistと一致し、233件のinclude参照先が存在、旧ライブラリ名のファイル/JS参照なし、最新readme一致、XCF/JAR/class/TS非同梱を確認した。過去配布ZIPとパッチJARは維持し、リリース操作は行っていない。
- 未実施: MinecraftでのNGTOBuilder2同居試験。開発者へKaiz/AEでの起動・カーソル描画・基本操作を依頼する。旧SRBXを除去して両側を同じ開発ZIPへ揃え、再発時は操作順・時刻とクライアントlatest.log/クラッシュレポートを`logs/`へ格納して連絡する。

## 2026-12-06 ローカルCodex: レール破壊防止とSRBX保護設定の調査

- 開始コミット`afe6f4a`をpush後に調査。RTM 1.7.10.46/NGTLib 1.7.10.36、RTM 2.4.24-43/NGTLib 2.4.21-38、KaizPatchX 1.10.4、AE 2.5.4の実JARをJava8 javapで確認した。通常RTM/NGTLibの古いキャッシュ参照先は消失していたため、公式配布JARを調査用`.cache/rail-protection/`へ取得した。media CDNは403、edge CDNで取得成功。
- 全構成でコアを対象としたUnbreakable判定と左クリック/BreakEvent取消を確認。1.7.10標準キーは破壊+右クリック編集禁止、1.12.2のレールはgetProhibitedAction=1により破壊だけ禁止。lock()単独では登録されず、ProtectionDataの保存とPacketProtectionの同期が必要。
- SRBXの生成/整形成功時に公開APIで破壊のみの保護を追加可能。現状のSRBXに登録処理はない。自動分割の全コア、移動/分割/Undoでのレコード継承・除去、解除IDと既存保護の維持、ディメンションを含まない座標キーの制限を資料へ記載。通常RTMの生成/整形compat自体はunsupportedのため、API利用可能性と現在のツール対応を区別した。
- 成果: `docs/research/rail-break-protection.md`、文書入口と引継ぎ帳を更新。JAR・逆アセンブル全文・検証用スクリプトは.cacheのみへ保存し、Gitへ含めない。SRBX本体・参照ツールキット・SRBXPatchは未変更。
- 実施検証: 4構成のjavap出力と公開型APIの照合、SRBXの適用/Undo経路確認、`.cache/rail-protection/verify.cjs`による保護フラグ差・イベント取消・保存dirty化・パケット同期・対象名・セクション継承の静的照合成功、文書リンクと差分チェック。
- 未実施: Minecraft実機でのCreative/Survival破壊・同期/再起動保存・キー解除・別ディメンション・SRBX生成/整形/Undo連携。調査文書のみのためbuildと開発ZIP更新は行わない。詳細と今後の設計判断は調査資料を参照する。

## 2026-12-06 ローカルCodex: SRBXで生成・編集したレールの破壊保護

- 開始コミット`4449a43`をpush後に実装。開発者の方針に従い、SRBX生成/編集と変更された隣接レールを破壊保護し、全プレイヤーのSRBX編集を許可する。別依頼の撤去ツールは後続の独立コミットへ分離する。
- NGTLib公開APIのSRBX専用adapterと共通ヘルパーを追加。Unbreakable=true/Uneditable=false、IDは公開固定`SuperRailBuilderX`。既存別ID保護は上書きしない。各dimensionのSRBX登録を記録して別dimensionの登録を誤解除しないが、native識別名にdimensionがないため同座標への保護波及自体は残る。
- サーバー要求前後の物理コアNBT差分で新規/変更を検出。全セクション・隣接更新・失敗後の生存コアを保護し、撤去/Undoで消えた旧コアの登録を整理する。要求中にロードしただけの既設chunkは新規生成扱いにせず、確認済み更新座標の明示指定で実際の編集先を補う。読み取り/ホバーだけでは登録しない。
- 同座標置換は旧登録整理→新規保護の順とし、同期失敗はNGTLog診断と次のツール更新で順序を保って再試行。変更結果やUndo記録を通信失敗だけで失わない。
- 検証: 4ターゲットbuild成功、保護4adapterとセッションの回帰成功（既存別ID/冪等/保存同期失敗/隣接/全セクション/同座標置換/Undo/部分失敗/未編集chunkロード/負座標）。既存のJava8専用サーバー・モデル検索回帰もJAVA8_HOMEを明示して成功。生成済み型を使用、型再生成は既知制約のため実施せず。
- 未実施: Minecraftでの保護・全編集/Undo・再起動保存・他プレイヤー編集の実機確認。ビルド後の開発ZIPは撤去ツールを含む最終検証で更新する。

## 2026-12-06 ローカルCodex: レール撤去ツールとテクスチャ

- 開発者の指定により保護コミット`d255d93`とは別の実装コミットへ分離。開始記録は共通の`4449a43`。今回は開始＋保護＋撤去の3コミットとし、記録だけの追加コミットは作らない。
- レール撤去（10番目のツール）を追加。右クリックで複数選択/解除、左クリックで直前解除、Enterで撤去。通常/自動分割は論理レール全体、分岐はRailMap別選択とし、未選択線形を通常レールへ再生成する。赤/黄/暗赤の線形表示、処理中の再送信停止、版照合、ghost除去と再描画に対応。Undoなし。
- サーバーで全選択のgeometry/モデル/信号/サブレールsignature、距離64m、256線形上限、全区間ロード、在線、物理セクショングループを照合してから撤去する。元のRP/モデル/カント/信号/サブレールを退避し、残存側を再生成、途中失敗時は部分生成を撤去して元のRP3/4点分岐を含めて復元する。道床所有保護は既存経路を再利用。旧mapVersionは再生成による形状変更を防ぐため事前拒否する。
- 新規rail_delete.png/button_rail_delete.png/icon_rail_delete.pngをモデル/GUIへ配線し、撤去ツールと同じコミットへ含める。既存button_template.xcf変更を含めるコミットは、自動承認レビューが既存のコミット除外指示を理由に拒否したため、XCFを除外してローカル変更のまま保持する安全な方法で続行。編集データは配布ZIPへ含めない。
- プロトコルを2へ更新し、両側の旧開発ZIPとの混在を拒否。説明書と同梱readme、文書入口、保護調査の現在方針を更新。通常RTMの生成/整形/撤去は既存のunsupported方針を維持し、Mod/JAR/参照ツールキット/SRBXPatchは未変更。
- 検証: 最新ソースで4ターゲットbuild成功（新規警告なし）、package.jsonの全16テスト群成功（追加保護/セッション、撤去transaction/UI、版照合360拒否経路/10モデル/9サーバー、既存Kaiz/AE/移動/カント/GUI/入力等）。Java8専用サーバー/モデル検索回帰はJAVA8_HOMEを明示。Java8/Nashornで実JavaオブジェクトとIdentityHashMapを使用した保護差分/削除/明示更新照合も成功。変更コードのPrettier、差分チェック、文書リンク照合を実施。
- 開発ZIP `artifacts/SuperRailBuilderX-1.0.0.zip`更新（153ファイル/387319 bytes、SHA-256 `83a7a8066e8e620331ac219326ac528902ff2e2ee51870cb3dbb19e9f12a5532`）。全件dist一致、273 include参照の存在、保護/撤去JS・撤去PNG・最新readme・protocol 2、XCF/JAR/class/TS非同梱を確認。過去の配布ZIPとパッチJARは維持、リリース操作なし。
- 未実施: MinecraftのKaiz/AE実機。両側を同一ZIPへ交換し、保護後の手動破壊拒否/他プレイヤー編集/隣接カント/全セクション/移動Undo/再起動保存、通常・分岐片側/全体・複数撤去と残存側/交差相手の維持、失敗復元を確認してもらう。異常時は操作順と時刻、クライアント/サーバーlatest.logとクラッシュレポートをlogs/へ格納して連絡する。
- NGTLib保護キーがdimensionを含まないため、別dimension同座標への保護波及は残る。実装側ではdimension別のSRBX登録を保持して他dimensionの保護を誤解除しない。詳細は保護調査資料を参照。

## 2026-12-06 ローカルCodex: 撤去ツール起動クラッシュ修正

- 開始記録`9a154bc`をpush後に着手。最初の指定10/18ログは修正済み旧GUI不具合だったが、開発者が12/06 21:07:35のログへ訂正。KaizPatchX 1.10.4で撤去の候補取得が未定義SRBXApiCompatを参照するReferenceErrorを確認した。生成/分割/編集の素手保護は実機で成功との報告を受領済み。
- ターゲットcompatから別target compatをimportした生成JSが、IIFE内のexportをグローバルクラスとして参照していた。共通から解決済みAPIをgetMaps/getSignature/deleteRailsへ注入し、Kaiz adapter内のグローバル名/別target include依存を除去した。rtm-ts改変なし。
- Kaiz/AEの距離判定も、ネイティブEntityPlayerを共通の構造型へ直接渡さず、SRG変換された座標をplainデータ化して渡す形へ修正した。候補取得/選択線形取得の例外ガード、1回だけのNGTLog診断と次回回復を追加。
- 回帰を追加: 実配布Kaiz target JSをグローバルSRBXApiCompatなしで評価し、map/署名取得とAPI注入によるサーバー撤去成功、Kaiz/AE座標のSRG変換を確認。既存UI回帰では取得例外をクラッシュさせず診断を1回に抑え、正常復帰することを確認。
- 検証: 4ターゲットbuild成功・新規警告なし、package全16テスト群成功（Java8/Nashorn専用サーバー/モデル検索を含む）、変更コードPrettier・差分・文書リンクを確認。開発ZIPは153ファイル/387501 bytes、272 include参照、全件dist/readme一致、XCF/JAR/class/TS非同梱。SHA-256 `50204f4d83cbe7ba488797141db2d0b7922b5d3ceb7e40f0d61f3281b7444026`。
- 未実施: Minecraft実機での撤去再確認。手順は`docs/research/rail-delete-client-crash.md`へ集約し、通常/分岐等の候補と片側撤去を依頼する。再発時は操作順・時刻、新しいクライアント/サーバーlatest.logとクラッシュレポートをlogs/へ提出する。元ログは例外/全Caused by/末尾確認済みで継続調査用に保持し、Gitへ含めない。既存button_template.xcf変更も保持・コミット除外。リリース操作なし。

## 2026-12-06 ローカルCodex: 新旧レールの撤去と選択表示を修正

- 開始記録`2d6e9f2`をpush後に着手。提出されたlatest.logの全例外・Caused byと末尾を確認。撤去要求は`unsupported_rail_version`で停止しており、今回のSRBXクラッシュはなかった。新規敷設も拒否される報告を受け、版による撤去対象制限を撤回した。
- Kaiz/AEの全件事前検証からCurrentとの比較を除去。取得元RailMapの版を退避し、分岐の残存側再生成・失敗時復元で配置計画/線形/コアへ引き継ぐ。AEは旧版通常線路をCurrent固定のネイティブ生成経路へ渡さず、既存NBT配置を使用。NBTキー欠落を旧版扱いしない。在線・未ロード・距離・署名の検証、部分生成清掃と復元は維持した。
- 独自ポリラインを既存ツールのSRBXRailHighlightと原点変換へ置換。primary pass制限は入力/GUIだけへ移し、分岐の選択RailMapを個別に描画。選択水色・ホバー黄色・選択済みホバー暗水色、GUIは選択数1行だけとした。
- 検証: 共通/全4ターゲットbuild成功、新規警告なし。全16テスト群成功（Java8/Nashorn含む）。旧版0の再生成/復元、版取得/既定値、共通描画/別map/非primary pass/行列復元/GUI1行の回帰を追加。既存native mockを補完し、変更コードPrettier・差分チェック成功。
- 開発ZIP更新: 153ファイル/387494 bytes、273 include参照、全件dist一致、最新readme一致、XCF/JAR/class/TS非同梱。SHA-256 `60c1c5da6080bb0478fb34a32bfb8c23aa554aeff29c8ae07eeb8578ad15db42`。rtm-ts・参照ツールキット・Mod/JAR・SRBXPatch未変更、既存XCF変更は保持してコミット/ZIP対象外。
- 未実施: Minecraft実機。新規/旧形式の通常・自動分割・分岐について選択表示、GUI選択数、複数/分岐片側撤去、残存形状/モデル/カント/接続/保護を確認してもらう。異常時は操作順・時刻、新しいクライアント/サーバーlatest.logとクラッシュレポートをlogs/へ提出する。元latest.logは継続調査用に変更せず保持し、Gitへ含めない。生成/分割/編集の素手保護は実機確認済みのまま扱う。

## 2026-12-06 ローカルCodex: レール削除の選択クリアと色を修正

- 開始記録`f94a14a`をpush後に着手。削除ツールのInputManagerへCキーを登録し、処理待ち中を除いて選択配列を全消去する操作を追加。ヘルプと利用者向け説明にも反映した。
- 選択済み線形を`ff4444`、選択済みホバーを`aa2222`、未選択ホバーを`ffff00`で描画するよう変更。分岐のRailMap単位選択と共通ハイライトの原点変換は従来どおり維持した。
- 回帰: Cキー登録、全選択クリア、クリア後の再選択、赤/暗赤/黄色の色指定を確認。4ターゲットbuild、全16テスト群、Prettier、差分チェックを実施。
- 開発ZIPを更新し、153ファイル・273 include参照・distとの全件一致・XCF/JAR/class/TS非同梱を確認。実機でのキー入力と色表示は未確認。既存button_template.xcf変更は保持してコミット/ZIP対象外。

## 2026-12-06 ローカルCodex: レール保護切替ツールを追加

- 開始記録`012aaa8`をpush後に着手。削除ツールと同じ右クリック選択・左クリック解除・Cクリア・Enter適用の操作を保護切替へ展開した。保護データはRailMapではなくTileEntityLargeRailCore単位のため、分岐は片側選択でも全体を一度だけ反転する仕様とした。
- クライアント側で保護状態を参照するcompat API、全4ターゲットのコア取得/プレイヤー座標API、保護切替サーバー処理を追加。新旧レール形式を検査で拒否せず、SRBX保護のみ解除し他Mod保護は通知して維持する。距離64m、最大256線形、コア/Map存在の再検証と失敗時のスナップショット復元を実装した。
- ハイライトは未保護ホバー濃いピンク`cc3377`、保護済みホバー濃い黄緑`668800`、選択済み未保護`ff66aa`、選択済み保護済み`99cc33`、付近の保護済み`ff3333`。未保護の付近レールは表示しない。locking系3テクスチャとツールホイール登録、説明書を追加した。
- 検証: 4ターゲットbuild成功、全17テスト群成功（新規コア単位ロック/選択/色回帰を含む）、Prettier・差分チェック成功。実機での新旧レール、分岐全体、他Mod保護、マルチプレイヤー表示は未確認。
- 開発ZIPは158ファイル/399569 bytes、SHA-256 `7034a953d9d0ec7ab7bd521f2798c1473b7a74c412a8a1d1d4d338a7e5a1aa6a`。全件dist一致、locking系3枚/JS/最新readme同梱、XCF/JAR/class/TS/builder3非同梱を確認。既存button_rail_delete変更は配布へ混在させずHEAD版を使用した。ユーザー作業中画像は保持しコミット対象外。
- dedicated-serverの初回実行はJava 21指定により失敗したが、インストール済みJDK 8をJAVA8_HOMEに指定して全17テスト群の成功を再確認。コードのPrettier確認成功。Markdown全体には既存の整形警告があり、全文整形は実施していない。実機確認時は保護後の素手破壊拒否、C/Enter操作、分岐片側選択で全体反転、近隣赤表示を確認する。
