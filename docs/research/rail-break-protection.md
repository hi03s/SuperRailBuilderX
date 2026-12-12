# レールの手動破壊防止とSRBXからの保護設定

> 2026-12-12: 開発者の指示により、全走査廃止後の生成・編集を含む現行の優先確認事項は確認済みとした。以下の実機未確認・再発時調査は当時の記録で、現在の確認残件ではない。

調査日: 2026-12-06、担当: ローカルCodex。

## 自動保護の全走査廃止と87秒停止（2026-12-10、現在の実装）

- 直前起動のfml-server-3.logの14:05:29に100m接続生成が完了。tick87,952ms、SRBX87,862ms、scan_before_ms=86,557、snapshot_ms=122、action_ms=990、scan_after_ms=27、compare_ms=116、protection_ms=46。長時間停止の工程は事前列挙（ロード済みチャンク一覧とコア一覧）へ絞れた。NBT比較や生成計算が主因という証拠ではない。従来の約74分の観測後に再発しており、「その観測範囲では再発なし」は恒久解決を意味しない。
- 最新起動14:07〜14:10の生成/撤去のinternal_errorは、ArrayListのiterator.next → SRBXRailProtectionCompat.getWorldCores → SRBXRailProtectionSession.runでのConcurrentModificationException。接続先レールを再帰的に辿る処理ではなく、保護のための全コア列挙だった。生成Bの接続解決は指定コア/端点の検証と隣接ブロックへの端点複製で、生成範囲内の道床/交差判定は別途行う。
- 原実装はライブなloadedTileEntityListのiteratorを保持したままgetTileEntityを呼び、所有チャンクの読み込みなどで同一スレッドでも一覧が変化し得た。86秒を費やした個別メソッドの停止中スタックはなく、例外と完全に同一原因/特定Mod/GCとは断定しないが、共通の事前列挙工程で問題になっている。
- 開発者が「新規生成/実際の編集対象だけを保護するので全走査を廃止」と明示したため、当初の一覧コピー/遅い参照診断案は撤回。保護セッションの全コア列挙・チャンク一覧取得・全コアNBT保存/比較と、その専用APIを4ターゲットから削除した。
- 現在はSRBXRailChangesへ各処理が生成/変更/撤去したコアを記録し、要求終了時に撤去分の保護整理→生成/変更分の保護を適用する。Kaizのコア更新/packet送信、AEの通常/Section/分岐生成・更新、両環境の撤去へ記録を追加。ネイティブ生成/ロールバックは生成計画の所有座標だけを前後参照し、新規/置換コアを記録。自動分割された物理コアと、カント等で変更した隣接レールも含む。無関係な既設レールを保護しない。
- touchPositionsも指定座標のコア参照だけへ変更。ロック切替は自動保護の対象外。途中失敗・Undoで残存/復元したコア、同座標での再生成、外部保護の尊重・誰でもSRBX編集可・同期失敗時の順序付き再試行を維持する。未ロードのコアを保護検証のために読み込まない。削除済み保護の整理はブロック参照を必要としない。
- performanceログはtotal_ms/retry_ms/action_ms/protection_ms、changed/removed、tracking=explicitへ変更。scan_before/snapshot/compareは廃止し、slow core scan診断案も入れていない。道床所有権など、保護とは別目的の既存処理まで全廃したものではない。
- 最新開発ZIPを両側に更新し、接続生成B/自由点生成/撤去/隣接カント/分割・移動/Undoを確認する。再発時は操作時刻とサーバーfml-server-latest.log（ローテート後は対応するfml-server-N.log）、既存tick診断をlogs/SS鯖へ提出。internal_errorでは最初の例外からERROR ENDまでを残す。実機の時間改善は未検証。稼働サーバーのファイル・設定・Modは参照のみで変更していない。

以下は廃止前の経緯。現在の保護方式は本節を参照する。

## 再起動後の計測で分かったこと（2026-12-10）

