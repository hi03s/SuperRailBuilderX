import { NGTCore } from "jp.ngt.ngtlib";
import { PacketProtection } from "jp.ngt.ngtlib.network";
import { ProtectionManager } from "jp.ngt.ngtlib.protection";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { NBTTagCompound } from "net.minecraft.nbt";
import { World } from "net.minecraft.world";

export class SRBXRailProtectionCompat {
	static context(
		core: TileEntityLargeRailCore,
		allowRemoved: boolean,
	): { name: string; dimension: number } | null {
		if (!core) return null;
		const world = core.getWorldObj();
		if (!world || world.isRemote) return null;
		if (!allowRemoved) {
			if (!world.blockExists(core.xCoord, core.yCoord, core.zCoord))
				return null;
			const current = world.getTileEntity(
				core.xCoord,
				core.yCoord,
				core.zCoord,
			);
			if (current !== core) return null;
		}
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
