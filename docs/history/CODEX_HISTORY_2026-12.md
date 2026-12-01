# 2026年12月の作業履歴

## 2026-12-02 ローカルCodex: NGTOBuilder2とのライブラリ競合回避

- 開発者の依頼により、共通・KaizPatch・mc1710・mc1122の計24ツールキットファイルを`lib_hi03toolkit_1_0`から`lib_srbxtoolkit_1_0`へ移動。AppleExtendedは従来どおりmc1122 compatへのフォールバックを使用する。
- 全importとテストのパス/生成compat識別子を更新。既存dispatch回帰へライブラリのサーバー/クライアントcompatを追加し、全ターゲットの選択とフォールバックを確認した。全TypeScriptソースを開始時点と比較し、フォルダ名の参照置換以外に処理変更がないことを確認した。
- AGENTS.mdの配置ルール、トップREADME、同梱readme、Issue #3の調査資料を更新。調査資料では旧更新案内を過去の方針として区別した。
- 開始コミット: `640e22b`（push成功後に本作業開始）。着手時に既存のテクスチャ更新コミット`7fcb66a`が未pushだったため、開始記録とともに既存mainへ同期。テクスチャには追加変更なし。
- 実施検証: `pnpm build`（4ターゲット成功）、`pnpm test:runtime-dispatch`、`pnpm test:input`、`pnpm test:gui`。変更ファイルのPrettier確認は既存3ファイルの警告があり、開始時点でも同じ警告が出ることを確認した。その他の対象は整形成功。既知の型生成制約に従い`pnpm gen`は再実行せず、生成済み型を使用した。
- `artifacts/SuperRailBuilderX-1.0.0.zip`を更新（134ファイル/351785 bytes、SHA-256 `e732df4922572c35a975eb5dc17f90313b74325421ed47ba3cbb4965411b3795`）。全内容がdistと一致し、233件のinclude参照先が存在、旧ライブラリ名のファイル/JS参照なし、最新readme一致、XCF/JAR/class/TS非同梱を確認した。過去配布ZIPとパッチJARは維持し、リリース操作は行っていない。
- 未実施: MinecraftでのNGTOBuilder2同居試験。開発者へKaiz/AEでの起動・カーソル描画・基本操作を依頼する。旧SRBXを除去して両側を同じ開発ZIPへ揃え、再発時は操作順・時刻とクライアントlatest.log/クラッシュレポートを`logs/`へ格納して連絡する。
