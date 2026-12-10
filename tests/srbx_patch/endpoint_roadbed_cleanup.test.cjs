const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const ts = require("../../node_modules/.pnpm/node_modules/typescript");
class Compound {
	constructor() {
		this.values = {};
	}
	hasKey(k) {
		return k in this.values;
	}
	getCompoundTag(k) {
		return this.values[k] || new Compound();
	}
	setTag(k, v) {
		this.values[k] = v;
	}
	setInteger(k, v) {
		this.values[k] = v;
	}
	setString(k, v) {
		this.values[k] = v;
	}
	getInteger(k) {
		return this.values[k] || 0;
	}
	getString(k) {
		return this.values[k] || "";
	}
}
const key = (p) => p.join(",");
class Base {
	constructor(world, p, owner) {
		this.world = world;
		this.p = p;
		this.owner = owner.slice();
		this.data = new Compound();
		[this.xCoord, this.yCoord, this.zCoord] = p;
	}
	getStartPoint() {
		return this.owner;
	}
	setStartPoint(...p) {
		this.owner = p;
	}
	getRailCore() {
		return this.world.cells.get(key(this.owner)) || null;
	}
	markDirty() {}
	getTileData() {
		return this.data;
	}
}
class Core extends Base {}
class BlockPos {
	constructor(...p) {
		this.p = p;
	}
	getX() {
		return this.p[0];
	}
	getY() {
		return this.p[1];
	}
	getZ() {
		return this.p[2];
	}
}
const exports_ = {};
vm.runInNewContext(
	ts.transpileModule(
		fs.readFileSync(
			"src/common/assets/minecraft/scripts/superrailbuilderx/SRBXRoadbedOwnership.ts",
			"utf8",
		),
		{
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES5,
			},
		},
	).outputText,
	{
		exports: exports_,
		require: (n) =>
			n === "jp.ngt.rtm.rail"
				? {
						TileEntityLargeRailBase: Base,
						TileEntityLargeRailCore: Core,
					}
				: { NBTTagCompound: Compound },
	},
);
const policy = exports_.SRBXRoadbedOwnership;
function method(file, names, context) {
	const text = fs.readFileSync(file, "utf8");
	const tree = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true);
	const cls = tree.statements.find(ts.isClassDeclaration);
	const body = names
		.map((name) =>
			cls.members
				.find((m) => m.name && m.name.getText(tree) === name)
				.getText(tree),
		)
		.join("\n");
	const out = {};
	vm.runInNewContext(
		ts.transpileModule("export class Test {" + body + "}", {
			compilerOptions: {
				module: ts.ModuleKind.CommonJS,
				target: ts.ScriptTarget.ES5,
			},
		}).outputText,
		{
			exports: out,
			TileEntityLargeRailBase: Base,
			TileEntityLargeRailCore: Core,
			SRBXRoadbedOwnership: policy,
			NGTLog: { debug() {} },
			BlockPos,
			RTMRail: { largeRailBase0: {} },
			SRBXKaizRoadbedData: {
				remove() {},
				get: (t) => t.data,
				set: (t, d) => (t.data = d),
			},
			SRBXRailChanges: { remove() {} },
			...context,
		},
	);
	return out.Test;
}
const kaizFile =
	"src/kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts";
const aeFile =
	"src/appleextended/assets/minecraft/scripts/superrailbuilderx/AppleExtendedRailCompat.ts";
