import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { World } from "net.minecraft.world";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { NBTTagCompound } from "net.minecraft.nbt";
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
import { SRBXRailDeleteApi } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
export class SRBXRailDeleteCompat {
	static getMaps(
		core: TileEntityLargeRailCore,
		api: SRBXRailDeleteApi,
	): RailMap[] {
		return api.getRailMapsForTool(core);
	}
	static getSignature(
		core: TileEntityLargeRailCore,
		index: number,
		api: SRBXRailDeleteApi,
	): string {
		const geometry = SRBXRailDelete.signature(
			this.describe(core, api),
			index,
		);
		if (!geometry) return "";
		const nbt = new NBTTagCompound();
		core.getProperty().writeToNBT(nbt);
		let subs = "";
		for (let i = 0; i < core.subRails.size(); i++) {
			const sub = new NBTTagCompound();
			core.subRails.get(i).writeToNBT(sub);
			subs += "|" + sub.toString();
		}
		return geometry + "|" + nbt.toString() + "|" + core.getSignal() + subs;
	}
	static deleteRails(
		world: World,
		targets: SRBXRailDeleteTarget[],
		player: EntityPlayer,
		api: SRBXRailDeleteApi,
	): SRBXRailDeleteResult {
		if (!player || player.worldObj !== world || world.isRemote)
			return { status: "invalid_request", refreshed: [], removed: [] };
		const resolve = (
			position: [number, number, number],
		): TileEntityLargeRailCore | null => {
			if (!world.blockExists(position[0], position[1], position[2]))
				return null;
			const tile = world.getTileEntity(
				position[0],
				position[1],
				position[2],
			);
			return tile instanceof TileEntityLargeRailBase
				? tile.getRailCore()
				: null;
		};
		return SRBXRailDelete.run(
			targets,
			{ posX: player.posX, posY: player.posY, posZ: player.posZ },
			{
				resolve: (target) => resolve(target.core),
				resolveRef: (ref) => resolve(ref.core),
				key: (core) => api.getRailPositionCandidateKey(core),
				position: (core) => api.getRailCorePos(core),
				maps: (core) => this.describe(core, api),
				signature: (core, index) => this.getSignature(core, index, api),
				validate: (core) => api.validateRailDeleteCore(world, core),
				capture: (core, selected) =>
					api.captureRailDelete(core, selected),
				remove: (core) => api.removeRailDeleteCore(world, core),
				create: (record, survivors) =>
					api.createRailDeleteRecord(
						world,
						player,
						record,
						survivors,
					),
				log: (message) =>
					NGTLog.debug("[SuperRailBuilderX delete] " + message),
			},
		);
	}

	private static describe(
		core: TileEntityLargeRailCore,
		api: SRBXRailDeleteApi,
	): SRBXRailDeleteMap[] {
		return this.getMaps(core, api).map((map) => {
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
