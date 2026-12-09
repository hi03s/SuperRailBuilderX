const fs = require("fs"),
	vm = require("vm"),
	assert = require("assert");
const ts = require("../../node_modules/.pnpm/typescript@5.9.3/node_modules/typescript");
const root = "src/";
function evaluate(code, context) {
	vm.runInNewContext(
		ts.transpileModule(code, {
			compilerOptions: {
				target: ts.ScriptTarget.ES5,
				module: ts.ModuleKind.CommonJS,
			},
		}).outputText,
		context,
	);
}
function method(file, name, context) {
	const source = fs.readFileSync(root + file, "utf8");
	const start = source.indexOf("static " + name + "(");
	assert(start >= 0);
	const text = source.slice(start, source.indexOf("\n\t}", start) + 3);
	evaluate(
		"class Subject { " + text + " } exports.Subject=Subject;",
		context,
	);
	return context.exports.Subject;
}
for (const target of ["kaizpatch", "appleextended"])
	for (const remote of [false, true]) {
		const marks = [],
			logs = [];
		class Base {
			constructor(owner, x = 0) {
				this.owner = owner;
				this.xCoord = x;
				this.yCoord = 4;
				this.zCoord = 0;
				this.blockHeights = [0, 0, 0, 0];
				this.finishSetupBlockBounds = false;
			}
			getStartPoint() {
				return [this.xCoord, 4, 0];
			}
			getRailCore() {
				assert.notEqual(
					this.xCoord,
					99,
					"Never resolve unloaded owner",
				);
				return this.owner;
			}
			getPos() {
				return { x: this.xCoord };
			}
			heights() {
				if (!this.blockHeights)
					this.blockHeights = [this.owner.cant, 0, 0, 0];
				return this.blockHeights;
			}
		}
		Base.class = {
			getDeclaredField: (name) => ({
				setAccessible() {},
				set: (o, v) => (o[name] = v),
				setBoolean: (o, v) => (o[name] = v),
			}),
		};
		const core = { key: "section:one", cant: 8 },
			sameGroup = { key: core.key, cant: 8 },
			foreign = { key: "other", cant: 9 };
		const a = new Base(core),
			b = new Base(sameGroup, 1),
			c = new Base(foreign, 2),
			missing = new Base(null, 3),
			unloaded = new Base(null, 99);
		const tiles = [a, b, c, missing, unloaded, {}];
		const world = {
			isRemote: remote,
			loadedTileEntityList: {
				size: () => tiles.length,
				get: (i) => tiles[i],
			},
			blockExists: (x) => x !== 99,
			isBlockLoaded: (p) => p.x !== 99,
			markBlockForUpdate: (...p) => marks.push(p),
			getBlockState: () => ({}),
			notifyBlockUpdate: (p) => marks.push(p),
		};
		const context = {
			exports: {},
			TileEntityLargeRailBase: Base,
			AppleExtendedRailCompat: { coreKey: (c) => c.key },
			BlockPos: class {
				constructor(x) {
					this.x = x;
				}
			},
			NGTLog: { debug: (s) => logs.push(s) },
		};
		const file =
			target === "kaizpatch"
				? "kaizpatch/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat.compat.ts"
				: "appleextended/assets/minecraft/scripts/superrailbuilderx/AppleExtendedRailToolsCompat.ts";
		const api = method(file, "refreshRoadbedCache", context);
		api.getRailPositionCandidateKey = (c) => c.key;
		api.refreshRoadbedCache(world, core);
		assert.equal(a.heights()[0], 8);
		assert.equal(b.heights()[0], 8);
		assert.equal(
			c.heights()[0],
			0,
			"Unrelated crossing roadbed stays cached",
		);
		assert.equal(a.finishSetupBlockBounds, true);
		assert.equal(marks.length, 2);
		assert.equal(logs.length, 0);
		core.cant = 0;
		api.refreshRoadbedCache(world, core);
		assert.equal(a.heights()[0], 0, "Undo recomputes heights");
		Base.class.getDeclaredField = () => {
			throw Error("unsupported layout");
		};
		assert.doesNotThrow(() => api.refreshRoadbedCache(world, core));
		assert(logs.some((s) => s.includes("height cache refresh failed")));
	}
// Persistent notification is processed without a host/player dependency and
// survives the editor consuming its normal operation result.
const source = fs.readFileSync(
	root +
		"common/assets/minecraft/scripts/superrailbuilderx/render_cant_formatter.ts",
	"utf8",
);
let now = 0,
	update = { token: "first", positions: [[0, 4, 0]] },
	loaded = false,
	calls = 0;
class Base {
	getRailCore() {
		return this;
	}
}
const context = {
	exports: {},
	WeakHashMap: class extends Map {
		put(k, v) {
			this.set(k, v);
		}
	},
	System: { currentTimeMillis: () => now },
	SRBXVersionGuard: { clientStatus: () => "ok" },
	NGTOBuilderUtil: { getJsonData: () => update },
	TileEntityLargeRailBase: Base,
	SRBXApiCompat: {
		getWorld: () => ({}),
		getTileEntity: () => (loaded ? new Base() : null),
		refreshRailCoreClient: () => calls++,
	},
	NGTLog: { debug() {} },
};
const data = { getString: () => JSON.stringify(update) };
const entity = { getResourceState: () => ({ getDataMap: () => data }) };
evaluate(
	source.slice(
		source.indexOf("const roadbedRefreshes"),
		source.indexOf("function render(entity:"),
	),
	context,
);
context.refreshBroadcastRoadbeds(entity);
assert.equal(calls, 0);
loaded = true;
now = 250;
context.refreshBroadcastRoadbeds(entity);
assert.equal(calls, 1, "Late tile/NBT arrival retried");
now = 1000;
context.refreshBroadcastRoadbeds(entity);
assert.equal(calls, 2);
now = 5000;
context.refreshBroadcastRoadbeds(entity);
assert.equal(calls, 2, "Bounded retries");
update = {
	token: "undo",
	positions: [
		[0, 4, 0],
		[NaN, 4, 0],
	],
};
context.refreshBroadcastRoadbeds(entity);
assert.equal(
	calls,
	3,
	"Undo notification refreshes; invalid coordinates ignored",
);
assert(
	source.indexOf("refreshBroadcastRoadbeds(entity);") <
		source.indexOf("if (!host || host !== player) return;"),
	"Observers process broadcast before host-only input",
);
console.log(
	"Cant roadbed cache: Kaiz/AE, server/client, group ownership, Undo, unloaded guards, observers and bounded retries passed",
);
