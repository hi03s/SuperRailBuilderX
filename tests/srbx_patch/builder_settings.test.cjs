const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root = "dist/assets/minecraft/scripts/superrailbuilderx/";
const settings = fs.readFileSync(root + "SRBXBuilderSettings.js", "utf8");
const gui = fs
	.readFileSync(root + "SRBXBuilderSettingsGui.js", "utf8")
	.replace(/^var \w+ = Packages\.[^;]+;\r?\n/gm, "");
assert(
	!settings.includes("exports."),
	"runtime module must not reference CommonJS exports",
);
const baseline = {
	direction: 1,
	radius: 350,
	length: 40.25,
	verticalRadius: 1000,
	slope: 2.5,
	height: 0.0625,
	curveType: 0,
	speed: 100,
	railType: 0,
};
function fixture(ae = false) {
	let screen = null,
		repeated = false,
		applied = null;
	const fields = [],
		frames = [],
		buttons = [],
		labelColors = [],
		labels = [],
		keys = new Set();
	let sounds = 0;
	const keyboard = {
		KEY_ESCAPE: 1,
		KEY_G: 34,
		KEY_RETURN: 28,
		KEY_NUMPADENTER: 156,
		KEY_TAB: 15,
		KEY_LSHIFT: 42,
		KEY_RSHIFT: 54,
		isKeyDown: (key) => keys.has(key),
		areRepeatEventsEnabled: () => repeated,
		enableRepeatEvents: (value) => {
			repeated = value;
		},
	};
	class Field {
		constructor(x, y, w, h) {
			Object.assign(this, {
				x,
				y,
				w,
				h,
				text: "",
				enabled: true,
				focused: false,
			});
			fields.push(this);
		}
		func_146179_b() {
			return this.text;
		}
		func_146180_a(text) {
			this.text = text;
		}
		func_146184_c(value) {
			this.enabled = value;
		}
		func_146195_b(value) {
			this.focused = value;
		}
		func_146206_l() {
			return this.focused;
		}
		func_146203_f() {}
		func_146205_d() {}
		func_146178_a() {}
		func_146194_f() {}
		textboxKeyTyped(text) {
			if (this.focused && this.enabled) this.text += text;
		}
		func_146201_a(text) {
			this.textboxKeyTyped(text);
		}
	}
	const mc = {
		field_71462_r: null,
		field_71466_p: { func_78256_a: (text) => String(text).length * 6 },
		func_147108_a(value) {
			if (screen) screen.func_146281_b();
			screen = value;
			this.field_71462_r = value;
			if (value) value.func_73866_w_();
		},
		func_71381_h() {},
	};
	const player = { func_145782_y: () => 1 };
	const api = {
		getToolModel: () => "SuperRailBuilderX_builder2",
		drawGuiTextWithShadow: (text) => labels.push(text),
	};
	const compat = {
		createButton: (id, x, y, w, h) => {
			const b = { id, x, y, w, h };
			buttons.push(b);
			return b;
		},
		drawButton() {},
		pressButton: (b, x, y) => {
			const hit = x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h;
			if (hit) sounds++;
			return hit;
		},
		drawLabel: (text, x, y, color) => {
			labels.push(text);
			labelColors.push(color);
		},
		typeTextField: (f, text, code) => f.func_146201_a(text, code),
		createTextField: (id, x, y, w, h) => new Field(x, y, w, h),
		clickTextField: (f, x, y) =>
			f.func_146195_b(
				f.enabled &&
					x >= f.x &&
					x < f.x + f.w &&
					y >= f.y &&
					y < f.y + f.h,
			),
	};
	const context = vm.createContext({
		Gui: { func_73734_a() {} },
		GuiScreen: {},
		Keyboard: keyboard,
		Mouse: { isButtonDown: () => false },
		NGTUtilClient: { getMinecraft: () => mc },
		MCWrapperClient: { getPlayer: () => player },
		NGTLog: {
			debug: (message) => {
				throw Error(message);
			},
		},
		GL11: {
			glPushMatrix() {},
			glPopMatrix() {},
			glTranslatef() {},
			glScalef() {},
		},
		SRBXApiCompat: api,
		SRBXParameterFormCompat: compat,
		SRBXToolGui: {
			panelRect() {},
			panelBackground: (...bounds) => frames.push(bounds),
			renderPanel: (draw) => {
				draw(screen.field_146294_l, screen.field_146295_m);
				return true;
			},
		},
		Java: {
			extend: (base, methods) =>
				class {
					constructor() {
						Object.assign(this, methods);
						this.field_146294_l = 510;
						this.field_146295_m = 240;
					}
				},
		},
	});
	for (const alias of gui.match(/RTMX_COMPAT_\w+/g) || [])
		context[alias] = {
			SRBXApiCompat: api,
			SRBXParameterFormCompat: compat,
		};
	const expand = (text) => (ae ? text.replace(/\\([\s\S])/g, "$1") : text);
	vm.runInContext(expand(settings), context);
	vm.runInContext(
		fs.readFileSync(root + "SRBXTransitionRules.js", "utf8"),
		context,
	);
	vm.runInContext(expand(gui), context);
	const entity = {
		field_70128_L: false,
		getResourceState: () => ({
			getDataMap: () => ({ getString: () => "1" }),
		}),
	};
	const open = () =>
		context.SRBXBuilderSettingsGui.open(entity, baseline, (value) => {
			applied = value;
		});
	return {
		context,
		keys,
		labels,
		fields,
		frames,
		buttons,
		labelColors,
		sounds: () => sounds,
		mc,
		keyboard,
		api,
		open,
		screen: () => screen,
		applied: () => applied,
		repeated: () => repeated,
	};
}
for (const ae of [false, true]) {
	const f = fixture(ae),
		c = f.context;
	const draft = c.settingsDraft(baseline);
	assert(c.validateBuilderSettings(draft).value);
	for (const [key, value] of [
		["radius", "0"],
		["radius", "10000"],
		["radius", "1.5"],
		["length", "512.01"],
		["length", "1.001"],
		["verticalRadius", "999"],
		["verticalRadius", "9001"],
		["slope", "100.1"],
		["height", "-100.1"],
		["speed", "0"],
		["speed", "1000"],
		["speed", "1e2"],
		["radius", "NaN"],
		["height", ""],
		["length", "10abc"],
	])
		assert(
			c.validateBuilderSettings({ ...draft, [key]: value }).error,
			key + " rejects " + value,
		);
	assert(
		c.validateBuilderSettings({
			...draft,
			radius: "1",
			length: "1.00",
			verticalRadius: "9000",
			slope: "-100",
			height: "100",
			speed: "999",
		}).value,
	);
	assert.deepEqual(Array.from(c.SRBX_CURVE_TYPES), [
		"正円",
		"緩和曲線(入口)",
		"緩和曲線(出口)",
	]);
	f.open();
	assert(f.screen());
	assert(f.repeated());
	assert.equal(f.fields.length, 6);
	const screen = f.screen(),
		click = (column, row) =>
			screen.func_73864_a(
				84 + column * 114 + 57,
				f.fields[0].y +
					row * (f.fields[2].y - f.fields[0].y) +
					(row < 4 ? 0 : -13) +
					5,
				0,
			);
	// R -> straight -> L preserves radius and disables numeric input at infinity.
	const radius = f.fields[0];
	assert.equal(
		radius.w,
		Math.floor((154 * 2) / 3),
		"input width is two thirds",
	);
	assert.equal(radius.x, 84 + 114 + 6, "input centered in cell");
	assert(
		f.buttons.every(
			(button) =>
				button.w ===
				(button.id >= 10 ? Math.floor((radius.w * 2) / 3) : radius.w),
		),
		"only cancel/apply get an additional two-thirds reduction",
	);
	for (const [id, column] of [
		[10, 0],
		[11, 2],
	]) {
		const b = f.buttons.find((button) => button.id === id);
		assert.equal(
			b.x + b.w / 2,
			84 + column * 114 + 57,
			"footer buttons centered in their columns",
		);
	}
	screen.func_73864_a(70, 55, 0);
	assert.equal(f.sounds(), 0, "old wide hit area is no longer clickable");
	click(0, 0); // hit the native button, then return to the initial R state.
	assert.equal(f.sounds(), 1, "one menu click sound per button press");
	click(0, 0);
	click(0, 0);
	screen.func_73869_a("", 15);
	assert(radius.focused, "Tab focuses first editable field");
	screen.func_73869_a("9", 10);
	assert.equal(radius.text, "3509", "typed characters reach focused field");
	screen.func_73869_a("q", 16);
	assert(f.screen(), "Q in a field must not exit the tool");
	radius.text = "450";
	click(0, 0);
	assert.equal(radius.text, "∞");
	assert(!radius.enabled);
	click(0, 3);
	assert.equal(f.fields[1].text, "40.25", "straight keeps its length");
	click(0, 0);
	assert.equal(radius.text, "450");
	assert(radius.enabled);
	radius.text = "500";
	f.fields[5].text = "80";
	f.fields[1].text = "invalid";
	click(0, 3);
	assert.equal(
		f.fields[1].text,
		"84.00",
		"adjust uses current GUI speed and radius",
	);
	assert.equal(f.applied(), null, "adjust only edits the draft");
	f.fields[5].text = "invalid";
	click(0, 3);
	assert.equal(f.fields[1].text, "84.00", "invalid speed preserves length");
	f.fields[5].text = "999";
	click(0, 3);
	assert.equal(
		f.fields[1].text,
		"84.00",
		"over-512m result preserves length",
	);
	f.fields[5].text = "100";
	radius.text = "450";
	f.fields[1].text = "512.01";
	click(2, 4);
	assert(!f.applied());
	assert(f.screen());
	f.fields[1].text = "123.45";
	click(0, 2);
	click(2, 2);
	f.screen().func_73863_a(0, 0, 0);
	assert.equal(
		f.frames[f.frames.length - 1][2],
		342,
		"panel shrinks from 498px while keeping 102px main controls",
	);
	assert(f.labels.includes("曲線方向"));
	assert(f.labels.includes("緩和曲線(入口)"));
	assert(f.labels.includes("キャンセル"));
	assert(f.labels.includes("適用"));
	assert(f.labels.includes("緩和曲線長"));
	assert(f.labels.includes("長さを調整"));
	assert(
		f.buttons.every((b) => b.y + b.h <= screen.field_146295_m),
		"all buttons fit screen height",
	);
	assert(
		f.labelColors.includes(0x404040),
		"inventory-gray names without shadows",
	);
	screen.field_146294_l = 320;
	screen.func_73866_w_();
	screen.func_73863_a(0, 0, 0);
	assert.equal(
		f.frames[f.frames.length - 1][2],
		216,
		"compact layout responds to small screens",
	);
	assert.equal(
		f.fields[f.fields.length - 5].text,
		"123.45",
		"resize preserves draft",
	);
	f.keys.add(28);
	screen.func_73869_a("", 28);
	assert.equal(f.applied().radius, 450);
	assert.equal(f.applied().length, 123.45);
	assert.equal(f.applied().direction, 0);
	assert.equal(f.applied().curveType, 1);
	assert.equal(f.applied().railType, 1);
	assert(!f.screen());
	assert(!f.repeated());
	assert(c.SRBXBuilderSettingsGui.blocked(), "held Enter cannot generate");
	f.keys.clear();
	assert(!c.SRBXBuilderSettingsGui.blocked());
	f.open();
	f.fields[f.fields.length - 6].text = "100";
	f.screen().func_73869_a("", 1);
	assert.equal(baseline.radius, 350, "cancel never mutates caller state");
	assert(!f.repeated());
	c.SRBXBuilderSettingsGui.blocked();
	f.open();
	f.api.getToolModel = () => "SuperRailBuilderX_builder1";
	f.screen().func_73876_c();
	assert(!f.screen(), "model switch cancels form");
}
for (const target of ["kaizpatch", "mc1710", "appleextended", "mc1122"]) {
	const directory = `dist/assets/minecraft/__targets__/${target}/scripts/superrailbuilderx`;
	const file = fs
		.readdirSync(directory)
		.find(
			(name) =>
				name.startsWith("SRBXParameterFormCompat.__rtmx_") &&
				name.endsWith(".compat.js"),
		);
	const drawn = [],
		played = [],
		labels = [];
	const sound = {};
	const font = { func_78276_b: (...args) => labels.push(args) },
		registry = {};
	const context = vm.createContext({
		RTMX_COMPAT_TARGETS: registry,
		Packages: {
			net: {
				minecraft: {
					client: {
						gui: {
							GuiButton: class {
								constructor(...args) {
									this.args = args;
									this.hit = true;
								}
								func_146112_a(...args) {
									drawn.push(args);
								}
								func_191745_a(...args) {
									drawn.push(args);
								}
								func_146116_c() {
									return this.hit;
								}
								func_146113_a(handler) {
									played.push(handler);
								}
							},
							GuiTextField: class {
								constructor(...args) {
									this.args = args;
								}
							},
						},
					},
				},
			},
			jp: {
				ngt: {
					ngtlib: {
						util: {
							NGTUtilClient: {
								getMinecraft: () => ({
									field_71466_p: font,
									func_147118_V: () => sound,
								}),
							},
						},
					},
				},
			},
		},
	});
	vm.runInContext(fs.readFileSync(directory + "/" + file, "utf8"), context);
	const api = Object.values(registry[target])[0].SRBXParameterFormCompat;
	const nativeButton = api.createButton(7, 10, 20, 90, 20);
	assert.deepEqual(nativeButton.args, [7, 10, 20, 90, 20, ""]);
	api.drawButton(nativeButton, 11, 22);
	assert.equal(
		drawn[0].length,
		target === "kaizpatch" || target === "mc1710" ? 3 : 4,
		target + " native menu renderer",
	);
	assert(api.pressButton(nativeButton, 11, 22));
	assert.deepEqual(played, [sound]);
	nativeButton.hit = false;
	assert(!api.pressButton(nativeButton, 0, 0));
	assert.equal(played.length, 1);
	api.drawLabel("title", 1, 2, 0x404040);
	assert.deepEqual(labels[0], ["title", 1, 2, 0x404040]);
	const field = api.createTextField(7, 10, 20, 30, 40);
	assert.equal(
		field.args.length,
		target === "kaizpatch" || target === "mc1710" ? 5 : 6,
		target + " native text-field constructor",
	);
	let typed, clicked;
	api.typeTextField(
		{
			func_146201_a: (text, code) => {
				typed = [text, code];
			},
		},
		"a",
		30,
	);
	assert.deepEqual(typed, ["a", 30], target + " SRG-only key input");
	api.typeTextField(
		{
			textboxKeyTyped: (text, code) => {
				typed = [text, code];
			},
		},
		"b",
		48,
	);
	assert.deepEqual(typed, ["b", 48], target + " development key input");
	api.clickTextField(
		{
			func_146192_a: (...args) => {
				clicked = args;
			},
		},
		1,
		2,
		0,
	);
	assert.deepEqual(clicked, [1, 2, 0]);
}
// Nine-slice atlas coordinates, complete coverage and clipped edge tiles.
const toolGui = fs.readFileSync(root + "SRBXToolGui.js", "utf8");
const frameStart = toolGui.indexOf("SRBXToolGui.panelBackground = function");
assert(frameStart >= 0);
const frameBody = toolGui.slice(
	toolGui.indexOf("function", frameStart),
	toolGui.indexOf("\n    };", frameStart) + 6,
);
for (const [width, height] of [
	[498, 214],
	[300, 214],
	[33, 35],
	[32, 32],
]) {
	const tiles = [],
		matrices = [];
	const frame = vm.createContext({
		GL11: {
			GL_TEXTURE: 1,
			GL_MODELVIEW: 2,
			GL_TEXTURE_MATRIX: 3,
			glColor4f() {},
			glMatrixMode() {},
			glLoadIdentity() {},
			glScalef() {},
			glLoadMatrix: (matrix) => matrices.push(matrix),
		},
		GL13: { GL_TEXTURE0: 0, glActiveTexture() {} },
		NGTUtilClient: { bindTexture() {} },
		GUI_BASE_TEXTURE: {},
		GUI_DRAW_TEXTURE_SIZE: 256,
		GUI_TEXTURE_SIZE: 512,
		guiTileTextureMatrix: {},
		saveGuiMatrix() {},
		drawGuiTile: (x, y, tx, ty, w = 16, h = 16) =>
			tiles.push({ x, y, tx, ty, w, h }),
	});
	vm.runInContext("(" + frameBody + ")", frame)(6, 13, width, height);
	assert.deepEqual(
		tiles.slice(0, 4).map((tile) => [tile.tx, tile.ty]),
		[
			[7, 0],
			[9, 0],
			[7, 2],
			[9, 2],
		],
	);
	assert.equal(
		tiles.reduce((area, tile) => area + tile.w * tile.h, 0),
		width * height,
	);
	assert(
		tiles.every(
			(t) =>
				t.tx >= 7 &&
				t.tx <= 9 &&
				t.ty >= 0 &&
				t.ty <= 2 &&
				t.w <= 16 &&
				t.h <= 16 &&
				t.x >= 6 &&
				t.y >= 13 &&
				t.x + t.w <= 6 + width &&
				t.y + t.h <= 13 + height,
		),
	);
	assert.equal(
		matrices.length,
		1,
		"frame restores the texture matrix before vanilla buttons",
	);
}
// Exercise the actual B integration: G commits to the local settings only.
const builder = fs.readFileSync(root + "render_builder1.js", "utf8");
function fn(text, name) {
	const start = text.indexOf("function " + name + "(");
	return text.slice(start, text.indexOf("\n}", start) + 2);
}
let committed,
	opened,
	sent = false;
