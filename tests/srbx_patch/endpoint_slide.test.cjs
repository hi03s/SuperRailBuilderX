const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root = "dist/assets/minecraft/scripts/superrailbuilderx/";
const read = (n) =>
	fs
		.readFileSync(root + n + ".js", "utf8")
		.replace(/RTMX_COMPAT_\w+\.(SRBXApiCompat|RTMApiCompat)/g, "$1")
		.replace(/^var \w+ = Packages\.[^;]+;\r?\n/gm, "");
const clone = (x) => JSON.parse(JSON.stringify(x));
const point = (position, yaw, pitch = 0, h = 17) => ({
	kind: "free",
	position,
	anchorYaw: yaw,
	anchorPitch: pitch,
	anchorLength: h,
	anchorLengthVertical: 17,
	ownerBlock: position.map(Math.floor),
	direction: Math.round(yaw / 45) & 7,
	markerPosition: position.slice(),
	cantEdge: 3,
	cantCenter: 0,
	cantRandom: 0,
});
let cores = [];
const api = {
	getRailCoreAt: (_w, x) => cores[x],
	canMoveRailPosition: () => true,
	getRailPositionCandidateKey: (c) => c.key,
	getEditableRailPositions: (c) => c.positions,
	getLogicalRailMap: (c) => c.map,
};
for (const [name, key] of [
	["getHorizontalAnchorYaw", "anchorYaw"],
	["getRailPositionAnchorPitch", "anchorPitch"],
	["getHorizontalAnchorLength", "anchorLength"],
	["getVerticalAnchorLength", "anchorLengthVertical"],
	["getRailPositionCantEdge", "cantEdge"],
	["getRailPositionCantCenter", "cantCenter"],
	["getRailPositionCantRandom", "cantRandom"],
])
	api[name] = (p) => p[key];
const context = vm.createContext({
	SRBXApiCompat: api,
	RTMApiCompat: {
		getRailYaw: (m, s, i) => m.yaw(i / s),
		getRailPitch: (m, s, i) => m.pitch(i / s),
	},
	NGTLog: {
		debug: (s) => {
			throw Error(s);
		},
	},
});
vm.runInContext(
	read("SRBXMath") + read("SRBXSlideGeometry") + read("SRBXEndpointSlide"),
	context,
);
const math = context.SRBXMath,
	geometry = context.SRBXSlideGeometry,
	slide = context.SRBXEndpointSlide;
