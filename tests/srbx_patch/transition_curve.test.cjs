const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root = "dist/assets/minecraft/scripts/superrailbuilderx/";
const read = (name) => fs.readFileSync(root + name + ".js", "utf8");
const context = vm.createContext({});
for (const name of [
	"SRBXMath",
	"SRBXTransitionRules",
	"SRBXTransitionGeometry",
	"SRBXBuilderGeometry",
])
	vm.runInContext(read(name), context);
const math = context.SRBXMath,
	rules = context.SRBXTransitionRules,
	geometry = context.SRBXTransitionGeometry;
const controls = (origin, yaw, plan) => [
	origin,
	math.pointAtYawPitchDistance(origin, yaw, 0, plan.startHandle),
	math.pointAtYawPitchDistance(
		plan.position,
		plan.endYaw + 180,
		0,
		plan.endHandle,
	),
	plan.position,
];
function curvature(points, end) {
	const [a, b, c, d] = points;
	const v = end
		? [3 * (d[0] - c[0]), 3 * (d[2] - c[2])]
		: [3 * (b[0] - a[0]), 3 * (b[2] - a[2])];
	const w = end
		? [6 * (d[0] - 2 * c[0] + b[0]), 6 * (d[2] - 2 * c[2] + b[2])]
		: [6 * (a[0] - 2 * b[0] + c[0]), 6 * (a[2] - 2 * b[2] + c[2])];
	return (v[0] * w[1] - v[1] * w[0]) / Math.pow(Math.hypot(...v), 3);
}
for (const radius of [100, 500, 9999, -100, -500])
	for (const length of [1, 40, 100])
		for (const exit of [false, true])
			for (const yaw of [0, 90, -37]) {
				const origin = [12, 4, -23],
					plan = geometry.plan(origin, yaw, radius, length, exit);
				assert(plan, "normal design has a positive-handle cubic");
				const points = controls(origin, yaw, plan);
				assert(
					Math.abs(
						curvature(points, false) - (exit ? 1 / radius : 0),
					) < 1e-7,
				);
				assert(
					Math.abs(
						curvature(points, true) - (exit ? 0 : 1 / radius),
					) < 1e-7,
				);
				const headingError = math.normalizeDegrees(
					plan.endYaw -
						yaw +
						((length / (2 * radius)) * 180) / Math.PI,
				);
				assert(Math.min(headingError, 360 - headingError) < 1e-8);
				assert.equal(plan.position[1], origin[1]);
			}
// Compare endpoint pose against numerical clothoid integration, independently
// of the Fresnel series and handle-fitting implementation.
for (const exit of [false, true]) {
	const length = 200,
		radius = 400,
		n = 20000,
		step = length / n;
	let x = 0,
		z = 0;
	for (let i = 0; i < n; i++) {
		const s = (i + 0.5) * step,
			angle =
				(exit ? s - (s * s) / (2 * length) : (s * s) / (2 * length)) /
				radius;
		x -= Math.sin(angle) * step;
		z += Math.cos(angle) * step;
	}
	const p = geometry.plan([0, 0, 0], 0, radius, length, exit);
	assert(Math.hypot(x - p.position[0], z - p.position[2]) < 1e-6);
}
assert.equal(
	geometry.plan([0, 0, 0], 0, 1, 100, false),
	null,
	"single cubic cannot represent extreme turns",
);
assert.equal(rules.railTypeFromName("test1067", 3), 0);
assert.equal(rules.railTypeFromName("test1372", 0), 1);
assert.equal(rules.railTypeFromName("test1435", 3), 2);
assert.equal(rules.railTypeFromName("test1000", 0), 4);
assert.equal(rules.railTypeFromName("unknown", 3), 3);
const profiles = [
	[1067, 105],
	[1372, 150],
	[1435, 150],
	[1435, 200],
	[1000, 110],
];
for (let type = 0; type < 5; type++) {
	const [gauge, cant] = profiles[type];
	assert.equal(
		rules.speedLimit(500, type),
		Math.sqrt((127 * 500 * cant) / gauge),
	);
	assert.equal(
		rules.simpleSpeed(500, type),
		Math.min(130, Math.floor(Math.sqrt((127 * 500 * cant) / gauge))),
	);
	assert(rules.simpleSpeed(9999, type) <= 130);
}
assert.equal(rules.minimumLength(500, 100, 0), 105);
assert.equal(rules.minimumLength(10000, 100, 0), 0);
const source = {
	kind: "free",
	position: [0, 4, 0],
	anchorYaw: 0,
	anchorPitch: 0,
	direction: 0,
	anchorLength: 0,
	markerPosition: [0, 4, 0],
	cantEdge: 7,
};
const design = {
	length: 150,
	radius: 500,
	yaw: 0,
	slopePermil: 0,
	verticalCurveRadius: 1000,
	curveType: 1,
	designSpeed: 110,
	railType: 0,
};
assert(design.designSpeed > rules.speedLimit(500, 0));
const pair = context.SRBXBuilderGeometry.plan(source, design);
assert(pair, "speed warning alone must not prevent generation");
assert(
	pair.every(
		(point) =>
			point.cantEdge === 0 &&
			point.cantCenter === 0 &&
			point.cantRandom === 0 &&
			point.zeroCant === true,
	),
);
assert.equal(source.cantEdge, 7, "planning never modifies existing cant");
assert.equal(
	context.SRBXBuilderGeometry.plan(source, { ...design, length: 10 }),
	null,
	"length shortage prevents preview/server plan",
);
assert.equal(
	context.SRBXBuilderGeometry.plan(source, { ...design, designSpeed: "100" }),
	null,
);
assert.equal(
	context.SRBXBuilderGeometry.plan(source, { ...design, curveType: 3 }),
	null,
);
// Real input/HUD functions use the same rule module and do not touch A's O key.
const builder = read("render_builder1");
function fn(text, name) {
	const start = text.indexOf("function " + name + "(");
	assert(start >= 0);
	return text.slice(start, text.indexOf("\n}", start) + 2);
}
vm.runInContext(read("SRBXBuilderSettings"), context);
let pressed = "",
	requests = 0,
	heldName = "rail1435";
