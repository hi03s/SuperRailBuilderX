const fs = require("fs");
const vm = require("vm");
const assert = require("assert");
const ts = require("../../node_modules/.pnpm/node_modules/typescript");

class Compound {
	constructor(values = {}) {
		this.values = { ...values };
	}
	copy() {
		return new Compound(this.values);
	}
	getBoolean(key) {
		return this.values[key] === true;
	}
	setBoolean(key, value) {
		this.values[key] = value;
	}
	getString(key) {
		return this.values[key] === undefined ? "" : String(this.values[key]);
	}
	setString(key, value) {
		this.values[key] = String(value);
	}
	toString() {
		return JSON.stringify(this.values);
	}
}
class Core {
	constructor(world, x = 1, y = 2, z = 3) {
		this.world = world;
		this.xCoord = x;
		this.yCoord = y;
		this.zCoord = z;
		this.geometry = "before";
		this.position = {
			toString: () => `BlockPos{x=${x}, y=${y}, z=${z}}`,
			getX: () => x,
			getZ: () => z,
		};
	}
	getWorldObj() {
		return this.world;
	}
	getWorld() {
		return this.world;
	}
	getPos() {
		return this.position;
	}
	writeToNBT(data) {
		data.setString("geometry", this.geometry);
	}
}
class ChunkProvider {
	constructor(world) {
		this.loadedChunks = {
			iterator: () => {
				let i = 0;
				return {
					hasNext: () => i < world.chunks.length,
					next: () => world.chunks[i++],
				};
			},
		};
	}
	getLoadedChunks() {
		return this.loadedChunks;
	}
}
function load(file, modules) {
	const context = {
		exports: {},
		require: (name) => {
			assert(modules[name], `Unexpected import ${name}`);
			return modules[name];
		},
	};
	vm.runInNewContext(
		ts.transpileModule(fs.readFileSync(file, "utf8"), {
			compilerOptions: {
				target: ts.ScriptTarget.ES5,
				module: ts.ModuleKind.CommonJS,
			},
		}).outputText,
		context,
	);
	return context.exports;
}
for (const target of ["kaizpatch", "mc1710", "mc1122", "appleextended"]) {
	const records = new Map(),
		packets = [];
	let writes = 0,
		failPacket = false;
	const storage = {
		hasObject: (name) => records.has(name),
		getObject: (name) => records.get(name),
		setObject: (name, data) => {
			writes++;
			records.set(name, data);
		},
		removeObject: (name) => {
			writes++;
			records.delete(name);
		},
	};
	const modules = {
		"jp.ngt.ngtlib": {
			NGTCore: {
				NETWORK_WRAPPER: {
					sendToAll: (packet) => {
						if (failPacket) throw new Error("packet failed");
						packets.push(packet);
					},
				},
			},
		},
		"jp.ngt.ngtlib.network": {
			PacketProtection: class {
				constructor(name, data) {
					this.name = name;
					this.data = data.copy();
				}
			},
		},
		"jp.ngt.ngtlib.protection": {
			ProtectionManager: { INSTANCE: { getLockObj: () => storage } },
		},
		"jp.ngt.rtm.rail": { TileEntityLargeRailCore: Core },
		"net.minecraft.nbt": { NBTTagCompound: Compound },
		"net.minecraft.world.gen": { ChunkProviderServer: ChunkProvider },
	};
	const Compat = load(
		`src/${target}/assets/minecraft/scripts/superrailbuilderx/SRBXRailProtectionCompat.compat.ts`,
		modules,
	).SRBXRailProtectionCompat;
	modules[
		"@target/assets/minecraft/scripts/superrailbuilderx/SRBXRailProtectionCompat"
	] = { SRBXRailProtectionCompat: Compat };
	const Protection = load(
		"src/common/assets/minecraft/scripts/superrailbuilderx/SRBXRailProtection.ts",
		modules,
	).SRBXRailProtection;
	function makeWorld(dimension) {
		const world = {
			isRemote: false,
			blockExists: () => true,
			isBlockLoaded: () => true,
			chunks: [{ xPosition: 0, zPosition: 0, x: 0, z: 0 }],
			provider: { dimensionId: dimension, getDimension: () => dimension },
			cores: [],
			getTileEntity: (...args) =>
				world.cores.find((core) =>
					args.length === 1
						? core.getPos() === args[0]
						: core.xCoord === args[0] &&
							core.yCoord === args[1] &&
							core.zCoord === args[2],
				) || null,
			loadedTileEntityList: {
				iterator: () => {
					let i = 0;
					return {
						hasNext: () => i < world.cores.length,
						next: () => world.cores[i++],
					};
				},
			},
		};
		const provider = new ChunkProvider(world);
		world.getChunkProvider = () => provider;
		return world;
	}
	const world = makeWorld(0),
		core = new Core(world);
	world.cores.push(core);
	const name = Compat.context(core, false).name;
	assert.strictEqual(
		name,
		target === "kaizpatch" || target === "mc1710"
			? "TileEntity:1,2,3"
			: "TileEntity:BlockPos{x=1, y=2, z=3}",
	);
	Protection.protect(core);
	assert.strictEqual(records.get(name).getBoolean("Unbreakable"), true);
	assert.strictEqual(records.get(name).getBoolean("Uneditable"), false);
	assert.strictEqual(packets.length, 1);
	const once = writes;
	Protection.protect(core);
	assert.strictEqual(writes, once, "Repeated protection is idempotent");
	// Stale entries must never cause a chunk load during protection validation.
	const unloadedWorld = makeWorld(0);
	const unloaded = new Core(unloadedWorld);
	unloadedWorld.blockExists = unloadedWorld.isBlockLoaded = () => false;
	unloadedWorld.getTileEntity = () => {
		throw new Error("Unexpected chunk load");
	};
	assert.strictEqual(Compat.context(unloaded, false), null);
	assert(
		Compat.context(unloaded, true),
		"deleted-core cleanup needs no block lookup",
	);
	assert.strictEqual(typeof Compat.getWorldCores, "undefined");
	const snapshot = Protection.capture(core);
	snapshot.setString("ID", "mutated snapshot");
	assert.strictEqual(records.get(name).getString("ID"), Protection.ID);
	const otherWorld = makeWorld(1),
		other = new Core(otherWorld);
	otherWorld.cores.push(other);
	Protection.protect(other);
	assert.strictEqual(records.get(name).getString("SRBXDimensions"), "0,1");
	Protection.remove(core);
	assert.strictEqual(records.get(name).getString("SRBXDimensions"), "1");
	Protection.remove(other);
	assert.strictEqual(records.has(name), false);
	assert.deepStrictEqual(packets.at(-1).data.values, {});
	const foreign = new Compound({
		ID: "Existing key",
		Unbreakable: true,
		Uneditable: true,
	});
	records.set(name, foreign);
	Protection.protect(core);
	Protection.remove(core);
	assert.strictEqual(records.get(name), foreign);
	records.clear();
	world.isRemote = true;
	Protection.protect(core);
	Protection.remove(core);
	assert.strictEqual(records.size, 0, "Clients cannot change protection");
	world.isRemote = false;
	world.cores.length = 0;
	Protection.protect(core);
	assert.strictEqual(
		records.size,
		0,
		"Stale cores cannot acquire protection",
	);
	world.cores.push(core);
	failPacket = true;
	assert.throws(() => Protection.protect(core), /packet failed/);
	assert.strictEqual(
		records.has(name),
		false,
		"Failed sync restores storage",
	);
	failPacket = false;
	Protection.protect(core);
	Protection.removeDeleted(core);
	assert(records.has(name), "Live core protection must remain");
	world.cores.length = 0;
	Protection.removeDeleted(core);
	assert.strictEqual(records.has(name), false, "Deleted core is cleaned up");
	world.cores.push(core);
	Protection.restore(core, foreign);
	assert.deepStrictEqual(records.get(name).values, foreign.values);
	Protection.restore(core, null);
	assert.strictEqual(records.has(name), false);
	console.log(
		`${target}: protection, ownership preservation, dimensions, removal and sync failure passed`,
	);
}
