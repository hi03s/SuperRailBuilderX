import { SRBXRailChanges } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailChanges";
import { BlockUtil } from "jp.ngt.ngtlib.block";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { RTMRail } from "jp.ngt.rtm";
import {
	BlockLargeRailBase,
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailMap, RailMapBasic, RailPosition } from "jp.ngt.rtm.rail.util";
import { ResourceStateRail } from "jp.ngt.rtm.modelpack.state";
import { BlockPos } from "net.minecraft.util.math";
import { World } from "net.minecraft.world";
import { NBTBase, NBTTagCompound } from "net.minecraft.nbt";
import { Block } from "net.minecraft.block";
import { SRBXRoadbedOwnership } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRoadbedOwnership";
import { TileEntityLargeRailSectionCore } from "jp.apple.appleextended.rail";

/** Preserve existing rail blocks before any block or ownership write. */
export class AppleExtendedRoadbedPlacement {
	static ownerKey(core: TileEntityLargeRailCore): string {
		if (
			core instanceof TileEntityLargeRailSectionCore &&
			core.isRailSection()
		)
			return `section:${core.getRailGroupId().toString()}`;
		const pos = core.getPos();
		return `core:${pos.getX()},${pos.getY()},${pos.getZ()}`;
	}

	static restorePromotion(world: World, record: NBTTagCompound | null): void {
		if (!record) return;
		const nbt = record.getCompoundTag("tile");
		const pos = new BlockPos(
			nbt.getInteger("x"),
			nbt.getInteger("y"),
			nbt.getInteger("z"),
		);
		const prior = BlockUtil.getTileEntity(
			world,
			nbt.getInteger("spX"),
			nbt.getInteger("spY"),
			nbt.getInteger("spZ"),
		);
		if (
			!(prior instanceof TileEntityLargeRailCore) ||
			this.ownerKey(prior) !== record.getString("key")
		)
			return;
		const empty = world.isAirBlock(pos);
		if (empty)
			BlockUtil.setBlock(
				world,
				pos.getX(),
				pos.getY(),
				pos.getZ(),
				Block.getBlockById(record.getInteger("block")),
				record.getInteger("metadata"),
				2,
			);
		const tile = world.getTileEntity(pos);
		if (
			tile instanceof TileEntityLargeRailBase &&
			!(tile instanceof TileEntityLargeRailCore)
		) {
			const owner = tile.getStartPoint();
			if (
				!empty &&
				(owner[0] !== pos.getX() ||
					owner[1] !== pos.getY() ||
					owner[2] !== pos.getZ())
			)
				return;
			if (
				Block.getIdFromBlock(
					BlockUtil.getBlock(
						world,
						pos.getX(),
						pos.getY(),
						pos.getZ(),
					),
				) !== record.getInteger("block")
			)
				return;
			tile.readFromNBT(nbt);
			tile.markDirty();
			const state = world.getBlockState(pos);
			world.notifyBlockUpdate(pos, state, state, 3);
		}
	}
	static hasExisting(
		world: World,
		maps: RailMap[],
		property: ResourceStateRail,
	): boolean {
		for (let i = 0; i < maps.length; i++) {
			const blocks = maps[i].getRailBlockList(property, true);
			for (let j = 0; j < blocks.size(); j++) {
				const p = blocks.get(j);
				if (
					BlockUtil.getBlock(world, p[0], p[1], p[2]) instanceof
						BlockLargeRailBase ||
					BlockUtil.getTileEntity(world, p[0], p[1], p[2]) instanceof
						TileEntityLargeRailBase
				)
					return true;
			}
		}
		return false;
	}
	static place(
		world: World,
		map: RailMap,
		owner: RailPosition,
		property: ResourceStateRail,
	): void {
		const blocks = map.getRailBlockList(property, true);
		let retained = 0,
			added = 0;
		const samples: string[] = [];
		for (let i = 0; i < blocks.size(); i++) {
			const pos = blocks.get(i);
			const tile = BlockUtil.getTileEntity(world, pos[0], pos[1], pos[2]);
			const block = BlockUtil.getBlock(world, pos[0], pos[1], pos[2]);
			if (
				block instanceof BlockLargeRailBase ||
				tile instanceof TileEntityLargeRailBase
			) {
				retained++;
				if (samples.length < 4) {
					const prior =
						tile instanceof TileEntityLargeRailBase
							? tile.getStartPoint()
							: null;
					samples.push(
						`${pos[0]},${pos[1]},${pos[2]}:${prior ? `${prior[0]},${prior[1]},${prior[2]}` : "missing_tile"}`,
					);
				}
				continue;
			}
			BlockUtil.setBlock(
				world,
				pos[0],
				pos[1],
				pos[2],
				RTMRail.largeRailBase,
				0,
				2,
			);
			const placed = BlockUtil.getTileEntity(
				world,
				pos[0],
				pos[1],
				pos[2],
			);
			if (!(placed instanceof TileEntityLargeRailBase))
				throw new Error(
					`roadbed tile missing at ${pos[0]},${pos[1]},${pos[2]}`,
				);
			placed.setStartPoint(owner.blockX, owner.blockY, owner.blockZ);
			placed.markDirty();
			added++;
		}
		NGTLog.debug(
			`[SuperRailBuilderX roadbed] target=appleextended, added=${added}, retained=${retained}, owner=${owner.blockX},${owner.blockY},${owner.blockZ}, samples=${samples.join(";")}`,
		);
	}

