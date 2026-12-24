# Issue #6: AE 2.5.5でモデルパックの読み込みが完了しない

2026-12-24、担当: ローカルCodex。[Issue #6](https://github.com/hi03s/SuperRailBuilderX/issues/6)。**現時点では原因未確定・実機再検証待ち。** 起動時キーAPI参照の遅延と段階診断を含む開発版を準備したが、解決確認済みとは扱わない。

## 報告とログ

- SRBX v1.1.2を追加すると、AE 2.5.5環境でモデルパックの読み込みが進まない。ウィンドウは応答する。既存モデルパックは変更していないという報告。
- 添付latest.logを取得し、全FATAL/例外/Caused byと末尾を確認。Java 8u514、Forge 14.23.5.2859。11:17:01にJSON検索/登録が始まり、11:17:03に1690 JSON登録と時刻表読み込みを記録して終わる。SRBXのScriptException/TypeError/ReferenceErrorや停止中のスレッド情報はない。
- VanillaFixのMCP配信先DNS失敗、JAR内module-info.classの古いASMによる読取失敗、別Mod等のモデル/テクスチャ欠落、広告取得失敗、CodeChickenLibのJsonNull例外もある。後続のJSON登録へ進んでいるため、これらをSRBX追加後の停止原因とは断定しない。添付元ログはキャッシュへ保持し、Gitへ追加・削除しない。

## 確認できたこと

- AE v2.5.5の[標準include展開](https://github.com/Kirtmuna/AppleExtended/blob/v2.5.5/src/main/java/jp/ngt/rtm/modelpack/ModelPackManager.java)と[JavaScript評価](https://github.com/Kirtmuna/AppleExtended/blob/v2.5.5/src/main/java/jp/ngt/ngtlib/io/ScriptUtil.java)を確認。通常設定ではincludeを再帰展開してJava 8 Nashornへ渡す。2.5.4→2.5.5の関連差分はimport整理などが中心で、JavaScript読込APIの破壊的変更は確認できない。
- 配布JSのincludeグラフに循環はない。render_builder1の全targetテキスト展開概算は1.1.1で約13.59MB、1.1.2で約13.79MB（約1.5%増）。大きい依存展開はキー設定追加前から存在し、キー追加だけを主因とはできない。未実行targetのdispatcher枝も標準includeではテキストへ展開される。
- 全include展開後の約13.64M文字をJava 8 Nashorn（`-doe --language=es6`）でコンパイルし、約4.4秒で成功。ゲーム依存だけをstub化した全体評価も約3.5秒で成功した。構文・単純なnew/extends・循環参照による停止は再現せず、実MC/AEクラスの解決・同期・ネイティブ処理は検証できていない。
- ログは正常終了まで揃っておらず、停止中のスレッド/メモリ状態も不明。実機デッドロック、GC停滞、特定クラス解決などを区別できない。実際の停止箇所を確認せず、Mod不具合や特定設定を原因として案内しない。

## 開発版の変更

- SRBXInputManagerの生成とキー登録だけでは`Keyboard.getKeyIndex`を呼ばず、補助キーも入力/表示で必要になる時点に解決する。共通ホイールのInputManagerも最初の入力更新まで生成しない。モデル構築段階の先行キーAPI参照を避ける保守修正であり、Issue #6との因果関係は未確定。
- 19本のモデルスクリプトへ軽量な起動段階ログを追加。最初のincludeで`script=pending, stage=dependencies_begin`、評価末尾で各スクリプトの`stage=evaluated`、描画initで`init_begin`/`init_complete`を記録する。init例外では`init_failed`を記録して元の例外を再送出し、部分初期化を成功扱いにしない。診断自身の例外は抑止する。
- 接頭辞は`[SuperRailBuilderX startup]`。スクリプト名・段階・スレッド名だけを起動時に出力する。追加worker/timer、レール/ワールド走査、Mod/パッチ機能の追加はない。通常ログが有効でもpendingが出ない場合は、スクリプト評価以前の資源読込/include展開/コンパイル/クラス解決も調べる。ログの抑止設定による非表示も考慮する。
- バージョンは開発1.1.2/protocol 6を維持し、既存リリース候補ZIP・公開タグ・Assetsは変更しない。

全4ターゲットbuildと全21テスト群（既存Java8/Nashorn試験を含む）が成功。新しい起動回帰では、キーAPIを起動中に呼ぶと失敗するmockでクラス評価・Manager生成・登録と実モデルinitの成功を確認し、モデル初期化の例外は同じ例外のまま伝播して完了ログを出さないことも確認した。ゲーム依存をstub化した検証であり、報告環境の起動完了を証明するものではない。

## 再検証と提出データ

1. 問題環境のSRBXを最新開発ZIPへ置き換えて起動する。二重導入しない。キー編集ファイルは先に控える。他Mod/モデルパック/設定を同時変更せず、同じ条件で比較する。
2. 起動が完了するか、止まった画面の段階と時刻、経過時間を確認する。完了した場合も、再起動で再現しないかと基本キー/ホイールを確認する。
3. 停止した場合は強制終了する前に、Minecraftと同じユーザー権限でJDK 8の`jcmd <MinecraftのPID> Thread.print -l`を実行し、標準出力をファイルへ保存する。可能なら5秒程度あけてもう1回取得する。PIDはタスクマネージャーの詳細などで確認する。起動引数全文の提出は不要。
4. その起動の`latest.log`とスレッドダンプ、停止した段階・時刻・経過時間を開発者へ渡し、ローカル調査用には`logs/issue6/`へ格納する。ScriptExceptionがあれば先頭から最終Caused byまで残す。元ログは再調査が終わるまで変更・削除しない。

pendingの後にevaluatedがないスレッドは依存評価/クラス解決、init_beginの後に完了しないスクリプトはモデル初期化を候補にする。各スレッドの最新段階とThread.printを突き合わせてから本修正を判断する。必要な上流連絡は開発者が行い、CodexからIssueコメント等は投稿しない。
