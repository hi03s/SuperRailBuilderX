const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const ts = require("../../node_modules/.pnpm/node_modules/typescript");
class Identity extends Map {
	put(k, v) {
		this.set(k, v);
	}
	containsKey(k) {
		return this.has(k);
	}
}
const world = { cores: [], loadedChunks: ["0,0"] },
	records = new Set(),
	events = [],
	logs = [];
let fail = false;
let clock = 0;
const helper = {
	getWorldCores: (w) => w.cores.slice(),
	getLoadedChunkKeys: (w) => w.loadedChunks.slice(),
	getCoreChunkKey: (c) => `${Math.floor(c.pos / 16)},0`,
	serialize: (c) => JSON.stringify(c.data),
	removeDeleted: (c) => {
		if (fail) throw Error("network");
		if (!world.cores.includes(c)) {
			events.push("remove:" + c.pos);
			records.delete(c.pos);
		}
	},
	protect: (c) => {
		if (fail) throw Error("network");
		if (world.cores.includes(c)) {
			events.push("protect:" + c.pos);
			records.add(c.pos);
		}
	},
};
const modules = {
	"java.lang": { System: { nanoTime: () => clock } },
	"java.util": { IdentityHashMap: Identity },
	"jp.ngt.ngtlib.io": { NGTLog: { debug: (s) => logs.push(s) } },
	"./SRBXRailProtection": { SRBXRailProtection: helper },
	"@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat": {
		SRBXApiCompat: { getRailCorePos: (c) => [c.pos, 0, 0] },
	},
};
const exports_ = {};
vm.runInNewContext(
	ts.transpileModule(
		fs.readFileSync(
			"src/common/assets/minecraft/scripts/superrailbuilderx/SRBXRailProtectionSession.ts",
			"utf8",
		),
		{
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES5,
			},
		},
	).outputText,
	{ exports: exports_, require: (n) => modules[n] || {}, String, Error },
);
const session = exports_.SRBXRailProtectionSession;
const a = { pos: 1, data: { cant: 0 } },
	b = { pos: 2, data: { cant: 0 } },
	untouched = { pos: 3, data: { cant: 0 } };
world.cores = [a, b, untouched];
assert.equal(
	session.run(world, () => 42),
	42,
);
assert.equal(
	records.size,
	0,
	"read-only requests do not protect existing rails",
);
session.run(world, () => {
	a.data.cant = 10;
	b.data.cant = -10;
});
assert.deepEqual(
	[...records],
	[1, 2],
	"selected and adjacent cant writes are both protected",
);
const section1 = { pos: 4, data: {} },
	section2 = { pos: 5, data: {} };
session.run(world, () => world.cores.push(section1, section2));
assert(
	records.has(4) && records.has(5),
	"all physical section cores protected",
);
const replacement = { pos: 1, data: { cant: 20 } };
events.length = 0;
session.run(world, () =>
	world.cores.splice(world.cores.indexOf(a), 1, replacement),
);
assert.deepEqual(events, ["remove:1", "protect:1"]);
assert(records.has(1));
session.run(world, () => world.cores.splice(world.cores.indexOf(section1), 1));
assert(!records.has(4), "undo/removal clears removed-core protection");
assert.throws(
	() =>
		session.run(world, () => {
			b.data.cant = 15;
			throw Error("partial edit");
		}),
	/partial edit/,
);
assert(records.has(2));
assert(!records.has(3));
session.touchPositions(world, [[3, 0, 0]]);
assert(
	records.has(3),
	"successful same-value edit can explicitly protect touched target",
);
const retryCore = { pos: 6, data: {} };
fail = true;
session.run(world, () => world.cores.push(retryCore));
assert(!records.has(6));
assert.equal(logs.length, 1);
fail = false;
session.retry();
assert(records.has(6), "packet failures retry without losing operation result");
const transient = { pos: 7, data: {} };
events.length = 0;
session.run(world, () => {
	world.cores.push(transient);
	world.cores.splice(world.cores.indexOf(transient), 1);
});
assert(
	!records.has(7),
	"a fully rolled-back temporary core leaves no protection",
);
assert.deepEqual(events, []);
const obsolete = { pos: 7, data: { version: 1 } },
	latest = { pos: 7, data: { version: 2 } };
fail = true;
session.run(world, () => world.cores.push(obsolete));
session.run(world, () =>
	world.cores.splice(world.cores.indexOf(obsolete), 1, latest),
);
assert(!records.has(7));
fail = false;
session.retry();
assert(records.has(7), "queued coordinate reuse protects the final live core");
assert.deepEqual(
	events,
	["remove:7", "protect:7"],
	"a stale queued core is skipped and cleanup precedes the final registration",
);
const newlyDiscovered = { pos: 32, data: {} },
	explicitlyEdited = { pos: 33, data: { cant: 0 } };
session.run(world, () => {
	world.loadedChunks.push("2,0");
	world.cores.push(newlyDiscovered, explicitlyEdited);
	explicitlyEdited.data.cant = 20;
});
assert(
	!records.has(32),
	"loading an untouched existing rail must not protect it",
);
assert(!records.has(33), "newly loaded chunks require an explicit edit update");
session.touchPositions(world, [[33, 0, 0]]);
assert(
	records.has(33),
	"an explicitly edited core in a new chunk is protected",
);
assert(
	!records.has(32),
	"the untouched neighbour in that chunk stays unprotected",
);
// Diagnostic timings must account for both snapshots without adding another
// serialization pass, changing the action result, or protecting untouched rails.
const originalSerialize = helper.serialize;
let serialized = 0;
helper.serialize = (core) => {
	serialized++;
	clock += 2000000;
	return originalSerialize(core);
};
const count = world.cores.length,
	eventCount = events.length;
assert.equal(
	session.run(
		world,
		() => {
			clock += 7000000;
			return 123;
		},
		"builder1",
	),
	123,
);
assert.equal(serialized, count * 2);
assert.equal(events.length, eventCount);
const timing = logs.find((line) =>
	line.includes("[SuperRailBuilderX performance]"),
);
assert(timing.includes(`snapshot_ms=${count * 2}`));
assert(timing.includes("action_ms=7"));
assert(timing.includes(`compare_ms=${count * 2}`));
assert(timing.includes(`serialized_after=${count}`));
assert(timing.includes("changed=0, removed=0"));
helper.serialize = originalSerialize;
for (const file of [
	"builder1",
	"rail_splitter",
	"rail_mover",
	"double_track_copy",
	"cant_formatter",
	"branch_builder",
	"crossover_builder",
	"platform_builder",
]) {
	const s = fs.readFileSync(
		"src/common/assets/minecraft/scripts/superrailbuilderx/server_" +
			file +
			".ts",
		"utf8",
	);
	assert(s.includes("SRBXRailProtectionSession.run("), file);
	assert(s.includes("SRBXRailProtectionSession.retry();"), file);
}
console.log(
	"Protection request sessions: untouched, neighbours, sections, replacement order, undo, partial failure and sync retry passed",
);
