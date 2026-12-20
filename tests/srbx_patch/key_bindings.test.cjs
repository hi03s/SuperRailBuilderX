const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const codes = {
	NONE: 0,
	H: 35,
	Q: 16,
	G: 34,
	C: 46,
	P: 25,
	O: 24,
	RETURN: 28,
	Z: 44,
	F6: 64,
	F7: 65,
	F8: 66,
	LCONTROL: 29,
	RCONTROL: 157,
	LSHIFT: 42,
	LEFT: 203,
	RIGHT: 205,
	UP: 200,
	DOWN: 208,
	TAB: 15,
	I: 23,
	J: 36,
	K: 37,
	L: 38,
	U: 22,
};
const pressed = new Set(),
	diagnostics = [];
let now = 100;
const Keyboard = {
	getKeyIndex: (name) => codes[name] || 0,
	getKeyName: (code) =>
		Object.keys(codes).find((name) => codes[name] === code) || "NONE",
	isKeyDown: (code) => pressed.has(code),
};
for (const [name, code] of Object.entries(codes))
	Keyboard["KEY_" + name] = code;
const context = vm.createContext({
	Packages: {
		org: { lwjgl: { input: { Keyboard } } },
		java: { lang: { System: { currentTimeMillis: () => now } } },
		jp: {
			ngt: {
				ngtlib: {
					io: { NGTLog: { debug: (line) => diagnostics.push(line) } },
				},
			},
		},
	},
});
for (const file of [
	"superrailbuilderx/SRBXKeyBindings.js",
	"lib_srbxtoolkit_1_0/lib_InputManager.js",
	"superrailbuilderx/SRBXInputManager.js",
])
	vm.runInContext(
		fs.readFileSync("dist/assets/minecraft/scripts/" + file, "utf8"),
		context,
	);
const config = context.SRBX_KEY_BINDINGS,
	Manager = context.SRBXInputManager;
const hold = (...names) => {
	pressed.clear();
	names.forEach((name) => pressed.add(codes[name]));
};
config.delete.keys.clear.key = "F6";
const remove = new Manager("delete"),
	locking = new Manager("locking");
remove.registerAction("clear", "clear selection");
locking.registerAction("clear", "clear locking selection");
hold("F6");
remove.update();
locking.update();
assert(remove.pressed("clear"));
assert(!locking.down("clear"));
assert.strictEqual(remove.label("clear"), "[F6]");
assert.strictEqual(remove.getDescription("clear"), "[F6] clear selection");
remove.update();
assert(!remove.pressed("clear"));
assert(remove.down("clear"));
now += 500;
assert(remove.held("clear", 450));
hold();
remove.update();
assert(remove.released("clear"));
assert(!remove.held("clear", 1));
hold("C");
remove.update();
locking.update();
assert(!remove.down("clear"));
assert(locking.pressed("clear"));

config.builder2.option = "LSHIFT";
config.builder2.keys.radiusIncrease = { key: "F7", option: false };
config.builder2.keys.radiusIncreaseFast = { key: "F8", option: true };
const builder = new Manager("builder2");
builder.registerAction("radiusIncrease", "radius");
builder.registerAction("radiusIncreaseFast", "fast radius");
hold("F7");
assert(builder.isHeld("radiusIncrease"));
assert(builder.physicalDown("radiusIncrease"));
hold("F7", "LSHIFT");
assert(!builder.isHeld("radiusIncrease"));
assert(builder.physicalDown("radiusIncrease"));
hold("F8", "LSHIFT");
assert(builder.isHeld("radiusIncreaseFast"));
builder.update();
assert(builder.pressed("radiusIncreaseFast"));
assert.strictEqual(builder.label("radiusIncreaseFast"), "[LSHIFT+F8]");
assert.strictEqual(builder.optionLabel(), "LSHIFT");
hold("F8", "LCONTROL");
assert(!builder.isHeld("radiusIncreaseFast"));
config.cant.keys.speedUp = { key: "F6" };
const cant = new Manager("cant");
cant.registerAction("speedUp", "speed");
hold("F6", "LCONTROL");
assert(cant.isHeld("speedUp"));
cant.update();
assert(cant.down("speedUp"));

for (const configured of ["LCONTROL", "RCONTROL"]) {
	config.mover.option = configured;
	const mover = new Manager("mover");
	mover.registerAction("undo", "undo");
	for (const control of ["LCONTROL", "RCONTROL"]) {
		hold("Z", control);
		assert(mover.downOptionKey());
		mover.update();
		assert(mover.pressed("undo"));
		hold();
		mover.update();
		assert(mover.released("undo"));
	}
}
config.delete.keys.clear = { key: "NONE", option: false };
config.delete.keys.apply = { key: "INVALID_KEY", option: false };
const invalid = new Manager("delete");
const warningCount = diagnostics.length;
invalid.registerAction("clear", "clear");
invalid.registerAction("apply", "apply");
for (let i = 0; i < 3; i++) {
	hold("NONE");
	invalid.update();
	assert(!invalid.down("clear"));
	assert(!invalid.isHeld("clear"));
	assert(!invalid.down("apply"));
	assert(!invalid.isHeld("apply"));
}
assert.strictEqual(invalid.label("clear"), "[NONE]");
assert.strictEqual(
	diagnostics.length - warningCount,
	1,
	"invalid key must log once; NONE is intentional",
);
console.log(
	"Tool key bindings: isolation, independent actions, modifier, Ctrl, edges, repeat, labels and disabled keys passed",
);