稼働サーバーのlatest.logでは12/10 00:08:42起動、00:08:58準備完了。診断ログは起動ヘッダーとtick番号リセットで区切り、00:02:45の33,660msは日付変更後でも再起動前の旧セッションに属すると確認した。日付だけで前後を分類しない。

| 観測時刻 | 生成規模 | tick全体 | SRBXセッション | 生成処理action |
| --- | --- | ---: | ---: | ---: |
| 再起動前12/09 23:50:52 | 水平100m直線 | 31,205ms | 未計測 | 未計測 |
| 再起動後12/10 00:23:32 | 始終点の水平距離約104.8m | 637ms | 622ms | 85ms |
| 再起動後12/10 00:33:25 | 始終点の水平距離約97.8m | 558ms | 544ms | 34ms |

00:20:50〜00:33:25の生成create成功は5件、セッション432〜1,032ms、action10〜502ms。100m規模の2件ではNBTのsnapshot+compareが224/248ms、前後列挙が311/253ms、保護反映が2/9ms。共通の観測・比較コストは生成本体を除いて約537/510msあるが、再起動後の実測ではこの処理だけで30秒には達していない。初回の「全コアNBT比較が31秒停止の主因かもしれない」という仮説は、固定負荷としては残るが単独主因としては保留する。

ロード済みコアは再起動前6,611個、上記生成後6,429/6,427個で約3%の差。単に既存レールがほぼなくなって軽くなった、または100m生成自体が本質的に30秒かかるとは考えにくい。再起動で解放されるキャッシュ/参照・処理待ち・JVM/GC状態など、長時間運転に伴う実行時状態か一過性負荷を次の候補とする。ただし同一形状・接続先・モデルの再試験ではなく、再起動とパック更新も同時なので、再起動だけの効果やメモリリーク/特定Modの不具合を確定することはできない。ヒープ使用量の単独値だけでもGC停止は判定できない。

旧セッション01:49:55〜翌00:07:31の遅延診断は275件、最大33,660ms、5秒以上11件。新セッション00:09:01〜01:22:50は112件、最大2,494ms、5秒以上0件。これはしきい値を超えたtickだけの観測値で、全tickの統計やTPSではなく、観測期間も旧約22時間/新約74分と異なる。「確認範囲で長時間停止は再発していない」と判断し、恒久解決とはしない。01:27:16のeventLoopGroupProxyスレッドのPing timeoutは、生成計測の最終00:33:25から約54分後で、生成停止と同一原因とは結び付けられない。

今後は同じ計測を残して再発時のperformance行とtick診断を取得する。snapshot/compare/scanだけが増えるか、actionが増えるか、セッション外に長い停止があるかを比べ、必要なら開発者がGC記録や停止中のスレッド情報を用意して実行時状態を絞る。通常時の改善候補は、生成計算より影響範囲に限定した観測と軽量比較。ただし保護対象を漏らさない設計/検証が必要であり、今回は分析と文書更新だけを行い、稼働サーバー・コード・ZIPは変更していない。

## SS鯖の100m生成時の約31秒停止（2026-12-10追補）

2026-12-09の新しいSS鯖ログと、開発者が指定した稼働サーバーのパック/既存診断を参照した。稼働サーバーは参照のみで、設定・Mod・ワールド・ログ・診断ツールの変更、コマンド投入、再起動はしていない。提出されたlogs/SS鯖の生ログも変更/削除していない。

確認できた事実:

- 23:50:52の要求は水平100mの直線（始点X5222、終点X5322、同一Y/Z）。7セクション・道床300個の生成からrequest completed: result=okまで、主要な敷設ログは同一秒に収まる。
- 同時刻のss-tick-diagnostics.logは1tick=31,205ms、そのワールド内処理=31,107msを記録する。23:43:46は26,465ms、23:45:13は29,660ms。通常の50ms予算を大幅に超えてサーバーが停止する現象で、単に生成拒否や通信バージョン不一致ではない。
- 23:50:52のロード済みTEは21,165個、レールコアは通常5,368・Section964・分岐279、計6,611個。getWorldCoresはロード済みワールド全体を走査し、SRBXRailProtectionSession.runは操作前の全コアNBT化/文字列化と、操作後の既存コアNBT化/比較を行う。新規が7コアなら1要求で約13,200回の既存コアNBT処理になる。線路長だけでは負荷が決まらない。
- 稼働mods/modelpacks/SuperRailBuilderX-v1.1.0.zipを読み取り専用で確認。version 1.1.0/protocol 4で上記全ワールドスナップショットを含む。直近のrefreshRoadbedCacheは含まれず、道床キャッシュ修正版が今回の遅延を引き起こしたものではない。

