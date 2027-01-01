# 2027年1月の作業履歴

## 2027-01-02 ローカルCodex: CrossTie beta2更新後の分岐水平ズレを調査

- 開始記録`70b5835`を独立コミットとしてpush後に着手。SRBXのruntimeスクリプト差し込み、CrossTie 1.0.0-Beta2固定コミット`2fedeef00709a73ef9f66a41459d1f4fca5b837e`とBeta1差分、KaizPatchX v1.10.4標準描画を比較した。
- SRBXはrenderRailMapDynamic内のX/Zだけを打消し、CrossTieの新しい高さMixinはYだけを補正する。標準ライブラリの高さ処理を含む64条件の簡易実行でY重複の別件可能性を確認したが、開発者から実際の症状は上下ではなく水平で、スクリプト付き全レールがSRBX対策前の状態になると追加報告されたため、Yの計算結果を報告の原因としなかった。
- beta2の新しいリソースJS変換、関数toStringによるSRBX注入文字列の変換、native GLとGLSMの経路差を候補として調べた。CrossTie wrapperは古い関数の正キャッシュを持たず、eval等で未定義名キャッシュを消す。分岐動的描画guardは当該比較で変更なし。報告環境の実行時文字列・注入到達・最新ログを取得しておらず、根本原因は未確定。
- 診断追加案を一時作成したが、そのビルドはES5ブロック内関数宣言とScriptEngine型の制約で失敗。その後、開発者からCrossTieへIssue報告する方針で収める指示があり、今回の未コミット診断コード・テスト3ファイルだけを取り下げた。SRBX本体・参照ツールキット・Mod/JAR・配布ZIPに最終変更はない。SRBXPatchの用途拡張や上流投稿はしていない。
- 調査とIssue報告用要点を[既存の描画調査](../research/cant-curve-rendering.md)へ統合。コード取下げ後の4ターゲットビルドでdistを復元し、既存の描画パッチ回帰、文書整形・差分・リンク確認に成功。Minecraft実機は未検証。開発者の上流報告・解決待ちを作業中に残していない。

## 2027-01-01 ローカルCodex: RTMR／RTMUへのSRBX・NGTOBuilder2移植要件を調査

- 開始前にAGENTS.md・短期引継ぎ帳の指定項目、ローカル変更、GitHubのmainを確認。開始記録`e97133c`を独立コミットとしてpush後に調査へ着手した。途中でNGTOBuilder2も対象に加える依頼を受け、作業範囲を拡張した。
- 公開ソースをRTMR v0.3.11-beta（`889c89cfd62d81ebf55edfd42a0fc73ab14619a3`）、RTMU v1.1.1（`8f033ceece2d22787d6b460dfebef280da7528cc`）、配布元hi03sのNGTOBuilder2 v2.4.1（`5933843e3823702d0609c9132f3156b7f9a2242b`）へ固定。RTMR公式サイトは通常取得できなかったため、読み取り専用取得で配布元を確認し、開発者からも同じGitHub Releases URLの提示を受けた。RTMUの検索索引に残る旧版情報、NGTOBuilder2のKai-Zフォークは現行の結論へ使用していない。
- RTMRは旧LoaderがAEを通知し、両パックの既存AE経路へ入る見込み。SRBXを意識したGuiScreen／部品互換、AE系の論理レール、ProtectionManagerとFabric／Forgeのサーバー破壊取消、自由点走行補正が存在する。既存ZIPのPoCを先に行い、必要な差分だけcompat化する順序を提案した。Kaiz personaによる分岐変更、道床高さ補正、論理レール／Undoは未検証。
- RTMUは旧VERSION表記でKaiz経路に入るが、実体は別のCarEntity・現行Screen／EditBox・別のSection構造。旧GUI名が解決してもコンストラクターやイベントは一致しない。レール生成・DataMap・NBT／描画の実装は存在する一方、既存SRBXのProtectionManager／PacketProtectionがなく、lock／unlockは状態を変えない。保存タグや強調表示だけで保護対応と判定せず、サーバー側破壊取消APIを確保する必要がある。
- NGTOBuilder2は両環境で高度0～255固定の見直しが必要。RTMUではBlockUtilがmetadataを無視し、現在のblock／metadata基準の配置・比較・Undoでは状態を失う構造を確認した。積雪ブラシの旧biome配列変更も実チャンクへ反映されず、modern専用の更新・同期・復元が必要。モデル取得・レール部品の反射署名にも差があり、通常NGTO描画の基盤はあるが、透過・負Y・TileEntity描画に制限がある。RTMRには旧ブロック状態・biome・旧AE名の互換実装があるため、実機で補正差とUndoを確認する。
- 調査を[移植調査](../research/modern-rtm-port-investigation.md)へ統合し、文書入口と引継ぎ帳を更新。rtm-tsの型生成が旧MCP／SRG工程に依存する点、両ローダーの専用サーバー・同居・既存4ターゲット回帰の合格条件も整理した。
- 検証は固定ソース照合、文書整形、リンク・差分確認。Minecraft実機、modern型生成、ビルド、既存回帰テストは未実施。文書のみのため開発ZIP・リリースZIP・SRBXPatch・他リポジトリ・サーバーデータは変更していない。上流への投稿や連絡も行っていない。Issue #6等の既存残件はそのまま維持した。
