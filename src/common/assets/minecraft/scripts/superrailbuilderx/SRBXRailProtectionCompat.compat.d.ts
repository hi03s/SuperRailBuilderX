import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { NBTTagCompound } from "net.minecraft.nbt";
import { World } from "net.minecraft.world";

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
	static getWorldCores(world: World): TileEntityLargeRailCore[];
	static getLoadedChunkKeys(world: World): string[];
	static getCoreChunkKey(core: TileEntityLargeRailCore): string;
	static serialize(core: TileEntityLargeRailCore): string;
}
