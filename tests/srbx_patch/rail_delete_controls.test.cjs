const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root =
	process.env.SRBX_TEST_DIST ||
	"dist/assets/minecraft/scripts/superrailbuilderx/";
const client = fs.readFileSync(root + "render_rail_delete.js", "utf8");
const server = fs.readFileSync(root + "server_rail_delete.js", "utf8");
assert(
	client.includes('keys.registerAction("clear"'),
	"C key is registered for clearing",
);
const bindingContext = vm.createContext({});
vm.runInContext(
	fs.readFileSync(root + "SRBXKeyBindings.js", "utf8"),
	bindingContext,
);
assert.equal(bindingContext.SRBX_KEY_BINDINGS.delete.keys.clear.key, "C");
assert.equal(bindingContext.SRBX_KEY_BINDINGS.delete.keys.clear.option, false);
function fn(source, name) {
	const start = source.indexOf("function " + name + "(");
	assert(start >= 0, name);
	return source.slice(start, source.indexOf("\n}", start) + 2);
}
const values = {},
	sent = [],
	messages = [],
	removed = [],
	refreshed = [];
const data = {
	getString: (key) => values[key] || "",
	setString: (key, value) => {
		values[key] = value;
	},
	getBoolean: (key) => values[key] === true,
	setBoolean: (key, value) => {
		values[key] = value;
	},
};
const entity = { getResourceState: () => ({ getDataMap: () => data }) };
class Base {
	getRailCore() {
		return this;
	}
}
const core = new Base();
let looking = { posX: 6, posY: 0, posZ: 0 },
	getMapCalls = 0;
const map = (z) => ({
	getLength: () => 20,
	getNearlestPoint: (_, x) => x * 2,
	getRailPos: (split, at) => [z, (at * 20) / split],
	getRailHeight: () => 0,
});
const maps = [map(0), map(2)];
const compat = {
	getWorld: () => ({}),
	getLoadedRailCores: () => [core, core],
	getRailPositionCandidateKey: () => "switch-A",
	getRailCorePos: () => [0, 0, 0],
	getTileEntity: () => core,
	refreshRailCoreClient: (value) => refreshed.push(value),
	removeRailClientGhost: (_, pos, key) => removed.push(key),
};
const deletion = {
	getDiagnostic: () => "selection-trace",
	getMaps: () => {
		getMapCalls++;
		return maps;
	},
	getSignature: (_, index) => "signature-" + index,
};
let current = { selected: [], awaiting: false },
	pressed = {},
	down = {};
const context = vm.createContext({
	SRBXApiCompat: compat,
	SRBXRailDeleteCompat: deletion,
	TileEntityLargeRailBase: Base,
	MCWrapperClient: { getPlayer: () => ({}) },
	NGTOBuilderUtilClient: { getLookingPos: () => looking },
	NGTOBuilderUtil: {
		getJsonData: (_, key) => values[key] || null,
		resetJsonData: (_, key) => {
			delete values[key];
		},
	},
	SRBXVersionGuard: {
		send: (_, key, request) => {
			sent.push({ key, request });
			return true;
		},
	},
	NGTLog: {
		debug: (message) => messages.push(message),
		sendChatMessage: (_, message) => messages.push(message),
	},
	state: () => current,
	keys: { pressed: (key) => !!pressed[key], down: (key) => !!down[key] },
});
for (const alias of (client + server).match(/RTMX_COMPAT_\w+/g) || []) {
	context[alias] = { SRBXApiCompat: compat, SRBXRailDeleteCompat: deletion };
}
for (const name of [
	"selectionKey",
	"reportLookupError",
	"findCandidate",
	"findSelectedMap",
	"candidate",
	"selectedMap",
	"selectionDiagnostic",
	"send",
	"result",
	"input",
])
	vm.runInContext(fn(client, name), context);
