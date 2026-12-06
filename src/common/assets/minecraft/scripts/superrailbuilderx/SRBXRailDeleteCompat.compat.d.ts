import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { World } from "net.minecraft.world";
import { EntityPlayer } from "net.minecraft.entity.player";
import { SRBXRailDeleteTarget, SRBXRailDeleteResult } from "./SRBXRailDelete";
export { SRBXRailDeleteTarget, SRBXRailDeleteResult } from "./SRBXRailDelete";
export declare class SRBXRailDeleteCompat {
	static getMaps(core: TileEntityLargeRailCore): RailMap[];
	static getSignature(core: TileEntityLargeRailCore, index: number): string;
	static deleteRails(
		world: World,
		targets: SRBXRailDeleteTarget[],
		player: EntityPlayer,
	): SRBXRailDeleteResult;
}