const assign = method(kaizFile, ["assignEndpointRoadbeds"]);
function map(length, native) {
	return {
		getLength: () => length,
		getRailPos: (n, i) => [0.5, (length * i) / n],
		getRailHeight: () => 4.0625,
		getRailBlockList: () => ({
			size: () => native.length,
			get: (i) => native[i],
		}),
	};
}
function world() {
	const w = {
		cells: new Map(),
		getTileEntity(...p) {
			return (
				this.cells.get(key(p[0] instanceof BlockPos ? p[0].p : p)) ||
				null
			);
		},
		isAirBlock(...p) {
			return !this.getTileEntity(...p);
		},
		setBlock(x, y, z) {
			this.cells.set(
				key([x, y, z]),
				new Base(this, [x, y, z], [0, 4, 0]),
			);
			return true;
		},
		setBlockToAir(...p) {
			return this.cells.delete(
				key(p[0] instanceof BlockPos ? p[0].p : p),
			);
		},
		markBlockForUpdate() {},
		notifyBlockUpdate() {},
		getBlockState() {
			return {};
		},
	};
	w.loadedTileEntityList = {
		size: () => w.cells.size,
		get: (i) => [...w.cells.values()][i],
	};
	const root = new Core(w, [0, 4, 0], [0, 4, 0]);
	root.key = "rail";
	w.cells.set("0,4,0", root);
	return { w, root };
}
const owner = { blockX: 0, blockY: 4, blockZ: 0 };
// Native quarter-metre sampling ends before x=1; fine endpoint sampling reaches x=1.
// Such an extra base would be missed by a normal (non-SRBX) break.
for (const length of [1.1, 1.8]) {
	const { w, root } = world();
	const footprint =
		length === 1.1
			? [[0, 4, 0]]
			: [
					[0, 4, 0],
					[1, 4, 0],
				];
	const m = map(length, footprint);
	assign.assignEndpointRoadbeds(w, m, [owner, owner], {});
	assert.equal(w.cells.has("1,4,0"), length === 1.8);
	// Simulate native deletion, with no SRBX cleanup hook.
	for (const p of footprint) w.cells.delete(key(p));
	w.cells.delete("0,4,0");
	assert.equal(
		w.cells.size,
		0,
		"new endpoints must be covered by native destruction",
	);
}
for (const length of [1.1, 1.8]) {
	const { w, root } = world();
	w.cells.delete("0,4,0");
	const footprint =
		length === 1.1
			? [[0, 4, 0]]
			: [
					[0, 4, 0],
					[1, 4, 0],
				];
	class MapBasic {
		static fixRTMRailMapVersionCurrent = 1;
		constructor() {
			Object.assign(this, map(length, footprint));
		}
	}
	const creator = method(aeFile, ["createFromPositions"], {
		RailMapBasic: MapBasic,
		ArrayList: class {
			add() {}
		},
		AppleExtendedRailProtection: { capture: () => [], restore() {} },
		AppleExtendedRoadbedPlacement: { hasExisting: () => false },
		BlockUtil: { setBlock: (world, x, y, z) => world.setBlock(x, y, z) },
		RTMRail: { largeRailBase: {} },
		SRBXRailChanges: { touch() {}, remove() {} },
	});
	const positions = [
		{ blockX: 0, blockY: 4, blockZ: 0, posY: 4.0625 },
		{ blockX: 1, blockY: 4, blockZ: 0, posY: 4.0625 },
	];
	const property = { autoSplit: false };
	creator.planCreation = () => ({
		ordered: positions,
		root: positions[0],
		property,
	});
	creator.getCore = (world, p) =>
		world.getTileEntity(...p)?.getRailCore() || null;
	creator.createNativeRail = () => {
		w.cells.set("0,4,0", root);
		return true;
	};
	creator.coreKey = (c) => c.key;
	creator.isSectionCore = () => false;
	root.getPos = () => new BlockPos(0, 4, 0);
	assert(
		creator.createFromPositions(
			w,
			{ capabilities: { isCreativeMode: true } },
			positions,
			property,
		),
	);
	assert.equal(
		w.cells.has("1,4,0"),
		length === 1.8,
		"AE also restricts endpoint placement to native footprint",
	);
	for (const p of footprint) w.cells.delete(key(p));
	assert.equal(
		w.cells.size,
		0,
		"AE ordinary destruction has no extra endpoint to miss",
	);
}
{
	const { w } = world();
	const foreign = new Core(w, [9, 4, 0], [9, 4, 0]);
	foreign.key = "foreign";
	w.cells.set("9,4,0", foreign);
	const borrowed = new Base(w, [1, 4, 0], [9, 4, 0]);
	w.cells.set("1,4,0", borrowed);
	assign.assignEndpointRoadbeds(w, map(1.1, [[0, 4, 0]]), [owner, owner], {});
	assert.equal(
		borrowed.getRailCore(),
		foreign,
		"out-of-footprint existing roadbed is not borrowed",
	);
}
// Exact snapshot cleanup: replacing/reassigning either tile or owner must preserve it.
for (const kind of [
	"orphan",
	"replacement",
	"new_owner",
	"missing_new_owner",
	"core_replacement",
]) {
	const { w, root } = world();
	const tile = new Base(w, [1, 4, 0], [0, 4, 0]);
	w.cells.set("1,4,0", tile);
	const candidate = policy.captureOrphanCandidate(tile, [1, 4, 0]);
	assert(candidate);
	w.cells.delete("0,4,0");
	if (kind === "replacement")
		w.cells.set("1,4,0", new Base(w, [1, 4, 0], [0, 4, 0]));
	if (kind === "new_owner") {
		w.cells.set("9,4,0", new Core(w, [9, 4, 0], [9, 4, 0]));
		tile.setStartPoint(9, 4, 0);
	}
	if (kind === "missing_new_owner") tile.setStartPoint(9, 4, 0);
	if (kind === "core_replacement")
		w.cells.set("0,4,0", new Core(w, [0, 4, 0], [0, 4, 0]));
	assert.equal(
		policy.removeOrphanCandidate(
			candidate,
			(p) => w.getTileEntity(...p),
			(p) => w.setBlockToAir(...p),
		),
		kind === "orphan",
	);
	assert.equal(w.cells.has("1,4,0"), kind !== "orphan");
	assert.equal(policy.captureOrphanCandidate(root, [0, 4, 0]), null);
}
// Exercise AE's real deletion entry point for intact legacy normal and section owners.
const ae = method(aeFile, ["breakRail"]);
ae.isSectionCore = (c) => c.section;
ae.coreKey = (c) => c.key;
ae.getCore = (w, p) => w.getTileEntity(...p);
ae.getLogicalRailMap = (c) => c.map;
for (const section of [false, true]) {
	const { w, root } = world();
	root.map = map(section ? 17.1 : 1.1, [[0, 4, 0]]);
	root.section = section;
	root.getRailGroupCorePositions = () => ({
		size: () => (section ? 2 : 1),
		get: (i) => [i * 16, 4, 0],
	});
	if (section) {
		const member = new Core(w, [16, 4, 0], [16, 4, 0]);
		member.key = root.key;
		w.cells.set("16,4,0", member);
	}
	const tailX = section ? 17 : 1;
	const tail = new Base(w, [tailX, 4, 0], [section ? 16 : 0, 4, 0]);
	w.cells.set(tailX + ",4,0", tail);
	root.breakLogicalRail = () => {
		w.cells.delete("0,4,0");
		w.cells.delete("16,4,0");
	};
	ae.breakRail(w, root);
	assert(
		!w.cells.has(tailX + ",4,0"),
		"AE deletion cleans a captured legacy endpoint after its physical owner is removed",
	);
}
const kaiz = method(kaizFile, ["breakOwnedRail"]);
kaiz.getCoreWorld = (c) => c.world;
kaiz.getRailPositionCandidateKey = (c) => c.key;
kaiz.releaseBorrowedRoadbeds = () => {};
for (const section of [false, true]) {
	const { w, root } = world();
	if (section) {
		const member = new Core(w, [16, 4, 0], [16, 4, 0]);
		member.key = root.key;
		w.cells.set("16,4,0", member);
	}
	const tailX = section ? 17 : 1;
	w.cells.set(
		tailX + ",4,0",
		new Base(w, [tailX, 4, 0], [section ? 16 : 0, 4, 0]),
	);
	root.breakLogicalRail = () => {
		w.cells.delete("0,4,0");
		w.cells.delete("16,4,0");
	};
	kaiz.breakOwnedRail(root);
	assert(
		!w.cells.has(tailX + ",4,0"),
		"Kaiz legacy normal/section cleanup uses the captured physical owner",
	);
}
console.log(
	"Endpoint roadbeds: native destruction footprint, foreign/replaced tiles, legacy normal/section cleanup passed",
);