context.lookupErrorReported = false;
const first = context.candidate(entity, 0);
assert.equal(
	first.mapIndex,
	0,
	"Straight switch side is independently selectable",
);
assert.equal(
	getMapCalls,
	1,
	"Duplicate section cores are reduced to one logical rail",
);
looking = { posX: 6, posY: 0, posZ: 2 };
const second = context.candidate(entity, 0);
assert.equal(second.mapIndex, 1, "Branch side is independently selectable");
assert.notEqual(context.selectionKey(first), context.selectionKey(second));
looking = { posX: 6, posY: 0, posZ: 0 };
context.input({}, entity, 0, true, false);
assert.equal(current.selected.length, 1);
looking = { posX: 6, posY: 0, posZ: 2 };
context.input({}, entity, 0, true, false);
assert.equal(
	current.selected.length,
	2,
	"Both maps of one switch can be selected",
);
context.input({}, entity, 0, true, false);
assert.equal(current.selected.length, 1, "Right click toggles exactly one map");
context.input({}, entity, 0, true, false);
context.input({}, entity, 0, false, true);
assert.equal(
	current.selected.length,
	1,
	"Left click removes the last selection",
);
pressed.clear = true;
context.input({}, entity, 0, false, false);
pressed.clear = false;
assert.equal(current.selected.length, 0, "C clears every selected rail");
looking = { posX: 6, posY: 0, posZ: 0 };
context.input({}, entity, 0, true, false);
assert.equal(current.selected.length, 1, "Selection can resume after C clear");
pressed.apply = true;
context.input({}, entity, 0, false, false);
assert.equal(sent.length, 1);
assert.equal(sent[0].key, "railDeleteRequest");
assert.equal(sent[0].request.targets[0].signature, "signature-0");
assert(
	!("position" in sent[0].request.targets[0]),
	"Only validated identifiers go to server",
);
context.input({}, entity, 0, true, true);
assert.equal(sent.length, 1, "Pending request prevents repeated application");
assert.equal(current.selected.length, 1, "Pending request freezes selection");
pressed.apply = false;
values.railDeleteResult = "rail_changed";
context.result({}, entity, current);
assert.equal(current.awaiting, false);
assert.equal(
	current.selected.length,
	1,
	"Failure preserves selections for review",
);
assert(messages.pop().includes("rail_changed"));
current.awaiting = true;
values.railDeleteResult = "ok";
values.railDeleteClientUpdate = [[0, 0, 0]];
values.railDeleteRemovedRails = [
	{ core: [0, 0, 0], key: "switch-A" },
	{ core: [4, 0, 0], key: "deleted-B" },
];
context.result({}, entity, current);
assert.equal(current.selected.length, 0, "Successful removal clears selection");
assert.deepEqual(
	removed,
	["deleted-B"],
	"Recreated live rail is retained while removed ghost is cleared",
);
assert.equal(refreshed.length, 1);
assert.equal(
	context.selectedMap(entity, { ...first, signature: "stale" }),
	null,
	"Stale geometry is not highlighted",
);
let gui;
context.SRBXToolGui = {
	render: (_, __, rows) => {
		gui = rows;
	},
};
context.GUI_TOOL_ICON = {};
vm.runInContext(fn(client, "renderToolGui"), context);
context.renderToolGui({ selected: [first, second], awaiting: true });
assert.equal(gui[0].label, "撤去選択:2線形");
assert.equal(gui.length, 1, "GUI contains the selected count only");

const highlights = [],
	translations = [];
