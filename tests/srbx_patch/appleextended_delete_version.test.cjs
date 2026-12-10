const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert"),
	ts = require("../../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript");
const base = "src/appleextended/assets/minecraft/scripts/superrailbuilderx/";
function bridge(file, names, context) {
	const text = fs.readFileSync(base + file + ".ts", "utf8");
	const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
	const cls = tree.statements.find(ts.isClassDeclaration);
	const members = names
		.map((name) =>
			cls.members
				.find((n) => n.name && n.name.getText(tree) === name)
				.getText(tree),
		)
		.join("\n");
	const exports = {};
	vm.runInNewContext(
		ts.transpileModule("export class Bridge {" + members + "}", {
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES5,
			},
		}).outputText,
		{ exports, SRBXRailChanges: { touch() {}, remove() {} }, ...context },
	);
	return exports.Bridge;
}
class RailMapBasic {
	static fixRTMRailMapVersionCurrent = 2;
	constructor(start, end, version) {
		this.fixRTMRailMapVersion = version;
		versions.push(version);
	}
	getLength() {
		return 10;
	}
}
class RailMapSection {
	constructor(source) {
		this.source = source;
	}
	getSource() {
		return this.source;
	}
}
class NBTTagCompound {
	constructor() {
		this.data = {};
	}
	hasKey(key) {
		return key in this.data;
	}
	getInteger(key) {
		return this.data[key];
	}
}
const versions = [];
const rail = bridge(
	"AppleExtendedRailCompat",
	["getMapVersion", "planCreation"],
	{
		RailMapBasic,
		RailMapSection,
		NBTTagCompound,
		RTMCore: { railGeneratingDistance: 64 },
		NGTLog: { debug() {} },
		ItemRail: { getDefaultProperty: () => ({}) },
		RailChunkSectioner: { split: () => ({ size: () => 0 }) },
	},
);
for (const version of [0, 1, 2]) {
	const map = new RailMapBasic({}, {}, version);
	assert.equal(rail.getMapVersion({ getRailMap: () => map }), version);
	assert.equal(
		rail.getMapVersion({ getRailMap: () => new RailMapSection(map) }),
		version,
	);
	assert.equal(
		rail.getMapVersion({
			getRailMap: () => null,
			writeToNBT: (nbt) => {
				nbt.data.fixRTMRailMapVersion = version;
			},
		}),
		version,
	);
}
assert.equal(
	rail.getMapVersion({ getRailMap: () => null, writeToNBT() {} }),
	2,
	"missing NBT version must not imply legacy",
);
rail.corePlacementBlocked = () => false;
const positions = [
	{ posY: 0, blockY: 0 },
	{ posY: 0, blockY: 0 },
];
versions.length = 0;
assert(rail.planCreation({}, positions, { autoSplit: false }, undefined, 0));
assert.deepEqual(
	versions,
	[0],
	"legacy footprint/length planning keeps source geometry",
);
versions.length = 0;
assert(rail.planCreation({}, positions, { autoSplit: false }));
assert.deepEqual(versions, [2], "other tool callers retain Current default");
{
	const calls = [];
	class ArrayList {
		add() {}
	}
	class RailMaker {
		constructor(w, p, v) {
			calls.push(v);
		}
		getSwitch() {
			return { getAllRailMap: () => [{}] };
		}
	}
	const sw = bridge("AppleExtendedSwitchCompat", ["planPositions"], {
		RailMaker,
		RailMapBasic,
		ArrayList,
	});
	sw.planOwners = (_w, ps) => ps;
	sw.planPositions({}, [{}, {}, {}], {}, undefined, 0);
	sw.planPositions({}, [{}, {}, {}, {}], {});
	assert.deepEqual(
		calls,
		[0, 2],
		"both branch layouts plan using requested version",
	);
}
{
	const calls = [];
	const core = {
		setSignal() {},
		addSubRail() {},
		markDirty() {},
		sendPacket() {},
	};
	const tools = bridge(
		"AppleExtendedRailToolsCompat",
		["createRailDeleteRecord"],
		{
			AppleExtendedRailCompat: {
				createFromPositions(...args) {
					calls.push(args);
					return { core: [], key: "r" };
				},
				getCore: () => core,
			},
			ItemRail: { getDefaultProperty: () => ({ readFromNBT() {} }) },
			NGTLog: { debug() {} },
		},
	);
	tools.copyPositions = (p) => p;
	for (const count of [2, 3, 4]) {
		const original = Array.from({ length: count }, () => ({}));
		const source = {
			mapVersion: 0,
			positions: original,
			property: { writeToNBT: () => ({}) },
			signal: 0,
			subRails: [],
		};
		const record = { source, normals: [original.slice(0, 2)] };
		assert(tools.createRailDeleteRecord({}, {}, record, true));
		assert(tools.createRailDeleteRecord({}, {}, record, false));
		const survivor = calls[calls.length - 2],
			rollback = calls[calls.length - 1];
		assert.equal(survivor[5], 0);
		assert.equal(rollback[5], 0);
		assert.equal(survivor[2].length, 2);
		assert.equal(rollback[2].length, count);
	}
}
console.log("AE delete version preservation tests passed");
