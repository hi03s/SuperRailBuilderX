# レール撤去のクライアント参照エラー

調査・修正日: 2026-12-06、担当: ローカルCodex。

## 現在の結論

`crash-2026-12-06_21.07.35-client.txt`の撤去ツール起動中クラッシュを修正した。KaizPatchX 1.10.4の描画処理で、候補レールのRailMap取得から未定義の`SRBXApiCompat`を参照していた。保護機能の異常ではない。

開発者から、生成・分割・編集時の素手破壊防止が有効だったとの実機報告を受領済み。この確認を未完了へ戻さず、撤去ツールの再確認を依頼する。

同日の追加提出`latest.log`ではクラッシュではなく、撤去が`unsupported_rail_version`で拒否されていた。新規敷設も拒否されるという報告を受け、新旧を問わず撤去できるよう版の制限を撤回し、残存側・失敗時復元へ元の版を引き継ぐよう修正した。ハイライトは既存ツールの共通処理へ統一し、GUIは選択数1行へ変更した。

## 原因と修正

例外の連鎖は`On init script : SuperRailBuilderX_RailDelete` → `Script exec error : render` → `ReferenceError: SRBXApiCompat is not defined`。`SRBXRailDeleteCompat.getMaps()` → `candidate()` → `render()`で発生した。

Kaizターゲットの撤去compatから別の`@target/SRBXApiCompat`をimportすると、生成JSは対象compatのファイルをincludeするが、対象クラスはIIFE内にあり`RTMX_COMPAT_TARGETS`へexportされる。グローバルな`SRBXApiCompat`は存在しない。通常の共通側からのimportではdispatcher参照へ書き換えられるが、このターゲット同士の呼出しは同じ結果にならなかった。

共通宣言に構造型`SRBXRailDeleteApi`を追加し、共通クライアント/サーバーが解決済みdispatcherを`getMaps/getSignature/deleteRails`へ渡す方式へ変更した。Kaiz compatは引数のAPIを使用し、別ターゲットcompatのincludeやグローバル名に依存しない。rtm-tsと参照ツールキットは変更していない。

また、共通の距離判定へEntityPlayerを直接渡すと、構造型の`posX/posY/posZ`が実ゲームのSRG名へ変換されず距離判定に失敗する経路を確認した。Kaiz/AE adapterで型付きネイティブ座標を取得し、plainデータへ変換して渡す。

クライアントの候補取得・選択済み線形取得には例外ガードを追加した。取得失敗時はその候補/表示を無効として扱い、描画全体へ例外を伝播させない。最初の例外を`[SuperRailBuilderX delete] client rail lookup failed; selection ignored:`でNGTLogへ記録する。サーバー側の全件再検証・撤去トランザクションは維持する。

## 追加報告: 撤去拒否と選択表示

`latest.log`には`[SuperRailBuilderX delete] result=unsupported_rail_version, selected=1/2/3`が記録されていた。従来はNBTの`fixRTMRailMapVersion`をCurrentと比較し、一致しない対象を全件事前検証で拒否していた。これは作成時期の判定にはならず、NBTキー欠落も`getInteger`の0と区別されない。当初の「旧形式を拒否する」方針は撤回した。

Kaiz/AEとも、この比較を撤去の検証から除去。ネイティブRailMapの版を優先して取得し、取得できない場合はNBTのキー有無を確認する。分岐片側の再生成と失敗時の元レール復元では、その版を配置計画・線形計算・コア初期化まで渡す。AEの旧版通常レールはCurrent固定のネイティブ生成経路を避け、既存のNBT配置経路を使用する。在線・ロード状態・距離・選択時の署名などの再検証と一括撤去/復元は維持する。

独自のポリライン描画を`SRBXRailHighlight.render`と既存ツール同様の原点変換へ置換し、入力・GUIだけをprimary passに制限する。分岐は選択したRailMapを個別に渡し、水色の選択・黄色のホバー・暗い水色の選択済みホバーを描画する。GUIは選択数だけを表示する。

## 検証

- `pnpm build`: 共通と4ターゲット成功、新規警告なし。
- `pnpm test:rail-delete`: 既存transaction/UIに加え、配布JSのターゲットモジュールをそのままVMで評価する回帰を追加。グローバルSRBXApiCompatを与えない状態でmap/署名取得、注入APIを使うサーバー撤去成功を確認した。
- ネイティブモックはSRG名のフィールド/メソッドだけを持たせ、Kaiz/AEで座標のSRG変換とplainデータ化を確認した。単純なグローバル互換クラスのモックだけでは今回のexport境界を検証できないため、既存関数抽出回帰とは分けた。
- 候補と選択表示の取得で例外を投げてもクラッシュせず、診断を1回だけ出し、次回の取得成功時には回復することを確認した。
- package.jsonの全16テスト群成功。専用サーバー/モデル検索はJAVA8_HOMEを指定したJava8/Nashorn回帰を使用。
- 開発ZIPを更新し、153ファイル・272 include参照の存在・全件dist一致・最新readme一致・XCF/JAR/class/TS非同梱を確認。

実機での撤去ツール再確認は未実施。

## 再確認手順

1. クライアントとサーバーの旧SRBX開発ZIPを今回の同じZIPへ交換して再起動する。
2. 撤去ツールを起動し、新規敷設と既設旧形式の通常レール・自動分割レール・分岐へ視線を合わせる。候補と選択済みのハイライト、GUIの選択数1行を確認する。
3. 複数レールの撤去と、分岐の片側選択→Enterを確認する。残存側の形状・モデル・カント・接続と保護も確認する。
4. 問題が残れば、操作順・時刻と新しいクライアント/サーバーのlatest.log、クラッシュレポートを`logs/`へ格納して開発者から知らせる。特に上記診断接頭辞を確認する。

元ログの例外/全Caused byと末尾を確認し、継続調査の証拠として元ログを変更せず保持する。生ログ・PC情報・無関係なMod情報はGitへ含めない。

なお、最初に指定された`crash-2026-10-18_21.14.52-client.txt`は旧SRBX 0.3.1の別件で、GUI属性復元の未対応GL呼出しが原因だった。既存の[GUI互換性資料](gui-rendering-compatibility.md)に整理・修正・実機確認済みであり、今回の撤去クラッシュと混同しない。
