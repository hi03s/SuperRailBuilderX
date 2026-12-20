// ユーザー編集用: 配布ZIP内の同名 .js のキー名だけを書き換えてください。
// toolごとに独立。keyはLWJGL名（H, RETURN, LEFT, F6など）、NONEで無効化。
// option:true = 補助キー併用、false = 補助キーなし、省略 = 併用を問わない。
// 各toolのoptionは補助キー。LCONTROL/RCONTROLは左右どちらでも使用可。
// マウス選択、詳細GUI内の文字編集・Tab移動・Enter適用・Escは変更対象外。
// 保存後にMinecraftを再起動。更新時に上書きされるため編集ファイルを控えてください。
// builder1=生成A / builder2=生成B / crossover=渡り線 / splitter=分割 / mover=移動
// copy=複線コピー / cant=カント / branch=分岐 / platform=組ホーム
// delete=撤去 / locking=保護 / wheel=共通ホイール。操作はモード・段階依存。
export type SRBXKeyBinding = { key: string; option?: boolean };
export type SRBXToolKeyBindings = {
	option: string;
	keys: { [action: string]: SRBXKeyBinding };
};

export const SRBX_KEY_BINDINGS: { [tool: string]: SRBXToolKeyBindings } = {
	builder1: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			build: { key: "RETURN", option: false }, // レールを生成
			clear: { key: "C", option: false },
			reset: { key: "C", option: true }, // 全状態をリセット
			snap: { key: "P", option: false }, // スナップOFF→距離→ブロック
			snapAngle: { key: "P", option: true }, // 距離スナップの角度を変更
			radiusLock: { key: "O", option: false }, // 曲線半径固定ON/OFF
			radiusIncrease: { key: "RIGHT", option: false }, // 曲線半径+1m
			radiusDecrease: { key: "LEFT", option: false }, // 曲線半径-1m
			radiusIncreaseFast: { key: "RIGHT", option: true }, // 曲線半径+100m
			radiusDecreaseFast: { key: "LEFT", option: true }, // 曲線半径-100m
			heightUp: { key: "UP", option: false }, // 目標勾配+1‰
			heightDown: { key: "DOWN", option: false }, // 目標勾配-1‰
			heightUpFine: { key: "UP", option: true }, // 縦曲線半径+1000m
			heightDownFine: { key: "DOWN", option: true }, // 縦曲線半径-1000m
			startHeightUp: { key: "I", option: false }, // 始点選択高さ+1/16m
			startHeightDown: { key: "K", option: false }, // 始点選択高さ-1/16m
			startHeightUpFast: { key: "I", option: true }, // 始点選択高さ+1m
			startHeightDownFast: { key: "K", option: true }, // 始点選択高さ-1m
			slopeGroundAlign: { key: "U", option: false }, // 0‰側を地上レール高へ延長
			undo: { key: "Z", option: true }, // 直前の生成を取り消す
		},
	},
	builder2: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			build: { key: "RETURN", option: false }, // レールを生成
			settings: { key: "G", option: false },
			clear: { key: "C", option: false },
			reset: { key: "C", option: true }, // 全状態をリセット
			snap: { key: "P", option: false }, // スナップOFF→距離→ブロック
			snapAngle: { key: "P", option: true }, // 距離スナップの角度を変更
			radiusLock: { key: "O", option: false }, // 曲線半径固定ON/OFF
			curveQuickSettings: { key: "O", option: true }, // 生成Bの軌間・速度を簡易設定
			radiusIncrease: { key: "RIGHT", option: false }, // 曲線半径+1m
			radiusDecrease: { key: "LEFT", option: false }, // 曲線半径-1m
			radiusIncreaseFast: { key: "RIGHT", option: true }, // 曲線半径+100m
			radiusDecreaseFast: { key: "LEFT", option: true }, // 曲線半径-100m
			heightUp: { key: "UP", option: false }, // 目標勾配+1‰
			heightDown: { key: "DOWN", option: false }, // 目標勾配-1‰
			heightUpFine: { key: "UP", option: true }, // 縦曲線半径+1000m
			heightDownFine: { key: "DOWN", option: true }, // 縦曲線半径-1000m
			lengthDecrease: { key: "J", option: false }, // 生成長-0.1m
			lengthIncrease: { key: "L", option: false }, // 生成長+0.1m（長押しで加速）
			startHeightUp: { key: "I", option: false }, // 始点選択高さ+1/16m
			startHeightDown: { key: "K", option: false }, // 始点選択高さ-1/16m
			startHeightUpFast: { key: "I", option: true }, // 始点選択高さ+1m
			startHeightDownFast: { key: "K", option: true }, // 始点選択高さ-1m
			lengthDecreaseFast: { key: "J", option: true }, // 生成長-10m（長押しで加速）
			lengthIncreaseFast: { key: "L", option: true }, // 生成長+10m（長押しで加速）
			slopeGroundAlign: { key: "U", option: false }, // 0‰側を地上レール高へ延長
			undo: { key: "Z", option: true }, // 直前の生成を取り消す
		},
	},
	crossover: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			build: { key: "RETURN", option: false }, // レールを生成
			clear: { key: "C", option: false },
			reset: { key: "C", option: true }, // 全状態をリセット
			snap: { key: "P", option: false }, // スナップOFF→距離→ブロック
			snapAngle: { key: "P", option: true }, // 距離スナップの角度を変更
			radiusLock: { key: "O", option: false }, // 曲線半径固定ON/OFF
			radiusIncrease: { key: "RIGHT", option: false }, // 曲線半径+1m
			radiusDecrease: { key: "LEFT", option: false }, // 曲線半径-1m
			radiusIncreaseFast: { key: "RIGHT", option: true }, // 曲線半径+100m
			radiusDecreaseFast: { key: "LEFT", option: true }, // 曲線半径-100m
			heightUp: { key: "UP", option: false }, // 目標勾配+1‰
			heightDown: { key: "DOWN", option: false }, // 目標勾配-1‰
			heightUpFine: { key: "UP", option: true }, // 縦曲線半径+1000m
			heightDownFine: { key: "DOWN", option: true }, // 縦曲線半径-1000m
			lengthDecrease: { key: "J", option: false }, // 生成長-0.1m
			lengthIncrease: { key: "L", option: false }, // 生成長+0.1m（長押しで加速）
			startHeightUp: { key: "I", option: false }, // 始点選択高さ+1/16m
			startHeightDown: { key: "K", option: false }, // 始点選択高さ-1/16m
			startHeightUpFast: { key: "I", option: true }, // 始点選択高さ+1m
			startHeightDownFast: { key: "K", option: true }, // 始点選択高さ-1m
			lengthDecreaseFast: { key: "J", option: true }, // 生成長-10m（長押しで加速）
			lengthIncreaseFast: { key: "L", option: true }, // 生成長+10m（長押しで加速）
		},
	},
	splitter: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			split: { key: "RETURN", option: false }, // 選択位置で線路を分割
			undo: { key: "Z", option: true }, // 直前の分割を取り消す
		},
	},
	mover: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			apply: { key: "RETURN", option: false }, // 移動を適用
			snap: { key: "P", option: false }, // 0.1mスナップ切替
			undo: { key: "Z", option: true }, // 直前の移動を取り消す
		},
	},
	copy: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			create: { key: "RETURN", option: false }, // 複線を生成
			clear: { key: "C", option: false }, // 選択と状態をリセット
			spacingUp: { key: "RIGHT", option: false }, // 間隔+0.1m
			spacingDown: { key: "LEFT", option: false }, // 間隔-0.1m
			undo: { key: "Z", option: true }, // 直前の生成を取り消す
		},
	},
	cant: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			apply: { key: "RETURN", option: false }, // カントを適用
			undo: { key: "Z", option: true }, // 直前の適用を取り消す

			speedUp: { key: "UP", option: false }, // 設計速度+1km/h
			speedDown: { key: "DOWN", option: false }, // 設計速度-1km/h
			speedUpFast: { key: "UP", option: true }, // 設計速度+50km/h
			speedDownFast: { key: "DOWN", option: true }, // 設計速度-50km/h
			gaugePrevious: { key: "LEFT", option: true }, // 前のレール種類
			gaugeNext: { key: "RIGHT", option: true }, // 次のレール種類
		},
	},
	branch: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			build: { key: "RETURN", option: false }, // 分岐レールを生成
			undo: { key: "Z", option: true }, // 直前の生成を取り消す
			snap: { key: "P", option: false }, // スナップ切替
			snapAngle: { key: "P", option: true }, // スナップ角度変更
			radius: { key: "O", option: false }, // 曲線半径固定切替

			radiusIncrease: { key: "RIGHT", option: false },
			radiusDecrease: { key: "LEFT", option: false },
			radiusIncreaseFast: { key: "RIGHT", option: true },
			radiusDecreaseFast: { key: "LEFT", option: true },
		},
	},
	platform: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			create: { key: "RETURN", option: false }, // 組ホームを生成
			clear: { key: "C", option: false }, // 選択と状態をリセット
			spacingUp: { key: "RIGHT", option: false }, // 間隔+0.1m
			spacingDown: { key: "LEFT", option: false }, // 間隔-0.1m
			heightUp: { key: "UP", option: false }, // 高さ+1/16m
			heightDown: { key: "DOWN", option: false }, // 高さ-1/16m
			undo: { key: "Z", option: true }, // 直前の生成を取り消す
		},
	},
	delete: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			clear: { key: "C", option: false }, // 選択をクリア
			apply: { key: "RETURN", option: false }, // 選択したレールを撤去
		},
	},
	locking: {
		option: "LCONTROL",
		keys: {
			help: { key: "H", option: false }, // ヘルプを表示
			exit: { key: "Q", option: false }, // ツールを終了
			clear: { key: "C", option: false }, // 選択をクリア
			apply: { key: "RETURN", option: false }, // レール保護を切替
		},
	},
	wheel: {
		option: "LCONTROL",
		keys: {
			open: { key: "TAB" },
			previous: { key: "LEFT" },
			next: { key: "RIGHT" },
		},
	},
};
