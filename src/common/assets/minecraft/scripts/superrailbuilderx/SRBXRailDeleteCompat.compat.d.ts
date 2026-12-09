import { SRBXRailDeleteApi } from "./SRBXRailDelete";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { World } from "net.minecraft.world";
import { EntityPlayer } from "net.minecraft.entity.player";
import { SRBXRailDeleteTarget, SRBXRailDeleteResult } from "./SRBXRailDelete";
export { SRBXRailDeleteTarget, SRBXRailDeleteResult } from "./SRBXRailDelete";
export declare class SRBXRailDeleteCompat {
	static getDiagnostic(
		core: TileEntityLargeRailCore,
		index: number,
		api: SRBXRailDeleteApi,
	): string;
	static getMaps(
		core: TileEntityLargeRailCore,
		api: SRBXRailDeleteApi,
	): RailMap[];
	static getSignature(
		core: TileEntityLargeRailCore,
		index: number,
		api: SRBXRailDeleteApi,
	): string;
	static deleteRails(
		world: World,
		targets: SRBXRailDeleteTarget[],
		player: EntityPlayer,
		api: SRBXRailDeleteApi,
	): SRBXRailDeleteResult;
}
