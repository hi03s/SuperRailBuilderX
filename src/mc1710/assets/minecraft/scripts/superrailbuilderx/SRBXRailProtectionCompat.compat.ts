import { NGTCore } from "jp.ngt.ngtlib";
import { PacketProtection } from "jp.ngt.ngtlib.network";
import { ProtectionManager } from "jp.ngt.ngtlib.protection";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { NBTTagCompound } from "net.minecraft.nbt";
import { World } from "net.minecraft.world";
import { ChunkProviderServer } from "net.minecraft.world.gen";

export class SRBXRailProtectionCompat {
	static context(
		core: TileEntityLargeRailCore,
		allowRemoved: boolean,
	): { name: string; dimension: number } | null {
		if (!core) return null;
		const world = core.getWorldObj();
		if (!world || world.isRemote) return null;
		const current = world.getTileEntity(
			core.xCoord,
			core.yCoord,
			core.zCoord,
		);
		if (!allowRemoved && current !== core) return null;
		return {
			name: `TileEntity:${core.xCoord},${core.yCoord},${core.zCoord}`,
			dimension: world.provider.dimensionId,
		};
	}
	static clientContext(
		core: TileEntityLargeRailCore,
		allowRemoved: boolean,
	): { name: string; dimension: number } | null {
		if (!core) return null;
		const world = core.getWorldObj();
		if (!world) return null;
		const current = world.getTileEntity(
			core.xCoord,
			core.yCoord,
			core.zCoord,
		);
		if (!allowRemoved && current !== core) return null;
		return {
			name: `TileEntity:${core.xCoord},${core.yCoord},${core.zCoord}`,
			dimension: world.provider.dimensionId,
		};
	}

	static getWorldCores(world: World): TileEntityLargeRailCore[] {
		const result: TileEntityLargeRailCore[] = [];
		if (!world || world.isRemote) return result;
		const iterator = world.loadedTileEntityList.iterator();
		while (iterator.hasNext()) {
			const tile = iterator.next();
			if (
				tile instanceof TileEntityLargeRailCore &&
				this.context(tile, false)
			)
				result.push(tile);
		}
		return result;
	}

	static getLoadedChunkKeys(world: World): string[] {
		const result: string[] = [];
		if (!world || world.isRemote) return result;
		const provider = world.getChunkProvider();
		if (!(provider instanceof ChunkProviderServer))
			throw new Error("SRBX server chunk provider unavailable");
		const iterator = provider.loadedChunks.iterator();
		while (iterator.hasNext()) {
			const chunk = iterator.next() as net.minecraft.world.chunk.Chunk;
			result.push(`${chunk.xPosition},${chunk.zPosition}`);
		}
		return result;
	}

	static getCoreChunkKey(core: TileEntityLargeRailCore): string {
		return `${core.xCoord >> 4},${core.zCoord >> 4}`;
	}

	static serialize(core: TileEntityLargeRailCore): string {
		const data = new NBTTagCompound();
		core.writeToNBT(data);
		return String(data.toString());
	}

	static read(name: string): NBTTagCompound | null {
		const data = ProtectionManager.INSTANCE.getLockObj();
		return data.hasObject(name) ? data.getObject(name) : null;
	}

	static write(name: string, data: NBTTagCompound | null): void {
		const storage = ProtectionManager.INSTANCE.getLockObj();
		const previous = storage.hasObject(name)
			? (storage.getObject(name).copy() as NBTTagCompound)
			: null;
		if (data) storage.setObject(name, data);
		else storage.removeObject(name);
		try {
			NGTCore.NETWORK_WRAPPER.sendToAll(
				new PacketProtection(name, data || new NBTTagCompound()),
			);
		} catch (error) {
			// Do not leave a silently half-applied protection change on sync failure.
			if (previous) storage.setObject(name, previous);
			else storage.removeObject(name);
			throw error;
		}
	}
}