初回調査では全コアの事前/事後スナップショットを有力候補としたが（現在の評価は上の再起動後計測を参照）、既存ログではNBT処理と保護データ反映の内訳を測定しておらず、31秒の占有箇所は未確定。ss_tick_diagnosticsはtick終了時のThread.currentThread().getStackTrace()を出す実装で、遅延発生中のスタックサンプルではない。大量のレール以外のTE処理、チャンク処理、GCの寄与もこのスタックだけでは除外できない。負荷を理由に保護を無効化したり、観測対象を根拠なく狭めたりすると「変更した隣接レールを全て保護」の仕様を破るため、今回は計測だけを追加した。

最新開発診断版は、生成A/Bが共有するserver_builder1の保護セッションから`[SuperRailBuilderX performance] operation=builder1`を1要求1行で出す。他ツールも100ms以上のセッションだけ出力する。単調時刻で次を計測し、元のNBT処理回数・適用順・返り値・例外/復元・保護判定は変えない。

| 項目 | 対象 |
| --- | --- |
| retry_ms | 開始時の保護同期再試行 |
| scan_before_ms | ロード済みチャンクと既存コアの列挙 |
| snapshot_ms | 既存コア全体の事前NBT化/文字列化 |
| action_ms | 元の生成/編集処理 |
| scan_after_ms | 操作後のコア列挙 |
| compare_ms | 事後NBT化/比較・変更/削除集合の構築 |
| protection_ms | 新規/変更/削除コアの保護反映・同期 |
| before/after、serialized_before/after | 物理コア数とNBT処理回数（事後は試行数） |

開発者が両クライアントとサーバーを同じ最新診断版へ更新し、100m直線を1回生成して、操作時刻と上記performance行、前後のbuilder1/遅延警告を含むサーバーlatest.logをlogs/SS鯖/へ提出する。既存候補protocol 4と最新診断版protocol 6は混在不可。snapshot_ms/compare_msが大きければ影響範囲の取得/軽量スナップショット化、protection_msなら保護保存/同期、action_msなら生成内の工程、total_msが小さいのにtickが長ければ他のワールド処理を次の調査対象とする。稼働サーバーへ自動導入は行わない。

## 実装方針の確定（2026-12-06）

開発者の追加指示により、生成・編集により変更された物理レールコア（隣接カント等を含む）へ破壊保護を追加する。既設レールはSRBXの処理で変更されるまで保護しない。SRBXによる編集はプレイヤーを問わず許可する。SRBXの保護IDは公開固定値`SuperRailBuilderX`で、Unbreakable=true / Uneditable=false。既存の別IDのプロテクトは上書きせず、SRBX内に所有者制限を追加しない。

SRBXRailProtectionSessionがサーバー要求の前後の全物理コアNBTを比較し、新規/変更コアへ登録、消滅した旧コアのSRBX保護を整理する。同値カントの適用も成功した更新先の座標一覧で保護する。未ロードchunk由来の未編集既設は新規生成扱いにしない。失敗時の部分変更も観測し、パケット送信失敗はNGTLogへ診断を出して次のツール更新で再試行する。

以下の「適用案」は調査時点の案で、選択対象のみ保護・キーIDを別途指定・他者編集拒否等は今回の確定方針で置き換えた。ディメンションを含まないNGTLibの座標キー制約は残る。

