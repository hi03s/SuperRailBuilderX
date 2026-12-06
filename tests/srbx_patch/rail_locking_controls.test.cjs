const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root =
	process.env.SRBX_TEST_DIST ||
	"dist/assets/minecraft/scripts/superrailbuilderx/";
const client = fs.readFileSync(root + "render_rail_locking.js", "utf8");
const server = fs.readFileSync(root + "server_rail_locking.js", "utf8");
assert(client.includes('keys.register("clear", Keyboard.KEY_C'));
for (const color of ["ff66aa", "99cc33", "cc3377", "668800", "ff3333"])
	assert(client.includes('"' + color + '"'), "locking color " + color);
assert(client.includes("icon_locking.png"));
assert(server.includes("railLockingRequest"));
assert(server.includes("SRBXRailProtection.toggle"));

function fn(source, name) {
	const start = source.indexOf("function " + name + "(");
	assert(start >= 0, name);
	return source.slice(start, source.indexOf("\n}", start) + 2);
}

let current = {
	selected: [
		{ railKey: "switch", mapIndex: 0 },
		{ railKey: "switch", mapIndex: 1 },
	],
	awaiting: false,
};
const pressed = {},
	down = {};
const entity = {
	getResourceState: () => ({
		getDataMap: () => ({
			setBoolean: () => {},
			setString: () => {},
			getString: () => "",
		}),
	}),
};
const context = vm.createContext({
	state: () => current,
	keys: { pressed: (key) => !!pressed[key], down: (key) => !!down[key] },
	candidate: () => ({ core: [1, 2, 3], railKey: "switch", mapIndex: 0 }),
	result: () => {},
	help: () => {},
	send: () => {},
});
vm.runInContext(fn(client, "selectionKey"), context);
vm.runInContext(fn(client, "input"), context);
pressed.clear = true;
context.input(entity, {}, 0, false, false);
pressed.clear = false;
assert.equal(current.selected.length, 0, "C clears all RailMap selections");
context.input(entity, {}, 0, true, false);
assert.equal(current.selected.length, 1, "selection resumes after clear");

let toggles = 0;
const core = {};
const api = {
	getWorld: () => ({ isRemote: false }),
	getPlayerPosition: () => [0, 0, 0],
	getRailCoreAt: () => core,
	getRailPositionCandidateKey: () => "switch",
	getRailMapsForTool: () => [{}, {}],
	getRailCorePos: () => [1, 2, 3],
};
const protection = {
	isExternallyLocked: () => false,
	capture: () => null,
	toggle: () => {
		toggles++;
		return "locked";
	},
	restore: () => {},
};
const serverContext = vm.createContext({
	SRBXApiCompat: api,
	SRBXRailProtection: protection,
	MAX_TARGETS: 256,
	MAX_DISTANCE: 64,
	integer: (value) => isFinite(value) && Math.floor(value) === value,
});
for (const alias of server.match(/RTMX_COMPAT_\w+/g) || [])
	serverContext[alias] = { SRBXApiCompat: api };
vm.runInContext(fn(server, "process"), serverContext);
const status = serverContext.process(
	{},
	{},
	{
		action: "toggle",
		targets: [
			{ core: [1, 2, 3], railKey: "switch", mapIndex: 0 },
			{ core: [1, 2, 3], railKey: "switch", mapIndex: 1 },
		],
	},
);
assert.equal(status, "ok");
assert.equal(toggles, 1, "a switch core toggles once for both RailMaps");
console.log("Rail locking controls and core-level toggle passed");
