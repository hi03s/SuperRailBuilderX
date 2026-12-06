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
	toString() {
		return "{}";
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
core.getProperty = () => ({ writeToNBT() {} });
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
	net: { minecraft: { nbt: { NBTTagCompound: Compound } } },
};
context.Packages.jp = {
	ngt: { rtm: { rail: { TileEntityLargeRailBase: Base } } },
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
const result = deletion.deleteRails(
	world,
	[{ core: [0, 0, 0], railKey: "core:0,0,0", mapIndex: 0, signature }],
	player,
	api,
);
assert.equal(result.status, "ok");
assert(!live);
assert(calls.includes("removed") && calls.includes("created"));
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
	assert(
		/posX: player\.field_70165_t/.test(built) &&
			/posY: player\.field_70163_u/.test(built) &&
			/posZ: player\.field_70161_v/.test(built),
		target + ": server passes remapped native coordinates as plain data",
	);
}
