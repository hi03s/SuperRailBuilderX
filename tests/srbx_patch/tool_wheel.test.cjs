const packageVersion = require("../../package.json").version;
const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const dir = "dist/assets/minecraft/scripts/superrailbuilderx/";
const read = (name) => fs.readFileSync(dir + name + ".js", "utf8");
const protocol = read("SRBXVersionGuard").match(
	/SRBX_LOCAL_PROTOCOL = "([^"]+)"/,
)[1];
const catalog = read("SRBXTools");
// Preserve labels through AE's regex-replacement-based include expansion.
const aeCatalog = vm.createContext({});
vm.runInContext(catalog.replace(/\\(.)/g, "$1"), aeCatalog);
assert.deepEqual(
	Array.from(aeCatalog.SRBX_TOOLS, (tool) => tool.name),
	[
		"レール生成A",
		"レール生成B",
		"線路分割",
		"線路移動",
		"複線コピー",
		"カント整形",
		"分岐生成",
		"渡り線生成",
		"組ホーム",
		"レール撤去",
		"レール保護",
	],
);
const alias = "RTMX_COMPAT_scripts_superrailbuilderx_SRBXApiCompat_1js5ute";
const stampSwitch = (target) =>
	JSON.stringify({
		target: String(target),
		srbxVersion: packageVersion,
		srbxProtocol: protocol,
		srbxNonce: "wheel-session",
	})
		.split(",")
		.join("☆");
const switchTarget = (s) =>
	s.values.srbxToolSwitchRequest
		? JSON.parse(
				String(s.values.srbxToolSwitchRequest).split("☆").join(","),
			).target
		: s.values.srbxToolSwitchRequest;
