const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const ts = require("../../node_modules/.pnpm/node_modules/typescript");
function load(name, modules) {
	const out = {};
	vm.runInNewContext(
		ts.transpileModule(
			fs.readFileSync(
				"src/common/assets/minecraft/scripts/superrailbuilderx/" +
					name +
					".ts",
				"utf8",
			),
			{
				compilerOptions: {
					module: ts.ModuleKind.CommonJS,
					target: ts.ScriptTarget.ES5,
				},
			},
		).outputText,
		{ exports: out, require: (n) => modules[n] || {} },
	);
	return out[name];
}
const changes = load("SRBXRailChanges", {});
const world = { cores: [] },
	records = new Set(),
	events = [],
	logs = [];
let fail = false,
	clock = 0,
	lookups = 0;
const helper = {
	getWorldCores() {
		throw Error("Full world scan forbidden");
	},
	getLoadedChunkKeys() {
		throw Error("Chunk scan forbidden");
	},
	serialize() {
		throw Error("NBT observation forbidden");
	},
	removeDeleted(c) {
		if (fail) throw Error("network");
		if (!world.cores.includes(c)) {
			events.push("remove:" + c.pos);
			records.delete(c.pos);
		}
	},
	protect(c) {
		if (fail) throw Error("network");
		if (world.cores.includes(c)) {
			events.push("protect:" + c.pos);
			records.add(c.pos);
		}
	},
};
const session = load("SRBXRailProtectionSession", {
	"./SRBXRailChanges": { SRBXRailChanges: changes },
	"./SRBXRailProtection": { SRBXRailProtection: helper },
	"java.lang": { System: { nanoTime: () => clock } },
	"jp.ngt.ngtlib.io": { NGTLog: { debug: (s) => logs.push(s) } },
	"@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat": {
		SRBXApiCompat: {
			getRailCoreAt: (w, x) => {
				lookups++;
				return w.cores.find((c) => c.pos === x);
			},
		},
	},
});
const a = { pos: 1 },
	b = { pos: 2 },
	untouched = { pos: 3 };
world.cores = [a, b, untouched];
assert.equal(
	session.run(world, () => 42),
	42,
);
assert.equal(records.size, 0);
session.run(world, () => {
	changes.touch(a);
	changes.touch(b);
	changes.touch(a);
});
assert.deepEqual(
	[...records],
	[1, 2],
	"changed neighbour included, untouched excluded",
);
assert.deepEqual(events, ["protect:1", "protect:2"], "deduplicated");
const section1 = { pos: 4 },
	section2 = { pos: 5 };
session.run(world, () => {
	world.cores.push(section1, section2);
	changes.touch(section1);
	changes.touch(section2);
});
assert(records.has(4) && records.has(5));
const replacement = { pos: 1 };
events.length = 0;
session.run(world, () => {
	changes.remove(a);
	world.cores.splice(world.cores.indexOf(a), 1, replacement);
	changes.touch(replacement);
});
assert.deepEqual(events, ["remove:1", "protect:1"]);
session.run(world, () => {
	changes.remove(section1);
	world.cores.splice(world.cores.indexOf(section1), 1);
});
assert(!records.has(4), "deletion/undo clears protection");
assert.throws(
	() =>
		session.run(world, () => {
			changes.touch(b);
			throw Error("partial");
		}),
	/partial/,
);
assert(records.has(2));
assert(!records.has(3));
session.touchPositions(world, [[3, 0, 0]]);
assert(records.has(3));
assert.equal(lookups, 1, "only explicit coordinate queried");
session.touchPositions(world, [[999, 0, 0]]);
assert.equal(lookups, 2);
const transient = { pos: 6 };
session.run(world, () => {
	changes.touch(transient);
	changes.remove(transient);
});
assert(!records.has(6), "rolled back temporary core skipped");
const old = { pos: 7 },
	latest = { pos: 7 };
fail = true;
session.run(world, () => {
	world.cores.push(old);
	changes.touch(old);
});
session.run(world, () => {
	changes.remove(old);
	world.cores.splice(world.cores.indexOf(old), 1, latest);
	changes.touch(latest);
});
assert(!records.has(7));
fail = false;
events.length = 0;
session.retry();
assert.deepEqual(events, ["remove:7", "protect:7"]);
const newlyLoaded = { pos: 32 };
session.run(world, () => world.cores.push(newlyLoaded));
assert(!records.has(32), "loading an existing rail is not an edit");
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
const timing = logs.find((s) => s.includes("performance"));
assert(timing.includes("action_ms=7") && timing.includes("tracking=explicit"));
assert(!timing.includes("snapshot_ms") && !timing.includes("scan_before"));
changes.touch(untouched);
assert.equal(changes.finish().changed.length, 0);
console.log(
	"Explicit protection: no scan/NBT; neighbours, sections, removal, rollback, retries passed",
);

// Exercise the actual Kaiz native fallback/rollback collector with generated sections.
const compatPath =
	"src/kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts";
const tree = ts.createSourceFile(
	compatPath,
	fs.readFileSync(compatPath, "utf8"),
	ts.ScriptTarget.Latest,
	true,
);
const cls = tree.statements.find(ts.isClassDeclaration);
const methods = ["createTrackedNativeRail", "markCoreDirty"]
	.map((name) =>
		cls.members
			.find((m) => m.name && m.name.getText(tree) === name)
			.getText(tree),
	)
	.join("\n");
const out = {},
	cells = new Map(),
	owned = [0, 16, 32].map((x) => ({ blockX: x, blockY: 0, blockZ: 0 }));
let throwNative = false;
const fakeCore = (x) => ({ pos: x, markDirty() {} });
const foreign = fakeCore(32);
cells.set(32, foreign);
vm.runInNewContext(
	ts.transpileModule("export class Native {" + methods + "}", {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES5,
		},
	}).outputText,
	{
		exports: out,
		SRBXRailChanges: changes,
		RailMapBasic: class {},
		Packages: {
			jp: {
				kaiz: {
					kaizpatch: {
						rtm: {
							rail: {
								util: {
									RailChunkSectioner: {
										split: () => ({
											size: () => owned.length,
											get: (i) => ({
												getStartRP: () => owned[i],
											}),
										}),
									},
								},
							},
						},
					},
				},
			},
		},
		BlockMarker: {
			createRail() {
				cells.set(0, fakeCore(0));
				cells.set(16, fakeCore(16));
				if (throwNative) throw Error("native partial");
				return true;
			},
		},
	},
);
const native = out.Native;
native.getRailCoreAt = (_w, x) => cells.get(x) || null;
native.toJavaList = (p) => p;
changes.begin();
assert(
	native.createTrackedNativeRail({}, [owned[0], owned[2]], {
		autoSplit: true,
	}),
);
let batch = changes.finish();
assert.deepEqual(
	Array.from(batch.changed).map((c) => c.pos),
	[0, 16],
);
assert(!batch.changed.includes(foreign), "unchanged existing owner excluded");
throwNative = true;
changes.begin();
assert.throws(
	() =>
		native.createTrackedNativeRail({}, [owned[0], owned[2]], {
			autoSplit: true,
		}),
	/native partial/,
);
batch = changes.finish();
assert.equal(
	batch.changed.length,
	2,
	"partial native placement is recorded despite exception",
);
changes.begin();
native.markCoreDirty(foreign);
assert.equal(
	changes.finish().changed[0],
	foreign,
	"actual core edit hook records its target",
);
