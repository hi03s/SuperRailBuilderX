const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const base = "dist/assets/minecraft/scripts/";
const read = (name) => fs.readFileSync(base + name + ".js", "utf8");
const stripImports = (source) =>
	source.replace(/^var \w+ = Packages[^;]+;/gm, "");
let boot = true,
	keyCalls = 0;
const held = new Set();
const codes = {
	NONE: 0,
	LCONTROL: 29,
	RCONTROL: 157,
	C: 46,
	RETURN: 28,
	TAB: 15,
};
const keyboard = {
	KEY_NONE: 0,
	KEY_LCONTROL: 29,
	KEY_RCONTROL: 157,
	getKeyIndex(name) {
		if (boot) throw Error("LWJGL accessed during model loading");
		keyCalls++;
		return codes[name] || 0;
	},
	isKeyDown(code) {
		if (boot) throw Error("keyboard polled during model loading");
		return held.has(code);
	},
	getKeyName: (code) =>
		Object.keys(codes).find((n) => codes[n] === code) || "NONE",
};
const context = vm.createContext({
	Keyboard: keyboard,
	System: { currentTimeMillis: () => 100 },
	NGTLog: { debug: () => {} },
});
for (const name of [
	"superrailbuilderx/SRBXKeyBindings",
	"lib_srbxtoolkit_1_0/lib_InputManager",
	"superrailbuilderx/SRBXInputManager",
	"superrailbuilderx/SRBXToolWheel",
])
	assert.doesNotThrow(() =>
		vm.runInContext(stripImports(read(name)), context),
	);
const manager = new context.SRBXInputManager("delete");
assert.doesNotThrow(() => manager.registerAction("clear", "clear selection"));
assert.doesNotThrow(() =>
	context.SRBXInputManager.forModel("SuperRailBuilderX_builder2"),
);
assert.strictEqual(
	keyCalls,
	0,
	"constructor/registration/class evaluation must not resolve native keys",
);
assert.strictEqual(
	context.SRBXToolWheel.keys,
	null,
	"wheel input manager remains lazy during model loading",
);
boot = false;
held.add(codes.C);
manager.update();
assert(
	manager.pressed("clear"),
	"key settings remain usable once input starts",
);
assert(keyCalls > 0);
assert.strictEqual(manager.label("clear"), "[C]");
held.clear();
manager.update();
assert(manager.released("clear"));

// Execute a real model init with key APIs still blocked. A native model error
// must retain its identity and never emit a false init_complete marker.
const initSource = read("superrailbuilderx/render_rail_delete");
const initStart = initSource.indexOf("function init(");
const initBody = initSource.slice(
	initStart,
	initSource.indexOf("\n}", initStart) + 2,
);
const phases = [];
context.SRBXStartupDiagnostics = {
	mark: (_script, stage) => phases.push(stage),
	failed: (_script, error) => phases.push(error),
};
context.Parts = function (name) {
	this.name = name;
};
const nativeFailure = Error("native model initialization unavailable");
context.renderer = {
	registerParts() {
		throw nativeFailure;
	},
};
vm.runInContext(initBody, context);
boot = true;
assert.throws(
	() => context.init({}, {}),
	(error) => error === nativeFailure,
);
assert.deepStrictEqual(phases, ["init_begin", nativeFailure]);
phases.length = 0;
context.renderer.registerParts = (part) => part;
assert.doesNotThrow(() => context.init({}, {}));
assert.deepStrictEqual(phases, ["init_begin", "init_complete"]);
boot = false;

const diagnostic = read("superrailbuilderx/SRBXStartupDiagnostics");
const logs = [];
const diagContext = vm.createContext({
	NGTLog: { debug: (s) => logs.push(s) },
	Thread: { currentThread: () => ({ getName: () => "model-loader-test" }) },
});
vm.runInContext(stripImports(diagnostic), diagContext);
assert(
	logs.some(
		(s) =>
			s.includes("dependencies_begin") && s.includes("model-loader-test"),
	),
);
diagContext.NGTLog.debug = () => {
	throw Error("logger unavailable");
};
assert.doesNotThrow(() =>
	diagContext.SRBXStartupDiagnostics.mark("render_builder1", "init_begin"),
);
assert.doesNotThrow(() =>
	diagContext.SRBXStartupDiagnostics.failed(
		"render_builder1",
		Error("initialization failed"),
	),
);
assert.doesNotThrow(() =>
	diagContext.SRBXStartupDiagnostics.failed("render_builder1", {
		toString() {
			throw Error("exception formatting unavailable");
		},
	}),
);
assert(
	!/new\s+(Thread|Timer)|setInterval\s*\(|setTimeout\s*\(|getWorldCores|loadedTileEntityList/.test(
		diagnostic,
	),
	"startup diagnostics must not add workers, timers or world scans",
);
const roots = fs
	.readdirSync(base + "superrailbuilderx")
	.filter(
		(n) =>
			/^render_.*\.js$/.test(n) ||
			/^server_(?!TrainDebug).*\.js$/.test(n),
	);
assert.strictEqual(roots.filter((n) => n.startsWith("render_")).length, 9);
assert.strictEqual(roots.filter((n) => n.startsWith("server_")).length, 10);
for (const root of roots) {
	const source = read("superrailbuilderx/" + root.slice(0, -3));
	assert.strictEqual(
		/\/\/include <([^>]+)>/.exec(source)?.[1],
		"scripts/superrailbuilderx/SRBXStartupDiagnostics.js",
		root + " first include",
	);
	assert(
		source.includes('"evaluated"'),
		root + " evaluation completion marker",
	);
	if (root.startsWith("render_")) {
		assert(source.includes('"init_begin"'), root + " init begin");
		assert(source.includes('"init_complete"'), root + " init complete");
		assert(
			source.includes("SRBXStartupDiagnostics.failed("),
			root + " guarded init failure marker",
		);
	}
}
console.log(
	"Startup loading: deferred native key access, first-stage diagnostics, guarded logger and bounded markers passed",
);
