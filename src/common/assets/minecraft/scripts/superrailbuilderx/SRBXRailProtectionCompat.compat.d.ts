import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { NBTTagCompound } from "net.minecraft.nbt";

export declare class SRBXRailProtectionCompat {
	static context(
		core: TileEntityLargeRailCore,
		allowRemoved: boolean,
	): { name: string; dimension: number } | null;
	static clientContext(
		core: TileEntityLargeRailCore,
		allowRemoved: boolean,
	): { name: string; dimension: number } | null;
	static read(name: string): NBTTagCompound | null;
	static write(name: string, data: NBTTagCompound | null): void;
}