const state = {
	curveType: 0,
	curveRadius: 500,
	curveSide: 1,
	designLength: 150,
	designSpeed: 100,
	railType: 0,
	selected: [],
	awaitingResult: false,
	snapMode: "off",
	snapAngleIndex: 0,
	curveRadiusLocked: true,
	slopePermil: 0,
	verticalCurveRadius: 1000,
	heightOffsetSixteenths: 0,
	radiusRepeat: { reset() {} },
	lengthRepeat: {
		reset() {},
		delta() {
			return 0;
		},
	},
};
let maps = [],
	railCore = {};
const api = {
	getHeldBuilderRailName: () => heldName,
	getWorld: () => ({}),
	getRailCoreAt: () => railCore,
	getRailMapsForTool: () => maps,
};
const yawApi = { getRailYaw: (map, split, index) => map.yaw(index / split) };
Object.assign(context, {
	builderB: true,
	crossoverBuilder: false,
	MAX_CURVE_RADIUS: 10000,
	getState: () => state,
	keys: {
		pressed: (key) => key === pressed,
		down: () => false,
		downOptionKey: () => false,
	},
	SRBXApiCompat: api,
	RTMApiCompat: yawApi,
	logScanErrorOnce() {
		throw new Error("unexpected quick transition lookup failure");
	},
	NGTLog: {
		sendChatMessage() {
			throw new Error("quick setup must be silent");
		},
	},
	repeatedKey: () => false,
	Keyboard: { isKeyDown: () => false },
	Mouse: { getDWheel: () => 0 },
	System: { currentTimeMillis: () => 1 },
	sendRequest: () => {
		requests++;
	},
	snapAngles: [1, 5, 15],
	SRBXToolGui: {
		render: (name, icon, rows) => {
			context.rows = rows;
		},
	},
	GUI_BUILDER2_ICON: 0,
});
for (const alias of builder.match(/RTMX_COMPAT_\w+/g) || [])
	context[alias] = { SRBXApiCompat: api, RTMApiCompat: yawApi };
vm.runInContext(fn(builder, "quickTransitionType"), context);
vm.runInContext(fn(builder, "handleInput"), context);
vm.runInContext(fn(builder, "renderToolGui"), context);
const entity = {
	getResourceState: () => ({
		getDataMap: () => ({ getBoolean: () => false }),
	}),
};
pressed = "radiusLock";
// Stop after the feature's switch block to isolate O from unrelated controls.
// Full B input/geometry regressions remain in builder_geometry.test.cjs.
const full = fn(builder, "handleInput"),
	stop = full.indexOf('if (keys.down("exit"))');