専用撤去ツールはSRBXRailDeleteの全件事前検証→撤去→残存RailMapの通常レール再生成で動作する。Kaiz/AEの既存配置・道床所有処理を再利用し、RP3/4点分岐の復元、カント・モデル・信号・サブレールを保持する。失敗時は部分生成を清掃して元レールを復元し、復元失敗はNGTLogとdelete_rollback_failedで明示する。当初の旧mapVersion拒否は、新規敷設も拒否される実機報告を受け撤回。撤去対象を版で制限せず、残存側・失敗時復元は取得元のmapVersionを保持する。通常RTMの既存未対応方針は維持する。

保護切替ツールは削除ツールと同じRailMap単位の選択表示を使うが、保護データのキーがTileEntityLargeRailCore単位であるため、分岐の片側選択でも分岐全体のロックを反転する。同一コアの複数RailMapを選択しても変更は一度だけ行う。通常・自動分割・旧形式のレールを版で拒否せず、既存のSRBX保護だけを解除し、他Modの保護は解除しない。

## 結論

RTM・KaizPatch・AEには、NGTLibのProtectionManagerによるレール破壊防止処理がある。保護済みの対象に対して左クリックとサーバー側BlockEvent.BreakEventをキャンセルする。手持ちアイテムやCreativeを判定して保護を解除する分岐は、この保護判定にはないため、素手も保護対象になる。未保護のレールを素手だけ特別に壊せなくする機構とは異なる。

SRBXから既存の公開APIを使い、生成・整形成功時に破壊防止を設定することは可能と判断する。Mod/JAR・参照専用ツールキット・SRBXPatchの変更は不要。当初は調査のみだったが、追加指示を受けて上記方針の保護実装と専用撤去ツールを追加済み。実ワールド試験は未実施。

## 確認した版と標準プロテクトキーの差

| 対象 | 調査した版 | 標準キーでレールを保護した場合 | 保護対象の識別名 |
| --- | --- | --- | --- |
| RTM 1.7.10 | RTM 1.7.10.46 / NGTLib 1.7.10.36 | 破壊と右クリック編集を禁止 | `TileEntity:x,y,z` |
| RTM 1.12.2 | RTM 2.4.24-43 / NGTLib 2.4.21-38 | 破壊のみ禁止 | `TileEntity:` + コアの`getPos().toString()` |
| KaizPatch | KaizPatchX 1.10.4 | 破壊と右クリック編集を禁止 | `TileEntity:x,y,z` |
| AE | AppleExtended forge1.12.2 2.5.4 dev JAR | 破壊のみ禁止 | `TileEntity:` + コアの`getPos().toString()` |

これは調査した版の比較であり、全過去版・将来版を保証するものではない。通常RTMのSRBX生成・整形compatは現状`unsupported` / `unsupported_target`であるため、通常RTMに保護APIが存在することと、現在のSRBXが通常RTMで生成・整形できることは別である。

## 破壊防止が働く経路

1. `TileEntityLargeRailBase`は`Lockable`を実装し、`getTarget()`で`getRailCore()`を返す。通常道床をクリックしても、その道床が参照するレールコアが保護対象となる。
2. `ProtectionManager.leftClickBlock()`が対象を解決し、登録データの`Unbreakable`を調べる。
3. `NGTEventHandler`が左クリックとサーバーの`BlockEvent.BreakEvent`で保護を照会し、イベントをキャンセルする。ブロック更新も送り、クライアントでの一時的な消失を戻す。
4. `BlockLargeRailBase.removedByPlayer()`には別途`editRail`権限チェックがある。この権限チェックと、オブジェクト単位のプロテクトは別の機構である。

保護データはレールのRailPropertyやTileEntity NBTに格納されず、`ProtectionData`（WorldSavedData、保存名`ProtectedObjects`）のマップへ登録される。`setObject()`と`removeObject()`は`markDirty()`を呼ぶ。標準の登録・解除は`PacketProtection`でクライアントへ同期する。

`core.lock(player, code)`だけを呼んでも保護は登録されない。調査版のレールの`lock()` / `unlock()`はtrueを返す受け入れ可否のコールバックであり、登録はProtectionManager側で行う。

