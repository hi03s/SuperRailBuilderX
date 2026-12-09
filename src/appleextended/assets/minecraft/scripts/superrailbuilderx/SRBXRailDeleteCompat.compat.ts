import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
	TileEntityLargeRailSwitchCore,
} from "jp.ngt.rtm.rail";
import { RailMap, RailPosition } from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { World } from "net.minecraft.world";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { NBTBase, NBTTagCompound, NBTTagList } from "net.minecraft.nbt";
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
	static getDiagnostic(
		core: TileEntityLargeRailCore,
		index: number,
		api?: unknown,
	): string {
		try {
			const positions = AppleExtendedRailCompat.getLogicalPositions(core);
			if (!positions || !positions.length) return "missing_positions";
			const rp = positions[0],
				nbt = rp.writeToNBT();
			const values = (p: RailPosition): number[] => [
				p.direction,
				p.switchType,
				p.anchorYaw,
				p.anchorPitch,
				p.anchorLengthHorizontal,
				p.anchorLengthVertical,
				p.cantEdge,
				p.cantCenter,
				p.cantRandom,
			];
			const fields = values(rp),
				definition = SRBXRailDelete.definitionSignature(
					positions,
					1,
					0,
				).slice(0, 320);
			const map = this.getMaps(core)[index];
			const clazz = (o: unknown) =>
				String(
					(o as { getClass(): java.lang.Class<unknown> })
						.getClass()
						.getName(),
				);
			return JSON.stringify({
				format: "core-rp2",
				coreClass: clazz(core),
				rpClass: clazz(rp),
				fields,
				mapFields: map ? values(map.getStartRP()) : [],
				nbtFields: [
					nbt.getByte("Direction"),
					nbt.getByte("SwitchType"),
					nbt.getFloat("A_Direction"),
					nbt.getFloat("A_Pitch"),
					nbt.getFloat("A_Length"),
					nbt.getFloat("A_LenV"),
					nbt.getFloat("C_Edge"),
					nbt.getFloat("C_Center"),
					nbt.getFloat("C_Random"),
				],
				definition,
			}).slice(0, 1200);
		} catch (error) {
			return "diagnostic_error:" + String(error).slice(0, 200);
		}
	}

	private static nbtSignature(tag: NBTBase): string {
		if (tag instanceof NBTTagCompound) {
			const keys: string[] = [],
				iterator = tag.getKeySet().iterator();
			while (iterator.hasNext()) keys.push(String(iterator.next()));
			keys.sort();
			return (
				"{" +
				keys
					.map(
						(key) =>
							JSON.stringify(key) +
							":" +
							this.nbtSignature(tag.getTag(key)),
					)
					.join(",") +
				"}"
			);
		}
		if (tag instanceof NBTTagList) {
			const entries: string[] = [];
			for (let i = 0; i < tag.tagCount(); i++)
				entries.push(this.nbtSignature(tag.get(i)));
			return "[" + entries.join(",") + "]";
		}
		return String(tag.getId()) + ":" + String(tag);
	}
	static getMaps(core: TileEntityLargeRailCore): RailMap[] {
		return AppleExtendedRailToolsCompat.getRailMapsForTool(core);
	}
	static getSignature(core: TileEntityLargeRailCore, index: number): string {
		const isSwitch = core instanceof TileEntityLargeRailSwitchCore;
		const maps = isSwitch ? core.getAllRailMaps() : null;
		const count = isSwitch ? (maps ? maps.length : 0) : 1;
		let geometry = SRBXRailDelete.definitionSignature(
			AppleExtendedRailCompat.getLogicalPositions(core),
			count,
			index,
		);
		if (geometry && maps) {
			const route: number[] = [];
			for (let i = 0; i < maps.length; i++)
				for (const p of [maps[i].getStartRP(), maps[i].getEndRP()])
					route.push(
						p.blockX,
						p.blockY,
						p.blockZ,
						p.posX,
						p.posY,
						p.posZ,
					);
			if (route.some((n) => !isFinite(n))) return "";
			geometry += "|route:" + route.join(",");
		}

		let subs = "";
		for (let i = 0; i < core.subRails.size(); i++)
			subs += "|" + this.nbtSignature(core.subRails.get(i).writeToNBT());
		return geometry
			? geometry +
					"|" +
					this.nbtSignature(core.getResourceState().writeToNBT()) +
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