const head = full.slice(0, stop) + "}";
vm.runInContext(head, context);
for (const expected of [1, 2, 0]) {
	context.handleInput({}, entity, 0, false, false);
	assert.equal(state.curveType, expected);
}
pressed = "curveQuickSettings";
context.handleInput({}, entity, 0, false, false);
assert.equal(state.curveType, 1, "no selected start defaults to entrance");
assert.equal(state.railType, 2);
assert.equal(state.designSpeed, rules.simpleSpeed(500, 2));
assert.equal(
	state.designLength,
	rules.minimumLength(500, state.designSpeed, 2),
);
heldName = "unknown";
state.railType = 3;
state.designSpeed = 999;
state.designLength = 512;
state.groundTargetY = 20;
context.handleInput({}, entity, 0, false, false);
assert.equal(state.railType, 3);
assert.equal(state.designSpeed, rules.simpleSpeed(500, 3));
assert.equal(
	state.designLength,
	rules.minimumLength(500, state.designSpeed, 3),
);
assert.equal(state.groundTargetY, undefined);
heldName = null;
state.railType = 0;
state.designSpeed = 999;
state.designLength = 512;
context.handleInput({}, entity, 0, false, false);
assert.equal(state.railType, 0);
assert.equal(state.designSpeed, rules.simpleSpeed(500, 0));
assert.equal(
	state.designLength,
	rules.minimumLength(500, state.designSpeed, 0),
);
state.curveRadius = 10000;
state.designLength = 123.45;
state.groundTargetY = 20;
context.handleInput({}, entity, 0, false, false);
assert.equal(state.designSpeed, 130);
assert.equal(state.designLength, 123.45, "straight keeps its current length");
assert.equal(state.groundTargetY, 20, "straight keeps ground alignment");
state.curveRadius = 500;
const point = (x) => ({ posX: x, posY: 0, posZ: 0 });
const map = (radius) => ({
	getStartRP: () => point(0),
	getEndRP: () => point(100),
	getLength: () => 100,
	yaw: (t) =>
		((((170 +
			(Number.isFinite(radius)
				? (((100 * t) / radius) * 180) / Math.PI
				: 0) +
			180) %
			360) +
			360) %
			360) -
		180,
});
for (const end of [0, 100]) {
	state.selected = [{ kind: "rail", core: [1, 2, 3], position: [end, 0, 0] }];
	for (const radius of [Infinity, 10001, 10000, 9999, 500, -500]) {
		maps = [map(radius)];
		state.curveType = 0;
		context.handleInput({}, entity, 0, false, false);
		assert.equal(
			state.curveType,
			Math.abs(radius) >= 10000 ? 1 : 2,
			"connected radius " + radius + " at " + end,
		);
	}
}
state.selected = [{ kind: "free" }];
state.curveType = 0;
context.handleInput({}, entity, 0, false, false);
assert.equal(state.curveType, 1, "free start chooses entrance");
for (const type of [1, 2]) {
	state.curveType = type;
	state.selected = [{ kind: "rail", core: [1, 2, 3], position: [0, 0, 0] }];
	maps = [map(type === 1 ? 500 : Infinity)];
	context.handleInput({}, entity, 0, false, false);
	assert.equal(
		state.curveType,
		type,
		"explicit transition choice is preserved",
	);
}
railCore = null;
state.curveType = 0;
context.handleInput({}, entity, 0, false, false);
assert.equal(state.curveType, 0, "unloaded start does not guess curve type");
state.selected = [];
state.curveType = 1;
state.designSpeed = 110;
state.railType = 0;
state.designLength = 10;
context.renderToolGui(state, null);
assert.equal(context.rows[2].color, 0xff4444);
assert.equal(context.rows[7].color, 0xff4444);
state.designLength = 150;
context.renderToolGui(state, null);
assert.equal(context.rows[2].color, undefined);
assert.equal(context.rows[7].color, 0xff4444);
state.designSpeed = Math.floor(rules.speedLimit(500, 0));
context.renderToolGui(state, null);
assert.equal(
	context.rows[7].color,
	undefined,
	"within maximum cant stays normal",
);
state.designSpeed++;
context.renderToolGui(state, null);
assert.equal(
	context.rows[7].color,
	0xff4444,
	"cant deficiency is not allowed by the warning limit",
);
assert.equal(requests, 0);
for (const target of ["kaizpatch", "mc1710", "appleextended", "mc1122"]) {
	const directory = `dist/assets/minecraft/__targets__/${target}/scripts/superrailbuilderx`;
	const filename = fs
		.readdirSync(directory)
		.find(
			(name) =>
				name.startsWith("SRBXApiCompat.__rtmx_") &&
				name.endsWith(".compat.js"),
		);
	const script = fs.readFileSync(directory + "/" + filename, "utf8");
	const match = script.match(
		/SRBXApiCompat\.getHeldBuilderRailName = (function \(player\) \{[\s\S]*?\n      \});/,
	);
	assert(match, target + " held-rail adapter exists");
	const item = {
			getModelState: () => ({ getResourceName: () => "test1435" }),
		},
		ctx = vm.createContext({
			Packages: {
				jp: {
					ngt: {
						rtm: {
							RTMItem: { itemLargeRail: item },
							item: {
								ItemRail: {
									getProperty: (stack) => stack.property,
								},
							},
						},
					},
				},
			},
			AppleExtendedRailCompat: {
				propertyFromPlayer: (player) => player.state,
			},
		});
	const getName = vm.runInContext("(" + match[1] + ")", ctx);
	let held = {
		func_77973_b: () => item,
		getModelState: () => ({ getResourceName: () => "test1435" }),
		property: { railModel: "test1067" },
	};
	const player = {
		field_71071_by: { func_70448_g: () => held },
		state: { getResourceName: () => "test1435" },
	};
	assert.equal(
		getName(player),
		target === "kaizpatch" || target === "mc1710" ? "test1067" : "test1435",
	);
	held = { func_77973_b: () => ({}) };
	player.state = null;
	assert.equal(
		getName(player),
		null,
		target + " rejects non-rail held items",
	);
}
console.log(
	"Transition: Fresnel endpoints, entry/exit curvature, left/right/yaw, zero cant, length/speed rules, O/quick setup and HUD warnings passed",
);