function curve(controls) {
	const points = [],
		distances = [0];
	for (let i = 0; i <= 512; i++) {
		points.push(Array.from(geometry.point(controls, i / 512)));
		if (i)
			distances.push(
				distances[i - 1] +
					Math.hypot(
						points[i][0] - points[i - 1][0],
						points[i][1] - points[i - 1][1],
					),
			);
	}
	const length = distances[512];
	const parameter = (r) => {
		let lo = 0,
			hi = 512;
		while (hi - lo > 1) {
			const mid = (lo + hi) >> 1;
			if (distances[mid] < r * length) lo = mid;
			else hi = mid;
		}
		return (
			(lo +
				(r * length - distances[lo]) /
					(distances[hi] - distances[lo] || 1)) /
			512
		);
	};
	return {
		length,
		at: (r) => Array.from(geometry.point(controls, parameter(r))),
		angle: (r) => {
			const t = parameter(r),
				a = geometry.point(controls, Math.max(0, t - 1e-5)),
				b = geometry.point(controls, Math.min(1, t + 1e-5));
			return (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;
		},
	};
}
function nativeMap(a, b) {
	const dir = (p) => [
		Math.sin((p.anchorYaw * Math.PI) / 180),
		Math.cos((p.anchorYaw * Math.PI) / 180),
	];
	const d0 = dir(a),
		d1 = dir(b),
		p0 = [a.position[0], a.position[2]],
		p3 = [b.position[0], b.position[2]];
	const flat = curve([
		p0,
		p0.map((v, k) => v + d0[k] * a.anchorLength),
		p3.map((v, k) => v + d1[k] * b.anchorLength),
		p3,
	]);
	const pitch0 = (a.anchorPitch * Math.PI) / 180,
		pitch1 = (b.anchorPitch * Math.PI) / 180;
	const vertical = curve([
		[0, a.position[1]],
		[
			Math.cos(pitch0) * a.anchorLengthVertical,
			a.position[1] + Math.sin(pitch0) * a.anchorLengthVertical,
		],
		[
			flat.length - Math.cos(pitch1) * b.anchorLengthVertical,
			b.position[1] + Math.sin(pitch1) * b.anchorLengthVertical,
		],
		[flat.length, b.position[1]],
	]);
	return {
		getLength: () => flat.length,
		getRailPos: (s, i) => {
			const p = flat.at(i / s);
			return [p[1], p[0]];
		},
		getRailHeight: (s, i) =>
			vertical.at(i / s)[1] +
			Math.abs(Math.sin((3 * Math.PI) / 180) * 1.5),
		yaw: (r) => 90 - flat.angle(r),
		pitch: (r) => vertical.angle(r),
		base: (r) => vertical.at(r)[1],
	};
}
api.makeSlidePreviewMap = nativeMap;
api.getUncantedRailHeight = (m, s, i) => m.base(i / s);
function setup(reverseA = false, reverseB = false, grade = 0, mirror = false) {
	let pairs = [
		[
			point(
				[-50, -grade * 50, -10],
				70,
				(Math.atan(grade) * 180) / Math.PI,
			),
			point([0, 0, 0], 270, (-Math.atan(grade) * 180) / Math.PI),
		],
		[
			point([0, 0, 0], 90, (Math.atan(grade) * 180) / Math.PI),
			point(
				[50, grade * 50, 16],
				240,
				(-Math.atan(grade) * 180) / Math.PI,
			),
		],
	];
	if (mirror)
		for (const pair of pairs)
			for (const p of pair) {
				p.position[2] *= -1;
				p.anchorYaw = (180 - p.anchorYaw + 360) % 360;
				p.ownerBlock = p.position.map(Math.floor);
				p.direction = Math.round(p.anchorYaw / 45) & 7;
			}
	if (reverseA) pairs[0].reverse();
	if (reverseB) pairs[1].reverse();
	cores = pairs.map((pair, i) => ({
		key: "rail" + i,
		positions: pair.map((p) => ({
			...clone(p),
			posX: p.position[0],
			posY: p.position[1],
			posZ: p.position[2],
			blockX: p.ownerBlock[0],
			blockY: p.ownerBlock[1],
			blockZ: p.ownerBlock[2],
		})),
		map: nativeMap(...pair),
	}));
	return pairs.map((pair, i) => ({
		core: [i, 0, 0],
		railKey: "rail" + i,
		index: pair.findIndex((p) => Math.hypot(...p.position) < 1e-8),
		original: [0, 0, 0],
	}));
}
for (const mirror of [false, true])
	for (const ra of [false, true])
		for (const rb of [false, true])
			for (const guide of [0, 1]) {
				const targets = setup(ra, rb, 0, mirror),
					original = JSON.stringify(cores.map((c) => c.positions));
				const ratio = targets[guide].index === 0 ? 0.08 : 0.92;
				const result = slide.plan({}, targets, guide, ratio);
				assert(
					result,
					`different-curvature slide ${ra}/${rb}/${guide}`,
				);
				assert(result.error < 0.5);
				assert.strictEqual(
					slide.plan({}, targets, guide, ratio),
					result,
					"stable preview reuses geometry after source revalidation",
				);
				const join = result.plans.map(
					(p, i) => [p.start, p.end][targets[i].index],
				);
				assert(
					math.distance(join[0].position, join[1].position) < 1e-8,
				);
				assert(
					Math.abs(
						Math.abs(
							math.relativeDegrees(
								join[0].anchorYaw,
								join[1].anchorYaw,
							),
						) - 180,
					) < 1e-5,
				);
				assert(
					Math.abs(join[0].anchorPitch + join[1].anchorPitch) < 1e-5,
				);
				assert(
					Math.abs(join[0].position[1]) < 1e-7,
					"cant lift must not be baked into endpoint height",
				);
				for (let i = 0; i < 2; i++) {
					const far =
						targets[i].index === 0
							? result.plans[i].end
							: result.plans[i].start;
					const before = result.originals[i][1 - targets[i].index];
					assert.deepEqual(
						Array.from(far.position),
						Array.from(before.position),
					);
					assert.equal(far.anchorYaw, before.anchorYaw);
					assert.equal(far.anchorPitch, before.anchorPitch);
					assert(
						result.plans[i].start.anchorLength > 0 &&
							result.plans[i].end.anchorLength > 0,
					);
				}
				assert.equal(
					JSON.stringify(cores.map((c) => c.positions)),
					original,
					"planning must not mutate source rails",
				);
				assert(
					slide.plan(
						{},
						targets,
						guide,
						ratio,
						clone(result.originals),
					),
					"matching snapshot is accepted",
				);
				const stale = clone(result.originals);
				stale[0][0].anchorLength += 1;
				assert.equal(
					slide.plan({}, targets, guide, ratio, stale),
					null,
					"changed anchors rejected on server",
				);
			}
const targets = setup(false, false, 0.02);
const graded = slide.plan({}, targets, 1, 0.06);
assert(graded, "graded route is fitted");
assert(
	Math.abs(
		graded.plans[0].end.anchorPitch + graded.plans[1].start.anchorPitch,
	) < 1e-6,
);
function circles(r0, r1) {
	const angle0 = Number.isFinite(r0) ? 50 / r0 : 0,
		angle1 = 50 / r1;
	const a = [
		point(
			Number.isFinite(r0)
				? [-r0 * Math.sin(angle0), 0, r0 * (1 - Math.cos(angle0))]
				: [-50, 0, 0],
			90 + (angle0 * 180) / Math.PI,
			0,
			Number.isFinite(r0) ? (4 / 3) * r0 * Math.tan(angle0 / 4) : 50 / 3,
		),
		point(
			[0, 0, 0],
			270,
			0,
			Number.isFinite(r0) ? (4 / 3) * r0 * Math.tan(angle0 / 4) : 50 / 3,
		),
	];
	const h = (4 / 3) * r1 * Math.tan(angle1 / 4),
		b = [
			point([0, 0, 0], 90, 0, h),
			point(
				[r1 * Math.sin(angle1), 0, r1 * (1 - Math.cos(angle1))],
				270 - (angle1 * 180) / Math.PI,
				0,
				h,
			),
		];
	cores = [a, b].map((pair, i) => ({
		key: "rail" + i,
		positions: pair.map((p) => ({
			...clone(p),
			posX: p.position[0],
			posY: p.position[1],
			posZ: p.position[2],
			blockX: p.ownerBlock[0],
			blockY: p.ownerBlock[1],
			blockZ: p.ownerBlock[2],
		})),
		map: nativeMap(...pair),
	}));
	return [1, 0].map((index, i) => ({
		core: [i, 0, 0],
		railKey: "rail" + i,
		index,
		original: [0, 0, 0],
	}));
}
for (const radii of [
	[100, 100],
	[300, 100],
	[100, 300],
	[Infinity, 100],
]) {
	const pair = circles(...radii),
		result = slide.plan({}, pair, 1, 0.08);
	assert(result, "circular/straight unequal radii " + radii);
	if (radii[0] === radii[1])
		assert(
			result.error < 0.02,
			"same-radius route remains within 2cm in the sampled fixture",
		);
	assert(
		result.error < 0.25,
		radii +
			": " +
			result.error +
			" " +
			JSON.stringify(
				result.plans.map((p) => [
					p.start.anchorLength,
					p.end.anchorLength,
					p.start.anchorYaw,
					p.end.anchorYaw,
				]),
			),
	);
}
const tight = circles(Infinity, 20);

api.makeSlidePreviewMap = (a, b) => {
	const map = nativeMap(a, b),
		at = map.getRailPos;
	map.getRailPos = (s, i) =>
		at(
			1000000,
			Math.round(
				(i / s + 0.2 * Math.sin((2 * Math.PI * i) / s)) * 1000000,
			),
		);
	return map;
};
assert.equal(
	slide.plan({}, circles(300, 100), 1, 0.08),
	null,
	"candidate backtracking on the same route is rejected",
);
api.makeSlidePreviewMap = nativeMap;
circles(Infinity, 20);
assert.equal(
	slide.plan({}, tight, 1, 0.8),
	null,
	"large deviation cannot silently deform the route",
);
assert.equal(
	slide.plan({}, tight, 1, 0.999),
	null,
	"retained rail must be at least 1m",
);
setup(false, false, 0.02);
for (const bad of [NaN, Infinity, -1, 0, 1, 2, "0.1"])
	assert.equal(slide.plan({}, targets, 1, bad), null);
assert.equal(slide.plan({}, targets, 2, 0.1), null);
assert.equal(
	slide.plan(
		{},
		[{ ...targets[0], original: ["bad", 0, 0] }, targets[1]],
		1,
		0.1,
	),
	null,
);
cores[0].positions.push(cores[0].positions[0]);
assert.equal(
	slide.plan({}, targets, 1, 0.1),
	null,
	"switch rails are excluded",
);
// Run the actual slide transaction branch and the existing two-endpoint Undo.
const source = read("server_rail_mover");
function fn(name) {
	const i = source.indexOf("function " + name + "(");
	assert(i >= 0);
	return source.slice(i, source.indexOf("\n}", i) + 2);
}
const blockStart = source.indexOf(
	'if (request.mode === "slide")',
	source.indexOf("function applyRequest("),
);
const blockEnd = source.indexOf(
	'if (request.mode === "parallel_multi")',
	blockStart,
);
class Records extends Map {
	put(k, v) {
		this.set(k, v);
	}
	remove(k) {
		this.delete(k);
	}
}
const records = new Records(),
	host = {};
const diagnostics = [];
let failAt = -1,
	writes = 0,
	occupied = false,
	lastUpdated = [],
	removed = [];
class Tile {
	constructor(core) {
		this.core = core;
	}
	getRailCore() {
		return this.core;
	}
}
const transaction = vm.createContext({
	SRBXEndpointSlide: slide,
	SRBXApiCompat: api,
	undoRecords: records,
	TileEntityLargeRailBase: Tile,
	NGTLog: {
		debug(s) {
			diagnostics.push(s);
		},
	},
	NGTOBuilderUtil: {
		getJsonData: (_d, key) =>
			key === "railPositionUpdatedCores" ? lastUpdated : removed,
	},
	resolveCurrentCore: (_w, p, key) =>
		cores[p[0]] && (!key || cores[p[0]].key === key) ? cores[p[0]] : null,
	sendClientChanges: (_d, u, r) => {
		lastUpdated = u;
		removed = r;
	},
	isMoveSuccess: (s) => s === "ok" || s === "ok_normal_crossing",
	world: {},
	dataMap: {},
});
api.getWorld = () => ({});
api.getRailCorePos = (core) => [cores.indexOf(core), 0, 0];
api.getTileEntity = (_w, x) => (cores[x] ? new Tile(cores[x]) : null);
api.validateRailPositionMove = () => (occupied ? "occupied" : "ok");
const toRP = (p) => ({
	...clone(p),
	posX: p.position[0],
	posY: p.position[1],
	posZ: p.position[2],
	blockX: (p.ownerBlock || p.position.map(Math.floor))[0],
	blockY: (p.ownerBlock || p.position.map(Math.floor))[1],
	blockZ: (p.ownerBlock || p.position.map(Math.floor))[2],
});
api.moveBuilderRail = (
	core,
	key,
	oldStart,
	oldEnd,
	start,
	end,
	_player,
	preserve,
) => {
	assert(preserve, "Undo restores both endpoint geometries");
	assert.equal(core.key, key);
	core.positions = [toRP(start), toRP(end)];
	core.map = nativeMap(start, end);
	core.key += "-undo";
	lastUpdated = [[cores.indexOf(core), 0, 0]];
	return "ok";
};
api.consumeLastRailPositionMoveCores = () => lastUpdated;
vm.runInContext(
	source.slice(0, source.indexOf("//include")) +
		fn("samePosition") +
		fn("findParallelUndoOperation") +
		fn("applyUndo"),
	transaction,
);
transaction.applyRequest = (_entity, _player, request, preserve) => {
	assert(preserve, "slide keeps outer endpoint owner/geometry metadata");
	const index = writes++;
	lastUpdated = [];
	removed = [];
	if (index === failAt) return "blocked";
	const core = cores[request.core[0]];
	core.positions = [toRP(request.start), toRP(request.end)];
	core.map = nativeMap(request.start, request.end);
	core.key += "-moved";
	lastUpdated = [request.core];
	removed = [{ core: request.core, key: request.railKey }];
	const undo = transaction.findParallelUndoOperation(
		{},
		lastUpdated,
		request,
	);
	assert(undo);
	records.put(host, { operations: [undo] });
	return "ok";
};
vm.runInContext(
	"function applySlide(entity,player,request){var e_1,_a,e_2,_b;" +
		source.slice(blockStart, blockEnd) +
		"}",
	transaction,
);
for (const failure of [-1, 0, 1]) {
	const targets = setup(),
		plan = slide.plan({}, targets, 1, 0.08),
		before = JSON.stringify(cores.map((c) => c.positions));
	assert(plan);
	writes = 0;
	failAt = failure;
	records.clear();
	const request = {
		mode: "slide",
		targets,
		guide: 1,
		ratio: 0.08,
		originals: clone(plan.originals),
	};
	const status = transaction.applySlide(host, {}, request);
	if (failure < 0) {
		assert.equal(status, "ok", diagnostics.join("\n"));
		assert.equal(records.get(host).operations.length, 2);
		assert.equal(transaction.applyUndo(host, {}, {}), "undo_ok");
	} else assert.equal(status, "slide_failed:blocked");
	assert.deepEqual(
		clone(cores.map((c) => c.positions)),
		JSON.parse(before),
		"both-endpoint positions/anchors/angles/cants restored after Undo or failure",
	);
}
const checkTargets = setup(),
	checkPlan = slide.plan({}, checkTargets, 1, 0.08);
occupied = true;
writes = 0;
assert.equal(
	transaction.applySlide(
		host,
		{},
		{
			mode: "slide",
			targets: checkTargets,
			guide: 1,
			ratio: 0.08,
			originals: clone(checkPlan.originals),
		},
	),
	"occupied",
);
assert.equal(writes, 0, "all source rails preflighted before any mutation");
occupied = false;
const stale = clone(checkPlan.originals);
stale[1][1].anchorYaw++;
assert.equal(
	transaction.applySlide(
		host,
		{},
		{
			mode: "slide",
			targets: checkTargets,
			guide: 1,
			ratio: 0.08,
			originals: stale,
		},
	),
	"slide_changed_or_invalid",
);
assert.equal(writes, 0);
for (const target of ["kaizpatch", "appleextended"]) {
	const directory =
		"dist/assets/minecraft/__targets__/" +
		target +
		"/scripts/superrailbuilderx/";
	const native = fs.readFileSync(
		directory +
			fs
				.readdirSync(directory)
				.find(
					(n) =>
						n.startsWith("SRBXApiCompat.__rtmx_") &&
						n.endsWith(".compat.js"),
				),
		"utf8",
	);
	const method = (name) => {
		const match = native.match(
			new RegExp(
				"SRBXApiCompat\\." +
					name +
					" = function \\(([^)]*)\\) \\{([\\s\\S]*?)\\n\\s*\\};",
			),
		);
		assert(match, name);
		return "(function(" + match[1] + ") {" + match[2] + "})";
	};
	class Basic {
		static fixRTMRailMapVersionCurrent = 7;
		constructor(a, b, version) {
			assert.equal(version, 7);
			this.start = a;
			this.end = b;
		}
	}
	const mock = vm.createContext({
		Packages: {
			jp: { ngt: { rtm: { rail: { util: { RailMapBasic: Basic } } } } },
		},
		AppleExtendedRailCompat: {
			resolveBuilderPoint: (_w, p, preserve) => {
				assert(preserve);
				return p;
			},
		},
	});
	const height = vm.runInContext(method("getUncantedRailHeight"), mock);
	assert(
		Math.abs(
			height(
				{
					getRailHeight: () => 5 + 1.5 * Math.sin(Math.PI / 18),
					getRailRoll: () => 10,
				},
				100,
				50,
			) - 5,
		) < 1e-10,
	);
	const create = vm.runInContext(method("makeSlidePreviewMap"), mock),
		a = { anchorLength: 17 },
		b = { anchorLength: 23 };
	const candidate = create.call(
		{
			createBuilderFreePoint: (p, preserve) => {
				assert(preserve);
				return p;
			},
		},
		a,
		b,
	);
	assert.strictEqual(candidate.start, a);
	assert.strictEqual(candidate.end, b);
}
console.log(
	"Endpoint slide: unequal curves, both rail orders/orientations, tangency, grade, cant lift, source immutability and stale/invalid rejection passed",
);
