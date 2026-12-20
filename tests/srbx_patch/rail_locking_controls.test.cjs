const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root =
	process.env.SRBX_TEST_DIST ||
	"dist/assets/minecraft/scripts/superrailbuilderx/";
const client = fs.readFileSync(root + "render_rail_locking.js", "utf8");
const server = fs.readFileSync(root + "server_rail_locking.js", "utf8");
// A wheel entry alone cannot spawn a tool: RTM needs the matching vehicle model.
const path = require("path");
const dist = path.resolve(root, "../../../..");
const model = JSON.parse(
	fs.readFileSync(
		path.join(dist, "json/ModelVehicle_SuperRailBuilderX_RailLocking.json"),
		"utf8",
	),
);
assert.equal(model.name, "SuperRailBuilderX_RailLocking");
assert.equal(
	model.model.rendererPath,
	"scripts/superrailbuilderx/render_rail_locking.js",
);
assert.equal(
	model.serverScriptPath,
	"scripts/superrailbuilderx/server_rail_locking.js",
);
assert.equal(
	model.buttonTexture,
	"textures/superrailbuilderx/button_locking.png",
);
assert.equal(
	model.customIconTexture,
	"textures/superrailbuilderx/icon_locking.png",
);
const assets = path.join(dist, "assets/minecraft");
for (const ref of [
	"models/" + model.model.modelFile,
	model.model.rendererPath,
	model.serverScriptPath,
	model.buttonTexture,
	model.customIconTexture,
	...model.model.textures.map((texture) => texture[1]),
])
	assert(
		fs.existsSync(path.join(assets, ref)),
		"Missing model resource: " + ref,
	);
for (const texture of model.model.textures)
	assert.equal(texture[1], "textures/superrailbuilderx/locking.png");
assert(client.includes('keys.registerAction("clear"'));
for (const color of ["ff66aa", "99cc33", "cc3377", "668800", "ff3333"])
	assert(client.includes('"' + color + '"'), "locking color " + color);
assert(client.includes("icon_locking.png"));
assert(server.includes("railLockingRequest"));
assert(server.includes("protection_verification_failed"));
assert(!server.includes("SRBXRailProtectionSession.run("));