let matrixDepth = 0;
context.GL11 = {
	glPushMatrix: () => matrixDepth++,
	glPopMatrix: () => matrixDepth--,
	glTranslatef: (x, y, z) => translations.push([x, y, z]),
};
context.NGTOBuilderUtilClient.getInterpolatedPos = () => [10, 20, 30];
context.SRBXRailHighlight = { render: (...args) => highlights.push(args) };
vm.runInContext(fn(client, "highlight"), context);
vm.runInContext(fn(client, "renderHighlights"), context);
context.renderHighlights(entity, 0.5, { selected: [first] }, second);
assert.equal(
	highlights.length,
	2,
	"Selected and hover rails call the shared renderer",
);
assert.equal(highlights[0][1], maps[0], "Only selected straight map is passed");
assert.equal(highlights[0][2], "ff4444");
assert.equal(
	highlights[1][1],
	maps[1],
	"Branch hover keeps the independent map",
);
assert.equal(highlights[1][2], "ffff00");
assert.deepEqual(translations[0], [-10, -20, -30]);
assert.equal(matrixDepth, 0, "Shared highlight restores the entity transform");
highlights.length = 0;
context.renderHighlights(entity, 0, { selected: [first, second] }, first);
assert.equal(highlights.length, 2);
assert.equal(highlights[0][1], maps[1]);
assert.equal(highlights[0][2], "ff4444");
assert.equal(highlights[1][1], maps[0]);
assert.equal(highlights[1][2], "aa2222", "Selected hover uses dark red");
const sharedRender = context.SRBXRailHighlight.render;
context.SRBXRailHighlight.render = () => {
	throw new Error("renderer unavailable");
};
context.highlight(entity, 0, maps[0], "ff4444");
assert.equal(matrixDepth, 0, "Renderer failure also restores the transform");
assert(messages.pop().includes("client rail lookup failed"));
context.SRBXRailHighlight.render = sharedRender;
context.lookupErrorReported = false;

// Visuals render on the normal material passes just like the existing tools;
// only input and GUI remain restricted to the primary pass.
const playerHost = {},
	nativeWorld = {
		getEntityByID: () => playerHost,
		func_73045_a: () => playerHost,
	};
const previousWorld = compat.getWorld,
	previousFollowing = compat.doFollowing;
compat.getWorld = () => nativeWorld;
compat.doFollowing = () => {};
context.MCWrapperClient.getPlayer = () => playerHost;
context.Packages = {
	jp: {
		ngt: { ngtlib: { util: { MCWrapperClient: context.MCWrapperClient } } },
	},
};
context.renderer = { currentMatId: 1 };
context.body = { render() {} };
context.SRBXToolWheel = { update: () => false };
values.hostPlayerEntityId = "1";
current = { selected: [first], awaiting: false };
looking = { posX: 6, posY: 0, posZ: 2 };
highlights.length = 0;
vm.runInContext(fn(client, "render"), context);
context.render(entity, 1, 0);
assert.equal(
	highlights.length,
	2,
	"Non-primary passes still draw selected and hover highlights",
);
compat.getWorld = previousWorld;
compat.doFollowing = previousFollowing;
current = { selected: [], awaiting: false };
let invocation;
deletion.deleteRails = (...args) => {
	invocation = args;
	return { status: "ok", refreshed: [], removed: [] };
};
vm.runInContext(fn(server, "process"), context);
const player = {};
assert.equal(
	context.process(entity, player, { action: "apply", targets: [] }).status,
	"invalid_request",
);
assert.equal(invocation, undefined);
context.process(entity, player, { action: "apply", targets: [first] });
assert.equal(
	invocation[2],
	player,
	"Authenticated host reaches server distance checks",
);
assert(
	/!previousRight && right/.test(client) &&
		/!previousLeft && left/.test(client),
	"Mouse clicks use press edges",
);
console.log(
	"Rail removal controls: independent switch maps, multi-select/toggle/back, versioned single request, pending guard, stale geometry, result refresh and server host passed",
);

const originalGetMaps = deletion.getMaps;
deletion.getMaps = () => {
	throw new Error("broken compat");
};
assert.equal(context.candidate(entity, 0), null);
assert.equal(context.selectedMap(entity, first), null);
assert.equal(
	messages.filter((s) => s.includes("client rail lookup failed")).length,
	1,
);
deletion.getMaps = originalGetMaps;
assert(
	context.candidate(entity, 0),
	"lookup recovers without restarting the tool",
);
