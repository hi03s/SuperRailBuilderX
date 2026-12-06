const fs = require("fs"),
	path = require("path"),
	vm = require("vm"),
	assert = require("assert");
class RailBase {
	constructor(owner = null) {
		this.owner = owner;
		this.writes = 0;
	}
	getStartPoint() {
		return this.start || [-1, -1, -1];
	}
	getRailCore() {
		return this.owner;
	}
	setStartPoint(...pos) {
		this.writes++;
		this.start = pos;
	}
	func_70296_d() {}
}
class RailCore extends RailBase {}
class RailBlock {
	isCore() {
		return false;
	}
}
class RailPosition {
	constructor(x, y, z, direction) {
		this.blockX = x;
		this.blockY = y;
		this.blockZ = z;
		this.direction = direction;
	}
	static REVISION = Array.from({ length: 8 }, (_, i) => [
		Math.sin((i * Math.PI) / 4),
		Math.cos((i * Math.PI) / 4),
	]);
	static readFromNBT(nbt) {
		return Object.assign(new RailPosition(), nbt);
	}
	writeToNBT() {
		return { ...this };
	}
	setPosition(x, y, z) {
		this.posX = x;
		this.posY = y;
		this.posZ = z;
	}
}
const context = {
	SRBXKaizRoadbedData: { remove() {} },
	RTMX_COMPAT_TARGETS: {},
	Packages: {
		jp: {
			ngt: {
				ngtlib: { io: { NGTLog: { debug() {} } } },
				rtm: {
					RTMRail: { largeRailBase0: new RailBlock() },
					rail: {
						TileEntityLargeRailBase: RailBase,
						TileEntityLargeRailCore: RailCore,
						BlockLargeRailBase: RailBlock,
						BlockMarker: class {},
						util: {
							RailPosition,
							RailMapBasic: { fixRTMRailMapVersionCurrent: 1 },
						},
					},
				},
			},
		},
	},
};
vm.createContext(context);
vm.runInContext(
	fs.readFileSync(
		"dist/assets/minecraft/scripts/superrailbuilderx/SRBXRailBoundary.js",
		"utf8",
	),
	context,
);
const directory =
	"dist/assets/minecraft/__targets__/kaizpatch/scripts/superrailbuilderx";
vm.runInContext(
	fs.readFileSync(
		"dist/assets/minecraft/scripts/superrailbuilderx/SRBXFreeEndpointPolicy.js",
		"utf8",
	),
	context,
);
const file = fs
	.readdirSync(directory)
	.find(
		(name) =>
			name.startsWith("SRBXApiCompat.") && name.endsWith(".compat.js"),
	);
vm.runInContext(fs.readFileSync(path.join(directory, file), "utf8"), context);
const api = Object.values(context.RTMX_COMPAT_TARGETS.kaizpatch)[0]
	.SRBXApiCompat;