const bindingContext = vm.createContext({});
vm.runInContext(
	fs.readFileSync(root + "SRBXKeyBindings.js", "utf8"),
	bindingContext,
);
assert.equal(bindingContext.SRBX_KEY_BINDINGS.locking.keys.clear.key, "C");
assert.equal(bindingContext.SRBX_KEY_BINDINGS.locking.keys.clear.option, false);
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
	getRailProtectionCores: (value) => [value],
};
const protection = {
	isExternallyLocked: () => false,
	capture: () =>
		toggles > 0
			? { getBoolean: () => true, func_74767_n: () => true }
			: null,
	protect: () => {
		toggles++;
	},
	remove: () => {
		toggles = 0;
	},
	toggle: () => {
		toggles++;
		return "locked";
	},
	restore: () => {},
};
const serverContext = vm.createContext({
	NGTLog: { debug: () => {} },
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

const sectionA = { pos: [1, 2, 3], locked: true };
const sectionB = { pos: [4, 2, 3], locked: true };
api.getRailCoreAt = () => sectionA;
api.getRailCorePos = (value) => value.pos || [1, 2, 3];
api.getRailProtectionCores = () => [sectionA, sectionB];
function nbt(value) {
	return value ? { getBoolean: () => true, func_74767_n: () => true } : null;
}
protection.capture = (value) => nbt(value.locked);
protection.protect = (value) => {
	value.locked = true;
};
protection.remove = (value) => {
	value.locked = false;
};
protection.restore = (value, saved) => {
	value.locked = !!saved;
};
const request = {
	action: "toggle",
	targets: [{ core: [1, 2, 3], railKey: "switch", mapIndex: 0 }],
};
assert.equal(serverContext.process({}, {}, request), "ok");
assert(!sectionA.locked && !sectionB.locked, "unlock every physical section");
sectionB.locked = true;
assert.equal(serverContext.process({}, {}, request), "ok");
assert(
	!sectionA.locked && !sectionB.locked,
	"partial protection is fully cleared",
);
assert.equal(serverContext.process({}, {}, request), "ok");
assert(sectionA.locked && sectionB.locked, "relock every section");
protection.remove = (value) => {
	if (value !== sectionB) value.locked = false;
};
assert.equal(serverContext.process({}, {}, request), "internal_error");
assert(
	sectionA.locked && sectionB.locked,
	"failed verification rolls back all sections",
);
api.getRailProtectionCores = (value) => [value];

// Execute the target-specific group resolver, not just a mocked group result.
const ts = require("../../node_modules/.pnpm/node_modules/typescript");
for (const target of ["kaizpatch", "appleextended"]) {
	const source = fs.readFileSync(
		`src/${target}/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts`,
		"utf8",
	);
	const start = source.indexOf("static getRailProtectionCores(");
	const end = source.indexOf("\n\tstatic ", start + 1);
	const method = source.slice(start, end);
	const ctx = vm.createContext({
		AppleExtendedRailCompat: { isSectionCore: () => true },
	});
	vm.runInContext(
		ts.transpileModule(
			`class Resolver { ${method} } globalThis.Resolver = Resolver;`,
			{ compilerOptions: { target: ts.ScriptTarget.ES2018 } },
		).outputText,
		ctx,
	);
	const resolver = ctx.Resolver;
	resolver.isSectionCore = () => true;
	resolver.getRailCorePos = (value) => value.pos;
	resolver.getRailPositionCandidateKey = () => "logical";
	const members = [sectionA, sectionB];
	resolver.getRailCoreAt = (world, x) =>
		members.find((member) => member.pos[0] === x);
	sectionA.getWorld = sectionA.getWorldObj = () => ({});
	sectionA.getRailGroupCorePositions = () => ({
		size: () => 2,
		get: (i) => members[i].pos,
	});
	assert.equal(
		resolver.getRailProtectionCores(sectionA).length,
		2,
		target + " resolves sections",
	);
	if (target === "kaizpatch") {
		const sourceResolver = resolver.getRailProtectionCores;
		const directory =
			"dist/assets/minecraft/__targets__/kaizpatch/scripts/superrailbuilderx";
		const builtFile = fs
			.readdirSync(directory)
			.find((file) =>
				/^SRBXApiCompat\.__rtmx_.*\.compat\.js$/.test(file),
			);
		const built = fs.readFileSync(path.join(directory, builtFile), "utf8");
		const body = built.match(
			/SRBXApiCompat\.getRailProtectionCores = (function \(core\) \{[\s\S]*?\n      \});/,
		)[1];
		assert(body.includes("func_145831_w()"), "Kaiz uses SRG world getter");
		assert(!body.includes("getWorldObj()"), "no unmapped vanilla method");
		resolver.getRailProtectionCores = vm.runInContext(
			"(" + body + ")",
			ctx,
		);
		const runtimeCore = {
			func_145831_w: () => ({}),
			getRailGroupCorePositions: sectionA.getRailGroupCorePositions,
		};
		assert.equal(
			resolver.getRailProtectionCores(runtimeCore).length,
			2,
			"execute built Kaiz group resolver with runtime-only API",
		);
		resolver.getRailProtectionCores = sourceResolver;
	}
	// AE and Kaiz share display synchronization: a strict group-resolution
	// failure must remain local to that nearby rail on both targets.
	const missing = {
		pos: [99, 2, 3],
		getWorld: () => ({}),
		getWorldObj: () => ({}),
		getRailGroupCorePositions: () => ({
			size: () => 1,
			get: () => [99, 2, 3],
		}),
	};
	let wire = "";
	const displayApi = {
		...api,
		getLoadedRailCores: () => [missing, sectionA],
		getRailProtectionCores: (value) =>
			resolver.getRailProtectionCores(value),
	};
	const warnings = [];
	const syncContext = vm.createContext({
		SRBXApiCompat: displayApi,
		SRBXRailProtection: { capture: () => nbt(true) },
		NGTLog: { debug: (message) => warnings.push(message) },
	});
	for (const alias of server.match(/RTMX_COMPAT_\w+/g) || [])
		syncContext[alias] = { SRBXApiCompat: displayApi };
	vm.runInContext(fn(server, "syncProtection"), syncContext);
	syncContext.syncProtection(
		{
			ticksExisted: 100,
			field_70173_aa: 100,
			getResourceState: () => ({
				getDataMap: () => ({
					getString: () => wire,
					setString: (key, value) => {
						wire = value.split(",")[0];
					},
				}),
			}),
		},
		{},
	);
	const display = JSON.parse(decodeURIComponent(wire));
	assert.equal(
		display["1,2,3"],
		true,
		target + " syncs healthy locked rail despite missing neighbour",
	);
	assert.equal(
		display["99,2,3"],
		true,
		target + " preserves representative's known protection",
	);
	assert.equal(warnings.length, 1, target + " logs incomplete display group");
	resolver.getRailCoreAt = () => null;
	assert.throws(
		() => resolver.getRailProtectionCores(sectionA),
		/unloaded/,
		target + " rejects missing sections",
	);
}

// Native client protection records may remain stale after a server unlock.
// All three highlight priorities must use the same authoritative snapshot.
const incompleteCore = { pos: [9, 9, 9] };
let locked = true;
let synchronized = "";
api.getLoadedRailCores = () => [incompleteCore, core];
api.getRailProtectionCores = (value) => {
	if (value === incompleteCore)
		throw new Error("rail_group_changed_or_unloaded");
	return [value];
};
protection.capture = () => ({
	getBoolean: () => locked,
	func_74767_n: () => locked,
});
const displayEntity = {
	getResourceState: () => ({
		getDataMap: () => ({
			getString: () => synchronized,
			setString: (key, value) => {
				// Simulate native DataMap comma-delimited transport.
				synchronized = value.split(",")[0];
			},
		}),
	}),
};
vm.runInContext(fn(server, "syncProtection"), serverContext);
const displayStates = new Map();
displayStates.put = displayStates.set.bind(displayStates);
const displayContext = vm.createContext({
	protectionStates: displayStates,
	SRBXApiCompat: api,
	reportLookupError: (error) => {
		throw error;
	},
});
for (const alias of client.match(/RTMX_COMPAT_\w+/g) || [])
	displayContext[alias] = { SRBXApiCompat: api };
vm.runInContext(fn(client, "isLocked"), displayContext);
for (const value of [true, false, true, false]) {
	locked = value;
	serverContext.syncProtection(displayEntity, {});
	assert.equal(
		JSON.parse(decodeURIComponent(synchronized))["1,2,3"] === true,
		value,
		"incomplete nearby group does not abort healthy rail synchronization",
	);
	assert.equal(
		displayContext.isLocked(displayEntity, core),
		value,
		"initial lock, unlock and another player's changes refresh display",
	);
}
assert(
	!client.includes("SRBXRailProtection.isLocked"),
	"no stale native client read",
);
assert(server.includes("refreshProtection(entity, host)"));
console.log("Rail locking controls and core-level toggle passed");
