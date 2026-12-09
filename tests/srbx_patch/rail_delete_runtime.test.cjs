const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const dir =
	"dist/assets/minecraft/__targets__/kaizpatch/scripts/superrailbuilderx/";
const file = fs
	.readdirSync(dir)
	.find((n) => n.startsWith("SRBXRailDeleteCompat.") && n.endsWith(".js"));
const source = fs.readFileSync(dir + file, "utf8");
const logs = [],
	calls = [];
class Base {
	getRailCore() {
		return this;
	}
}
class Compound {
	func_74771_c(key) {
		return Number(this.entries.get(key)?.value || 0);
	}
	func_74760_g(key) {
		return this.func_74771_c(key);
	}
	constructor(entries = []) {
		this.entries = new Map(entries);
	}
	func_150296_c() {
		const iterator = this.entries.keys();
		let next = iterator.next();
		return {
			iterator: () => ({
				hasNext: () => !next.done,
				next: () => {
					const value = next.value;
					next = iterator.next();
					return value;
				},
			}),
		};
	}
	func_74781_a(key) {
		return this.entries.get(key);
	}
	toString() {
		return (
			"{" +
			Array.from(this.entries, ([k, v]) => k + ":" + v).join(",") +
			"}"
		);
	}
}
class List {
	constructor(values) {
		this.values = values;
	}
	func_74745_c() {
		return this.values.length;
	}
	func_74737_b() {
		return new List([...this.values]);
	}
	func_74744_a(i) {
		return this.values.splice(i, 1)[0];
	}
	func_179238_g(i) {
		return this.values[i];
	}
}
class Scalar {
	constructor(value, type = 8) {
		this.value = value;
		this.type = type;
	}
	func_74732_a() {
		return this.type;
	}
	toString() {
		return JSON.stringify(this.value);
	}
}
const rp = (x) => ({
	blockX: x,
	blockY: 0,
	blockZ: 0,
	posX: x,
	posY: 0,
	posZ: 0,
	direction: 0,
	switchType: 0,
	anchorYaw: 0,
	anchorPitch: 0,
	anchorLengthHorizontal: 2,
	anchorLengthVertical: 2,
	cantEdge: 0,
	cantCenter: 0,
	cantRandom: 0,
});
const start = rp(0),
	end = rp(20),
	map = {
		getStartRP: () => start,
		getEndRP: () => end,
		getLength: () => 20,
		getRailPos: (n, i) => [0, (20 * i) / n],
		getRailHeight: () => 0,
	};