assert.equal(api.usesGeometryRailHighlight(), true);
api.getRailPositionUnsupportedReason = () => "";
for (const index of [0, 1])
	for (const angle of [-5, 0, 5]) {
		const positions = [0, 1].map((i) =>
			Object.assign(new RailPosition(), {
				blockX: i * 20,
				blockY: 4,
				blockZ: 0,
				posX: i * 20 + 0.5,
				posY: 4.0625,
				posZ: 0.5,
				direction: i * 4,
				anchorYaw: i * 180,
				anchorPitch: 2,
				cantEdge: angle,
				cantCenter: 3,
			}),
		);
		const before = positions.map((rp) => JSON.stringify(rp));
		const core = new RailCore();
		core.owner = core;
		api.getEditableRailPositions = () => positions;
		const source = positions[index];
		const target = api.resolveBuilderRailPoint(
			{ func_147438_o: () => core },
			{
				core: [0, 4, 0],
				index,
				position: [source.posX, source.posY, source.posZ],
				anchorYaw: api.normalizeDegrees(source.anchorYaw + 180),
				anchorPitch: -source.anchorPitch,
			},
		);
		assert(target);
		assert.equal(target.cantEdge, -angle);
		assert.equal(target.cantCenter, 3);
		assert.equal(target.direction, (source.direction + 4) & 7);
		assert.equal(
			JSON.stringify(positions[index]),
			before[index],
			"connection resolution must not mutate existing endpoints",
		);
		assert.notStrictEqual(target, source);
		// A copied curve may snap to a flat/differently canted neighbour.
		// Endpoint continuity comes from the neighbour; the interior profile
		// and random-cant setting belong to the rail being copied.
		for (const center of [0, -5, 5]) {
			const request = {
				core: [0, 4, 0],
				index,
				position: [source.posX, source.posY, source.posZ],
				anchorYaw: api.normalizeDegrees(source.anchorYaw + 180),
				anchorPitch: -source.anchorPitch,
				cantCenter: center,
				cantRandom: 0.25,
			};
			const copied = api.resolveBuilderRailPoint(
				{ func_147438_o: () => core },
				request,
			);
			assert.equal(copied.cantEdge, -angle);
			assert.equal(
				copied.cantCenter,
				center,
				"Snapping must preserve the copy's center cant, including zero/sign",
			);
			assert.equal(copied.cantRandom, 0.25);
			for (const copyEdge of [-2, 0, 2]) {
				const snappedCopy = api.resolveBuilderRailPoint(
					{ func_147438_o: () => core },
					{ ...request, cantEdge: copyEdge },
					true,
				);
				assert.equal(
					snappedCopy.cantEdge,
					copyEdge,
					"Copy explicitly preserves its own endpoint cant",
				);
				assert.equal(snappedCopy.cantCenter, center);
			}
			assert.equal(
				api.resolveBuilderRailPoint(
					{ func_147438_o: () => core },
					{ ...request, cantEdge: NaN },
					true,
				),
				null,
			);
			assert.equal(JSON.stringify(source), before[index]);
			for (const field of ["cantCenter", "cantRandom"])
				assert.equal(
					api.resolveBuilderRailPoint(
						{ func_147438_o: () => core },
						{ ...request, [field]: NaN },
					),
					null,
				);
		}
	}
const pos = [10, 4, 20];
api.getBuilderRoadbedBlocks = () => [pos];
api.getRailPositionCandidateKey = (core) => core.key;
api.isBuilderEndpointRoadbed = () => true;
const owner = Object.assign(new RailCore(), { key: "foreign" });
for (const scenario of [
	"foreign",
	"protected",
	"ownerless",
	"endpoint",
	"overwrite",
	"core",
	"missing_tile",
]) {
	const existing =
		scenario === "missing_tile"
			? null
			: scenario === "core"
				? owner
				: new RailBase(scenario === "ownerless" ? null : owner);
	let sets = 0;
	const world = {
		func_147438_o: () => existing,
		func_147439_a: () => new RailBlock(),
		func_147465_d: () => {
			sets++;
			throw new Error("existing roadbed must be retained");
		},
	};
	assert.equal(
		api.placeBuilderRoadbed(
			world,
			{},
			0,
			4,
			0,
			{},
			scenario === "protected" ? { foreign: true } : {},
			true,
			scenario === "endpoint" ? pos : undefined,
			scenario === "overwrite",
		),
		0,
		scenario,
	);
	assert.equal(sets, 0, scenario);
	if (existing)
		assert.equal(
			existing.writes,
			0,
			`${scenario}: ownership must remain unchanged`,
		);
}
let added = null,
	sets = 0;
const world = {
	func_147438_o: () => added,
	func_147439_a: () => ({}),
	func_72805_g: () => 0,
	func_147437_c: () => !added,
	func_147465_d: () => {
		sets++;
		added = new RailBase();
		return true;
	},
};
assert.equal(
	api.placeBuilderRoadbed(world, {}, 1, 4, 2, {}, {}, false, undefined, true),
	0,
);
assert.equal(sets, 1);
assert.deepEqual(added.start, [1, 4, 2]);
assert.equal(added.writes, 1);
const blockList = { size: () => 1, get: () => pos };
const occupiedWorld = {
	func_147437_c: () => false,
	func_147439_a: () => new RailBlock(),
	func_147465_d: () => {
		throw new Error("air-only paths must retain occupied roadbeds");
	},
};
assert.equal(
	api.placeRoadbedInAir(
		occupiedWorld,
		{ getRailBlockList: () => blockList },
		1,
		4,
		2,
		{},
		"test",
	),
	true,
);
api.getCoreWorld = () => occupiedWorld;
api.addMissingRoadbed({
	getRailMap: () => ({ getRailBlockList: () => blockList }),
	getProperty: () => ({}),
});
console.log(
	"KaizPatch roadbed ownership and reversed endpoint cant tests passed",
);

