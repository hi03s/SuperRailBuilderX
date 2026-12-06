# 2026年12月の作業履歴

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
