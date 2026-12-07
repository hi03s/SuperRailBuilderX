const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const root = "dist/assets/minecraft/scripts/superrailbuilderx/";
const read = (name) =>
	fs
		.readFileSync(root + name + ".js", "utf8")
		.replace(/RTMX_COMPAT_\w+\.(SRBXApiCompat|RTMApiCompat)/g, "$1");
function fn(source, name) {
	const start = source.indexOf("function " + name + "(");
	assert(start >= 0, name);
	return source.slice(start, source.indexOf("\n}", start) + 2);
}
let result = "ok";
const builder = vm.createContext({
	builderB: true,
	crossoverBuilder: false,
	copyPoint: (p) => p,
	dataKey: (s) => s,
	resultMessage: (s) => s,
	NGTLog: { sendChatMessage() {} },
});
vm.runInContext(fn(read("render_builder1"), "handleResult"), builder);
const entity = {
	getResourceState: () => ({
		getDataMap: () => ({
			getString: () => result,
			getBoolean: () => false,
			setString() {},
		}),
	}),
};
for (const type of [1, 2]) {
	for (const status of ["ok", "invalid_design", "waiting"]) {
		result = status;
		const state = {
			curveType: type,
			selected: [],
			awaitingResult: true,
			pendingAction: "create",
		};
		builder.handleResult({}, entity, state);
		assert.equal(state.curveType, status === "ok" ? 0 : type);
	}
}
class Core {
	getRailCore() {
		return this;
	}
}
const core = new Core();
let ctrl = false,
	selected = null;
const map = {
	getLength: () => 40,
	getNearlestPoint: (s, x) => Math.round((x / 40) * s),
	getRailPos: (s, i) => [0, (i / s) * 40],
	getRailHeight: (s, i) => i / s,
};
const splitter = vm.createContext({
	keys: { downOptionKey: () => ctrl },
	getState: () => ({ selected, ignoredRailKeys: {} }),
	NGTOBuilderUtilClient: {
		getLookingPos: () => ({ posX: 4, posY: 0.1, posZ: 0 }),
	},
	TileEntityLargeRailBase: Core,
	MIN_RESULT_LENGTH: 3,
	MIN_SPLITTABLE_LENGTH: 6,
	SRBXApiCompat: {
		getWorld: () => ({}),
		getTileEntity: () => core,
		getRailPositionCandidateKey: () => "r",
		getRailCorePos: () => [0, 0, 0],
		getEditableRailPositions: () => [{}, {}],
		getLogicalRailMap: () => map,
		requiresRailBoundarySnap: () => false,
	},
});
vm.runInContext(
	fn(read("render_rail_splitter"), "railPoint") +
		fn(read("render_rail_splitter"), "findHoverTarget"),
	splitter,
);
assert.equal(splitter.findHoverTarget({}, 0).ratio, 0.1);
ctrl = true;
let target = splitter.findHoverTarget({}, 0);
assert.equal(target.ratio, 0.5);
assert.deepEqual(Array.from(target.position), [20, 0.5, 0]);
selected = target;
assert.equal(
	splitter.findHoverTarget({}, 0).ratio,
	0.1,
	"Ctrl does not replace a confirmed split",
);
const overlaySource = fs
	.readFileSync(
		"dist/assets/minecraft/__targets__/kaizpatch/scripts/superrailbuilderx/SRBXHudOverlay.js",
		"utf8",
	)
	.replace(/^var \w+ = Packages\.[^;]+;\r?\n/gm, "");
class JavaMap extends Map {
	put(k, v) {
		this.set(k, v);
	}
	remove(k) {
		const v = this.get(k);
		this.delete(k);
		return v;
	}
}
const registry = new JavaMap();
let listener,
	registrations = 0,
	now = 100,
	draws = [],
	screen = null;
class Overlay {
	static ElementType = { ALL: "ALL" };
}
Overlay.Post = class {
	getListenerList() {
		return {
			register: (id, priority, value) => {
				assert.equal(id, 7);
				registrations++;
				listener = value;
			},
		};
	}
};
const overlay = vm.createContext({
	Packages: {
		net: {
			minecraft: { launchwrapper: { Launch: { blackboard: registry } } },
		},
		cpw: {
			mods: { fml: { common: { eventhandler: { IEventListener: {} } } } },
		},
		java: { lang: { Runnable: {} } },
	},
	Java: {
		extend: (_type, methods) =>
			class {
				constructor() {
					Object.assign(this, methods);
				}
			},
	},
	HashMap: JavaMap,
	System: { currentTimeMillis: () => now },
	MinecraftForge: { EVENT_BUS: {} },
	EventPriority: { LOWEST: "LOWEST" },
	EventBus: {
		class: {
			getDeclaredField: () => ({ setAccessible() {}, getInt: () => 7 }),
		},
	},
	RenderGameOverlayEvent: Overlay,
	NGTUtilClient: { getMinecraft: () => ({ field_71462_r: screen }) },
	NGTLog: {
		debug: (s) => {
			throw new Error(s);
		},
	},
});
overlay.Packages.java.util = { HashMap: JavaMap };
overlay.Packages.java.lang.System = overlay.System;
Object.assign(overlay.Packages.cpw.mods.fml.common.eventhandler, {
	EventBus: overlay.EventBus,
	EventPriority: overlay.EventPriority,
});
overlay.Packages.net.minecraftforge = {
	common: { MinecraftForge: overlay.MinecraftForge },
	client: { event: { RenderGameOverlayEvent: Overlay } },
};
overlay.Packages.jp = {
	ngt: {
		ngtlib: {
			util: { NGTUtilClient: overlay.NGTUtilClient },
			io: { NGTLog: overlay.NGTLog },
		},
	},
};
vm.runInContext(overlaySource, overlay);
const hud = overlay.SRBXHudOverlay;
assert(hud.defer(() => draws.push("old")));
assert(hud.defer(() => draws.push("new")));
assert.equal(registrations, 1);
listener.invoke({ type: "HOTBAR" });
assert.deepEqual(draws, []);
listener.invoke({ type: "ALL" });
assert.deepEqual(draws, ["new"]);
listener.invoke({ type: "ALL" });
assert.deepEqual(draws, ["new"]);
hud.defer(() => draws.push("stale"));
now += 251;
listener.invoke({ type: "ALL" });
assert.deepEqual(draws, ["new"]);
hud.defer(() => draws.push("menu"));
screen = {};
listener.invoke({ type: "ALL" });
assert.deepEqual(draws, ["new"]);
let screenHud = null,
	deferredCalls = 0;
const route = vm.createContext({
	guiRenderingDisabled: true,
	NGTUtilClient: { getMinecraft: () => ({ field_71462_r: screenHud }) },
	SRBXApiCompat: {
		deferToolHud: () => {
			deferredCalls++;
			return true;
		},
	},
	Packages: {
		jp: {
			ngt: {
				ngtlib: {
					util: {
						NGTUtilClient: {
							getMinecraft: () => ({ field_71462_r: screenHud }),
						},
					},
				},
			},
		},
	},
});
vm.runInContext(fn(read("SRBXToolGui"), "renderSharedGui"), route);
route.renderSharedGui("builder", {}, []);
assert.equal(deferredCalls, 1, "world HUD is deferred");
screenHud = {};
route.renderSharedGui("tool-wheel", {}, []);
route.renderSharedGui("builder-settings", {}, []);
assert.equal(deferredCalls, 1, "GuiScreen wheel/settings remain immediate");
console.log(
	"Tool refinements: successful-create reset, Ctrl midpoint, deferred HUD singleton/stale/menu handling passed",
);