1.7.10のProtectionManagerは標準キーの登録時に`Unbreakable=true`と`Uneditable=true`を両方設定する。1.12.2では`Lockable.getProhibitedAction()`のビットを使用し、レールが返す1は破壊禁止だけを意味する。これが上表の差になる。

## SRBXへの適用案

### 公開APIによる登録

SRBX専用compatから、サーバー側で次の処理を行う構成が可能。以下は設計案であり、実装済みコードではない。

1. 生成・整形が成功した後、ワールドから実際の対象コアを再取得し、対象キー・座標・ロード状態を再検証する。
2. NGTLibが使う形式と同じ識別名を作る。1.12.2のBlockPos文字列は自前で再現せず、`core.getPos().toString()`を使う。
3. `ProtectionManager.INSTANCE.getLockObj()`から既存レコードを取得し、変更前の有無とNBTコピーをUndoへ保持する。
4. 未登録なら`ID`と`Unbreakable=true`、`Uneditable=false`を持つNBTを作成して`ProtectionData.setObject(name, nbt)`へ渡す。これは「手持ちが素手の場合だけ」ではなく、通常のプレイヤー破壊全般を防ぐ設定になる。
5. `NGTCore.NETWORK_WRAPPER.sendToAll(new PacketProtection(name, nbt))`で同期する。全件同期の`sendDataToClient()`より、変更対象だけのPacketProtection送信を優先する。
6. 解除・Undoは元の保護レコードを復元し、元が未登録なら`removeObject()`と空NBTのPacketProtectionを送る。

`ID`は受信側が登録/解除を区別するためにも必要。値を固定で隠す運用にはせず、利用者が一致するプロテクトキーで解除できるように、キーIDの指定/引継ぎと解除方法を設計する。既存ID・Uneditableなどを上書きせず、他者の保護済みレールは、編集・保護変更の権限方針が定まるまで維持または拒否する。

右クリックの公開API`rightClickObject()`を、実際のプロテクトキー所持中のプレイヤーで呼ぶ方法もあるが、既存状態によって登録と解除が切り替わり、1.7.10では編集禁止まで付く。そのため、生成成功時に一律呼び出す方式にはしない。privateな`lockObject()`の反射呼び出しも不要である。

### 生成・整形・Undoへの組み込み位置

- 生成A/B・複線コピー・分岐/渡り線: サーバーで生成成功が確認されたコアへ設定する。複数レールの途中失敗時に、保護だけが残らないよう全体のロールバックに組み込む。
- カント整形: `server_cant_formatter.ts`の`applyRailCants()`成功後に設定可能。選択対象と、カント同期のため更新される接続相手のどちらまで新規保護するかを明示する。初期案は選択対象だけとし、接続相手へは無断で保護を追加しない。カントUndoと保護Undoを同じ記録で扱う。
- 移動・線路分割・再生成: 元のコア座標と新しい全コア座標を列挙し、元レコードを退避して新しいコアへ引き継ぐ。成功後に不要となった旧座標の保護を消し、失敗時には元に戻す。TileEntity NBTの保存/復元だけでは保護は引き継げない。
- 自動分割レール: Kaiz/AEのSectionCoreは保護対象の解決を上書きしていない。グループID単位で自動保護する仕組みは確認できず、各物理セクションコアを登録する必要がある。代表コアだけの設定では不十分。
- 生成Undo・削除: レール撤去と同時にSRBXが追加した保護を除去する。保護解除だけ失敗した状態を成功扱いにしない。既存レコードは元どおり復元する。

共通コードには対象列挙/トランザクション用の宣言を置き、座標名・パケット送信などの版差は各ターゲットの`superrailbuilderx` compatへ置く。`AppleExtendedRailProtection.ts`は既設道床の所有先保存用であり、今回のプレイヤー破壊防止とは役割が異なる。

## 適用範囲と判断が必要な点

