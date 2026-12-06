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
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
export class SRBXRailDeleteCompat {
	static getMaps(core: TileEntityLargeRailCore): RailMap[] {
		return SRBXApiCompat.getRailMapsForTool(core);
	}
	static getSignature(core: TileEntityLargeRailCore, index: number): string {
		const geometry = SRBXRailDelete.signature(this.describe(core), index);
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
		return SRBXRailDelete.run(targets, player, {
			resolve: (target) => resolve(target.core),
			resolveRef: (ref) => resolve(ref.core),
			key: (core) => SRBXApiCompat.getRailPositionCandidateKey(core),
			position: (core) => SRBXApiCompat.getRailCorePos(core),
			maps: (core) => this.describe(core),
			signature: (core, index) => this.getSignature(core, index),
			validate: (core) =>
				SRBXApiCompat.validateRailDeleteCore(world, core),
			capture: (core, selected) =>
				SRBXApiCompat.captureRailDelete(core, selected),
			remove: (core) => SRBXApiCompat.removeRailDeleteCore(world, core),
			create: (record, survivors) =>
				SRBXApiCompat.createRailDeleteRecord(
					world,
					player,
					record,
					survivors,
				),
			log: (message) =>
				NGTLog.debug("[SuperRailBuilderX delete] " + message),
		});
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