const core = new Base();
core.getClass = () => ({ getName: () => "test.Core" });
Object.assign(start, {
	direction: 2,
	anchorYaw: 81.9085693359375,
	anchorPitch: 1.153564453125,
	anchorLengthHorizontal: 16.502525329589844,
	anchorLengthVertical: 16.502525329589844,
	cantEdge: 2,
});
const originalYaw = start.anchorYaw;
for (const point of [start, end]) {
	point.getClass = () => ({ getName: () => "test.RailPosition" });
	point.writeToNBT = () =>
		new Compound(
			Object.entries({
				Direction: point.direction,
				SwitchType: point.switchType,
				A_Direction: point.anchorYaw,
				A_Pitch: point.anchorPitch,
				A_Length: point.anchorLengthHorizontal,
				A_LenV: point.anchorLengthVertical,
				C_Edge: point.cantEdge,
				C_Center: point.cantCenter,
				C_Random: point.cantRandom,
			}).map(([k, v]) => [k, new Scalar(v, 5)]),
		);
}
const propertyEntries = [
	["RailModel", new Scalar("test")],
	["BlockHeight", new Scalar(0, 5)],
];
core.getProperty = () => ({
	writeToNBT(nbt) {
		nbt.entries = new Map(propertyEntries);
	},
});
core.getSignal = () => 0;
core.subRails = { size: () => 0 };
let live = true;
const world = {
	field_72995_K: false,
	func_72899_e: () => true,
	func_147438_o: () => (live ? core : null),
};
const player = {
	field_70170_p: world,
	field_70165_t: 0,
	field_70163_u: 0,
	field_70161_v: 0,
};
const api = {
	getEditableRailPositions: () => [start, end],
	getRailMapsForTool: (c) => {
		assert.equal(c, core);
		calls.push("maps");
		return [map];
	},
	getRailPositionCandidateKey: () => "core:0,0,0",
	getRailCorePos: () => [0, 0, 0],
	validateRailDeleteCore: () => "ok",
	captureRailDelete: () => ({ saved: true }),
	removeRailDeleteCore: (w, c) => {
		assert.equal(w, world);
		assert.equal(c, core);
		live = false;
		calls.push("removed");
	},
	createRailDeleteRecord: (w, p, r, keep) => {
		assert.equal(w, world);
		assert.equal(p, player);
		assert(r.saved);
		assert(keep);
		calls.push("created");
		return [];
	},
};
const context = vm.createContext({ RTMX_COMPAT_TARGETS: {} });
context.Packages = {
	net: { minecraft: { nbt: { NBTTagCompound: Compound, NBTTagList: List } } },
};
context.Packages.jp = {
	ngt: {
		rtm: {
			rail: {
				TileEntityLargeRailBase: Base,
				TileEntityLargeRailSwitchCore: class extends Base {},
			},
		},
	},
};
context.Packages.jp.ngt.ngtlib = {
	io: { NGTLog: { debug: (s) => logs.push(s) } },
};
vm.runInContext(
	fs.readFileSync(
		"dist/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete.js",
		"utf8",
	),
	context,
);
vm.runInContext(source, context);
assert(
	!("SRBXApiCompat" in context),
	"No global compat class is injected by the test",
);
assert(
	!source.includes(
		"//include <__targets__/kaizpatch/scripts/superrailbuilderx/SRBXApiCompat.",
	),
	"Target module must not include another scoped compat export",
);
const registry = context.RTMX_COMPAT_TARGETS.kaizpatch;
const holder = Object.keys(registry).find((k) =>
	k.includes("SRBXRailDeleteCompat"),
);
const deletion = registry[holder].SRBXRailDeleteCompat;
assert.equal(deletion.getMaps(core, api)[0], map);
const signature = deletion.getSignature(core, 0, api);
assert(signature.length > 0);
propertyEntries.reverse();
map.getLength = () => 20.000000000000004;
assert.equal(
	deletion.getSignature(core, 0, api),
	signature,
	"Derived client/server length is not identity",
);
start.anchorYaw = 1;
assert.notEqual(
	deletion.getSignature(core, 0, api),
	signature,
	"Actual anchor change remains detectable",
);
start.anchorYaw = originalYaw;
// Reproduce the server log: coordinates agree but temporary map endpoints
// expose zeroed direction/anchors/cant. Persisted core positions remain valid.
const zeroed = (point) => ({
	...point,
	direction: 0,
	switchType: 0,
	anchorYaw: 0,
	anchorPitch: 0,
	anchorLengthHorizontal: 0,
	anchorLengthVertical: 0,
	cantEdge: 0,
	cantCenter: 0,
	cantRandom: 0,
});
map.getStartRP = () => zeroed(start);
map.getEndRP = () => zeroed(end);
assert.equal(
	deletion.getSignature(core, 0, api),
	signature,
	"Temporary zeroed RailMap metadata does not replace the stored rail definition",
);
const diagnostic = JSON.parse(deletion.getDiagnostic(core, 0, api));
assert.equal(diagnostic.fields[2], originalYaw);
assert.equal(diagnostic.mapFields[2], 0);
assert.equal(diagnostic.nbtFields[2], originalYaw);
const result = deletion.deleteRails(
	world,
	[{ core: [0, 0, 0], railKey: "core:0,0,0", mapIndex: 0, signature }],
	player,
	api,
);
assert.equal(result.status, "ok");
assert(!live);
assert(calls.includes("removed") && calls.includes("created"));
live = true;
const peer = { ...player, playerName: "another-player" };
assert.equal(
	deletion.deleteRails(
		world,
		[{ core: [0, 0, 0], railKey: "core:0,0,0", mapIndex: 0, signature }],
		peer,
		{
			...api,
			createRailDeleteRecord: () => [],
		},
	).status,
	"ok",
	"A second player can apply the same definition despite metadata ordering/math differences",
);
live = true;
propertyEntries[0][1] = new Scalar(1, 5);
assert.equal(
	deletion.deleteRails(
		world,
		[{ core: [0, 0, 0], railKey: "core:0,0,0", mapIndex: 0, signature }],
		player,
		api,
	).status,
	"rail_changed",
);
assert(live, "Real property changes reject before removal");
const client = fs.readFileSync(
	"dist/assets/minecraft/scripts/superrailbuilderx/render_rail_delete.js",
	"utf8",
);
const server = fs.readFileSync(
	"dist/assets/minecraft/scripts/superrailbuilderx/server_rail_delete.js",
	"utf8",
);
assert(
	/\.getMaps\(core, RTMX_COMPAT_\w+\.SRBXApiCompat\)/.test(client),
	"Built client injects the dispatcher",
);
assert(
	/\.deleteRails\([\s\S]*?player,[\s\S]*?RTMX_COMPAT_\w+\.SRBXApiCompat/.test(
		server,
	),
	"Built server injects the dispatcher",
);
console.log(
	"Built Kaiz deletion compat: isolated exports, injected API, map/signature lookup and server transaction passed",
);

for (const target of ["kaizpatch", "appleextended"]) {
	const targetDir =
		"dist/assets/minecraft/__targets__/" +
		target +
		"/scripts/superrailbuilderx/";
	const name = fs
		.readdirSync(targetDir)
		.find(
			(n) => n.startsWith("SRBXRailDeleteCompat.") && n.endsWith(".js"),
		);
	const built = fs.readFileSync(targetDir + name, "utf8");
	if (target === "appleextended") {
		context.AppleExtendedRailCompat = {
			getLogicalPositions: () => [start, end],
		};
		vm.runInContext(built, context);
	}
	const modules = context.RTMX_COMPAT_TARGETS[target];
	const moduleName = Object.keys(modules).find((k) =>
		k.includes("SRBXRailDeleteCompat"),
	);
	const compat = modules[moduleName].SRBXRailDeleteCompat;
	const switchCore =
		new context.Packages.jp.ngt.rtm.rail.TileEntityLargeRailSwitchCore();
	Object.assign(switchCore, {
		subRails: core.subRails,
		getProperty: core.getProperty,
		getSignal: core.getSignal,
		getResourceState: () => ({ writeToNBT: () => new Compound() }),
	});
	const branch = {
		...map,
		getStartRP: () => zeroed(start),
		getEndRP: () => ({ ...end, posZ: 8 }),
	};
	let routeMaps = [map, branch];
	switchCore.getAllRailMaps = () => routeMaps;
	const sourceSignature = compat.getSignature(switchCore, 0, api);
	routeMaps = [branch, map];
	assert.notEqual(
		compat.getSignature(switchCore, 0, api),
		sourceSignature,
		"Route reordering invalidates the selected switch side",
	);

	if (target === "appleextended") {
		core.getResourceState = () => ({ writeToNBT: () => new Compound() });
		const stable = compat.getSignature(core, 0);
		assert(stable.startsWith("rp2:"), "AE stored definition");
		start.anchorYaw += 1;
		assert.notEqual(compat.getSignature(core, 0), stable);
		start.anchorYaw -= 1;
	}
	const a = new Compound([
		["RailModel", new Scalar("same")],
		["Height", new Scalar(1, 5)],
	]);
	const b = new Compound(Array.from(a.entries).reverse());
	assert.notEqual(String(a), String(b));
	assert.equal(
		compat.nbtSignature(a),
		compat.nbtSignature(b),
		target + " ignores compound iteration order",
	);
	const nestedA = new Compound([
		["DataMap", new List([a])],
		["Name", new Scalar("same")],
	]);
	const nestedB = new Compound([
		["Name", new Scalar("same")],
		["DataMap", new List([b])],
	]);
	assert.equal(
		compat.nbtSignature(nestedA),
		compat.nbtSignature(nestedB),
		target + " canonicalizes nested compounds/lists",
	);
	assert.equal(
		nestedA.entries.get("DataMap").values.length,
		1,
		"List serialization does not mutate source",
	);
	b.entries.set("Height", new Scalar(2, 5));
	assert.notEqual(
		compat.nbtSignature(a),
		compat.nbtSignature(b),
		target + " keeps metadata changes detectable",
	);
	assert.notEqual(
		compat.nbtSignature(new List([a, b])),
		compat.nbtSignature(new List([b, a])),
		target + " preserves list order",
	);
	assert(
		/posX: player\.field_70165_t/.test(built) &&
			/posY: player\.field_70163_u/.test(built) &&
			/posZ: player\.field_70161_v/.test(built),
		target + ": server passes remapped native coordinates as plain data",
	);
}
