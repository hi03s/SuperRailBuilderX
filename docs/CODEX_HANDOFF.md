# 開発者とローカルCodexの引継ぎ帳

最終更新: 2026-12-12（ローカルCodex、main）

## 現在の状態

- SRBX **1.1.0開発修正版（protocol 6）**。KaizPatchX 1.10.4+ / AppleExtended v2.5.4+、11ツール、rtm-ts 0.12.0未改変の4ターゲット構成。v1.1.0タグのリリース候補はprotocol 4。撤去修正版は両クライアント/サーバーを同一のprotocol 6パックへ更新する。
- **2026-12-09、開発者の指示により従来の優先確認事項はすべて解決済み。** 生成Bの設定GUI/近似緩和曲線、沿線移動/分割Ctrl操作、保護・撤去、ホイール/HUD、NGTOBuilder2同居を含む。従来チェックリストは[12月履歴](history/CODEX_HISTORY_2026-12.md)へ移動済み。
- 開発ZIP `artifacts/SuperRailBuilderX-1.1.0.zip`をKaizカント道床同期の再対策版へ更新（終端道床残留/自動保護の全走査廃止/撤去の保存RP照合も含む）。175ファイル/443454 bytes、318 include参照、全件dist一致、最新readme/protocol 6、XCF/JAR/class/TS非同梱。リリース候補ZIP `artifacts/SuperRailBuilderX-v1.1.0.zip`は従来のprotocol 4候補を保持。
- 全4build、21テスト群（Java8/Nashorn含む）、ダウンロード復旧6試験、任意Kaiz JAR build/テスト、変更分Prettier・ZIP照合成功。通常型生成のJitPack POM timeoutは既知制約のため再試行せず、既存の正規生成済み型を使用。全体formatには未変更ファイルの既存警告あり。
- 両環境ともツールはパッチなしで使用可能。AE v2.5.3以前とは互換性なし、AE v2.5.4以降は走行補正も本体対応。Kaizの自由端点走行補正だけ任意の`SRBXPatch-v1.0-1.7.10.jar`を使用。今回パッチ機能は未変更。[案内](development/srbxpatch.md)。
- 渡り線生成Undo・分岐全体の平行移動・既存の変形レール/空コアの自動修復は対象外。生成Aの緩和曲線展開は未実装。これらは機能範囲であり、解決済み不具合の再確認待ちではない。上流への連絡は開発者が担当する。

## 作業中

- 2026-12-12 ローカルCodex: 優先確認事項の確認済み整理、v1.1.1更新・検証・リリースDraft準備と、Actions起動後に作業なしへ戻す運用変更を行う。