context.Packages.jp.ngt.rtm.rail.TileEntityLargeRailSwitchCore = class {};
// Tools preserve precise endpoints without requiring an installed Java patch.
assert.equal(api.requiresRailBoundarySnap(), false);
assert.equal(api.hasFreeEndpointPatch, undefined);
assert.equal(api.createBuilderRail({}, {}, {}, {}).status, "invalid_point");
// Interior points are preserved after ordinary world/geometry validation.
api.canMoveRailPosition = () => true;
api.isSectionCore = () => false;
context.Packages.jp.ngt.rtm.rail.TileEntityLargeRailSwitchCore = class {};
const boundaryPositions = [0, 1].map((i) =>
	Object.assign(new RailPosition(), {
		blockX: 0,
		blockY: 4,
		blockZ: i * 20,
		posX: 0.35,
		posY: 4.0625,
		posZ: i * 20,
		anchorYaw: i * 180,
		direction: i * 4,
	}),
);
api.getEditableRailPositions = () => boundaryPositions;
api.validateBuilderMovePath = (_, positions) => {
	assert.equal(positions[0].blockZ, 2);
	assert.equal(positions[0].posZ === 2 || positions[0].posZ === 2.3, true);
	return "ok";
};
const movable = { isLogicalRailOccupied: () => false };
assert.equal(
	api.validateRailPositionMove(movable, 0, 0.35, 4.0625, 0, 0.35, 4.0625, 2),
	"ok",
);
assert.equal(
	api.validateRailPositionMove(
		movable,
		0,
		0.35,
		4.0625,
		0,
		0.35,
		4.0625,
		2.3,
	),
	"ok",
);
api.validateBuilderMovePath = () => "ok";
assert.equal(
	api.validateRailPositionMove(
		movable,
		0,
		0.35,
		4.0625,
		0,
		0.35,
		4.0625,
		2.3,
		true,
	),
	"ok",
	"Undo must restore pre-existing interior endpoint exactly",
);
const railPoint = {
	kind: "rail",
	position: [0.35, 4.0625, 0.3],
	markerPosition: [0, 4, 0],
	anchorYaw: 0,
	anchorPitch: 0,
	anchorLength: 1,
	core: [0, 4, 0],
	index: 0,
};
const freePoint = {
	...railPoint,
	kind: "free",
	position: [0.35, 4.0625, 20.3],
};
assert.equal(
	api.createBuilderRail({}, {}, railPoint, {
		...freePoint,
		position: railPoint.position,
	}).status,
	"rail_too_short",
	"A missing patch must not bypass geometric validation",
);
assert.equal(
	api.validateRailPositionMove(
		{ isLogicalRailOccupied: () => true },
		0,
		0.35,
		4.0625,
		0,
		0.35,
		4.0625,
		2.3,
	),
	"occupied",
	"A missing patch must not bypass occupied-rail protection",
);
console.log(
	"KaizPatch patch-free endpoints retain geometry and occupancy validation",
);

const angledBoundary = {
	kind: "free",
	position: [12, 4.0625, 20.35],
	markerPosition: [12, 4, 20],
	ownerBlock: [12, 4, 20],
	direction: 1,
	anchorYaw: 45,
	anchorPitch: 0,
	anchorLength: 1,
};
const freshBoundary = api.createBuilderFreePoint(angledBoundary);
assert.equal(
	freshBoundary.direction,
	2,
	"Boundary points keep native face direction",
);
assert.equal(
	freshBoundary.anchorYaw,
	45,
	"Native direction adaptation must retain the curve tangent",
);
assert.equal(
	api.createBuilderFreePoint(angledBoundary, true).direction,
	1,
	"Undo must retain original direction",
);