function setup(delayedBooleanSync = false, viewport = {}) {
	viewport = {
		width: 400,
		height: 300,
		displayWidth: 800,
		displayHeight: 600,
		guiScale: 2,
		fontUnicode: false,
		...viewport,
	};
	const diagnostics = [];
	const values = {
			hostPlayerEntityId: "7",
			srbxServerVersion: packageVersion,
			srbxServerProtocol: protocol,
			srbxVersionChallenge: "wheel-session",
			srbxVersionAck: "wheel-session",
		},
		held = new Set();
	const data = {
		getBoolean: (key) => !!values[key],
		// RTM's client SYNC_FLAG sends a packet without changing the local map.
		setBoolean: (key, value, flags) => {
			if (!delayedBooleanSync || !(flags & 1)) values[key] = value;
		},
		getString: (key) => values[key] || "",
		setString: (key, value) => (values[key] = value),
	};
	class Player {
		func_145782_y() {
			return 7;
		}
	}
	const player = new Player();
	const entity = {
		getResourceState: () => ({ getDataMap: () => data }),
		field_70128_L: false,
	};
	let clock = 1000;
	let focused = 0,
		selected = -1,
		model = "SuperRailBuilderX_builder1",
		rider = player;
	const mc = {
		field_71462_r: null,
		field_71443_c: viewport.displayWidth,
		field_71440_d: viewport.displayHeight,
		field_71474_y: { field_74335_Z: viewport.guiScale },
		field_71466_p: { func_82883_a: () => viewport.fontUnicode },
		func_147108_a(screen) {
			if (this.field_71462_r) this.field_71462_r.func_146281_b();
			this.field_71462_r = screen;
		},
		func_71381_h: () => focused++,
	};
	const compat = {
		usesMountedToolHost: () => true,
		getWorld: () => ({ func_73045_a: (id) => (id === 7 ? player : null) }),
		getToolModel: () => model,
		getRidingEntity: () => rider,
		switchToolModel: (e, name) => {
			model = name;
			return true;
		},
	};
	const context = vm.createContext({
		System: { nanoTime: () => 0, currentTimeMillis: () => clock },
		WeakHashMap: class extends Map {
			put(k, v) {
				this.set(k, v);
			}
		},
		UUID: { randomUUID: () => "wheel-session" },
		EntityPlayer: Player,
		Keyboard: {
			isKeyDown: (key) => held.has(key),
			KEY_TAB: 15,
			KEY_LEFT: 203,
			KEY_RIGHT: 205,
			KEY_ESCAPE: 1,
		},
		Mouse: { isButtonDown: () => false, setCursorPosition: () => {} },
		NGTUtilClient: { getMinecraft: () => mc },
		MCWrapperClient: { getPlayer: () => player },
		NGTLog: {
			debug: (s) => diagnostics.push(s),
			sendChatMessage: () => {},
		},
		NGTOBuilderUtil: {
			sendJsonData: (d, k, r) =>
				d.setString(k, JSON.stringify(r).split(",").join("☆"), 1),
			getJsonData: (d, k) => {
				try {
					return JSON.parse(
						String(d.getString(k)).split("☆").join(","),
					);
				} catch (_) {
					return null;
				}
			},
			resetJsonData: (d, k) => d.setString(k, "", 1),
		},
		GuiScreen: function () {},
		Java: {
			extend: (type, overrides) =>
				function () {
					this.field_146294_l = viewport.width;
					this.field_146295_m = viewport.height;
					Object.assign(this, overrides);
				},
		},
		SRBXToolGui: {
			retryRendering: () => true,
			renderWheel: (value, choose) => {
				selected = choose(...context.getScaledGuiSize(mc));
			},
		},
		[alias]: { SRBXApiCompat: compat },
	});
	require("./key_binding_test_support.cjs")(context);
	vm.runInContext(catalog, context);
	const guiSizeSource = read("SRBXToolGui");
	const guiSizeStart = guiSizeSource.indexOf("function getScaledGuiSize(");
	vm.runInContext(
		"var guiSizeDiagnosticKey = '';" +
			guiSizeSource.slice(
				guiSizeStart,
				guiSizeSource.indexOf("\n}", guiSizeStart) + 2,
			),
		context,
	);
	vm.runInContext(
		read("SRBXVersionGuard").replace(
			/^var \w+ = Packages\.[^;]+;\r?\n/gm,
			"",
		),
		context,
	);
	const wheel = read("SRBXToolWheel");
	vm.runInContext(wheel.slice(wheel.indexOf("var wheelActive =")), context);
	const server = read("SRBXToolSwitchServer");
	vm.runInContext(
		server.slice(server.indexOf("var SRBXToolSwitchServer =")),
		context,
	);
	return {
		values,
		diagnostics,
		held,
		data,
		entity,
		player,
		mc,
		compat,
		context,
		advance: (ms) => {
			clock += ms;
		},
		open() {
			held.add(15);
			assert(context.SRBXToolWheel.update(entity, true));
			return mc.field_71462_r;
		},
		selected: () => selected,
		focused: () => focused,
		model: () => model,
		setRider(value) {
			rider = value;
		},
	};
}
// GUI scale and FontRenderer's Unicode flag need not agree (custom fonts/mods).
// Both hover and click must use the exact space in which GuiScreen draws.
for (const [displayWidth, displayHeight] of [
	[1366, 768],
	[1920, 1080],
]) {
	for (const guiScale of [0, 1, 2, 3, 4]) {
		for (const unicode of [false, true]) {
			let scale = 1;
			while (
				scale < (guiScale || 1000) &&
				displayWidth / (scale + 1) >= 320 &&
				displayHeight / (scale + 1) >= 240
			)
				scale++;
			if (unicode && scale > 1 && scale % 2) scale--;
			const width = Math.ceil(displayWidth / scale),
				height = Math.ceil(displayHeight / scale);
			const s = setup(false, {
				displayWidth,
				displayHeight,
				guiScale,
				width,
				height,
				fontUnicode: !unicode,
			});
			const screen = s.open(),
				cx = width / 2,
				cy = height / 2;
			screen.func_73863_a(cx, cy, 0);
			assert.equal(
				s.selected(),
				0,
				"Physical center stays neutral with mismatched font scale",
			);
			assert.deepEqual(Array.from(s.context.getScaledGuiSize(s.mc)), [
				width,
				height,
			]);
			const radius = s.context.wheelLayout(width, height).label;
			for (let i = 0; i < s.context.SRBX_TOOLS.length; i++) {
				const angle = (i * Math.PI * 2) / s.context.SRBX_TOOLS.length;
				screen.func_73863_a(
					cx + Math.sin(angle) * radius,
					cy - Math.cos(angle) * radius,
					0,
				);
				assert.equal(s.selected(), i, "Hover matches the drawn sector");
			}
			const before = s.diagnostics.length;
			s.context.getScaledGuiSize(s.mc);
			assert.equal(
				s.diagnostics.length,
				before,
				"Sizing diagnostic is not repeated each frame",
			);
			// Resize while open. Vanilla updates screen dimensions and input coordinates.
			screen.field_146294_l = width + 20;
			screen.field_146295_m = height + 10;
			screen.func_73863_a(cx + 10, cy + 5, 0);
			assert.equal(s.selected(), 0, "Resize keeps the center neutral");
			const angle = (3 * Math.PI * 2) / s.context.SRBX_TOOLS.length;
			const x = cx + 10 + Math.sin(angle) * radius;
			const y = cy + 5 - Math.cos(angle) * radius;
			screen.func_73863_a(x, y, 0);
			assert.equal(s.selected(), 3);
			screen.func_73864_a(x, y, 0);
			assert.equal(
				switchTarget(s),
				s.context.SRBX_TOOLS[3].model,
				"Click applies the same sector as hover after resize",
			);
		}
	}
}
for (const delayed of [false, true]) {
	const s = setup(delayed);
	for (let i = 0; i < 100; i++) {
		const screen = s.open();
		screen.func_73863_a(200, 150, 0);
		s.held.clear();
		screen.func_73876_c();
		assert.equal(s.mc.field_71462_r, null);
		assert.equal(switchTarget(s), undefined);
		s.context.SRBXToolWheel.update(s.entity, true);
		s.context.SRBXToolWheel.update(s.entity, true);
		assert.equal(
			s.values.srbxWheelInputBlocked,
			false,
			"Center release clears the local latch before the server echoes it",
		);
		// Re-render before the next Tab press, without a network response.
		s.context.SRBXToolWheel.update(s.entity, true);
		assert.equal(s.context.SRBXToolWheel.inputBlocked(), false);
	}
}
let s = setup();
assert.equal(s.context.SRBX_TOOLS.length, 11);
assert.equal(s.context.toolIndex("SuperRailBuilderX_RailDelete"), 9);
assert.equal(s.context.toolIndex("SuperRailBuilderX_RailLocking"), 10);
assert.equal(s.context.toolIndex("SuperRailBuilderX_PlatformBuilder"), 8);
assert.equal(s.context.toolIndex("SuperRailBuilderX_builder2"), 1);
for (let i = 0; i < s.context.SRBX_TOOLS.length; i++) {
	const a = (i * Math.PI * 2) / s.context.SRBX_TOOLS.length;
	assert.equal(
		s.context.wheelIndex(Math.sin(a) * 100, -Math.cos(a) * 100, 3),
		i,
	);
}
assert.equal(s.context.wheelIndex(0, 0, 4), 4);
let screen = s.open();
assert.equal(screen.func_73868_f(), false, "Multiplayer keeps running");
assert.equal(switchTarget(s), undefined, "TAB press does not switch");
screen.func_73863_a(200, 150, 0);
screen.func_73869_a("", 203);
screen.func_73863_a(200, 150, 0);
assert.equal(s.selected(), 10, "Left wraps to the last tool");
screen.func_73869_a("", 205);
screen.func_73863_a(200, 150, 0);
assert.equal(s.selected(), 0, "Right wraps to the first tool");
screen.func_73869_a("", 205);
screen.func_73863_a(200, 150, 0);
assert.equal(s.selected(), 1, "Stationary mouse preserves arrow selection");
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	true,
	"Wheel blocks tool input",
);
s.held.delete(15);
screen.func_73876_c();
assert.equal(switchTarget(s), "SuperRailBuilderX_builder2");
assert.equal(s.mc.field_71462_r, null);
assert.equal(s.focused(), 1);
assert(s.context.SRBXToolSwitchServer.update(s.entity, s.player));
assert.equal(s.model(), "SuperRailBuilderX_builder2");
assert.equal(switchTarget(s), "");
assert.equal(s.values.srbxToolSwitchResult, "ok");
assert.equal(
	s.context.SRBXToolSwitchServer.update(s.entity, s.player),
	false,
	"One request only",
);
s = setup();
screen = s.open();
screen.func_73863_a(299, 164, 0);
assert.equal(s.selected(), 3, "Mouse selects clockwise rail mover sector");
s.held.delete(15);
screen.func_73876_c();
assert.equal(switchTarget(s), "SuperRailBuilderX_RailMover");
s = setup();
screen = s.open();
screen.func_73864_a(299, 164, 1);
assert.equal(s.mc.field_71462_r, screen, "Right click does not confirm");
screen.func_73864_a(299, 164, 0);
assert.equal(
	switchTarget(s),
	"SuperRailBuilderX_RailMover",
	"Left click chooses the click coordinates before another draw",
);
assert.equal(s.mc.field_71462_r, null);
screen.func_73864_a(200, 50, 0);
screen.func_73876_c();
assert.equal(s.focused(), 1, "Click and release cannot decide twice");
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	false,
	"Held TAB after click cannot reopen",
);
assert(s.context.SRBXToolWheel.inputBlocked());
s = setup();
s.compat.getToolModel = () => "SuperRailBuilderX_CantFormatter";
screen = s.open();
screen.func_73863_a(299, 164, 0);
assert.equal(s.selected(), 3);
screen.func_73863_a(205, 155, 0);
assert.equal(
	s.selected(),
	5,
	"Returning to the hole selects the original tool",
);
s.held.clear();
screen.func_73876_c();
assert.equal(
	switchTarget(s),
	undefined,
	"Center release leaves the tool unchanged",
);
s = setup();
screen = s.open();
screen.func_73869_a("", 205);
screen.func_73864_a(200, 150, 0);
assert.equal(
	switchTarget(s),
	undefined,
	"Clicking the hole cancels even after arrow selection",
);
for (const [width, height] of [
	[320, 240],
	[400, 300],
	[1920, 1080],
]) {
	const layout = s.context.wheelLayout(width, height);
	assert.equal(s.context.wheelIndex(layout.inner, 0, 4, layout.inner), 4);
	assert.equal(
		s.context.wheelIndex(layout.inner + 0.01, 0, 4, layout.inner),
		Math.round(s.context.SRBX_TOOLS.length / 4),
	);
}
s = setup();
s.values.srbxWheelInputBlocked = true;
s.context.Mouse.isButtonDown = () => true;
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	false,
	"New renderer waits for held mouse buttons",
);
assert(
	s.context.SRBXToolWheel.inputBlocked(),
	"mouse release fence blocks editing but keeps HUD rendering",
);
assert.equal(s.mc.field_71462_r, null);
s.context.Mouse.isButtonDown = () => false;
assert.equal(s.context.SRBXToolWheel.update(s.entity, true), false);
assert.equal(s.values.srbxWheelInputBlocked, false);
s = setup();
screen = s.open();
screen.func_73869_a("", 1);
assert.equal(switchTarget(s), undefined, "ESC cancels");
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	false,
	"Held TAB after cancel cannot reopen",
);
s.held.clear();
assert.equal(s.context.SRBXToolWheel.update(s.entity, true), false);
s = setup();
screen = s.open();
s.entity.field_70128_L = true;
screen.func_73876_c();
assert.equal(s.mc.field_71462_r, null);
assert.equal(switchTarget(s), undefined);
s = setup();
s.values.railPositionMove = stampSwitch("pending");
s.held.add(15);
assert(s.context.SRBXToolWheel.update(s.entity, true));
assert.equal(s.mc.field_71462_r, null);
for (const [target, status, busy, owner] of [
	["outside_pack", "invalid_tool", false, true],
	["SuperRailBuilderX_CantFormatter", "busy", true, true],
	["SuperRailBuilderX_CantFormatter", "invalid_mount", false, false],
]) {
	s = setup();
	s.values.srbxToolSwitchRequest = stampSwitch(target);
	if (busy) s.values.railPositionMove = stampSwitch("pending");
	if (!owner) s.setRider({ func_145782_y: () => 99 });
	assert.equal(
		s.context.SRBXToolSwitchServer.update(s.entity, s.player),
		false,
	);
	assert.equal(s.values.srbxToolSwitchResult, status);
	assert.equal(s.model(), "SuperRailBuilderX_builder1");
}
// Java-backed strings and separate wrappers for the same world entity.
s = setup();
s.values.hostPlayerEntityId = new String("7");
s.values.srbxToolSwitchRequest = stampSwitch(
	new String("SuperRailBuilderX_builder2"),
);
s.setRider({ func_145782_y: () => 7 });
assert(s.context.SRBXToolSwitchServer.update(s.entity, s.player));
assert.equal(s.values.srbxToolSwitchResult, "ok");
assert.equal(s.model(), "SuperRailBuilderX_builder2");
s = setup();
s.values.hostPlayerEntityId = "99";
s.values.srbxToolSwitchRequest = stampSwitch("SuperRailBuilderX_builder2");
assert.equal(s.context.SRBXToolSwitchServer.update(s.entity, s.player), false);
assert.equal(s.values.srbxToolSwitchResult, "invalid_owner");
s = setup();
s.setRider(null);
s.values.srbxToolSwitchRequest = stampSwitch("SuperRailBuilderX_builder2");
assert.equal(s.context.SRBXToolSwitchServer.update(s.entity, s.player), false);
assert.equal(s.values.srbxToolSwitchResult, "invalid_mount");
// 1.12.2/AE follows by position and deliberately has no vehicle mount.
s = setup();
s.compat.usesMountedToolHost = () => false;
s.setRider(null);
s.values.srbxToolSwitchRequest = stampSwitch("SuperRailBuilderX_builder2");
assert(s.context.SRBXToolSwitchServer.update(s.entity, s.player));
assert.equal(s.values.srbxToolSwitchHost, "7");
assert.equal(s.context.SRBXToolSwitchServer.restoreHost(s.entity), s.player);
assert.equal(s.values.srbxToolSwitchHost, "");
assert.equal(s.context.SRBXToolSwitchServer.restoreHost(s.entity), null);
for (const [pending, owner, ended] of [
	["7", "99", false],
	["7", "7", true],
	["invalid", "invalid", false],
	["99", "99", false],
]) {
	s = setup();
	s.values.srbxToolSwitchHost = pending;
	s.values.hostPlayerEntityId = owner;
	s.values.isEndEdit = ended;
	assert.equal(s.context.SRBXToolSwitchServer.restoreHost(s.entity), null);
	assert.equal(s.values.srbxToolSwitchHost, "");
}
s = setup();
s.compat.usesMountedToolHost = () => false;
s.setRider({ func_145782_y: () => 99 });
s.values.srbxToolSwitchRequest = stampSwitch("SuperRailBuilderX_builder2");
assert.equal(s.context.SRBXToolSwitchServer.update(s.entity, s.player), false);
assert.equal(s.values.srbxToolSwitchResult, "invalid_mount");
for (const status of ["missing_model", "internal_error"]) {
	s = setup();
	s.values.srbxToolSwitchRequest = stampSwitch(
		"SuperRailBuilderX_CantFormatter",
	);
	s.compat.switchToolModel = () => {
		if (status === "internal_error") throw Error("missing");
		return false;
	};
	assert.equal(
		s.context.SRBXToolSwitchServer.update(s.entity, s.player),
		false,
	);
	assert.equal(s.values.srbxToolSwitchResult, status);
	assert.equal(s.values.srbxToolSwitchHost, "");
}
for (const visible of [false, "throw"]) {
	s = setup();
	screen = s.open();
	s.context.SRBXToolGui.renderWheel = () => {
		if (visible === "throw") throw Error("GL");
		return false;
	};
	screen.func_73863_a(200, 150, 0);
	assert.equal(
		s.mc.field_71462_r,
		null,
		"Invisible/failed menu cancels safely",
	);
	assert.equal(switchTarget(s), undefined);
}
for (const tool of [
	"builder1",
	"rail_splitter",
	"rail_mover",
	"double_track_copy",
	"cant_formatter",
	"branch_builder",
]) {
	assert(
		read("render_" + tool).includes("SRBXToolWheel.update("),
		tool + " client hook",
	);
	assert(
		read("server_" + tool).includes("SRBXToolSwitchServer.update("),
		tool + " server hook",
	);
	assert(
		read("server_" + tool).includes("SRBXToolSwitchServer.restoreHost("),
		tool + " host handoff",
	);
}
assert(
	!read("SRBXToolWheel").includes("mc.displayGuiScreen("),
	"Close and open calls use runtime SRG names",
);
const gui = read("SRBXToolGui");
assert(
	!gui.includes("Gui.drawRect("),
	"Wheel rectangles use runtime SRG names",
);
// Version failures stop tool input, keep Q exit available and refuse legacy wheel requests.
for (const version of ["0.3.2", ""]) {
	s = setup();
	s.values.srbxServerVersion = version;
	s.held.add(15);
	assert.equal(s.context.SRBXToolWheel.update(s.entity, true), true);
	assert.equal(s.mc.field_71462_r, null);
	assert.equal(s.values.srbxToolSwitchRequest, undefined);
	s.context.Keyboard.KEY_Q = 16;
	s.held.add(16);
	assert(s.context.SRBXToolWheel.update(s.entity, true));
	assert.equal(s.values.isEndEdit, true);
}
s = setup();
s.values.srbxToolSwitchRequest = "SuperRailBuilderX_builder2";
assert(s.context.SRBXToolSwitchServer.update(s.entity, s.player));
assert.equal(s.model(), "SuperRailBuilderX_builder1");
assert.equal(s.values.srbxToolSwitchRequest, "");
assert.equal(s.values.srbxToolSwitchResult, "version_unverified");
const releaseWheel = (s) => {
	s.held.clear();
	s.context.SRBXToolWheel.update(s.entity, true);
	s.context.SRBXToolWheel.update(s.entity, true);
};
s = setup();
for (let i = 0; i < 100; i++) {
	const old = s.open();
	old.func_73869_a("", 1);
	releaseWheel(s);
	const next = s.open();
	old.func_73863_a(300, 160, 0);
	old.func_73876_c();
	old.func_73869_a("", 205);
	old.func_73864_a(300, 160, 0);
	old.func_146281_b();
	assert.strictEqual(
		s.mc.field_71462_r,
		next,
		"late closed-screen callbacks cannot close the replacement wheel",
	);
	assert.equal(
		switchTarget(s),
		undefined,
		"rapid open/close must not send a stale selection",
	);
	next.func_73869_a("", 1);
	releaseWheel(s);
}
s = setup();
screen = s.open();
const foreign = { func_146281_b() {} };
s.mc.func_147108_a(foreign);
screen.func_73863_a(300, 160, 0);
screen.func_73876_c();
screen.func_146281_b();
assert.strictEqual(
	s.mc.field_71462_r,
	foreign,
	"external GuiScreen is not closed by the wheel cleanup",
);
assert.equal(s.focused(), 0, "external screen retains focus");
s.mc.field_71462_r = null;
releaseWheel(s);
assert(s.open());
s = setup();
screen = s.open();
s.mc.field_71462_r = null;
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	false,
	"lost GuiScreen clears phantom active state",
);
releaseWheel(s);
assert(s.open());
s = setup();
screen = s.open();
const display = s.mc.func_147108_a;
s.mc.func_147108_a = () => {
	throw Error("temporary close failure");
};
screen.func_73869_a("", 1);
assert.equal(
	s.mc.field_71462_r,
	null,
	"failed close detaches only the owned screen",
);
s.mc.func_147108_a = display;
s.advance(300);
releaseWheel(s);
assert(s.open());
s = setup();
const extend = s.context.Java.extend;
s.context.Java.extend = () => {
	throw Error("temporary open failure");
};
assert.equal(s.open(), null);
s.context.Java.extend = extend;
s.advance(300);
releaseWheel(s);
assert(s.open(), "open failure can recover without ending tool");
s = setup();
s.context.Mouse.setCursorPosition = () => {
	throw Error("cursor temporarily unavailable");
};
assert(s.open(), "cursor centering failure must not disable the wheel");
s = setup();
screen = s.open();
const drawWheel = s.context.SRBXToolGui.renderWheel;
let recoveries = 0;
s.context.SRBXToolGui.retryRendering = () => {
	recoveries++;
	return true;
};
s.context.SRBXToolGui.renderWheel = () => {
	throw Error("temporary draw failure");
};
screen.func_73863_a(200, 150, 0);
assert.equal(s.mc.field_71462_r, null);
s.context.SRBXToolWheel.update(s.entity, true);
assert.equal(recoveries, 0, "retry is bounded by cooldown");
s.advance(300);
s.context.Mouse.isButtonDown = () => true;
assert.equal(
	s.context.SRBXToolWheel.update(s.entity, true),
	false,
	"recovery does not suppress the HUD",
);
assert.equal(recoveries, 1);
assert(s.context.SRBXToolWheel.inputBlocked());
s.context.Mouse.isButtonDown = () => false;
s.context.SRBXToolGui.renderWheel = drawWheel;
releaseWheel(s);
assert(s.open(), "draw failure can recover without ending tool");
{
	const remapped = setup();
	remapped.context.SRBX_KEY_BINDINGS.wheel.keys.open.key = "G";
	remapped.context.SRBX_KEY_BINDINGS.wheel.keys.previous.key = "P";
	remapped.held.add(15);
	assert.strictEqual(
		remapped.context.SRBXToolWheel.update(remapped.entity, true),
		false,
	);
	remapped.held.add(34);
	assert(remapped.context.SRBXToolWheel.update(remapped.entity, true));
	const configuredScreen = remapped.mc.field_71462_r;
	configuredScreen.func_73869_a("", 203);
	configuredScreen.func_73863_a(200, 150, 0);
	assert.equal(remapped.selected(), 0, "old navigation key is inactive");
	configuredScreen.func_73869_a("", 25);
	configuredScreen.func_73863_a(200, 150, 0);
	assert.equal(remapped.selected(), 10, "configured navigation key works");
	remapped.held.delete(15);
	configuredScreen.func_73876_c();
	assert.strictEqual(
		remapped.mc.field_71462_r,
		configuredScreen,
		"old opener release does not close wheel",
	);
	remapped.held.delete(34);
	configuredScreen.func_73876_c();
	assert.strictEqual(
		remapped.mc.field_71462_r,
		null,
		"configured opener release closes wheel",
	);
}
console.log(
	"Tool wheel mouse/arrows/release/cancel/input isolation and server ownership/busy/model guards passed",
);