const input = vm.createContext({
	builderB: true,
	crossoverBuilder: false,
	MAX_CURVE_RADIUS: 10000,
	DEFAULT_VERTICAL_CURVE_RADIUS: 1000,
	keys: { pressed: (name) => name === "settings" },
	SRBXBuilderSettingsGui: {
		open: (entity, value, apply) => {
			opened = value;
			committed = apply;
		},
	},
	SRBXAcceleratedRepeat: class {
		reset() {}
	},
	sendRequest: () => {
		sent = true;
	},
});
vm.runInContext(fn(builder, "createDefaultState"), input);
const state = input.createDefaultState();
state.selected = [{ kind: "free", verticalProfile: "old" }];
input.getState = () => state;
vm.runInContext(fn(builder, "handleInput"), input);
input.handleInput(
	{},
	{ getResourceState: () => ({ getDataMap: () => ({}) }) },
	0,
	false,
	false,
);
assert.equal(opened.speed, 100);
assert.equal(opened.railType, 0);
assert.equal(opened.direction, 2);
committed({
	...baseline,
	direction: 2,
	radius: 123,
	length: 12.34,
	curveType: 2,
	speed: 150,
	railType: 3,
});
assert.equal(state.curveRadius, 10000);
assert.equal(state.lastFiniteRadius, 123);
assert.equal(state.designLength, 12.34);
assert.equal(state.heightOffsetSixteenths, 1);
assert.equal(state.designSpeed, 150);
assert.equal(state.curveType, 2);
assert.equal(state.railType, 3);
assert.equal(state.selected[0].verticalProfile, undefined);
assert(!sent, "settings never generate rails");
console.log(
	"Builder B settings: ranges, 3-column controls, radius memory, AE include safety, resize, apply/cancel and input isolation passed",
);