assert.equal(
	api.createBuilderFreePoint({
		...angledBoundary,
		position: [12.3, 4.0625, 20.35],
	}).direction,
	1,
	"Interior free points use the tangent direction",
);
const storedPoint = {
	...angledBoundary,
	position: [0.35, 4.0625, 2.3],
	ownerBlock: [-8, 4, 13],
	direction: 7,
};
api.validateBuilderMovePath = (_, restored) => {
	assert.deepEqual(
		Array.from([
			restored[0].blockX,
			restored[0].blockY,
			restored[0].blockZ,
		]),
		[-8, 4, 13],
	);
	assert.equal(restored[0].direction, 7);
	return "ok";
};
assert.equal(
	api.validateRailPositionMove(
		movable,
		0,
		0.35,
		4.0625,
		0,
		0.35,
		4.0625,
		2.3,
		true,
		storedPoint,
	),
	"ok",
	"Endpoint Undo validation must use the stored owner and direction rather than the moved rail's metadata",
);
// Java arrays expose indexed access, not Array.map/every. Diagnostics are
// bounded, read-only, and failures must never escape into world-edit handling.
vm.runInContext(
	fs.readFileSync(
		"dist/assets/minecraft/scripts/superrailbuilderx/SRBXCantDiagnostics.js",
		"utf8",
	),
	context,
);
const diagnosticLogs = [];
context.Packages.jp.ngt.ngtlib.io.NGTLog.debug = (line) =>
	diagnosticLogs.push(line);
const cantPositions = Object.freeze({
	0: Object.freeze({ cantEdge: 5, cantCenter: 5, cantRandom: 0 }),
	1: Object.freeze({ cantEdge: -5, cantCenter: 5, cantRandom: 0 }),
	length: 2,
});
api.getEditableRailPositions = () => cantPositions;
api.isSectionCore = () => false;
api.getRailPositionCandidateKey = () => "test-rail";
const diagnosticMap = Object.freeze({
	getLength: () => 10,
	getRailHeight: () => 4.1,
	getRailPos: (split, index) => [(index / split) * 10, 0],
	getRailPitch: () => 0,
	getCant: () => 5,
});
api.getLogicalRailMap = () => diagnosticMap;
const diagnosticCore = Object.freeze({
	getProperty: () => ({ railModel: "test-model" }),
});
api.logCantDiagnostics({}, diagnosticCore, "copy-source");
assert(
	diagnosticLogs[0].includes(
		"model=test-model, edge/center/random=5/5/0;-5/5/0",
	),
);
api.getLogicalRailMap = () => {
	throw new Error("unavailable test map");
};
assert.doesNotThrow(() =>
	api.logCantDiagnostics({}, diagnosticCore, "created"),
);
assert(diagnosticLogs[1].includes("diagnostic unavailable"));
console.log(
	"KaizPatch cant diagnostics preserve Java arrays and isolate diagnostic errors",
);

// The highlighted neighbor can share a free endpoint while the block lookup
// resolves to the source itself, nothing, or an unrelated roadbed owner.
const cantPoint = (x, yaw) =>
	Object.assign(new RailPosition(), {
		posX: x,
		posY: 4.0625,
		posZ: 0.35,
		anchorYaw: yaw,
		cantEdge: 0,
		cantCenter: 0,
		cantRandom: 0,
	});
const cantCore = (id, key, positions) =>
	Object.assign(new RailCore(), {
		id,
		key,
		positions,
		occupied: false,
		getRailCore() {
			return this;
		},
		isSameLogicalRail(other) {
			return other.key === this.key;
		},
		isLogicalRailOccupied() {
			return this.occupied;
		},
	});
const selectedCant = cantCore(1, "source", [
	cantPoint(0.35, 0),
	cantPoint(30, 180),
]);
const connectedCant = cantCore(2, "neighbor", [
	cantPoint(0.35, 180),
	cantPoint(-30, 0),
]);
const sameYawCant = cantCore(3, "same-yaw", [
	cantPoint(0.35, 0),
	cantPoint(60, 180),
]);
const sourceSection = cantCore(4, "source", selectedCant.positions);
const unrelatedCant = cantCore(5, "unrelated", [
	cantPoint(0.352, 0),
	cantPoint(90, 180),
]);
const cantCores = [
	selectedCant,
	connectedCant,
	sameYawCant,
	sourceSection,
	unrelatedCant,
];
let blockOwner = selectedCant,
	cantWrites = 0;
