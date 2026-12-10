const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert"),
	ts = require("../../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript");
const source = fs.readFileSync(
	"src/common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete.ts",
	"utf8",
);
const exportsObject = {};
vm.runInNewContext(
	ts.transpileModule(source, {
		compilerOptions: {
			module: ts.ModuleKind.CommonJS,
			target: ts.ScriptTarget.ES5,
		},
	}).outputText,
	{ exports: exportsObject },
);
const Delete = exportsObject.SRBXRailDelete;
{
	const points = [point(0), point(12), point(20, 4)];
	const signature = Delete.definitionSignature(points, 2, 0);
	assert(signature);
	points[2].anchorPitch = 1;
	assert.notEqual(
		Delete.definitionSignature(points, 2, 0),
		signature,
		"Unselected branch definition changes invalidate selection",
	);
	assert.notEqual(
		Delete.definitionSignature(points, 2, 0),
		Delete.definitionSignature(points, 2, 1),
		"Route index remains part of identity",
	);
	assert.equal(Delete.definitionSignature(points, 2, 2), "");
	points[0].posX = NaN;
	assert.equal(Delete.definitionSignature(points, 2, 0), "");
}
function point(x, z = 0) {
	return {
		blockX: Math.floor(x),
		blockY: 0,
		blockZ: Math.floor(z),
		posX: x,
		posY: 0,
		posZ: z,
		direction: 0,
		switchType: 0,
		anchorYaw: 90,
		anchorPitch: 0,
		anchorLengthHorizontal: 4,
		anchorLengthVertical: 4,
		cantEdge: 3,
		cantCenter: 1,
		cantRandom: 0,
		setPosition(a, b, c) {
			this.posX = a;
			this.posY = b;
			this.posZ = c;
		},
	};
}
function map(x = 0, z = 0) {
	const start = point(x, z),
		end = point(x + 12, z);
	return {
		length: 12,
		get geometry() {
			return [
				start.blockX,
				start.blockY,
				start.blockZ,
				start.posX,
				start.posY,
				start.posZ,
				start.anchorYaw,
				start.cantEdge,
				end.blockX,
				end.blockY,
				end.blockZ,
				end.posX,
				end.posY,
				end.posZ,
				end.anchorYaw,
				end.cantEdge,
			];
		},
		point: (index) => [x + (12 * index) / 128, 0, z],
		getLength: () => 12,
		getStartRP: () => start,
		getEndRP: () => end,
		getRailPos: (split, i) => [z, x + (12 * i) / split],
		getRailHeight: () => 0,
	};
}
const player = { posX: 0, posY: 0, posZ: 0 };
function fixture() {
	const a = {
		key: "a",
		pos: [0, 0, 0],
		maps: [map(), map(0, 4)],
		validation: "ok",
	};
	const b = { key: "b", pos: [20, 0, 0], maps: [map(20)], validation: "ok" };
	const live = new Map([
			["a", a],
			["b", b],
		]),
		calls = [];
	let failure = false,
		failKey = null,
		rollbackFailure = false;
	const api = {
		resolve: (t) => live.get(t.railKey),
		resolveRef: (r) => live.get(r.key),
		key: (c) => c.key,
		position: (c) => c.pos,
		maps: (c) => c.maps,
		signature: (c, i) => Delete.signature(c.maps, i),
		validate: (c) => c.validation,
		capture: (c, selected) => {
			calls.push("capture:" + c.key);
			return { c, kept: c.maps.filter((_, i) => !selected.includes(i)) };
		},
		remove: (c) => {
			calls.push("remove:" + c.key);
			live.delete(c.key);
		},
		create: (r, survivors) => {
			calls.push((survivors ? "kept:" : "restore:") + r.c.key);
			if (
				(survivors && failure && (!failKey || failKey === r.c.key)) ||
				(!survivors && rollbackFailure)
			)
				return null;
			if (!survivors) {
				live.set(r.c.key, r.c);
				return [{ core: r.c.pos, key: r.c.key }];
			}
			return r.kept.map((m, i) => {
				const c = {
					key: r.c.key + "-kept-" + i,
					pos: [i + 1, 0, 0],
					maps: [m],
				};
				live.set(c.key, c);
				return { core: c.pos, key: c.key };
			});
		},
		log: (message) => calls.push("log:" + message),
	};
	const target = (c, i = 0) => ({
		core: c.pos,
		railKey: c.key,
		mapIndex: i,
		signature: Delete.signature(c.maps, i),
	});
	return {
		a,
		b,
		live,
		calls,
		api,
		target,
		fail: () => {
			failure = true;
		},
		failFor: (key) => {
			failure = true;
			failKey = key;
		},
		failRollback: () => {
			rollbackFailure = true;
		},
	};
}
{
	const f = fixture(),
		r = Delete.run([f.target(f.a)], player, f.api);
	assert.equal(r.status, "ok");
	assert(!f.live.has("a"));
	assert(f.live.has("a-kept-0"));
	assert.strictEqual(
		f.live.get("a-kept-0").maps[0],
		f.a.maps[1],
		"the unselected branch survives unchanged",
	);
	assert(f.live.has("b"), "unselected logical rail is untouched");
}
{
	const f = fixture(),
		r = Delete.run(
			[f.target(f.a, 0), f.target(f.a, 1), f.target(f.b)],
			player,
			f.api,
		);
	assert.equal(r.status, "ok");
	assert.equal(f.live.size, 0);
	assert(
		f.calls.indexOf("capture:b") < f.calls.indexOf("remove:a"),
		"all records precede the first mutation",
	);
}
for (const reason of ["rail_occupied", "path_unloaded"]) {
	const f = fixture();
	f.b.validation = reason;
	assert.equal(
		Delete.run([f.target(f.a), f.target(f.b)], player, f.api).status,
		reason,
	);
	assert(
		!f.calls.some((x) => x.startsWith("remove:")),
		"preflight must not mutate earlier valid targets",
	);
}
{
	const f = fixture(),
		t = f.target(f.a);
	t.diagnostic = "untrusted\n" + "x".repeat(3000);
	f.a.maps[1].getEndRP().cantEdge++;
	assert.equal(
		Delete.run([t], player, f.api).status,
		"rail_changed",
		"changes anywhere in the switch invalidate the selection",
	);
	assert(f.calls.every((x) => x.startsWith("log:")));
	assert(f.calls.some((x) => x.includes("stage=signature")));
	const trace = f.calls.find((x) => x.includes("client snapshot:"));
	assert(trace.length < 1900);
	assert(!trace.includes("\n"));
}
{
	const f = fixture(),
		t = f.target(f.a);
	assert.equal(Delete.run([t, t], player, f.api).status, "invalid_request");
	assert(!f.calls.some((x) => x.startsWith("remove:")));
}
{
	const f = fixture();
	f.fail();
	const r = Delete.run([f.target(f.a), f.target(f.b)], player, f.api);
	assert.equal(r.status, "delete_failed");
	assert(f.live.has("a") && f.live.has("b"));
	assert.equal(r.refreshed.length, 2);
	assert.equal(r.removed.length, 2);
}
{
	const f = fixture();
	f.fail();
	f.failRollback();
	assert.equal(
		Delete.run([f.target(f.a)], player, f.api).status,
		"delete_rollback_failed",
	);
}
{
	const f = fixture();
	assert.equal(
		Delete.run([f.target(f.a)], { posX: 1000, posY: 0, posZ: 0 }, f.api)
			.status,
		"rail_too_far",
	);
	assert(!f.calls.some((x) => x.startsWith("remove:")));
}
{
	const original = { block: [0, 0, 0], point: [0.5, 0, 0.5], yaw: 90 },
		original2 = { block: [0, 0, 0], point: [0.5, 0, 0.5], yaw: 90 };
	assert(
		Delete.reserveOwners(
			[[original], [original2]],
			[[[0, 0, 0]], [[1, 0, 0]]],
			() => false,
		),
	);
	assert.equal(original2.block[0], 1);
	assert.equal(
		original2.point[0],
		0.5,
		"relocation preserves physical endpoint",
	);
	const p = () => ({ block: [0, 0, 0], point: [0, 0, 0], yaw: 90 });
	assert(
		!Delete.reserveOwners([[p()], [p()]], [[], []], () => false),
		"unresolvable owner conflicts reject before mutation",
	);
}