- 既存機構はプレイヤー操作のイベントを防ぐ。SRBXの直接API、`World#setBlock`、コアの撤去処理まで自動的に禁止するものではない。このため保護後もSRBXによる編集やUndoは可能だが、SRBX側で既存の他者保護を尊重する検証が必要となる。爆発・コマンド・他Mod・ワールド編集からの保護は今回確認していない。
- NGTLibの識別名にはディメンションが含まれず、管理データはOverworld側に1つロードされる。異なるディメンションの同座標が同じ保護レコードを参照する構造である。SRBX側だけ名前にディメンションを追加すると既存判定と合わないため、複数ディメンションへ適用する前に運用と競合時の扱いを決める必要がある。
- コア座標をキーとするので、直接撤去による保護の残存、同座標に後で置いた別レールへの保護の波及に注意する。SRBXが扱う移動・分割・Undoでは、コアの同一性照合と保護データの掃除を対で行う。
- 「素手だけ禁止、専用工具なら撤去可能」を要件にする場合、既存のUnbreakableだけでは区別できない。今回は「プロテクトを施す」方法の調査であり、新しいイベントフックやSRBXPatchの機能追加は行わない。

## 初回調査の検証と参照

実施: 各JARに対するJava 8 `javap -c -p`、生成済み型宣言の公開API照合、SRBXサーバー/compatの呼出箇所確認。`.cache/rail-protection/verify.cjs`で4構成のイベント取消・対象コア解決・保護フラグ設定差・保存時dirty化・パケット同期・識別名、Kaiz/AEのSectionCoreの継承を静的照合した。すべて成功。

未実施: ゲーム起動、Creative/Survivalの実クリック、サーバー再起動後の保存・他プレイヤー同期、分割全区間・別ディメンション・解除キー・SRBX Undoの実機確認。調査文書のみの変更のためbuild・開発ZIP更新は行っていない。

通常RTM/NGTLibの旧ローカルキャッシュが消失していたため、以下の公式配布ページでファイル名を確認し、公式edge.forgecdn.netから指定版を`.cache/rail-protection/`へ取得した。JARと逆アセンブル全文はGitへ含めない。

- [RTM 1.7.10.46](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/6505479) / [NGTLib 1.7.10.36](https://www.curseforge.com/minecraft/mc-mods/ngtlib/files/6505474)
- [RTM 2.4.24-43](https://www.curseforge.com/minecraft/mc-mods/realtrainmod/files/4641603) / [NGTLib 2.4.21-38](https://www.curseforge.com/minecraft/mc-mods/ngtlib/files/4641592)
- KaizPatchX 1.10.4とAE 2.5.4は既存の調査用JARを使用。補助参照したローカルKaizソースは`d70ef477360a59bb277642be1ff0501cd4a43c49`。最終判断は実JARを優先した。

確認対象: `NGTEventHandler`、`ProtectionManager`、`ProtectionData`、`TileEntityLargeRailBase`、`BlockLargeRailBase`、Kaiz/AEの`TileEntityLargeRailSectionCore`。再取得時の照合用SHA-256:

| JAR | SHA-256 |
| --- | --- |
| NGTLib 1.7.10.36 | `c8557c77cd7a8ad5c68575b7d8e53cee5ffd550a9223c744680ef22ceaae2905` |
| RTM 1.7.10.46 | `a7e1bcfdfa6c6862ec2fa641825c819e4339742fd6785a44b2b757ad56222899` |
| NGTLib 2.4.21-38 | `7d4d17bdbafe3262bb6bc2c28ef4e6e66f3b98ea0fc5af14c8b45561954e00ff` |
| RTM 2.4.24-43 | `32b5bfac7a7ea90723ff0d89372efcd392bcfbf7bfd1867e1d2dfa1874a4b62c` |
| KaizPatchX 1.10.4 running JAR | `e863d0da3d18fce06625950c5c0ec281a1c89b5505332a9e4b44219bd48f6241` |
| AE forge1.12.2 2.5.4 dev JAR | `120e26f6625f1466aa58deed74389230cf7d08fc3368761f36f20da909a974c0` |