const cantWorld = {
	func_147438_o: (x) =>
		x === 999 ? blockOwner : cantCores.find((c) => c.id === x),
};
api.getEditableRailPositions = (c) => c.positions;
api.getRailPositionCandidateKey = (c) => c.key;
api.getRailCorePos = (c) => [c.id, 4, 0];
api.getLoadedRailCores = () => cantCores;
api.getBuilderConnectionBlock = () => [999, 4, 0];
api.getHorizontalAnchorYaw = (p) => p.anchorYaw;
api.getRailPositionUnsupportedReason = (c) => c.unsupported || "";
api.areBoundaryPositions = () => true;
// The native cant writer also runs on dedicated servers, where Kaiz removes
// shouldRerenderRail. Keep map updates and synchronization independent of it.
for (const remote of [false, true]) {
	let mapUpdates = 0,
		dirtyUpdates = 0,
		packets = 0,
		blockUpdates = 0,
		renderUpdates = 0;
	const target = {
		positions: [cantPoint(0, 0), cantPoint(20, 180)],
		setRailPositions(positions) {
			this.positions = positions;
		},
		createRailMap() {
			mapUpdates++;
		},
		set shouldRerenderRail(value) {
			assert.equal(remote, true, "server must not access a client field");
			assert.equal(value, true);
			renderUpdates++;
		},
	};
	const original = [
		api.markCoreDirty,
		api.sendRailCorePacket,
		api.logCantDiagnostics,
	];
	api.markCoreDirty = () => dirtyUpdates++;
	api.sendRailCorePacket = () => packets++;
	api.logCantDiagnostics = () => {};
	const updated = api.updateCantRail(
		{ field_72995_K: remote, func_147471_g: () => blockUpdates++ },
		target,
		[cantPoint(0, 0), cantPoint(20, 180)].map((p) => ({
			...p,
			cantEdge: 4,
		})),
	);
	assert.equal(updated.length, 1);
	assert.equal(target.positions[0].cantEdge, 4);
	assert.deepEqual(
		[mapUpdates, dirtyUpdates, packets, blockUpdates],
		[1, 1, 1, 1],
	);
	assert.equal(renderUpdates, remote ? 1 : 0);
	[api.markCoreDirty, api.sendRailCorePacket, api.logCantDiagnostics] =
		original;
}
api.updateCantRail = (_world, c, positions) => {
	cantWrites++;
	c.positions = api.copyRailPositions(positions);
	return [[c.id, 4, 0]];
};
context.java = {
	util: {
		UUID: { randomUUID: () => ({ toString: () => "cant-regression" }) },
	},
};
const cantTarget = {
	core: [1, 4, 0],
	railKey: "source",
	index: 0,
	position: [0.35, 4.0625, 0.35],
	angle: 5,
	yaw: 0,
	mode: "edge",
};
for (const owner of [selectedCant, null, unrelatedCant, connectedCant]) {
	blockOwner = owner;
	const found = api.findConnectedCantEndpoints(
		cantWorld,
		selectedCant,
		selectedCant.positions,
	);
	assert.deepEqual(
		Array.from(found, (n) => `${n.core.key}:${n.index}`).sort(),
		["neighbor:0", "same-yaw:0"],
	);
	const result = api.applyRailCants(cantWorld, [cantTarget]);
	assert.equal(result.status, "ok");
	assert.equal(selectedCant.positions[0].cantEdge, 5);
	assert.equal(connectedCant.positions[0].cantEdge, -5);
	assert.equal(sameYawCant.positions[0].cantEdge, 5);
	assert.equal(unrelatedCant.positions[0].cantEdge, 0);
	assert.equal(connectedCant.positions[1].cantEdge, 0);
	const writes = cantWrites;
	connectedCant.occupied = true;
	assert.equal(
		api.undoRailCants(cantWorld, result.undoToken),
		"rail_occupied",
	);
	assert.equal(
		cantWrites,
		writes,
		"Undo must validate all connected rails before writing",
	);
	connectedCant.occupied = false;
	assert.equal(api.undoRailCants(cantWorld, result.undoToken), "undo_ok");
	assert.equal(selectedCant.positions[0].cantEdge, 0);
	assert.equal(connectedCant.positions[0].cantEdge, 0);
	assert.equal(sameYawCant.positions[0].cantEdge, 0);
}
for (const reason of ["rail_occupied", "unsupported_rail"]) {
	connectedCant.occupied = reason === "rail_occupied";
	connectedCant.unsupported = reason === "unsupported_rail" ? reason : "";
	const writes = cantWrites;
	assert.equal(api.applyRailCants(cantWorld, [cantTarget]).status, reason);
	assert.equal(
		cantWrites,
		writes,
		"Connected rail guards must reject before writing",
	);
}
console.log(
	"Kaiz cant free-endpoint propagation, deduplication, guards and atomic Undo passed",
);