{
	const f = fixture();
	f.failFor("b");
	const r = Delete.run([f.target(f.a), f.target(f.b)], player, f.api);
	assert.equal(r.status, "delete_failed");
	assert.deepEqual([...f.live.keys()].sort(), ["a", "b"]);
	assert(
		f.calls.indexOf("remove:a-kept-0") < f.calls.indexOf("restore:a"),
		"earlier successful survivor generation must be removed before original restore",
	);
}
function bridge(file, context, name = "createRailDeleteRecord") {
	const code = fs.readFileSync(file, "utf8"),
		tree = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true);
	const cls = tree.statements.find(ts.isClassDeclaration),
		method = cls.members.find(
			(n) => n.name && n.name.getText(tree) === name,
		);
	assert(method, "source recreation method");
	const exports = {};
	vm.runInNewContext(
		ts.transpileModule(
			"export class Bridge {" + method.getText(tree) + "}",
			{
				compilerOptions: {
					module: ts.ModuleKind.CommonJS,
					target: ts.ScriptTarget.ES5,
				},
			},
		).outputText,
		{
			exports,
			SRBXRailChanges: { touch() {}, remove() {} },
			RailMapBasic: { fixRTMRailMapVersionCurrent: 1 },
			...context,
		},
	);
	return exports.Bridge;
}
{
	const removed = [],
		live = new Map();
	let call = 0;
	const b = bridge(
		"src/kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts",
		{ NGTLog: { debug: () => {} } },
	);
	b.copyRailPositions = (p) => p;
	b.cloneRailProperty = (p) => p;
	b.splitPointFromRailPosition = (p) => p;
	b.createBuilderRail = (...args) => {
		assert.equal(
			args[args.length - 1],
			0,
			"legacy survivors preserve geometry version",
		);
		call++;
		if (call === 2) return { status: "create_failed" };
		const ref = { core: [1, 0, 0], key: "partial" };
		live.set(ref.key, ref);
		return { status: "ok", undoCore: ref.core, undoKey: ref.key };
	};
	b.applyBuilderRailState = () => true;
	b.undoBuilderRail = (_w, _x, _y, _z, key) => {
		removed.push(key);
		live.delete(key);
		return "ok";
	};
	const source = {
		mapVersion: 0,
		property: {},
		signal: 3,
		subRails: [],
		positions: [point(0), point(12)],
		wasSectioned: false,
	};
	assert.equal(
		b.createRailDeleteRecord(
			{},
			{},
			{
				source,
				normals: [
					[point(0), point(12)],
					[point(1), point(13)],
				],
			},
			true,
		),
		null,
	);
	assert.deepEqual(removed, ["partial"]);
	assert.equal(
		live.size,
		0,
		"Kaiz partial recreation leaves no new core behind",
	);
}
{
	const live = new Map(),
		removed = [];
	let call = 0;
	const rail = {
		createFromPositions: () => {
			call++;
			if (call === 2) return null;
			const ref = { core: [1, 0, 0], key: "partial" };
			live.set("partial", {
				key: "partial",
				setSignal: () => {},
				addSubRail: () => {},
				markDirty: () => {},
				sendPacket: () => {},
			});
			return ref;
		},
		getCore: () => live.get("partial"),
		coreKey: (c) => c.key,
		breakRail: (_w, c) => {
			removed.push(c.key);
			live.delete(c.key);
		},
	};
	const b = bridge(
		"src/appleextended/assets/minecraft/scripts/superrailbuilderx/AppleExtendedRailToolsCompat.ts",
		{
			NGTLog: { debug: () => {} },
			AppleExtendedRailCompat: rail,
			ItemRail: { getDefaultProperty: () => ({ readFromNBT: () => {} }) },
		},
	);
	b.copyPositions = (p) => p;
	const source = {
		property: { writeToNBT: () => ({}) },
		signal: 3,
		subRails: [],
		positions: [point(0), point(12)],
	};
	assert.equal(
		b.createRailDeleteRecord(
			{},
			{},
			{
				source,
				normals: [
					[point(0), point(12)],
					[point(1), point(13)],
				],
			},
			true,
		),
		null,
	);
	assert.deepEqual(removed, ["partial"]);
	assert.equal(
		live.size,
		0,
		"AE partial recreation leaves no new core behind",
	);
}

