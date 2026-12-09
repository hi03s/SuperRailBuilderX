import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { World } from "net.minecraft.world";
import {
	SRBXRailDeleteTarget,
	SRBXRailDeleteResult,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
export {
	SRBXRailDeleteTarget,
	SRBXRailDeleteResult,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
export class SRBXRailDeleteCompat {
	static getDiagnostic(): string {
		return "unsupported_target";
	}
	static getMaps(_core: TileEntityLargeRailCore): RailMap[] {
		return [];
	}
	static getSignature(
		_core: TileEntityLargeRailCore,
		_index: number,
	): string {
		return "";
	}
	static deleteRails(
		_world: World,
		_targets: SRBXRailDeleteTarget[],
		_player: EntityPlayer,
	): SRBXRailDeleteResult {
		return { status: "unsupported_target", refreshed: [], removed: [] };
	}
}
