const fs = require("fs"),
	vm = require("vm");
module.exports = function installKeys(context) {
	const codes = {
		NONE: 0,
		TAB: 15,
		Q: 16,
		U: 22,
		I: 23,
		O: 24,
		P: 25,
		RETURN: 28,
		LCONTROL: 29,
		G: 34,
		H: 35,
		J: 36,
		K: 37,
		L: 38,
		Z: 44,
		C: 46,
		RCONTROL: 157,
		UP: 200,
		LEFT: 203,
		RIGHT: 205,
		DOWN: 208,
		ESCAPE: 1,
	};
	context.Keyboard ||= { isKeyDown: () => false };
	for (const [name, code] of Object.entries(codes))
		context.Keyboard["KEY_" + name] ??= code;
	context.Keyboard.getKeyIndex ||= (name) =>
		context.Keyboard["KEY_" + name] ?? 0;
	context.Keyboard.getKeyName ||= (code) =>
		Object.keys(codes).find((n) => codes[n] === code) || "NONE";
	context.System ||= { currentTimeMillis: () => 1 };
	context.NGTLog ||= { debug: () => {} };
	for (const file of [
		"superrailbuilderx/SRBXKeyBindings",
		"lib_srbxtoolkit_1_0/lib_InputManager",
		"superrailbuilderx/SRBXInputManager",
	])
		vm.runInContext(
			fs
				.readFileSync(
					"dist/assets/minecraft/scripts/" + file + ".js",
					"utf8",
				)
				.replace(
					/^var (Keyboard|System|NGTLog) = Packages[^;]+;/gm,
					"",
				),
			context,
		);
};