{
	const received = [],
		core = {};
	const b = bridge(
		"src/kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts",
		{ NGTLog: { debug: () => {} } },
	);
	b.copyRailPositions = (p) => p;
	b.cloneRailProperty = (p) => p;
	b.createBuilderBasicSwitch = (
		_w,
		positions,
		_property,
		_protected,
		version,
	) => {
		assert.equal(
			version,
			0,
			"legacy switch rollback preserves map version",
		);
		received.push(positions.length);
		return core;
	};
	b.getRailCorePos = () => [1, 0, 0];
	b.getRailPositionCandidateKey = () => "restored";
	b.applyBuilderRailState = () => true;
	for (const count of [3, 4]) {
		const source = {
			mapVersion: 0,
			positions: Array.from({ length: count }, (_, i) => point(i)),
			property: {},
			signal: 0,
			subRails: [],
		};
		assert.equal(
			b.createRailDeleteRecord({}, {}, { source, normals: [] }, false)
				.length,
			1,
		);
	}
	assert.deepEqual(
		received,
		[3, 4],
		"Kaiz rollback passes both basic and double-switch layouts to native placement",
	);
}
{
	const received = [],
		core = {
			setSignal: () => {},
			addSubRail: () => {},
			markDirty: () => {},
			sendPacket: () => {},
		};
	const b = bridge(
		"src/appleextended/assets/minecraft/scripts/superrailbuilderx/AppleExtendedRailToolsCompat.ts",
		{
			NGTLog: { debug: () => {} },
			AppleExtendedRailCompat: {
				createFromPositions: (_w, _p, positions) => {
					received.push(positions.length);
					return { core: [1, 0, 0], key: "restored" };
				},
				getCore: () => core,
			},
			ItemRail: { getDefaultProperty: () => ({ readFromNBT: () => {} }) },
		},
	);
	b.copyPositions = (p) => p;
	for (const count of [3, 4]) {
		const source = {
			positions: Array.from({ length: count }, (_, i) => point(i)),
			property: { writeToNBT: () => ({}) },
			signal: 0,
			subRails: [],
		};
		assert.equal(
			b.createRailDeleteRecord({}, {}, { source, normals: [] }, false)
				.length,
			1,
		);
	}
	assert.deepEqual(
		received,
		[3, 4],
		"AE rollback passes both basic and double-switch layouts to native placement",
	);
}
for (const [target, file] of [
	[
		"kaiz",
		"src/kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts",
	],
	[
		"ae",
		"src/appleextended/assets/minecraft/scripts/superrailbuilderx/AppleExtendedRailToolsCompat.ts",
	],
]) {
	class NBT {
		getInteger() {
			return this.version;
		}
	}
	const b = bridge(
		file,
		{
			NBTTagCompound: NBT,
			RailMapBasic: { fixRTMRailMapVersionCurrent: 1 },
			AppleExtendedRailCompat: { isSectionCore: () => false },
		},
		"validateRailDeleteCore",
	);

	b.isSectionCore = () => false;
	b.getRailMapsForTool = () => [
		{ getLength: () => 20, getRailBlockList: () => ({ size: () => 0 }) },
	];
	for (const version of [0, 1, 2, undefined]) {
		const c = {
			isLogicalRailOccupied: () => false,
			getProperty: () => ({}),
			getResourceState: () => ({}),
			writeToNBT: (nbt) => {
				nbt.version = version;
			},
		};
		assert.equal(
			b.validateRailDeleteCore({ isRemote: false }, c),
			"ok",
			target + " accepts map version " + version,
		);
		c.isLogicalRailOccupied = () => true;
		assert.equal(
			b.validateRailDeleteCore({ isRemote: false }, c),
			"rail_occupied",
			target + " still rejects occupied legacy rails",
		);
	}
}
console.log(
	"Rail delete transaction: switch-side preservation, batch preflight, stale/train/unloaded/distance rejection, rollback and owner reservation passed",
);
