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
import { SRBXRailDeleteApi } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
export class SRBXRailDeleteCompat {
	static getDiagnostic(
		core: TileEntityLargeRailCore,
		index: number,
		api: SRBXRailDeleteApi,
	): string {
		try {
			const positions = api.getEditableRailPositions(
				core,
			) as JavaObjectArray<RailPosition>;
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
			const map = this.getMaps(core, api)[index];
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

	/** NBT compound iteration/toString order is not a network contract. */
	private static nbtSignature(tag: NBTBase): string {
		if (tag instanceof NBTTagCompound) {
			const keys: string[] = [],
				iterator = tag.func_150296_c().iterator();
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
			// 1.7.10 has no generic list getter. Consume a copy, never the source.
			const copy = tag.copy() as NBTTagList;
			while (copy.tagCount())
				entries.push(this.nbtSignature(copy.removeTag(0)));
			return "[" + entries.join(",") + "]";
		}
		return String(tag.getId()) + ":" + String(tag);
	}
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
		const positions = api.getEditableRailPositions(
			core,
		) as JavaObjectArray<RailPosition>;
		const isSwitch = core instanceof TileEntityLargeRailSwitchCore;
		const maps = isSwitch ? core.getAllRailMaps() : null;
		const count = isSwitch ? (maps ? maps.length : 0) : 1;
		let geometry = SRBXRailDelete.definitionSignature(
			positions,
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

		if (!geometry) return "";
		const nbt = new NBTTagCompound();
		core.getProperty().writeToNBT(nbt);
		let subs = "";
		for (let i = 0; i < core.subRails.size(); i++) {
			const sub = new NBTTagCompound();
			core.subRails.get(i).writeToNBT(sub);
			subs += "|" + this.nbtSignature(sub);
		}
		return (
			geometry +
			"|" +
			this.nbtSignature(nbt) +
			"|" +
			core.getSignal() +
			subs
		);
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