- 2026-12-09 ローカルCodex: **Actions起動済み・開発者の手動Publish報告待ち**。対象タグ`v1.1.0`。[リリースActions](https://github.com/hi03s/SuperRailBuilderX/actions/workflows/release.yml?query=branch%3Av1.1.0)。起動確認後は生成待ち・進捗取得・Draft/Assets確認を行わず停止する。開始記録`64f588c`。

## 優先確認事項

- 終端道床残留は、細かい端部候補が標準破壊範囲外へ出ても追加していた経路をKaiz/AEで修正。旧版レールのSRBX撤去にも、実体・所有先一致かつ所有コア消失時だけの掃除を追加。全4build/21群/ZIP照合成功、実機未確認。既にコアを失った残骸の一括修復と旧版レールの標準破壊へのフックは対象外。[原因・確認手順](research/roadbed-ownership-investigation.md)。
- SS鯖14:05:29の87.9秒停止は事前列挙86.6秒、次の起動の生成/撤去internal_errorは同工程のConcurrentModificationException。開発者指示で自動保護の全走査/全コアNBT比較を廃止し、各処理の生成/変更/撤去コア記録へ置換。全4build/21群/ZIP照合成功、実機未確認。[現在の仕様と診断](research/rail-break-protection.md)。
- カント道床表示は**AE実機確認済み**。Kaiz未解決の再報告を受け、全TileEntity一覧依存を沿線のロード済みチャンク参照へ置換し、クライアント再描画を明示。チャンク重複除去/同一状態200ms再処理抑制、件数/時間の診断を追加。全4build/21群/ZIP照合成功、Kaiz修正版は実機未確認。個別環境の原因確定は新ログ待ち。[確認手順と負荷の範囲](research/cant-curve-rendering.md)。
- 撤去再報告の最新サーバー差分で、座標一致後のクライアント向き/アンカー/カントが0と判明。Kaiz/AEの署名を作業用Mapから保存RP全体へ変更し、分岐経路の照合も維持。保存RP自体の0化有無/原因Modは未確定。全員とサーバーをprotocol 6の開発ZIPにし、Cで解除後1本を再選択して撤去。再発時はpreflight mismatch/client snapshot/resultを含む新しいサーバーlatest.logをlogs/SS鯖/へ提出。[調査](research/rail-delete-client-crash.md)。

## 次に行うこと

1. 開発者がv1.1.0のActions結果・Draft本文・ZIP/任意Kaiz JARを確認し、手動Publishする。報告を受けてリリース作業を完了とする。
2. 失敗や追加確認の依頼があった場合だけ調査を再開する。新しい不具合は操作順・時刻と新版のログで調査し、完了済みの実機確認を未完了へ戻さない。
3. 今回のprotocol 6撤去修正をSS鯖で確認する。リリース候補への取り込み/追加リリースは開発者の判断を待ち、既存タグやドラフトを無断で変更しない。
4. Kaizカント道床の再対策版で適用/Undoを本人と観察者から確認し、長いレールの操作時間も確認する。再発時はモデル/座標/時刻とheight cache refreshed/failed（chunks/inspected/refreshed/elapsed_ms）を含むクライアントlatest.log/サーバーfml-server-latest.logをlogs/へ提出。AEは確認済みとして維持。通知はカントツールの描画経路なので、非表示/即終了後の保証は従来どおり対象外。
5. 全走査廃止版で接続生成B/自由点生成/撤去/隣接カント/分割・移動/Undoの保護と生成時間を実機確認する。再発時は時刻とperformance（tracking=explicit）/例外スタックを含む対応するfml-serverログ、tick診断をlogs/SS鯖へ提出。個別メソッド/原因Modは未確定、稼働サーバーは参照のみ。
6. 終端道床対策版で同じモデル/線形を再生成し、撤去ツールと保護解除後の通常破壊、通常/Section・正負座標・反転・短い曲線・接続走行・Undoを確認。再発時は旧生成物/新版再生成を区別し、モデル・座標・時刻・画像とサーバーfml-serverログ/クライアントlatest.logをlogs/へ提出する。

## 双方向連絡

- 新規リポジトリ/フォーク/Issue/PR/コメント投稿は禁止。既存ブランチのcommit/push/buildと、依頼されたリリース準備を行う。
- rtm-ts、参照専用ツールキット、本番サーバー、Mod/JAR・パッチ機能を無断で変更しない。SRBXPatchは自由点接続・レール遷移の暫定補正に限定する。コミットメッセージは日本語。
- 実機確認は開発者、ビルド・回帰・配布物確認はローカルCodexが担当。生ログはGitへ保存せず、全例外を確認するまで変更/削除しない。XCFはソースに保持して配布ZIPから除外する。

## 直近の完了

- 2026-12-12 ローカルCodex: Kaiz道床同期を沿線チャンク参照/明示的再描画へ変更し、重複処理抑制・件数/時間診断を追加。4build/21群/開発ZIP照合成功、実機確認待ち。AE実装は未変更・実機確認済みを維持。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-10 ローカルCodex: Kaiz/AEの標準破壊範囲と端部追加の差を修正し、旧版レールのSRBX撤去時の限定掃除も追加。4build・21群・開発ZIP照合成功、実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-10 ローカルCodex: 87秒停止を事前列挙へ絞り、開発者指示で自動保護の全走査/NBT比較を廃止。生成/変更/撤去コアの記録へ変更し、4build・21群・開発ZIP照合成功。実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-10 ローカルCodex: 再起動後の生成5件とtick診断を比較し、通常時の全コア観測負荷約0.5秒と30秒停止の主因未確定を区別。最新セッションで5秒以上の記録なし。文書のみ、コード/ZIP/稼働サーバー変更なし。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-10 ローカルCodex: 撤去継続拒否の最新差分からクライアントの端点属性0化を確認。保存RPによる照合/分岐経路保持と選択時RP・Map・NBT診断をKaiz/AEへ追加。protocol 6、4build/全21群/ZIP照合成功。実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-10 ローカルCodex: SS鯖100m生成の31.2秒tickと約6,600コアを確認。全ワールドNBT比較を有力候補とし工程別計測を追加。稼働サーバーは参照のみ、4build/全21群/ZIP照合成功。原因の内訳は計測ログ待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-09 ローカルCodex: Kaiz/AEの道床高さキャッシュ残留へ、所有道床の破棄/再描画と観察者向け再試行通知を追加。適用/Undo/同一論理グループ/別レール保持を回帰し、4build/全21群/ZIP照合成功。実機確認待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-09 ローカルCodex: SS鯖のプレイヤー別撤去拒否を調査し、Kaiz/AEの環境依存署名を修正。マルチプレイ照合の波及確認、差分診断/player ID、protocol 6を追加。4build/全21テスト群/ZIP照合成功。実機未確認。[12月履歴](history/CODEX_HISTORY_2026-12.md)。
- 2026-12-09 ローカルCodex: 開発者報告で従来優先事項をすべて完了へ移動し、v1.1.0とリリース本文/ZIPを準備。4build/全21テスト群/復旧6試験/任意Kaiz JAR/ZIP照合成功。タグpush・Actions起動確認後は手動Publish報告待ち。[12月履歴](history/CODEX_HISTORY_2026-12.md)。

## 関連資料

- [文書入口](README.md)・[リリース手順](development/releasing.md)・[リリース本文](../release-notes.md)
- [12月履歴](history/CODEX_HISTORY_2026-12.md)・[GUI調査](research/gui-rendering-compatibility.md)・[沿線移動設計](research/rail-mover-anchor-scaling.md)