	static createNormal(
		world: World,
		map: RailMap,
		property: ResourceStateRail,
		creative: boolean,
		mapVersion = RailMapBasic.fixRTMRailMapVersionCurrent,
	): boolean {
		if (!map.canPlaceRail(world, creative, property)) return false;
		const start = map.getStartRP(),
			end = map.getEndRP();
		if (
			BlockUtil.getTileEntity(
				world,
				start.blockX,
				start.blockY,
				start.blockZ,
			) instanceof TileEntityLargeRailCore
		)
			return false;
		map.prepareBaseBlocks(world, start.blockX, start.blockY, start.blockZ);
		this.place(world, map, start, property);
		const beforeCore = BlockUtil.getTileEntity(
			world,
			start.blockX,
			start.blockY,
			start.blockZ,
		);
		const beforeBlock = BlockUtil.getBlock(
			world,
			start.blockX,
			start.blockY,
			start.blockZ,
		);
		const promotion =
			beforeCore instanceof TileEntityLargeRailBase
				? SRBXRoadbedOwnership.capturePromotion(
						beforeCore,
						Block.getIdFromBlock(beforeBlock),
						(Block.getStateId(
							world.getBlockState(
								new BlockPos(
									start.blockX,
									start.blockY,
									start.blockZ,
								),
							),
						) >>>
							12) &
							15,
						(c) => this.ownerKey(c),
						(tile, nbt) => {
							tile.writeToNBT(nbt);
						},
					)
				: null;
		let success = false;
		let core: TileEntityLargeRailCore | null = null;
		try {
			if (beforeCore instanceof TileEntityLargeRailBase) {
				beforeCore.setStartPoint(
					start.blockX,
					start.blockY,
					start.blockZ,
				);
				beforeCore.markDirty();
			}
			BlockUtil.setBlock(
				world,
				start.blockX,
				start.blockY,
				start.blockZ,
				RTMRail.largeRailCore,
				0,
				3,
			);
			const placed = BlockUtil.getTileEntity(
				world,
				start.blockX,
				start.blockY,
				start.blockZ,
			);
			if (!(placed instanceof TileEntityLargeRailCore)) return false;
			core = placed;
			const nbt = new NBTTagCompound();
			for (const field of ["x", "spX"])
				nbt.setInteger(field, start.blockX);
			for (const field of ["y", "spY"])
				nbt.setInteger(field, start.blockY);
			for (const field of ["z", "spZ"])
				nbt.setInteger(field, start.blockZ);
			nbt.setInteger("fixRTMRailMapVersion", mapVersion);
			nbt.setTag("State", property.writeToNBT() as NBTBase);
			// Normal cores read StartRP/EndRP; Size/RP<n> belongs to switch cores.
			// A core block alone does not confirm that native geometry was initialized.
			nbt.setTag("StartRP", start.writeToNBT() as NBTBase);
			nbt.setTag("EndRP", end.writeToNBT() as NBTBase);
			core.readFromNBT(nbt);
			core.createRailMap();
			const positions = core.getRailPositions();
			if (!positions || positions.length !== 2 || !core.getRailMap(null))
				throw new Error("normal rail geometry was not initialized");
			if (promotion)
				SRBXRoadbedOwnership.attachPromotion(
					core.getTileData(),
					promotion,
				);
			core.markDirty();
			SRBXRailChanges.touch(core);
			core.sendPacket();
			success = true;
			return true;
		} finally {
			if (
				!success &&
				core &&
				(BlockUtil.getTileEntity(
					world,
					start.blockX,
					start.blockY,
					start.blockZ,
				) as unknown) === core
			) {
				core.breaking = true;
				world.setBlockToAir(
					new BlockPos(start.blockX, start.blockY, start.blockZ),
				);
			}
			if (!success) this.restorePromotion(world, promotion);
		}
	}
}
