import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { World } from "net.minecraft.world";
import { NGTLog } from "jp.ngt.ngtlib.io";
import {
	SRBXRailDelete,
	SRBXRailDeleteMap,
	SRBXRailDeleteTarget,
	SRBXRailDeleteResult,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
export {
	SRBXRailDeleteTarget,
	SRBXRailDeleteResult,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
import { BlockPos } from "net.minecraft.util.math";
import { AppleExtendedRailCompat } from "./AppleExtendedRailCompat";
import { AppleExtendedRailToolsCompat } from "./AppleExtendedRailToolsCompat";
export class SRBXRailDeleteCompat {
	static getMaps(core: TileEntityLargeRailCore): RailMap[] {
		return AppleExtendedRailToolsCompat.getRailMapsForTool(core);
	}
	static getSignature(core: TileEntityLargeRailCore, index: number): string {
		const geometry = SRBXRailDelete.signature(this.describe(core), index);
		let subs = "";
		for (let i = 0; i < core.subRails.size(); i++)
			subs += "|" + core.subRails.get(i).writeToNBT().toString();
		return geometry
			? geometry +
					"|" +
					core.getResourceState().writeToNBT().toString() +
					"|" +
					core.getSignal() +
					subs
			: "";
	}
	static deleteRails(
		world: World,
		targets: SRBXRailDeleteTarget[],
		player: EntityPlayer,
	): SRBXRailDeleteResult {
		if (!player || player.world !== world || world.isRemote)
			return { status: "invalid_request", refreshed: [], removed: [] };
		const resolve = (
			position: [number, number, number],
		): TileEntityLargeRailCore | null => {
			const pos = new BlockPos(position[0], position[1], position[2]);
			if (!world.isBlockLoaded(pos)) return null;
			return AppleExtendedRailCompat.getCore(world, position);
		};
		return SRBXRailDelete.run(
			targets,
			{ posX: player.posX, posY: player.posY, posZ: player.posZ },
			{
				resolve: (target) => resolve(target.core),
				resolveRef: (ref) => resolve(ref.core),
				key: (core) => AppleExtendedRailCompat.coreKey(core),
				position: (core: TileEntityLargeRailCore) => {
					const p = core.getPos();
					return [p.getX(), p.getY(), p.getZ()];
				},
				maps: (core) => this.describe(core),
				signature: (core, index) => this.getSignature(core, index),
				validate: (core) =>
					AppleExtendedRailToolsCompat.validateRailDeleteCore(
						world,
						core,
					),
				capture: (core, selected) =>
					AppleExtendedRailToolsCompat.captureRailDelete(
						world,
						core,
						selected,
					),
				remove: (core) =>
					AppleExtendedRailCompat.breakRail(world, core),
				create: (record, survivors) =>
					AppleExtendedRailToolsCompat.createRailDeleteRecord(
						world,
						player,
						record,
						survivors,
					),
				log: (message) =>
					NGTLog.debug("[SuperRailBuilderX AE delete] " + message),
			},
		);
	}

	private static describe(
		core: TileEntityLargeRailCore,
	): SRBXRailDeleteMap[] {
		return this.getMaps(core).map((map) => {
			const geometry: number[] = [];
			for (const rp of [map.getStartRP(), map.getEndRP()])
				geometry.push(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
					rp.posX,
					rp.posY,
					rp.posZ,
					rp.direction,
					rp.switchType,
					rp.anchorYaw,
					rp.anchorPitch,
					rp.anchorLengthHorizontal,
					rp.anchorLengthVertical,
					rp.cantEdge,
					rp.cantCenter,
					rp.cantRandom,
				);
			return {
				length: map.getLength(),
				geometry,
				point: (index: number): [number, number, number] => {
					const p = map.getRailPos(128, index);
					return [p[1], map.getRailHeight(128, index), p[0]];
				},
			};
		});
	}
}
