# レール撤去のクライアント参照エラー

調査・修正日: 2026-12-06、担当: ローカルCodex。

## 現在の結論

`crash-2026-12-06_21.07.35-client.txt`の撤去ツール起動中クラッシュを修正した。KaizPatchX 1.10.4の描画処理で、候補レールのRailMap取得から未定義の`SRBXApiCompat`を参照していた。保護機能の異常ではない。

開発者から、生成・分割・編集時の素手破壊防止が有効だったとの実機報告を受領済み。この確認を未完了へ戻さず、撤去ツールの再確認を依頼する。

## 原因と修正

例外の連鎖は`On init script : SuperRailBuilderX_RailDelete` → `Script exec error : render` → `ReferenceError: SRBXApiCompat is not defined`。`SRBXRailDeleteCompat.getMaps()` → `candidate()` → `render()`で発生した。

Kaizターゲットの撤去compatから別の`@target/SRBXApiCompat`をimportすると、生成JSは対象compatのファイルをincludeするが、対象クラスはIIFE内にあり`RTMX_COMPAT_TARGETS`へexportされる。グローバルな`SRBXApiCompat`は存在しない。通常の共通側からのimportではdispatcher参照へ書き換えられるが、このターゲット同士の呼出しは同じ結果にならなかった。

共通宣言に構造型`SRBXRailDeleteApi`を追加し、共通クライアント/サーバーが解決済みdispatcherを`getMaps/getSignature/deleteRails`へ渡す方式へ変更した。Kaiz compatは引数のAPIを使用し、別ターゲットcompatのincludeやグローバル名に依存しない。rtm-tsと参照ツールキットは変更していない。

また、共通の距離判定へEntityPlayerを直接渡すと、構造型の`posX/posY/posZ`が実ゲームのSRG名へ変換されず距離判定に失敗する経路を確認した。Kaiz/AE adapterで型付きネイティブ座標を取得し、plainデータへ変換して渡す。

クライアントの候補取得・選択済み線形取得には例外ガードを追加した。取得失敗時はその候補/表示を無効として扱い、描画全体へ例外を伝播させない。最初の例外を`[SuperRailBuilderX delete] client rail lookup failed; selection ignored:`でNGTLogへ記録する。サーバー側の全件再検証・撤去トランザクションは維持する。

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
2. 撤去ツールを起動し、通常レール・自動分割レール・分岐へ視線を合わせる。候補表示と複数選択がクラッシュせず動くことを確認する。
3. 通常レールの撤去と、分岐の片側選択→Enterを確認する。残存側の形状・接続と保護も確認する。
4. 問題が残れば、操作順・時刻と新しいクライアント/サーバーのlatest.log、クラッシュレポートを`logs/`へ格納して開発者から知らせる。特に上記診断接頭辞を確認する。

元ログの例外/全Caused byと末尾を確認し、継続調査の証拠として元ログを変更せず保持する。生ログ・PC情報・無関係なMod情報はGitへ含めない。

なお、最初に指定された`crash-2026-10-18_21.14.52-client.txt`は旧SRBX 0.3.1の別件で、GUI属性復元の未対応GL呼出しが原因だった。既存の[GUI互換性資料](gui-rendering-compatibility.md)に整理・修正・実機確認済みであり、今回の撤去クラッシュと混同しない。
