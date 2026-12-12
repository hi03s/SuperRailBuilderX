import { SRBXRailChanges } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailChanges";
import { SRBXRailDelete } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailDelete";
import { SRBXServerModelLookup } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXServerModelLookup";
import {
	SRBXSingleCrossoverSplit,
	SRBXSingleCrossoverSplitPlan,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXSingleCrossoverSplit";
import { SRBXCrossoverPlan } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXCrossoverPlan";
import { validateCrossoverPlan } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXCrossoverValidation";
import { SRBXCantDiagnostics } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXCantDiagnostics";
import { SRBXKaizRoadbedData } from "./SRBXKaizRoadbedData";
import { SRBXRoadbedOwnership } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRoadbedOwnership";
import { SRBXFreeEndpointPolicy as SRBXRailBoundary } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXFreeEndpointPolicy";
import { SRBXRailBoundary as NativeRailBoundary } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailBoundary";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { NGTCore } from "jp.ngt.ngtlib";
import { PacketNBT } from "jp.ngt.ngtlib.network";
import { RTMConfig, RTMItem, RTMRail } from "jp.ngt.rtm";
import {
	BlockLargeRailBase,
	BlockMarker,
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
	TileEntityLargeRailSwitchCore,
} from "jp.ngt.rtm.rail";
import { ItemRail } from "jp.ngt.rtm.item";
import {
	RailMaker,
	RailMap,
	RailMapBasic,
	RailPosition,
	RailProperty,
} from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { Block } from "net.minecraft.block";
import { NBTBase, NBTTagCompound } from "net.minecraft.nbt";
import { ArrayList, WeakHashMap } from "java.util";
import { System } from "java.lang";

type RailSectionCore = TileEntityLargeRailCore & {
	fixRTMRailMapVersion: number;
	configureRailSection(
		groupId: java.util.UUID,
		logicalPositions: JavaObjectArray<RailPosition>,
		sectionPositions: JavaObjectArray<RailPosition>,
		startRatio: number,
		endRatio: number,
		corePositions: java.util.List<number[]>,
	): void;
	getLogicalRailPositions(): JavaObjectArray<RailPosition> | null;
	getRailGroupCorePositions(): java.util.List<number[]> | null;
	getRailGroupId(): { toString(): string } | null;
	isRailSection(): boolean;
	readSectionData(parent: NBTTagCompound): void;
	writeSectionData(parent: NBTTagCompound): void;
};

type NormalRailCore = TileEntityLargeRailCore & {
	fixRTMRailMapVersion: number;
};

type BuilderPoint = {
	kind: "free" | "rail";
	position: [number, number, number];
	direction: number;
	anchorYaw: number;
	anchorPitch: number;
	anchorLength: number;
	anchorLengthVertical?: number;
	markerPosition: [number, number, number];
	ownerBlock?: [number, number, number];
	curveRadius?: number;
	slopeTarget?: boolean;
	verticalCurveRadius?: number;
	verticalProfile?:
		| "circular_straight"
		| "straight_circular"
		| "circular_limited"
		| "straight";
	core?: [number, number, number];
	index?: number;
	cantEdge?: number;
	zeroCant?: boolean;
	cantCenter?: number;
	cantRandom?: number;
};

type SourceRail = {
	preserveEndpointCant?: boolean;
	core: [number, number, number];
	railKey: string;
	startPosition: [number, number, number];
	endPosition: [number, number, number];
};

type SplitCreatedRail = {
	core: [number, number, number];
	key: string;
};

type SplitUndoRecord = {
	mapVersion?: number;
	positions: RailPosition[];
	property: RailProperty;
	signal: any;
	subRails: java.util.List<RailProperty>;
	created: SplitCreatedRail[];
	wasSectioned: boolean;
	cants?: CantUndoRecord;
};

type SplitClientUpdate = {
	removed: SplitCreatedRail[];
	refreshed: SplitCreatedRail[];
};

type CantTarget = {
	core: [number, number, number];
	railKey: string;
	index: number;
	position: [number, number, number];
	angle: number;
	mode?: "edge" | "center" | "split";
	ratio?: number;
	yaw?: number;
};

type CantUndoRecord = Array<{
	core: [number, number, number];
	railKey: string;
	positions: RailPosition[];
}>;

type RailSectionPlan = {
	getStartRatio(): number;
	getEndRatio(): number;
	getStartRP(): RailPosition;
	getEndRP(): RailPosition;
};

type RailSectionMap = {
	getRailBlockList(property: RailProperty): java.util.List<JavaIntArray>;
	getStartRP(): RailPosition;
	getEndRP(): RailPosition;
	getLength(): number;
	getRailPos(split: number, index: number): JavaDoubleArray;
	getRailHeight(split: number, index: number): number;
	getRailYaw(split: number, index: number): number;
};

declare const Packages: {
	jp: {
		kaiz: {
			kaizpatch: {
				rtm: {
					rail: {
						TileEntityLargeRailSectionCore: Function;
						util: {
							RailChunkSectioner: {
								split(
									source: RailMapBasic,
								): java.util.List<RailSectionPlan>;
							};
							RailMapSection: new (
								source: RailMapBasic,
								start: RailPosition,
								end: RailPosition,
								startRatio: number,
								endRatio: number,
							) => RailSectionMap;
						};
					};
				};
			};
		};
	};
};

import { SRBXGuiGLState } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXGuiGLState";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
import { SRBXHudOverlay } from "./SRBXHudOverlay";
export class SRBXApiCompat {
	static getUncantedRailHeight(
		map: RailMap,
		split: number,
		index: number,
	): number {
		return (
			map.getRailHeight(split, index) -
			Math.abs(
				Math.sin((map.getRailRoll(split, index) * Math.PI) / 180) * 1.5,
			)
		);
	}
	static makeSlidePreviewMap(
		start: BuilderPoint,
		end: BuilderPoint,
	): RailMap | null {
		return new RailMapBasic(
			this.createBuilderFreePoint(start, true),
			this.createBuilderFreePoint(end, true),
			RailMapBasic.fixRTMRailMapVersionCurrent,
		);
	}
	static deferToolHud(draw: () => void): boolean {
		return SRBXHudOverlay.defer(draw);
	}
	static getHeldBuilderRailName(player: EntityPlayer): string | null {
		const held = player.inventory.getCurrentItem();
		if (!held || held.getItem() !== RTMItem.itemLargeRail) return null;
		const property = ItemRail.getProperty(held);
		return property && property.railModel
			? String(property.railModel)
			: null;
	}
	static getRailProtectionCores(
		core: TileEntityLargeRailCore,
	): TileEntityLargeRailCore[] {
		// Resolve vanilla API before narrowing to the Kaiz section interface.
		const world = core.getWorldObj();
		if (!this.isSectionCore(core)) return [core];
		const positions = core.getRailGroupCorePositions();
		if (!positions || positions.size() === 0)
			throw new Error("rail_group_unavailable");
		const result: TileEntityLargeRailCore[] = [];
		for (let i = 0; i < positions.size(); i++) {
			const p = positions.get(i);
			const member = this.getRailCoreAt(world, p[0], p[1], p[2]);
			if (
				!member ||
				this.getRailCorePos(member).join(",") !==
					[p[0], p[1], p[2]].join(",") ||
				this.getRailPositionCandidateKey(member) !==
					this.getRailPositionCandidateKey(core)
			)
				throw new Error("rail_group_changed_or_unloaded");
			if (result.indexOf(member) < 0) result.push(member);
		}
		return result;
	}
	static getRailCoreAt(
		world: net.minecraft.world.World,
		x: number,
		y: number,
		z: number,
	): TileEntityLargeRailCore | null {
		if (!world || !world.blockExists(x, y, z)) return null;
		const tile = world.getTileEntity(x, y, z);
		return tile instanceof TileEntityLargeRailBase
			? tile.getRailCore()
			: null;
	}
	static getPlayerPosition(player: EntityPlayer): [number, number, number] {
		return [player.posX, player.posY, player.posZ];
	}
	static getToolModel(entity: unknown): string {
		return (
			entity as jp.ngt.rtm.entity.vehicle.EntityVehicle
		).getModelName();
	}
	static switchToolModel(entity: unknown, model: string): boolean {
		const vehicle = entity as jp.ngt.rtm.entity.vehicle.EntityVehicle;
		if (
			!SRBXServerModelLookup.hasModel(
				vehicle,
				vehicle.getModelType(),
				model,
			)
		)
			return false;
		vehicle.setModelName(model);
		vehicle.getModelSet();
		return true;
	}
	static drawGuiTextWithShadow(
		text: string,
		x: number,
		y: number,
		color: number,
	): void {
		NGTUtilClient.getMinecraft().fontRenderer.drawStringWithShadow(
			text,
			x,
			y,
			color,
		);
	}
	static syncGuiGLState(state: SRBXGuiGLState): void {
		// Minecraft 1.7.10 has no GlStateManager cache to synchronize.
	}
	static requiresRailBoundarySnap(): boolean {
		return false;
	}

	private static sendRailCorePacket(core: TileEntityLargeRailCore): void {
		SRBXRailChanges.touch(core);
		const nbt = new NBTTagCompound(),
			positions = this.getEditableRailPositions(core);
		if (!positions || positions.length < 2) return;
		for (let i = 0; i < positions.length; i++) if (!positions[i]) return;
		core.writeToNBT(nbt);
		const setTag = (name: string, tag: unknown) =>
			(
				nbt as unknown as {
					func_74782_a(name: string, tag: unknown): void;
				}
			).func_74782_a(name, tag);
		// A block replacement and its custom NBT packet can reach the client in
		// either order. Include both normal-rail and switch-rail position formats
		// so the previous TileEntity class can safely consume the packet too.
		nbt.setByte("Size", positions.length);
		for (let i = 0; i < positions.length; i++)
			setTag(`RP${i}`, positions[i].writeToNBT());
		setTag("StartRP", positions[0].writeToNBT());
		setTag("EndRP", positions[1].writeToNBT());
		NGTCore.NETWORK_WRAPPER.sendToAll(new PacketNBT(core, nbt, true));
	}
	static getLoadedRailCores(
		world: net.minecraft.world.World,
		centerX: number,
		centerZ: number,
		radius: number,
	) {
		const loaded = world.loadedTileEntityList as java.util.List<unknown>,
			cores: TileEntityLargeRailCore[] = [],
			seen: { [key: string]: boolean } = {};
		const add = (tile: unknown) => {
			if (!(tile instanceof TileEntityLargeRailCore)) return;
			const pos = this.getRailCorePos(tile),
				currentTile = this.getTileEntity(world, pos[0], pos[1], pos[2]),
				resolved =
					currentTile instanceof TileEntityLargeRailBase
						? currentTile.getRailCore()
						: null;
			let current = resolved;
			if (!current) return;
			// Every section core stores a copy of the logical RailPosition data.
			// Always use the first (owner) core so enumeration order cannot select
			// an older copy that is still waiting for its client update packet.
			if (this.isSectionCore(current)) {
				const group = current.getRailGroupCorePositions();
				if (group && group.size() > 0) {
					const ownerPos = group.get(0),
						tileAtOwner = this.getTileEntity(
							world,
							ownerPos[0],
							ownerPos[1],
							ownerPos[2],
						);
					if (tileAtOwner instanceof TileEntityLargeRailBase) {
						const owner = tileAtOwner.getRailCore();
						if (owner && current.isSameLogicalRail(owner))
							current = owner;
					}
				}
			}
			const currentPos = this.getRailCorePos(current),
				key = `${currentPos[0]},${currentPos[1]},${currentPos[2]}`;
			if (seen[key]) return;
			seen[key] = true;
			cores.push(current);
		};
		const provider = world.getChunkProvider(),
			minChunkX = Math.floor((centerX - radius) / 16),
			maxChunkX = Math.floor((centerX + radius) / 16),
			minChunkZ = Math.floor((centerZ - radius) / 16),
			maxChunkZ = Math.floor((centerZ + radius) / 16);
		for (let chunkX = minChunkX; chunkX <= maxChunkX; chunkX++)
			for (let chunkZ = minChunkZ; chunkZ <= maxChunkZ; chunkZ++) {
				if (!provider.chunkExists(chunkX, chunkZ)) continue;
				const values = provider
						.provideChunk(chunkX, chunkZ)
						.chunkTileEntityMap.values(),
					iterator = values.iterator();
				while (iterator.hasNext()) add(iterator.next());
			}
		if (loaded) for (let i = 0; i < loaded.size(); i++) add(loaded.get(i));
		return cores;
	}
	private static splitUndoRecords: { [token: string]: SplitUndoRecord } = {};
	private static lastSplitClientUpdate: SplitClientUpdate | null = null;
	private static lastRailPositionMoveCores: Array<[number, number, number]> =
		[];
	private static cantUndoRecords: { [token: string]: CantUndoRecord } = {};
	private static lastCantClientUpdate: Array<[number, number, number]> = [];
	static getRider(entity: unknown) {
		return (entity as jp.ngt.rtm.entity.vehicle.EntityVehicle)
			.riddenByEntity;
	}

	static getRidingEntity(entity: unknown) {
		return (entity as jp.ngt.rtm.entity.vehicle.EntityVehicle).ridingEntity;
	}

	static getWorld(entity: unknown) {
		return (entity as net.minecraft.entity.Entity).worldObj;
	}

	static getTileEntity(
		world: net.minecraft.world.World,
		x: number,
		y: number,
		z: number,
	) {
		return world.getTileEntity(Math.floor(x), Math.floor(y), Math.floor(z));
	}

	static dismountPlayer(entity: unknown): void {
		const rider = this.getRider(entity);
		if (rider) rider.mountEntity(null as net.minecraft.entity.Entity);
	}

	static startRiding(entity: unknown, targetEntity: unknown): void {
		(entity as net.minecraft.entity.Entity).mountEntity(
			targetEntity as net.minecraft.entity.Entity,
		);
	}

	static doFollowing(entity: unknown, hostPlayer: unknown): void {
		void entity;
		void hostPlayer;
	}

	static getHorizontalAnchorYaw(rp: RailPosition): number {
		return rp.anchorYaw;
	}

	static getHorizontalAnchorLength(rp: RailPosition): number {
		return rp.anchorLengthHorizontal;
	}

	static getVerticalAnchorLength(rp: RailPosition): number {
		return rp.anchorLengthVertical;
	}

	static getRailPositionAnchorPitch(rp: RailPosition): number {
		return rp.anchorPitch;
	}

	static getRailPositionCantEdge(rp: RailPosition): number {
		return rp.cantEdge;
	}

	static getRailPositionCantCenter(rp: RailPosition): number {
		return rp.cantCenter;
	}

	static getRailPositionCantRandom(rp: RailPosition): number {
		return rp.cantRandom;
	}

	static getRailPositionConnectionMarkerPosition(
		rp: RailPosition,
	): [number, number, number] {
		const neighbor = this.getBuilderConnectionBlock(rp);
		return [
			neighbor[0] + 0.5,
			neighbor[1] + rp.height / 16,
			neighbor[2] + 0.5,
		];
	}

	private static getBuilderConnectionBlock(
		rp: RailPosition,
	): [number, number, number] {
		if (
			NativeRailBoundary.isBoundary(
				[rp.posX, rp.posY, rp.posZ],
				rp.anchorYaw,
			)
		)
			return SRBXRailBoundary.owner(
				[rp.posX, rp.posY, rp.posZ],
				rp.anchorYaw + 180,
			);
		const revision = RailPosition.REVISION[rp.direction];
		return [
			Math.floor(rp.blockX + 0.5 + revision[0] * 2),
			rp.blockY,
			Math.floor(rp.blockZ + 0.5 + revision[1] * 2),
		];
	}

	private static getCoreWorld(core: TileEntityLargeRailCore) {
		return core.getWorldObj();
	}

	private static markCoreDirty(core: TileEntityLargeRailCore): void {
		SRBXRailChanges.touch(core);
		core.markDirty();
	}

	private static isSectionCore(
		core: TileEntityLargeRailCore,
	): core is RailSectionCore {
		return (
			core instanceof
			Packages.jp.kaiz.kaizpatch.rtm.rail.TileEntityLargeRailSectionCore
		);
	}

	private static copyRailPositions(positions: {
		length: number;
		[index: number]: RailPosition;
	}): RailPosition[] {
		const copies: RailPosition[] = [];
		for (let i = 0; i < positions.length; i++)
			copies.push(RailPosition.readFromNBT(positions[i].writeToNBT()));
		return copies;
	}

	private static toJavaList(positions: {
		length: number;
		[index: number]: RailPosition;
	}): java.util.List<RailPosition> {
		const list = new ArrayList<RailPosition>();
		for (let i = 0; i < positions.length; i++) list.add(positions[i]);
		return list;
	}

	private static toRailPositionArray(
		positions: RailPosition[],
	): JavaObjectArray<RailPosition> {
		const result = java.lang.reflect.Array.newInstance(
			RailPosition.class,
			positions.length,
		) as JavaObjectArray<RailPosition>;
		for (let i = 0; i < positions.length; i++) result[i] = positions[i];
		return result;
	}

	private static createIntPosition(
		x: number,
		y: number,
		z: number,
	): number[] {
		const result = java.lang.reflect.Array.newInstance(
			java.lang.Integer.TYPE,
			3,
		) as number[];
		java.lang.reflect.Array.setInt(result, 0, x);
		java.lang.reflect.Array.setInt(result, 1, y);
		java.lang.reflect.Array.setInt(result, 2, z);
		return result;
	}

	private static positionKey(x: number, y: number, z: number): string {
		return `${x},${y},${z}`;
	}

	private static createSectionPlan(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): {
		source: RailMapBasic;
		sections: java.util.List<RailSectionPlan>;
		coreKeys: { [key: string]: boolean };
	} {
		const currentMap = core.getRailMap(null);
		const mapVersion =
			currentMap instanceof RailMapBasic
				? currentMap.fixRTMRailMapVersion
				: RailMapBasic.fixRTMRailMapVersionCurrent;
		const source = new RailMapBasic(positions[0], positions[1], mapVersion);
		const sections =
			Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailChunkSectioner.split(
				source,
			);
		const coreKeys: { [key: string]: boolean } = {};
		for (let i = 0; i < sections.size(); i++) {
			const rp = sections.get(i).getStartRP();
			coreKeys[this.positionKey(rp.blockX, rp.blockY, rp.blockZ)] = true;
		}
		return { source, sections, coreKeys };
	}

	private static areBoundaryPositions(positions: {
		length: number;
		[index: number]: RailPosition;
	}): boolean {
		for (let i = 0; i < positions.length; i++)
			if (
				!SRBXRailBoundary.isBoundary(
					[positions[i].posX, positions[i].posY, positions[i].posZ],
					positions[i].anchorYaw,
				)
			)
				return false;
		return true;
	}

	private static updateBoundaryOwner(rp: RailPosition): void {
		const position: [number, number, number] = [rp.posX, rp.posY, rp.posZ];
		const owner = SRBXRailBoundary.owner(
			[rp.posX, rp.posY, rp.posZ],
			rp.anchorYaw,
		);
		rp.blockX = owner[0];
		rp.blockY = owner[1];
		rp.blockZ = owner[2];
		rp.direction = SRBXRailBoundary.direction(
			[rp.posX, rp.posY, rp.posZ],
			rp.anchorYaw,
		);
		// Owner and direction participate in decoding offsetXYZ. Keep NBT
		// round-trips and client packets at the same logical endpoint.
		rp.setPosition(position[0], position[1], position[2]);
	}

	private static restoreMovedPoint(
		rp: RailPosition,
		point?: BuilderPoint,
	): void {
		if (!point || !point.ownerBlock) return;
		const position: [number, number, number] = [rp.posX, rp.posY, rp.posZ];
		rp.blockX = point.ownerBlock[0];
		rp.blockY = point.ownerBlock[1];
		rp.blockZ = point.ownerBlock[2];
		rp.direction = point.direction;
		rp.setPosition(position[0], position[1], position[2]);
	}

	private static createMovedPositions(
		positions: { length: number; [index: number]: RailPosition },
		index: number,
		x: number,
		y: number,
		z: number,
	): RailPosition[] {
		const moved = this.copyRailPositions(positions);
		moved[index].setPosition(x, y, z);
		return moved;
	}

	private static validateRoadbedPath(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
		strict: boolean,
	): string {
		const world = this.getCoreWorld(core);
		const property = core.getProperty();
		const currentMap = core.getRailMap(null);
		const mapVersion =
			currentMap instanceof RailMapBasic
				? currentMap.fixRTMRailMapVersion
				: RailMapBasic.fixRTMRailMapVersionCurrent;
		const railMap = new RailMapBasic(
			positions[0],
			positions[1],
			mapVersion,
		);
		const blocks = railMap.getRailBlockList(property);
		const sectionPlan = strict
			? this.createSectionPlan(core, positions)
			: null;
		let conflicts = 0;
		let plannedCoreConflicts = 0;
		let retainedCrossingCores = 0;
		let overlappingForeignRoadbeds = 0;
		const samples: string[] = [];
		const plannedCoreSamples: string[] = [];
		const plannedCoreConflictKeys: { [key: string]: boolean } = {};
		for (let i = 0; i < blocks.size(); i++) {
			const pos = blocks.get(i);
			if (world.isAirBlock(pos[0], pos[1], pos[2])) continue;
			const block = world.getBlock(pos[0], pos[1], pos[2]);
			if (block instanceof BlockMarker) continue;
			if (block instanceof BlockLargeRailBase) {
				const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
				if (tile instanceof TileEntityLargeRailBase) {
					const owner = tile.getRailCore();
					if (owner && core.isSameLogicalRail(owner)) continue;
				}
				if (!block.isCore()) {
					overlappingForeignRoadbeds++;
					continue;
				}
				if (
					sectionPlan &&
					!sectionPlan.coreKeys[
						this.positionKey(pos[0], pos[1], pos[2])
					]
				) {
					retainedCrossingCores++;
					continue;
				}
				if (sectionPlan) {
					const key = this.positionKey(pos[0], pos[1], pos[2]);
					if (!plannedCoreConflictKeys[key]) plannedCoreConflicts++;
					plannedCoreConflictKeys[key] = true;
					if (plannedCoreSamples.length < 8)
						plannedCoreSamples.push(
							`${pos[0]},${pos[1]},${pos[2]}:${block.getUnlocalizedName()}`,
						);
					continue;
				}
			}
			conflicts++;
			if (samples.length < 8)
				samples.push(
					`${pos[0]},${pos[1]},${pos[2]}:${block.getUnlocalizedName()}`,
				);
		}
		if (sectionPlan) {
			for (let i = 0; i < sectionPlan.sections.size(); i++) {
				const rp = sectionPlan.sections.get(i).getStartRP();
				const key = this.positionKey(rp.blockX, rp.blockY, rp.blockZ);
				if (plannedCoreConflictKeys[key]) continue;
				if (world.isAirBlock(rp.blockX, rp.blockY, rp.blockZ)) continue;
				const block = world.getBlock(rp.blockX, rp.blockY, rp.blockZ);
				if (block instanceof BlockMarker) continue;
				if (block instanceof BlockLargeRailBase) {
					if (!block.isCore()) continue;
					const tile = world.getTileEntity(
						rp.blockX,
						rp.blockY,
						rp.blockZ,
					);
					if (tile instanceof TileEntityLargeRailBase) {
						const owner = tile.getRailCore();
						if (owner && core.isSameLogicalRail(owner)) continue;
					}
				}
				plannedCoreConflictKeys[key] = true;
				plannedCoreConflicts++;
				if (plannedCoreSamples.length < 8)
					plannedCoreSamples.push(
						`${rp.blockX},${rp.blockY},${rp.blockZ}:${block.getUnlocalizedName()}`,
					);
			}
		}
		if (plannedCoreConflicts > 0) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] planned section core conflict: count=${plannedCoreConflicts}, samples=${plannedCoreSamples.join(";")}`,
			);
			return `section_core_conflict(${plannedCoreConflicts})`;
		}
		if (conflicts > 0) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] ${strict ? "roadbed conflict" : "normal roadbed obstacles retained"}: count=${conflicts}, samples=${samples.join(";")}`,
			);
			if (strict) return `roadbed_conflict(${conflicts})`;
		}
		if (overlappingForeignRoadbeds > 0)
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] allowing overlapping foreign roadbed: count=${overlappingForeignRoadbeds}`,
			);
		if (retainedCrossingCores > 0)
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] allowing section crossing over retained foreign cores: count=${retainedCrossingCores}`,
			);
		return "ok";
	}

	private static logSectionCorePlan(
		core: RailSectionCore,
		positions: RailPosition[],
	): void {
		try {
			const world = this.getCoreWorld(core);
			const sections = this.createSectionPlan(core, positions).sections;
			const samples: string[] = [];
			for (let i = 0; i < sections.size() && i < 12; i++) {
				const rp = sections.get(i).getStartRP();
				const block = world.getBlock(rp.blockX, rp.blockY, rp.blockZ);
				const occupant = world.isAirBlock(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
				)
					? "air"
					: block.getUnlocalizedName();
				samples.push(
					`${rp.blockX},${rp.blockY},${rp.blockZ}:${occupant}`,
				);
			}
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] planned section cores: count=${sections.size()}, samples=${samples.join(";")}`,
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] planned section core diagnostic failed: ${error}`,
			);
		}
	}

	private static hasRetainedForeignCoreCrossing(
		core: RailSectionCore,
		positions: RailPosition[],
	): boolean {
		const world = this.getCoreWorld(core);
		const plan = this.createSectionPlan(core, positions);
		const blocks = plan.source.getRailBlockList(core.getProperty());
		for (let i = 0; i < blocks.size(); i++) {
			const pos = blocks.get(i);
			const block = world.getBlock(pos[0], pos[1], pos[2]);
			if (!(block instanceof BlockLargeRailBase) || !block.isCore())
				continue;
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (tile instanceof TileEntityLargeRailBase) {
				const owner = tile.getRailCore();
				if (owner && core.isSameLogicalRail(owner)) continue;
			}
			if (!plan.coreKeys[this.positionKey(pos[0], pos[1], pos[2])])
				return true;
		}
		return false;
	}

	private static placeRoadbedInAir(
		world: net.minecraft.world.World,
		railMap: {
			getRailBlockList(
				property: RailProperty,
			): java.util.List<JavaIntArray>;
		},
		coreX: number,
		coreY: number,
		coreZ: number,
		property: RailProperty,
		context: string,
	): boolean {
		const blocks = railMap.getRailBlockList(property);
		let added = 0;
		let retained = 0;
		let failed = 0;
		for (let i = 0; i < blocks.size(); i++) {
			const pos = blocks.get(i);
			if (!world.isAirBlock(pos[0], pos[1], pos[2])) {
				retained++;
				continue;
			}
			if (
				!world.setBlock(
					pos[0],
					pos[1],
					pos[2],
					RTMRail.largeRailBase0,
					0,
					2,
				)
			) {
				failed++;
				continue;
			}
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!(tile instanceof TileEntityLargeRailBase)) {
				failed++;
				continue;
			}
			tile.setStartPoint(coreX, coreY, coreZ);
			tile.markDirty();
			SRBXKaizRoadbedData.remove(tile);
			added++;
		}
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] air-only roadbed placement: context=${context}, added=${added}, retained=${retained}, failed=${failed}`,
		);
		return failed === 0;
	}

	private static createSectionedRailPreservingForeignCores(
		core: RailSectionCore,
		positions: RailPosition[],
		property: RailProperty,
	): boolean {
		const world = this.getCoreWorld(core);
		const plan = this.createSectionPlan(core, positions);
		if (plan.sections.size() <= 1) return false;
		const groupId = java.util.UUID.randomUUID();
		const logicalPositions = this.copyRailPositions(positions);
		const logicalArray = this.toRailPositionArray(logicalPositions);
		const corePositions = new ArrayList<number[]>();
		const placedCoreKeys: { [key: string]: boolean } = {};
		const overwrittenRoadbeds: Array<{
			x: number;
			y: number;
			z: number;
			ownerX: number;
			ownerY: number;
			ownerZ: number;
		}> = [];
		let replacedForeignRoadbeds = 0;
		for (let i = 0; i < plan.sections.size(); i++) {
			const rp = plan.sections.get(i).getStartRP();
			const existingBlock = world.getBlock(
				rp.blockX,
				rp.blockY,
				rp.blockZ,
			);
			if (
				existingBlock instanceof BlockLargeRailBase &&
				!existingBlock.isCore()
			) {
				replacedForeignRoadbeds++;
				const existingTile = world.getTileEntity(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
				);
				if (existingTile instanceof TileEntityLargeRailBase) {
					const owner = existingTile.getRailCore();
					if (owner)
						overwrittenRoadbeds.push({
							x: rp.blockX,
							y: rp.blockY,
							z: rp.blockZ,
							ownerX: owner.xCoord,
							ownerY: owner.yCoord,
							ownerZ: owner.zCoord,
						});
				}
			}
			corePositions.add(
				this.createIntPosition(rp.blockX, rp.blockY, rp.blockZ),
			);
		}
		try {
			for (let i = 0; i < plan.sections.size(); i++) {
				const section = plan.sections.get(i);
				const sectionMap =
					new Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailMapSection(
						plan.source,
						section.getStartRP(),
						section.getEndRP(),
						section.getStartRatio(),
						section.getEndRatio(),
					);
				const rp = section.getStartRP();
				if (
					!this.placeRoadbedInAir(
						world,
						sectionMap,
						rp.blockX,
						rp.blockY,
						rp.blockZ,
						property,
						`section_${i}`,
					)
				)
					throw new Error(`failed to place roadbed for section ${i}`);
			}
			for (let i = 0; i < plan.sections.size(); i++) {
				const section = plan.sections.get(i);
				const sectionStart = RailPosition.readFromNBT(
					section.getStartRP().writeToNBT(),
				);
				const sectionEnd = RailPosition.readFromNBT(
					section.getEndRP().writeToNBT(),
				);
				if (
					!world.setBlock(
						sectionStart.blockX,
						sectionStart.blockY,
						sectionStart.blockZ,
						RTMRail.largeRailCore0,
						1,
						2,
					)
				)
					throw new Error(
						`failed to place section core at ${sectionStart.blockX},${sectionStart.blockY},${sectionStart.blockZ}`,
					);
				placedCoreKeys[
					this.positionKey(
						sectionStart.blockX,
						sectionStart.blockY,
						sectionStart.blockZ,
					)
				] = true;
				const tile = world.getTileEntity(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				if (
					!(tile instanceof TileEntityLargeRailCore) ||
					!this.isSectionCore(tile)
				)
					throw new Error(
						`section core tile missing at ${sectionStart.blockX},${sectionStart.blockY},${sectionStart.blockZ}`,
					);
				tile.configureRailSection(
					groupId,
					logicalArray,
					this.toRailPositionArray([sectionStart, sectionEnd]),
					section.getStartRatio(),
					section.getEndRatio(),
					corePositions,
				);
				tile.setProperty(property);
				tile.setStartPoint(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				tile.fixRTMRailMapVersion = plan.source.fixRTMRailMapVersion;
				tile.createRailMap();
				this.markCoreDirty(tile);
				world.markBlockForUpdate(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
			}
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] tolerant section rebuild created: sections=${plan.sections.size()}, replacedRoadbedsWithCores=${replacedForeignRoadbeds}`,
			);
			return true;
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] tolerant section rebuild exception: ${error}`,
			);
			for (let i = 0; i < plan.sections.size(); i++) {
				const rp = plan.sections.get(i).getStartRP();
				if (
					!placedCoreKeys[
						this.positionKey(rp.blockX, rp.blockY, rp.blockZ)
					]
				)
					continue;
				const tile = world.getTileEntity(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
				);
				if (
					tile instanceof TileEntityLargeRailCore &&
					this.isSectionCore(tile)
				) {
					world.setBlockToAir(rp.blockX, rp.blockY, rp.blockZ);
					world.removeTileEntity(rp.blockX, rp.blockY, rp.blockZ);
					world.markBlockForUpdate(rp.blockX, rp.blockY, rp.blockZ);
				}
			}
			for (let i = 0; i < overwrittenRoadbeds.length; i++) {
				const roadbed = overwrittenRoadbeds[i];
				if (
					world.setBlock(
						roadbed.x,
						roadbed.y,
						roadbed.z,
						RTMRail.largeRailBase0,
						0,
						2,
					)
				) {
					const tile = world.getTileEntity(
						roadbed.x,
						roadbed.y,
						roadbed.z,
					);
					if (tile instanceof TileEntityLargeRailBase) {
						tile.setStartPoint(
							roadbed.ownerX,
							roadbed.ownerY,
							roadbed.ownerZ,
						);
						tile.markDirty();
					}
					world.markBlockForUpdate(roadbed.x, roadbed.y, roadbed.z);
				}
			}
			return false;
		}
	}

	private static addMissingRoadbed(core: TileEntityLargeRailCore): void {
		const world = this.getCoreWorld(core);
		const railMap = core.getRailMap(null);
		if (!railMap) return;
		const blocks = railMap.getRailBlockList(core.getProperty());
		let added = 0;
		let retained = 0;
		for (let i = 0; i < blocks.size(); i++) {
			const pos = blocks.get(i);
			const block = world.getBlock(pos[0], pos[1], pos[2]);
			if (
				world.isAirBlock(pos[0], pos[1], pos[2]) ||
				block instanceof BlockMarker
			) {
				if (
					world.setBlock(
						pos[0],
						pos[1],
						pos[2],
						RTMRail.largeRailBase0,
						0,
						2,
					)
				) {
					const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
					if (tile instanceof TileEntityLargeRailBase) {
						tile.setStartPoint(
							core.xCoord,
							core.yCoord,
							core.zCoord,
						);
						tile.markDirty();
					}
					added++;
				}
			} else {
				retained++;
			}
		}
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] additive roadbed update: added=${added}, retained=${retained}, removed=0`,
		);
	}

	static getRailCorePos(
		core: TileEntityLargeRailCore,
	): [number, number, number] {
		return [core.xCoord, core.yCoord, core.zCoord];
	}

	static getRailPositionCandidateKey(core: TileEntityLargeRailCore): string {
		if (this.isSectionCore(core)) {
			const groupId = core.getRailGroupId();
			if (groupId) return `section:${groupId.toString()}`;
		}
		return `core:${core.xCoord},${core.yCoord},${core.zCoord}`;
	}

	static getEditableRailPositions(
		core: TileEntityLargeRailCore,
	): JavaObjectArray<RailPosition> {
		if (this.isSectionCore(core)) {
			const positions = core.getLogicalRailPositions();
			return positions || core.getRailPositions();
		}
		return core.getRailPositions();
	}

	static canMoveRailPosition(core: TileEntityLargeRailCore): boolean {
		return this.getRailPositionUnsupportedReason(core) === "";
	}

	static getRailPositionUnsupportedReason(
		core: TileEntityLargeRailCore,
	): string {
		if (!core) return "missing_core";
		if (core instanceof TileEntityLargeRailSwitchCore) return "switch";
		if (this.isSectionCore(core)) {
			if (!core.isRailSection()) return "sectioned_uninitialized";
			let logicalPositions: JavaObjectArray<RailPosition> | null = null;
			let groupPositions: java.util.List<number[]> | null = null;
			try {
				logicalPositions = core.getLogicalRailPositions();
				groupPositions = core.getRailGroupCorePositions();
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX RailPosition] invalid section core ignored: ${error}`,
				);
				return "sectioned_uninitialized";
			}
			if (
				!logicalPositions ||
				logicalPositions.length !== 2 ||
				!groupPositions ||
				groupPositions.size() === 0
			)
				return `sectioned_invalid(groupCores=${groupPositions ? groupPositions.size() : -1}, logicalPositions=${logicalPositions ? logicalPositions.length : -1})`;
		}
		return "";
	}

	static refreshRailPositionClient(
		core: TileEntityLargeRailCore,
		index: number,
		x: number,
		y: number,
		z: number,
	): void {
		if (this.isSectionCore(core)) return;
		const positions = core.getRailPositions();
		if (!positions || index < 0 || index >= positions.length) return;
		positions[index].setPosition(x, y, z);
		core.setRailPositions(positions);
		core.createRailMap();
		core.shouldRerenderRail = true;
		this.getCoreWorld(core).markBlockForUpdate(
			core.xCoord,
			core.yCoord,
			core.zCoord,
		);
	}

	static usesGeometryRailHighlight(): boolean {
		return true;
	}

	static needsRailClientGhostRetry(expectedKey: string): boolean {
		void expectedKey;
		return false;
	}

	static removeRailClientGhost(
		world: net.minecraft.world.World,
		corePosition: [number, number, number],
		expectedKey: string,
	): void {
		try {
			const tile = world.getTileEntity(
				corePosition[0],
				corePosition[1],
				corePosition[2],
			);
			if (!(tile instanceof TileEntityLargeRailBase)) return;
			const core = tile.getRailCore();
			if (!core || this.getRailPositionCandidateKey(core) !== expectedKey)
				return;
			this.breakOwnedRail(core);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX DoubleTrackCopy] client ghost cleanup failed: ${error}`,
			);
		}
	}

	private static invalidateSwitchRailMap(
		core: TileEntityLargeRailCore,
	): void {
		if (!(core instanceof TileEntityLargeRailSwitchCore)) return;
		// SwitchCore caches its map independently; neither setRailPositions
		// nor incoming NBT clears this cache in KaizPatch.
		let cls = (
			core as unknown as { getClass(): java.lang.Class<unknown> }
		).getClass();
		while (
			cls &&
			String(cls.getName()) !==
				"jp.ngt.rtm.rail.TileEntityLargeRailSwitchCore"
		)
			cls = cls.getSuperclass() as typeof cls;
		if (!cls) throw new Error("switch map cache class unavailable");
		const mapField = cls.getDeclaredField("switchObj");
		mapField.setAccessible(true);
		mapField.set(core, null);
		const openedField = cls.getDeclaredField("openedRails");
		openedField.setAccessible(true);
		const opened = openedField.get(core) as java.util.List<unknown>;
		if (opened) opened.clear();
	}

	static refreshRailCoreClient(core: TileEntityLargeRailCore): void {
		if (!core) return;
		this.invalidateSwitchRailMap(core);
		core.createRailMap();
		core.shouldRerenderRail = true;
		this.refreshRoadbedCache(this.getCoreWorld(core), core);
		this.getCoreWorld(core).markBlockForUpdate(
			core.xCoord,
			core.yCoord,
			core.zCoord,
		);
	}
	private static roadbedCacheRefreshes: WeakHashMap<
		net.minecraft.world.World,
		{ signature: string; at: number }
	> | null = null;
	private static refreshRoadbedCache(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
	): void {
		try {
			const cls = TileEntityLargeRailBase.class;
			const heights = cls.getDeclaredField("blockHeights");
			const ready = cls.getDeclaredField("finishSetupBlockBounds");
			heights.setAccessible(true);
			ready.setAccessible(true);
			const key = this.getRailPositionCandidateKey(core);
			const started = System.currentTimeMillis();
			const property = core.getProperty();
			const positions = this.getEditableRailPositions(core);
			let signature =
				key + ":" + property.railModel + ":" + property.blockHeight;
			for (let i = 0; i < positions.length; i++) {
				const p = positions[i];
				signature +=
					":" +
					[
						p.posX,
						p.posY,
						p.posZ,
						p.anchorYaw,
						p.anchorPitch,
						p.anchorLengthHorizontal,
						p.anchorLengthVertical,
						p.cantEdge,
						p.cantCenter,
						p.cantRandom,
					].join(",");
			}
			const cache =
				this.roadbedCacheRefreshes ||
				(this.roadbedCacheRefreshes = new WeakHashMap());
			const previous = cache.get(world);
			if (
				previous &&
				previous.signature === signature &&
				started - previous.at < 200
			)
				return;
			const maps: RailMap[] = [];
			const physical = core.getAllRailMaps();
			if (physical)
				for (let i = 0; i < physical.length; i++)
					if (physical[i]) maps.push(physical[i]);
			if (this.isSectionCore(core)) {
				const logical = core.getLogicalRailPositions();
				if (logical && logical.length >= 2)
					maps.push(
						new RailMapBasic(
							logical[0],
							logical[1],
							core.fixRTMRailMapVersion,
						),
					);
			}
			const propertyWithModel = property as unknown as {
				getModelSet(): { getConfig(): { ballastWidth: number } };
			};
			const margin = Math.max(
				2,
				Math.ceil(
					propertyWithModel.getModelSet().getConfig().ballastWidth /
						2,
				) + 2,
			);
			const chunks: { [position: string]: boolean } = {};
			const provider = world.getChunkProvider();
			let inspected = 0,
				refreshed = 0,
				unloaded = 0,
				visitedChunks = 0;
			const refresh = (tile: unknown) => {
				inspected++;
				if (!(tile instanceof TileEntityLargeRailBase)) return;
				const start = tile.getStartPoint();
				if (
					!start ||
					start.length !== 3 ||
					!world.blockExists(start[0], start[1], start[2])
				) {
					unloaded++;
					return;
				}
				const owner = tile.getRailCore();
				if (!owner || this.getRailPositionCandidateKey(owner) !== key)
					return;
				heights.set(tile, null);
				ready.setBoolean(tile, true);
				if (world.isRemote)
					world.markBlockRangeForRenderUpdate(
						tile.xCoord,
						tile.yCoord,
						tile.zCoord,
						tile.xCoord,
						tile.yCoord,
						tile.zCoord,
					);
				else
					world.markBlockForUpdate(
						tile.xCoord,
						tile.yCoord,
						tile.zCoord,
					);
				refreshed++;
			};
			// Sample only this rail's path and inspect the intersecting loaded chunks.
			// Do not use native getRailBlockList here: Kaiz rebuilds that list with
			// quadratic duplicate checks, and this function also runs during rendering.
			for (let m = 0; m < maps.length; m++) {
				const split = Math.max(1, Math.ceil(maps[m].getLength()));
				let previousPoint = maps[m].getRailPos(split, 0);
				for (let i = 0; i <= split; i++) {
					const p = maps[m].getRailPos(split, i);
					const minX = Math.floor(
							(Math.min(previousPoint[1], p[1]) - margin) / 16,
						),
						maxX = Math.floor(
							(Math.max(previousPoint[1], p[1]) + margin) / 16,
						);
					const minZ = Math.floor(
							(Math.min(previousPoint[0], p[0]) - margin) / 16,
						),
						maxZ = Math.floor(
							(Math.max(previousPoint[0], p[0]) + margin) / 16,
						);
					previousPoint = p;
					for (let x = minX; x <= maxX; x++)
						for (let z = minZ; z <= maxZ; z++) {
							const chunkKey = x + "," + z;
							if (chunks[chunkKey]) continue;
							chunks[chunkKey] = true;
							if (!provider.chunkExists(x, z)) {
								unloaded++;
								continue;
							}
							visitedChunks++;
							const tiles = provider
								.provideChunk(x, z)
								.chunkTileEntityMap.values()
								.toArray();
							for (let t = 0; t < tiles.length; t++)
								refresh(tiles[t]);
						}
				}
			}
			cache.put(world, { signature, at: System.currentTimeMillis() });
			NGTLog.debug(
				`[SuperRailBuilderX roadbed] height cache refreshed: target=kaizpatch, side=${world.isRemote ? "client" : "server"}, key=${key}, chunks=${visitedChunks}, inspected=${inspected}, refreshed=${refreshed}, unloaded=${unloaded}, elapsed_ms=${System.currentTimeMillis() - started}`,
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX roadbed] height cache refresh failed: ${error}`,
			);
		}
	}

	static consumeLastRailPositionMoveCores(): Array<[number, number, number]> {
		const result = this.lastRailPositionMoveCores;
		this.lastRailPositionMoveCores = [];
		return result;
	}

	private static recordLastRailPositionMoveCores(
		core: TileEntityLargeRailCore,
	): void {
		this.lastRailPositionMoveCores = [];
		if (this.isSectionCore(core)) {
			const positions = core.getRailGroupCorePositions();
			if (positions)
				for (let i = 0; i < positions.size(); i++) {
					const pos = positions.get(i);
					this.lastRailPositionMoveCores.push([
						pos[0],
						pos[1],
						pos[2],
					]);
				}
		}
		if (this.lastRailPositionMoveCores.length === 0)
			this.lastRailPositionMoveCores.push([
				core.xCoord,
				core.yCoord,
				core.zCoord,
			]);
	}

	static validateRailPositionMove(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry = false,
		restorePoint?: BuilderPoint,
	): string {
		const isSwitch = core instanceof TileEntityLargeRailSwitchCore;
		if (!isSwitch && !this.canMoveRailPosition(core)) return "unsupported";
		if (core.isLogicalRailOccupied()) return "occupied";
		const positions = this.getEditableRailPositions(core);
		if (!positions || index < 0 || index >= positions.length)
			return "not_found";
		const position = positions[index];
		const tolerance = 0.001;
		if (
			Math.abs(position.posX - originalX) > tolerance ||
			Math.abs(position.posY - originalY) > tolerance ||
			Math.abs(position.posZ - originalZ) > tolerance
		)
			return "changed";
		const movedPositions = this.createMovedPositions(
			positions,
			index,
			x,
			y,
			z,
		);
		if (preserveEndpointGeometry)
			this.restoreMovedPoint(movedPositions[index], restorePoint);
		if (!preserveEndpointGeometry) {
			if (!this.areBoundaryPositions(movedPositions))
				return "endpoint_not_on_block_boundary";
			this.updateBoundaryOwner(movedPositions[index]);
		}
		if (isSwitch) return this.validateSwitchMovePath(core, movedPositions);
		const roadbedValidation = this.validateBuilderMovePath(
			core,
			movedPositions,
		);
		if (roadbedValidation !== "ok") return roadbedValidation;
		if (!this.isSectionCore(core)) return "ok";
		if (core.isLogicalRailOccupied()) return "occupied";
		const groupPositions = core.getRailGroupCorePositions();
		if (!groupPositions || groupPositions.size() === 0)
			return "invalid_section";
		const world = this.getCoreWorld(core);
		for (let i = 0; i < groupPositions.size(); i++) {
			const pos = groupPositions.get(i);
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!(tile instanceof TileEntityLargeRailBase))
				return "section_unloaded";
			const groupCore = tile.getRailCore();
			if (!groupCore || !core.isSameLogicalRail(groupCore))
				return "section_unloaded";
		}
		return "ok";
	}

	private static getBuilderMoveProtectedRailKeys(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): string[] {
		const world = this.getCoreWorld(core);
		const keys: { [key: string]: boolean } = {};
		keys[this.getRailPositionCandidateKey(core)] = true;
		for (let i = 0; i < positions.length; i++) {
			const rp = positions[i];
			const candidates = [
				[rp.blockX, rp.blockY, rp.blockZ],
				this.getBuilderConnectionBlock(rp),
			];
			for (let j = 0; j < candidates.length; j++) {
				const pos = candidates[j];
				const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
				if (!(tile instanceof TileEntityLargeRailBase)) continue;
				const owner = tile.getRailCore();
				if (owner) keys[this.getRailPositionCandidateKey(owner)] = true;
			}
		}
		return Object.keys(keys);
	}

	private static validateBuilderMovePath(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): string {
		const world = this.getCoreWorld(core);
		const property = core.getProperty();
		const currentMap = core.getRailMap(null);
		const mapVersion =
			currentMap instanceof RailMapBasic
				? currentMap.fixRTMRailMapVersion
				: RailMapBasic.fixRTMRailMapVersionCurrent;
		const source = new RailMapBasic(positions[0], positions[1], mapVersion);
		if (!this.isBuilderRoadbedLoaded(world, source, property))
			return "path_unloaded";
		const protectedKeys: { [key: string]: boolean } = {};
		const protectedList = this.getBuilderMoveProtectedRailKeys(
			core,
			positions,
		);
		for (let i = 0; i < protectedList.length; i++)
			protectedKeys[protectedList[i]] = true;
		const preserveSectionCores = this.hasOnlyBuilderSectionCoreCrossings(
			world,
			source,
			property,
			protectedKeys,
			positions[0],
		);
		if (preserveSectionCores && source.getLength() > 64)
			return "normal_rail_too_long";
		return this.validateBuilderPlacement(
			world,
			[source],
			property,
			protectedKeys,
			preserveSectionCores,
		);
	}

	private static applyBuilderRailState(
		world: net.minecraft.world.World,
		result: { undoCore?: [number, number, number] },
		signal: any,
		subRails: java.util.List<RailProperty>,
	): boolean {
		if (!result.undoCore) return false;
		const tile = world.getTileEntity(
			result.undoCore[0],
			result.undoCore[1],
			result.undoCore[2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return false;
		const core = tile.getRailCore();
		if (!core) return false;
		core.setSignal(signal);
		for (let i = 0; i < subRails.size(); i++)
			core.addSubRail(this.cloneRailProperty(subRails.get(i)));
		this.markCoreDirty(core);
		this.sendRailCorePacket(core);
		return true;
	}

	static moveRailPosition(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		player?: EntityPlayer,
		preserveEndpointGeometry = false,
		restorePoint?: BuilderPoint,
	): string {
		this.lastRailPositionMoveCores = [];
		const validation = this.validateRailPositionMove(
			core,
			index,
			originalX,
			originalY,
			originalZ,
			x,
			y,
			z,
			preserveEndpointGeometry,
			restorePoint,
		);
		if (validation !== "ok") return validation;
		if (!player) return "missing_player";
		if (core instanceof TileEntityLargeRailSwitchCore)
			return this.moveSwitchRailPosition(
				core,
				index,
				x,
				y,
				z,
				preserveEndpointGeometry,
				restorePoint,
			);
		const wasSectioned = this.isSectionCore(core);
		const sourcePositions = this.getEditableRailPositions(core);
		if (!sourcePositions || sourcePositions.length !== 2)
			return "not_found";
		const originalPositions = this.copyRailPositions(sourcePositions);
		const movedPositions = this.createMovedPositions(
			sourcePositions,
			index,
			x,
			y,
			z,
		);
		if (preserveEndpointGeometry)
			this.restoreMovedPoint(movedPositions[index], restorePoint);
		if (!preserveEndpointGeometry)
			this.updateBoundaryOwner(movedPositions[index]);
		const world = this.getCoreWorld(core);
		const property = this.cloneRailProperty(core.getProperty());
		const originalMap = this.getLogicalRailMap(core) as RailSectionMap;
		const oldSyncBlocks = originalMap
			? this.getBuilderRoadbedBlocks(originalMap, property)
			: [];
		oldSyncBlocks.push([core.xCoord, core.yCoord, core.zCoord]);
		const signal = core.getSignal();
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(core.subRails.get(i)));
		const protectedKeys = this.getBuilderMoveProtectedRailKeys(
			core,
			movedPositions,
		);
		this.breakOwnedRail(core);
		for (let i = 0; i < oldSyncBlocks.length; i++) {
			const pos = oldSyncBlocks[i];
			world.markBlockForUpdate(pos[0], pos[1], pos[2]);
		}
		const result = this.createBuilderRail(
			world,
			player,
			this.splitPointFromRailPosition(
				movedPositions[0],
				movedPositions[0].anchorLengthHorizontal,
				movedPositions[0].anchorLengthVertical,
			),
			this.splitPointFromRailPosition(
				movedPositions[1],
				movedPositions[1].anchorLengthHorizontal,
				movedPositions[1].anchorLengthVertical,
			),
			protectedKeys,
			undefined,
			property,
			false,
			true,
			true,
			undefined,
			undefined,
			true,
		);
		if (
			result.status === "ok" &&
			this.applyBuilderRailState(world, result, signal, subRails)
		) {
			if (result.undoCore) {
				const createdTile = world.getTileEntity(
					result.undoCore[0],
					result.undoCore[1],
					result.undoCore[2],
				);
				if (createdTile instanceof TileEntityLargeRailBase) {
					const createdCore = createdTile.getRailCore();
					if (createdCore)
						this.recordLastRailPositionMoveCores(createdCore);
				}
			}
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] builder-rule rebuild succeeded: sectioned=${wasSectioned}, normalCrossing=${result.createdAsNormalCrossing === true}`,
			);
			return result.createdAsNormalCrossing
				? "ok_normal_crossing"
				: wasSectioned
					? "ok_sectioned"
					: "ok";
		}
		if (result.status === "ok" && result.undoCore && result.undoKey)
			this.undoBuilderRail(
				world,
				result.undoCore[0],
				result.undoCore[1],
				result.undoCore[2],
				result.undoKey,
			);
		const restored = this.createBuilderRail(
			world,
			player,
			this.splitPointFromRailPosition(
				originalPositions[0],
				originalPositions[0].anchorLengthHorizontal,
				originalPositions[0].anchorLengthVertical,
			),
			this.splitPointFromRailPosition(
				originalPositions[1],
				originalPositions[1].anchorLengthHorizontal,
				originalPositions[1].anchorLengthVertical,
			),
			protectedKeys,
			undefined,
			property,
			false,
			true,
			true,
			undefined,
			undefined,
			true,
		);
		const rollbackOk =
			restored.status === "ok" &&
			this.applyBuilderRailState(world, restored, signal, subRails);
		if (rollbackOk && restored.undoCore) {
			const restoredTile = world.getTileEntity(
				restored.undoCore[0],
				restored.undoCore[1],
				restored.undoCore[2],
			);
			if (restoredTile instanceof TileEntityLargeRailBase) {
				const restoredCore = restoredTile.getRailCore();
				if (restoredCore)
					this.recordLastRailPositionMoveCores(restoredCore);
			}
		}
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] builder-rule rebuild failed: result=${result.status}, restored=${rollbackOk}`,
		);
		return rollbackOk ? result.status : "move_rollback_failed";
	}

	private static planSwitchMoveOwners(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): RailPosition[] | null {
		const world = this.getCoreWorld(core);
		const railSwitch = new RailMaker(
			world,
			this.toRailPositionArray(positions),
			RailMapBasic.fixRTMRailMapVersionCurrent,
		).getSwitch();
		if (!railSwitch) return null;
		const maps = railSwitch.getAllRailMap(),
			property = core.getProperty();
		const planned = positions.slice(),
			reserved: { [key: string]: boolean } = {},
			used: { [key: string]: boolean } = {};
		const key = (rp: RailPosition) =>
			`${rp.blockX},${rp.blockY},${rp.blockZ}`;
		for (const rp of positions) reserved[key(rp)] = true;
		const blocked = (x: number, y: number, z: number) => {
			const tile = world.getTileEntity(x, y, z);
			return (
				tile instanceof TileEntityLargeRailCore &&
				tile !== core &&
				!core.isSameLogicalRail(tile)
			);
		};
		for (let i = 0; i < planned.length; i++) {
			const rp = planned[i];
			if (!blocked(rp.blockX, rp.blockY, rp.blockZ) && !used[key(rp)]) {
				used[key(rp)] = true;
				continue;
			}
			// The root owns the actual switch core and lever; never move it
			// aside or replace a foreign core. Only auxiliary bases can relocate.
			if (i === 0) return null;
			let target: number[] | null = null,
				best = 6.25;
			for (let m = 0; m < maps.length; m++) {
				const blocks = maps[m].getRailBlockList(property);
				for (let j = 0; j < blocks.size(); j++) {
					const b = blocks.get(j),
						p = [b[0], b[1], b[2]];
					if (
						p[1] !== rp.blockY ||
						reserved[p.join(",")] ||
						blocked(p[0], p[1], p[2])
					)
						continue;
					const distance =
						Math.pow(p[0] + 0.5 - rp.posX, 2) +
						Math.pow(p[2] + 0.5 - rp.posZ, 2);
					if (distance < best) {
						best = distance;
						target = p;
					}
				}
			}
			if (!target) return null;
			const relocated = this.copyRailPositions([rp])[0];
			relocated.blockX = target[0];
			relocated.blockY = target[1];
			relocated.blockZ = target[2];
			relocated.setPosition(rp.posX, rp.posY, rp.posZ);
			planned[i] = relocated;
			reserved[key(relocated)] = used[key(relocated)] = true;
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] switch auxiliary owner relocated: index=${i}, from=${key(rp)}, to=${key(relocated)}, position=${rp.posX},${rp.posY},${rp.posZ}`,
			);
		}
		return planned;
	}

	private static validateSwitchMovePath(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): string {
		const planned = this.planSwitchMoveOwners(core, positions);
		if (!planned) return "rail_overlap";
		positions = planned;
		const owners: { [key: string]: boolean } = {};
		for (const rp of positions) {
			const key = `${rp.blockX},${rp.blockY},${rp.blockZ}`;
			if (owners[key]) return "switch_owner_overlap";
			owners[key] = true;
			const tile = this.getCoreWorld(core).getTileEntity(
				rp.blockX,
				rp.blockY,
				rp.blockZ,
			);
			if (tile instanceof TileEntityLargeRailCore && tile !== core)
				return "rail_overlap";
		}
		const world = this.getCoreWorld(core),
			property = core.getProperty(),
			maker = new RailMaker(
				world,
				this.toRailPositionArray(positions),
				RailMapBasic.fixRTMRailMapVersionCurrent,
			),
			railSwitch = maker.getSwitch();
		if (!railSwitch) return "invalid_switch";
		const maps = railSwitch.getAllRailMap(),
			protectedKeys: { [key: string]: boolean } = {};
		const keys = this.getBuilderMoveProtectedRailKeys(core, positions);
		for (let i = 0; i < keys.length; i++) protectedKeys[keys[i]] = true;
		for (let i = 0; i < maps.length; i++) {
			const map = maps[i] as unknown as RailSectionMap;
			if (!this.isBuilderRoadbedLoaded(world, map, property))
				return "path_unloaded";
			const validation = this.validateBuilderPlacement(
				world,
				[map],
				property,
				protectedKeys,
				false,
			);
			if (validation !== "ok") return validation;
		}
		return "ok";
	}

	private static moveSwitchRailPosition(
		core: TileEntityLargeRailSwitchCore,
		index: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry = false,
		restorePoint?: BuilderPoint,
	): string {
		const world = this.getCoreWorld(core),
			original = this.copyRailPositions(
				this.getEditableRailPositions(core),
			),
			moved = this.copyRailPositions(original),
			property = this.cloneRailProperty(core.getProperty()),
			signal = core.getSignal(),
			subRails = new ArrayList<RailProperty>();
		let protectedKeys: string[];
		if (!original || index < 0 || index >= original.length)
			return "not_found";
		moved[index].setPosition(x, y, z);
		if (preserveEndpointGeometry)
			this.restoreMovedPoint(moved[index], restorePoint);
		if (!preserveEndpointGeometry) this.updateBoundaryOwner(moved[index]);
		const planned = this.planSwitchMoveOwners(core, moved);
		if (!planned) return "rail_overlap";
		for (let i = 0; i < moved.length; i++) moved[i] = planned[i];
		protectedKeys = this.getBuilderMoveProtectedRailKeys(core, moved);
		const originalProtectedKeys = this.getBuilderMoveProtectedRailKeys(
			core,
			original,
		);
		for (let i = 0; i < originalProtectedKeys.length; i++)
			if (protectedKeys.indexOf(originalProtectedKeys[i]) < 0)
				protectedKeys.push(originalProtectedKeys[i]);
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(core.subRails.get(i)));
		this.breakOwnedRail(core);
		const attempt = (positions: RailPosition[]) => {
			try {
				return this.createBuilderBasicSwitch(
					world,
					positions,
					property,
					protectedKeys,
				);
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX RailPosition] switch endpoint rebuild exception: ${error}`,
				);
				return null;
			}
		};
		let created = attempt(moved);
		if (!created) {
			created = attempt(original);
			if (created) {
				this.applyBuilderRailState(
					world,
					{ undoCore: this.getRailCorePos(created) },
					signal,
					subRails,
				);
				this.recordLastRailPositionMoveCores(created);
			}
			return created ? "switch_rebuild_failed" : "switch_rollback_failed";
		}
		this.applyBuilderRailState(
			world,
			{ undoCore: this.getRailCorePos(created) },
			signal,
			subRails,
		);
		this.recordLastRailPositionMoveCores(created);
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] switch endpoint rebuild succeeded: index=${index}, positions=${moved.length}`,
		);
		return "ok";
	}

	static moveBuilderRail(
		core: TileEntityLargeRailCore,
		expectedKey: string,
		originalStart: [number, number, number],
		originalEnd: [number, number, number],
		start: BuilderPoint,
		end: BuilderPoint,
		player?: EntityPlayer,
		preserveEndpointGeometry = false,
	): string {
		this.lastRailPositionMoveCores = [];
		if (!player) return "missing_player";
		if (
			!core ||
			!this.canMoveRailPosition(core) ||
			this.getRailPositionCandidateKey(core) !== expectedKey
		)
			return "rail_not_found";
		if (core.isLogicalRailOccupied()) return "occupied";
		const sourcePositions = this.getEditableRailPositions(core);
		if (!sourcePositions || sourcePositions.length !== 2)
			return "rail_not_found";
		const expected = [originalStart, originalEnd];
		for (let i = 0; i < 2; i++)
			if (
				Math.abs(sourcePositions[i].posX - expected[i][0]) > 0.001 ||
				Math.abs(sourcePositions[i].posY - expected[i][1]) > 0.001 ||
				Math.abs(sourcePositions[i].posZ - expected[i][2]) > 0.001
			)
				return "rail_changed";
		const startValidation = this.validateBuilderPoint(start);
		if (startValidation !== "ok") return startValidation;
		const endValidation = this.validateBuilderPoint(end);
		if (endValidation !== "ok") return endValidation;
		if (!preserveEndpointGeometry) {
			start = SRBXRailBoundary.normalizePoint(start);
			end = SRBXRailBoundary.normalizePoint(end);
			if (
				!SRBXRailBoundary.isBoundary(start.position, start.anchorYaw) ||
				!SRBXRailBoundary.isBoundary(end.position, end.anchorYaw)
			)
				return "endpoint_not_on_block_boundary";
		}
		const world = this.getCoreWorld(core);
		const property = this.cloneRailProperty(core.getProperty());
		const originalPositions = this.copyRailPositions(sourcePositions);
		const movedStart =
			start.kind === "rail"
				? this.resolveBuilderRailPoint(world, start)
				: this.createBuilderFreePoint(start, preserveEndpointGeometry);
		const movedEnd =
			end.kind === "rail"
				? this.resolveBuilderRailPoint(world, end)
				: this.createBuilderFreePoint(end, preserveEndpointGeometry);
		if (!movedStart || !movedEnd) return "rail_endpoint_changed";
		if (
			!preserveEndpointGeometry &&
			!this.areBoundaryPositions([movedStart, movedEnd])
		)
			return "endpoint_not_on_block_boundary";
		const protectedKeys = this.getBuilderMoveProtectedRailKeys(core, [
			movedStart,
			movedEnd,
		]);
		const rollbackProtectedKeys = this.getBuilderMoveProtectedRailKeys(
			core,
			originalPositions,
		);
		const originalMap = this.getLogicalRailMap(core) as RailSectionMap;
		const oldSyncBlocks = originalMap
			? this.getBuilderRoadbedBlocks(originalMap, property)
			: [];
		oldSyncBlocks.push([core.xCoord, core.yCoord, core.zCoord]);
		const signal = core.getSignal();
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(core.subRails.get(i)));
		this.breakOwnedRail(core);
		for (let i = 0; i < oldSyncBlocks.length; i++) {
			const pos = oldSyncBlocks[i];
			world.markBlockForUpdate(pos[0], pos[1], pos[2]);
		}
		const result = this.createBuilderRail(
			world,
			player,
			start,
			end,
			protectedKeys,
			undefined,
			property,
			false,
			true,
			true,
			undefined,
			undefined,
			true,
		);
		if (
			result.status === "ok" &&
			this.applyBuilderRailState(world, result, signal, subRails)
		) {
			if (result.undoCore) {
				const tile = world.getTileEntity(
					result.undoCore[0],
					result.undoCore[1],
					result.undoCore[2],
				);
				if (tile instanceof TileEntityLargeRailBase) {
					const createdCore = tile.getRailCore();
					if (createdCore)
						this.recordLastRailPositionMoveCores(createdCore);
				}
			}
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] parallel move succeeded: normalFallback=${result.createdAsNormalCrossing === true}`,
			);
			return result.createdAsNormalCrossing ? "ok_normal_crossing" : "ok";
		}
		if (result.status === "ok" && result.undoCore && result.undoKey)
			this.undoBuilderRail(
				world,
				result.undoCore[0],
				result.undoCore[1],
				result.undoCore[2],
				result.undoKey,
			);
		const restored = this.createBuilderRail(
			world,
			player,
			this.splitPointFromRailPosition(
				originalPositions[0],
				originalPositions[0].anchorLengthHorizontal,
				originalPositions[0].anchorLengthVertical,
			),
			this.splitPointFromRailPosition(
				originalPositions[1],
				originalPositions[1].anchorLengthHorizontal,
				originalPositions[1].anchorLengthVertical,
			),
			rollbackProtectedKeys,
			undefined,
			property,
			false,
			true,
			true,
			undefined,
			undefined,
			true,
		);
		const rollbackOk =
			restored.status === "ok" &&
			this.applyBuilderRailState(world, restored, signal, subRails);
		if (rollbackOk && restored.undoCore) {
			const restoredTile = world.getTileEntity(
				restored.undoCore[0],
				restored.undoCore[1],
				restored.undoCore[2],
			);
			if (restoredTile instanceof TileEntityLargeRailBase) {
				const restoredCore = restoredTile.getRailCore();
				if (restoredCore)
					this.recordLastRailPositionMoveCores(restoredCore);
			}
		}
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] parallel move failed: result=${result.status}, restored=${rollbackOk}`,
		);
		return rollbackOk ? result.status : "move_rollback_failed";
	}

	static validateRailPositionMoveAsNormal(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry = false,
	): string {
		if (!this.canMoveRailPosition(core)) return "unsupported";
		const positions = this.getEditableRailPositions(core);
		if (!positions || index < 0 || index >= positions.length)
			return "not_found";
		const position = positions[index];
		const tolerance = 0.001;
		if (
			Math.abs(position.posX - originalX) > tolerance ||
			Math.abs(position.posY - originalY) > tolerance ||
			Math.abs(position.posZ - originalZ) > tolerance
		)
			return "changed";
		const movedPositions = this.createMovedPositions(
			positions,
			index,
			x,
			y,
			z,
		);
		if (!preserveEndpointGeometry) {
			if (!this.areBoundaryPositions(movedPositions))
				return "endpoint_not_on_block_boundary";
			this.updateBoundaryOwner(movedPositions[index]);
		}
		const roadbedValidation = this.validateRoadbedPath(
			core,
			movedPositions,
			false,
		);
		if (roadbedValidation !== "ok") return roadbedValidation;
		if (!this.isSectionCore(core)) return "ok";
		if (core.isLogicalRailOccupied()) return "occupied";
		const groupPositions = core.getRailGroupCorePositions();
		if (!groupPositions || groupPositions.size() === 0)
			return "invalid_section";
		const world = this.getCoreWorld(core);
		for (let i = 0; i < groupPositions.size(); i++) {
			const pos = groupPositions.get(i);
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!(tile instanceof TileEntityLargeRailBase))
				return "section_unloaded";
			const groupCore = tile.getRailCore();
			if (!groupCore || !core.isSameLogicalRail(groupCore))
				return "section_unloaded";
		}
		return "ok";
	}

	static moveRailPositionAsNormal(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		player?: EntityPlayer,
		preserveEndpointGeometry = false,
	): string {
		const validation = this.validateRailPositionMoveAsNormal(
			core,
			index,
			originalX,
			originalY,
			originalZ,
			x,
			y,
			z,
			preserveEndpointGeometry,
		);
		if (validation !== "ok") return validation;
		if (!this.isSectionCore(core))
			return this.moveRailPosition(
				core,
				index,
				originalX,
				originalY,
				originalZ,
				x,
				y,
				z,
				player,
				preserveEndpointGeometry,
			);
		return this.moveSectionedRailPositionAsNormal(
			core,
			index,
			originalX,
			originalY,
			originalZ,
			x,
			y,
			z,
			preserveEndpointGeometry,
		);
	}

	private static createTrackedNativeRail(
		world: net.minecraft.world.World,
		positions: RailPosition[],
		property: RailProperty,
	): boolean {
		const owners = [positions[0], positions[1]];
		if (property.autoSplit) {
			// Native placement can reverse endpoints to start at the lower end.
			// Both plans stay within this operation's rail; neither scans the world.
			for (let direction = 0; direction < 2; direction++) {
				const source = new RailMapBasic(
					positions[direction],
					positions[1 - direction],
					RailMapBasic.fixRTMRailMapVersionCurrent,
				);
				const sections =
					Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailChunkSectioner.split(
						source,
					);
				for (let i = 0; i < sections.size(); i++)
					owners.push(sections.get(i).getStartRP());
			}
		}
		const before = owners.map((p) =>
			this.getRailCoreAt(world, p.blockX, p.blockY, p.blockZ),
		);
		try {
			const root = positions[0];
			return BlockMarker.createRail(
				world,
				root.blockX,
				root.blockY,
				root.blockZ,
				this.toJavaList(positions),
				property,
				true,
				true,
			);
		} finally {
			for (let i = 0; i < owners.length; i++) {
				const p = owners[i];
				const core = this.getRailCoreAt(
					world,
					p.blockX,
					p.blockY,
					p.blockZ,
				);
				if (core && core !== before[i]) {
					if (before[i]) SRBXRailChanges.remove(before[i]!);
					SRBXRailChanges.touch(core);
				}
			}
		}
	}

	private static createNormalRail(
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
		property: RailProperty,
	): TileEntityLargeRailCore | null {
		const world = this.getCoreWorld(core);
		const start = positions[0];
		const railMap = new RailMapBasic(
			positions[0],
			positions[1],
			RailMapBasic.fixRTMRailMapVersionCurrent,
		);
		if (
			!this.placeRoadbedInAir(
				world,
				railMap,
				start.blockX,
				start.blockY,
				start.blockZ,
				property,
				"normal_rebuild",
			)
		)
			return null;
		if (
			!world.setBlock(
				start.blockX,
				start.blockY,
				start.blockZ,
				RTMRail.largeRailCore0,
				0,
				2,
			)
		)
			return null;
		const tile = world.getTileEntity(
			start.blockX,
			start.blockY,
			start.blockZ,
		);
		if (!(tile instanceof TileEntityLargeRailCore)) return null;
		const normalCore = tile as NormalRailCore;
		normalCore.setRailPositions(this.toRailPositionArray(positions));
		normalCore.setProperty(property);
		normalCore.setStartPoint(start.blockX, start.blockY, start.blockZ);
		normalCore.fixRTMRailMapVersion = railMap.fixRTMRailMapVersion;
		normalCore.createRailMap();
		this.markCoreDirty(normalCore);
		this.sendRailCorePacket(normalCore);
		world.markBlockForUpdate(start.blockX, start.blockY, start.blockZ);
		return normalCore;
	}

	private static moveSectionedRailPositionAsNormal(
		core: RailSectionCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry = false,
	): string {
		const logicalPositions = core.getLogicalRailPositions();
		if (!logicalPositions || logicalPositions.length !== 2)
			return "invalid_section";
		if (index < 0 || index >= logicalPositions.length) return "not_found";
		const position = logicalPositions[index];
		const tolerance = 0.001;
		if (
			Math.abs(position.posX - originalX) > tolerance ||
			Math.abs(position.posY - originalY) > tolerance ||
			Math.abs(position.posZ - originalZ) > tolerance
		)
			return "changed";
		const world = this.getCoreWorld(core);
		const originalPositions = this.copyRailPositions(logicalPositions);
		const movedPositions = this.copyRailPositions(logicalPositions);
		movedPositions[index].setPosition(x, y, z);
		if (!preserveEndpointGeometry)
			this.updateBoundaryOwner(movedPositions[index]);
		const property = core.getProperty();
		const signal = core.getSignal();
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(core.subRails.get(i));
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition Normal] rebuilding as a single normal rail: oldGroupCores=${core.getRailGroupCorePositions().size()}, index=${index}`,
		);
		let newCore: TileEntityLargeRailCore | null = null;
		try {
			this.breakOwnedRail(core);
			newCore = this.createNormalRail(core, movedPositions, property);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition Normal] normal rail rebuild exception: ${error}`,
			);
		}
		if (!newCore) {
			const partialTile = world.getTileEntity(
				movedPositions[0].blockX,
				movedPositions[0].blockY,
				movedPositions[0].blockZ,
			);
			if (partialTile instanceof TileEntityLargeRailBase) {
				const partialCore = partialTile.getRailCore();
				if (partialCore) {
					this.breakOwnedRail(partialCore);
				}
			}
			let restored = false;
			try {
				restored = this.createTrackedNativeRail(
					world,
					originalPositions,
					property,
				);
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX RailPosition Normal] rollback exception: ${error}`,
				);
			}
			return restored
				? "normal_rebuild_failed"
				: "normal_rollback_failed";
		}
		newCore.setSignal(signal);
		for (let i = 0; i < subRails.size(); i++)
			newCore.addSubRail(subRails.get(i));
		this.markCoreDirty(newCore);
		this.sendRailCorePacket(newCore);
		return "ok_normal";
	}

	private static moveSectionedRailPosition(
		core: RailSectionCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
	): string {
		if (core.isLogicalRailOccupied()) return "occupied";
		const logicalPositions = core.getLogicalRailPositions();
		const groupPositions = core.getRailGroupCorePositions();
		if (
			!logicalPositions ||
			logicalPositions.length !== 2 ||
			!groupPositions ||
			groupPositions.size() === 0
		)
			return "invalid_section";
		if (index < 0 || index >= logicalPositions.length) return "not_found";
		const position = logicalPositions[index];
		const tolerance = 0.001;
		if (
			Math.abs(position.posX - originalX) > tolerance ||
			Math.abs(position.posY - originalY) > tolerance ||
			Math.abs(position.posZ - originalZ) > tolerance
		)
			return "changed";
		const world = this.getCoreWorld(core);
		for (let i = 0; i < groupPositions.size(); i++) {
			const pos = groupPositions.get(i);
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!(tile instanceof TileEntityLargeRailBase))
				return "section_unloaded";
			const groupCore = tile.getRailCore();
			if (!groupCore || !core.isSameLogicalRail(groupCore))
				return "section_unloaded";
		}
		const originalPositions = this.copyRailPositions(logicalPositions);
		const movedPositions = this.copyRailPositions(logicalPositions);
		movedPositions[index].setPosition(x, y, z);
		const property = core.getProperty();
		const signal = core.getSignal();
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(core.subRails.get(i));
		this.logSectionCorePlan(core, movedPositions);
		const preserveForeignCores = this.hasRetainedForeignCoreCrossing(
			core,
			movedPositions,
		);
		const plannedSectionCount = this.createSectionPlan(
			core,
			movedPositions,
		).sections.size();
		const useAirOnlySectionRebuild = plannedSectionCount > 1;
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] rebuilding sectioned rail: groupCores=${groupPositions.size()}, index=${index}, preserveForeignCores=${preserveForeignCores}, airOnlyRoadbed=${useAirOnlySectionRebuild}`,
		);
		let created = false;
		try {
			this.breakOwnedRail(core);
			created = useAirOnlySectionRebuild
				? this.createSectionedRailPreservingForeignCores(
						core,
						movedPositions,
						property,
					)
				: this.createTrackedNativeRail(world, movedPositions, property);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] sectioned rail rebuild exception: ${error}`,
			);
		}
		if (!created) {
			let restored = false;
			try {
				restored = this.createTrackedNativeRail(
					world,
					originalPositions,
					property,
				);
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX RailPosition] sectioned rail rollback exception: ${error}`,
				);
			}
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] sectioned rail rebuild failed: restored=${restored}`,
			);
			return restored
				? "section_rebuild_failed"
				: "section_rollback_failed";
		}
		const newTile = world.getTileEntity(
			movedPositions[0].blockX,
			movedPositions[0].blockY,
			movedPositions[0].blockZ,
		);
		if (!(newTile instanceof TileEntityLargeRailBase))
			return "section_state_restore_failed";
		const newCore = newTile.getRailCore();
		if (!newCore) return "section_state_restore_failed";
		try {
			newCore.setSignal(signal);
			for (let i = 0; i < subRails.size(); i++)
				newCore.addSubRail(subRails.get(i));
			this.markCoreDirty(newCore);
			this.sendRailCorePacket(newCore);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] sectioned rail state restore exception: ${error}`,
			);
			return "section_state_restore_failed";
		}
		let newGroupCoreCount = 1;
		if (this.isSectionCore(newCore)) {
			const newGroupPositions = newCore.getRailGroupCorePositions();
			if (newGroupPositions) newGroupCoreCount = newGroupPositions.size();
		}
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] sectioned rail rebuild succeeded: oldGroupCores=${groupPositions.size()}, newGroupCores=${newGroupCoreCount}`,
		);
		return "ok_sectioned";
	}

	private static normalizeDegrees(angle: number): number {
		let normalized = angle % 360;
		if (normalized < 0) normalized += 360;
		return normalized;
	}

	private static builderDirectionFromYaw(yaw: number): number {
		return Math.round(this.normalizeDegrees(yaw) / 45) & 7;
	}

	private static builderAngleDifference(a: number, b: number): number {
		let difference = this.normalizeDegrees(a - b);
		if (difference > 180) difference -= 360;
		return difference;
	}

	private static validateBuilderPoint(point: BuilderPoint): string {
		if (!point || (point.kind !== "free" && point.kind !== "rail"))
			return "invalid_point";
		if (
			!point.position ||
			!isFinite(point.position[0]) ||
			!isFinite(point.position[1]) ||
			!isFinite(point.position[2]) ||
			!isFinite(point.anchorYaw) ||
			!isFinite(point.anchorPitch) ||
			!isFinite(point.anchorLength) ||
			point.anchorLength < 0 ||
			!point.markerPosition ||
			!isFinite(point.markerPosition[0]) ||
			!isFinite(point.markerPosition[1]) ||
			!isFinite(point.markerPosition[2])
		)
			return "invalid_point";
		if (point.kind === "rail") {
			if (
				!point.core ||
				!isFinite(point.core[0]) ||
				!isFinite(point.core[1]) ||
				!isFinite(point.core[2]) ||
				point.index === undefined ||
				!isFinite(point.index) ||
				Math.floor(point.index) !== point.index
			)
				return "invalid_rail_point";
		}
		if (
			point.ownerBlock &&
			(!isFinite(point.ownerBlock[0]) ||
				!isFinite(point.ownerBlock[1]) ||
				!isFinite(point.ownerBlock[2]))
		)
			return "invalid_point";
		return "ok";
	}

	private static resolveBuilderRailPoint(
		world: net.minecraft.world.World,
		point: BuilderPoint,
		preserveEndpointCant = false,
	): RailPosition | null {
		if (
			preserveEndpointCant &&
			(typeof point.cantEdge !== "number" || !isFinite(point.cantEdge))
		)
			return null;
		for (const value of [point.cantCenter, point.cantRandom])
			if (
				value !== undefined &&
				(typeof value !== "number" || !isFinite(value))
			)
				return null;
		if (!point.core || point.index === undefined) return null;
		const tile = world.getTileEntity(
			point.core[0],
			point.core[1],
			point.core[2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		if (!core) return null;
		const unsupported = this.getRailPositionUnsupportedReason(core);
		if (unsupported !== "" && unsupported !== "switch") return null;
		const positions = this.getEditableRailPositions(core);
		if (point.index < 0 || point.index >= positions.length) return null;
		const source = positions[point.index];
		if (
			Math.abs(source.posX - point.position[0]) > 0.001 ||
			Math.abs(source.posY - point.position[1]) > 0.001 ||
			Math.abs(source.posZ - point.position[2]) > 0.001 ||
			Math.abs(
				this.builderAngleDifference(
					this.normalizeDegrees(source.anchorYaw + 180),
					point.anchorYaw,
				),
			) > 0.001 ||
			Math.abs(-source.anchorPitch - point.anchorPitch) > 0.001
		)
			return null;
		const neighbor = this.getBuilderConnectionBlock(source);
		const result = RailPosition.readFromNBT(source.writeToNBT());
		result.blockX = neighbor[0];
		result.blockY = neighbor[1];
		result.blockZ = neighbor[2];
		result.direction = (source.direction + 4) & 7;
		result.anchorYaw = this.normalizeDegrees(source.anchorYaw + 180);
		if (
			SRBXRailBoundary.isBoundary(
				[result.posX, result.posY, result.posZ],
				result.anchorYaw,
			)
		)
			result.direction = SRBXRailBoundary.direction(
				[result.posX, result.posY, result.posZ],
				result.anchorYaw,
			);
		result.anchorPitch = -source.anchorPitch;
		result.cantEdge = preserveEndpointCant
			? point.cantEdge!
			: -source.cantEdge;
		// Snapping supplies endpoint cant, not the new rail's interior profile.
		// Copy/move requests carry their own center/random settings explicitly.
		if (point.cantCenter !== undefined)
			result.cantCenter = point.cantCenter;
		if (point.cantRandom !== undefined)
			result.cantRandom = point.cantRandom;
		result.setPosition(source.posX, source.posY, source.posZ);
		return result;
	}

	private static createBuilderFreePoint(
		point: BuilderPoint,
		preserveEndpointGeometry = false,
	): RailPosition {
		const direction = preserveEndpointGeometry
			? point.direction
			: SRBXRailBoundary.isBoundary(point.position, point.anchorYaw)
				? SRBXRailBoundary.direction(point.position, point.anchorYaw)
				: this.builderDirectionFromYaw(point.anchorYaw);
		const yawRadians = (direction * 45 * Math.PI) / 180;
		const insideDistance = 0.000001;
		const result = new RailPosition(
			point.ownerBlock
				? Math.floor(point.ownerBlock[0])
				: Math.floor(
						point.position[0] +
							Math.sin(yawRadians) * insideDistance,
					),
			point.ownerBlock
				? Math.floor(point.ownerBlock[1])
				: Math.floor(point.position[1] - 1 / 16 + 0.000001),
			point.ownerBlock
				? Math.floor(point.ownerBlock[2])
				: Math.floor(
						point.position[2] +
							Math.cos(yawRadians) * insideDistance,
					),
			direction,
		);
		result.anchorYaw = this.normalizeDegrees(point.anchorYaw);
		result.anchorPitch = point.anchorPitch;
		result.anchorLengthHorizontal = point.anchorLength;
		result.anchorLengthVertical =
			point.anchorLengthVertical === undefined
				? point.anchorLength
				: point.anchorLengthVertical;
		if (point.cantEdge !== undefined) result.cantEdge = point.cantEdge;
		if (point.cantCenter !== undefined)
			result.cantCenter = point.cantCenter;
		if (point.cantRandom !== undefined)
			result.cantRandom = point.cantRandom;
		result.setPosition(
			point.position[0],
			point.position[1],
			point.position[2],
		);
		return result;
	}

	private static createBuilderProperty(
		player: EntityPlayer,
	): RailProperty | null {
		const held = player.inventory.getCurrentItem();
		if (!held || held.getItem() !== RTMItem.itemLargeRail) return null;
		const heldProperty = ItemRail.getProperty(held);
		if (!heldProperty) return null;
		const nbt = new NBTTagCompound();
		heldProperty.writeToNBT(nbt);
		const property = RailProperty.readFromNBT(nbt);
		property.autoSplit = true;
		return property;
	}

	private static createBuilderSourceProperty(
		world: net.minecraft.world.World,
		sourceRail?: SourceRail,
	): RailProperty | null {
		if (!sourceRail) return null;
		const tile = world.getTileEntity(
			sourceRail.core[0],
			sourceRail.core[1],
			sourceRail.core[2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		if (
			!core ||
			core instanceof TileEntityLargeRailSwitchCore ||
			this.getRailPositionCandidateKey(core) !== sourceRail.railKey
		)
			return null;
		const positions = this.getEditableRailPositions(core);
		if (!positions || positions.length !== 2) return null;
		const expected = [sourceRail.startPosition, sourceRail.endPosition];
		for (let i = 0; i < 2; i++)
			if (
				Math.abs(positions[i].posX - expected[i][0]) > 0.001 ||
				Math.abs(positions[i].posY - expected[i][1]) > 0.001 ||
				Math.abs(positions[i].posZ - expected[i][2]) > 0.001
			)
				return null;
		const property = this.cloneRailProperty(core.getProperty());
		property.autoSplit = true;
		return property;
	}

	private static createBuilderEndpointProperty(
		world: net.minecraft.world.World,
		point: BuilderPoint,
	): RailProperty | null {
		if (point.kind !== "rail" || !point.core) return null;
		const tile = world.getTileEntity(
			point.core[0],
			point.core[1],
			point.core[2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		if (!core) return null;
		const unsupported = this.getRailPositionUnsupportedReason(core);
		if (unsupported !== "" && unsupported !== "switch") return null;
		const positions = this.getEditableRailPositions(core);
		if (
			point.index === undefined ||
			point.index < 0 ||
			point.index >= positions.length
		)
			return null;
		const rp = positions[point.index];
		if (
			Math.abs(rp.posX - point.position[0]) > 0.001 ||
			Math.abs(rp.posY - point.position[1]) > 0.001 ||
			Math.abs(rp.posZ - point.position[2]) > 0.001
		)
			return null;
		const property = this.cloneRailProperty(core.getProperty());
		property.autoSplit = true;
		return property;
	}

	private static normalizeBuilderTrig(value: number): number {
		if (Math.abs(value) < 0.000000001) return 0;
		if (Math.abs(value - 1) < 0.000000001) return 1;
		if (Math.abs(value + 1) < 0.000000001) return -1;
		return value;
	}

	private static getBuilderRoadbedBlocks(
		railMap: RailSectionMap,
		property: RailProperty,
	): Array<[number, number, number]> {
		const propertyWithModel = property as unknown as {
			getModelSet(): { getConfig(): { ballastWidth: number } };
		};
		const width =
			propertyWithModel.getModelSet().getConfig().ballastWidth >> 1;
		const split = Math.floor(railMap.getLength() * 4);
		const startNeighbor = railMap.getStartRP().getNeighborPos();
		const endNeighbor = railMap.getEndRP().getNeighborPos();
		const blocks: { [horizontalKey: string]: [number, number, number] } =
			{};
		const add = (x: number, y: number, z: number): void => {
			if (
				(x === startNeighbor[0] &&
					y === startNeighbor[1] &&
					z === startNeighbor[2]) ||
				(x === endNeighbor[0] &&
					y === endNeighbor[1] &&
					z === endNeighbor[2])
			)
				return;
			const key = `${x},${z}`;
			const previous = blocks[key];
			if (!previous || y < previous[1]) blocks[key] = [x, y, z];
		};
		for (let j = 0; j < split; j++) {
			const point = railMap.getRailPos(split, j);
			const x = point[1];
			const z = point[0];
			const yaw = (railMap.getRailYaw(split, j) * Math.PI) / 180;
			const yValue = railMap.getRailHeight(split, j);
			const y = yValue < 0 ? Math.ceil(yValue) : Math.floor(yValue);
			const centerX = Math.floor(x);
			const centerZ = Math.floor(z);
			if (
				(centerX === startNeighbor[0] &&
					y === startNeighbor[1] &&
					centerZ === startNeighbor[2]) ||
				(centerX === endNeighbor[0] &&
					y === endNeighbor[1] &&
					centerZ === endNeighbor[2])
			)
				continue;
			const plusX = this.normalizeBuilderTrig(
				Math.sin(yaw + Math.PI / 2),
			);
			const plusZ = this.normalizeBuilderTrig(
				Math.cos(yaw + Math.PI / 2),
			);
			const minusX = this.normalizeBuilderTrig(
				Math.sin(yaw - Math.PI / 2),
			);
			const minusZ = this.normalizeBuilderTrig(
				Math.cos(yaw - Math.PI / 2),
			);
			for (let offset = 1; offset <= width; offset++) {
				add(
					Math.floor(x + plusX * offset),
					y,
					Math.floor(z + plusZ * offset),
				);
				add(
					Math.floor(x + minusX * offset),
					y,
					Math.floor(z + minusZ * offset),
				);
			}
			add(centerX, y, centerZ);
		}
		return Object.keys(blocks).map((key) => blocks[key]);
	}

	private static assignEndpointRoadbeds(
		world: net.minecraft.world.World,
		map: RailSectionMap,
		owners: RailPosition[],
		property: RailProperty,
	): void {
		const endpointTiles = SRBXRoadbedOwnership.endpointTiles(
			map,
			(map as unknown as RailMap).getRailBlockList(property),
		);
		for (let i = 0; i < endpointTiles.length; i++) {
			const pos = endpointTiles[i];
			if (!pos) {
				NGTLog.debug(
					`[SuperRailBuilderX roadbed] endpoint outside removal footprint: target=kaizpatch, endpoint=${i}, owner=${owners[i].blockX},${owners[i].blockY},${owners[i].blockZ}`,
				);
				continue;
			}
			const owner = owners[i];
			let tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!tile && world.isAirBlock(pos[0], pos[1], pos[2])) {
				world.setBlock(
					pos[0],
					pos[1],
					pos[2],
					RTMRail.largeRailBase0,
					0,
					2,
				);
				tile = world.getTileEntity(pos[0], pos[1], pos[2]);
				if (tile instanceof TileEntityLargeRailBase) {
					tile.setStartPoint(
						owner.blockX,
						owner.blockY,
						owner.blockZ,
					);
					tile.markDirty();
					SRBXKaizRoadbedData.remove(tile);
					world.markBlockForUpdate(pos[0], pos[1], pos[2]);
				}
			}
			if (
				tile instanceof TileEntityLargeRailBase &&
				!(tile instanceof TileEntityLargeRailCore)
			) {
				const data = SRBXKaizRoadbedData.get(tile);
				if (
					SRBXRoadbedOwnership.transfer(
						tile,
						[owner.blockX, owner.blockY, owner.blockZ],
						(c) => this.getRailPositionCandidateKey(c),
						data,
					)
				) {
					SRBXKaizRoadbedData.set(tile, data);
					world.markBlockForUpdate(pos[0], pos[1], pos[2]);
					NGTLog.debug(
						`[SuperRailBuilderX transition] endpoint roadbed claimed: target=kaizpatch, tile=${pos.join(",")}, owner=${owner.blockX},${owner.blockY},${owner.blockZ}`,
					);
				}
			}
		}
	}

	private static releaseBorrowedRoadbeds(
		core: TileEntityLargeRailCore,
	): void {
		const world = this.getCoreWorld(core);
		const loaded = world.loadedTileEntityList as java.util.List<unknown>;
		SRBXRoadbedOwnership.release(
			loaded,
			this.getRailPositionCandidateKey(core),
			(p) => {
				const tile = world.getTileEntity(p[0], p[1], p[2]);
				return tile instanceof TileEntityLargeRailCore ? tile : null;
			},
			(c) => this.getRailPositionCandidateKey(c),
			(tile) => SRBXKaizRoadbedData.get(tile),
			(tile, data) => {
				SRBXKaizRoadbedData.set(tile, data);
				world.markBlockForUpdate(tile.xCoord, tile.yCoord, tile.zCoord);
			},
		);
	}

	private static breakOwnedRail(core: TileEntityLargeRailCore): void {
		SRBXRailChanges.remove(core);
		const world = this.getCoreWorld(core);
		const records = SRBXRoadbedOwnership.promotions(
			world.loadedTileEntityList as java.util.List<unknown>,
			this.getRailPositionCandidateKey(core),
			(c) => this.getRailPositionCandidateKey(c),
			(c) => SRBXKaizRoadbedData.get(c),
		);
		this.releaseBorrowedRoadbeds(core);
		const removedKey = this.getRailPositionCandidateKey(core);
		const owned: TileEntityLargeRailBase[] = [];
		const loaded = world.loadedTileEntityList;
		for (let i = 0; i < loaded.size(); i++) {
			const tile = loaded.get(i);
			if (!(tile instanceof TileEntityLargeRailBase)) continue;
			const owner = tile.getRailCore();
			if (
				owner &&
				this.getRailPositionCandidateKey(owner) ===
					this.getRailPositionCandidateKey(core)
			)
				owned.push(tile);
		}
		for (let i = 0; i < owned.length; i++)
			if (owned[i] instanceof TileEntityLargeRailCore)
				SRBXRailChanges.remove(owned[i] as TileEntityLargeRailCore);
		const orphanCandidates = owned.map((tile) =>
			SRBXRoadbedOwnership.captureOrphanCandidate(tile, [
				tile.xCoord,
				tile.yCoord,
				tile.zCoord,
			]),
		);
		core.breakLogicalRail();
		let staleRoadbeds = 0;
		for (let i = 0; i < owned.length; i++) {
			const tile = owned[i];
			const candidate = orphanCandidates[i];
			if (
				candidate &&
				SRBXRoadbedOwnership.removeOrphanCandidate(
					candidate,
					(p) => world.getTileEntity(p[0], p[1], p[2]),
					(p) => {
						world.setBlockToAir(p[0], p[1], p[2]);
						world.markBlockForUpdate(p[0], p[1], p[2]);
					},
				)
			)
				staleRoadbeds++;

			if (
				world.getTileEntity(tile.xCoord, tile.yCoord, tile.zCoord) !==
				tile
			)
				SRBXKaizRoadbedData.remove(tile);
		}
		if (staleRoadbeds > 0)
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] stale owned roadbeds removed: owner=${removedKey}, captured=${owned.length}, removed=${staleRoadbeds}`,
			);
		for (let i = 0; i < records.length; i++)
			this.restorePromotedRoadbed(world, records[i]);
	}

	private static restorePromotedRoadbed(
		world: net.minecraft.world.World,
		record: NBTTagCompound | null,
	): void {
		if (!record) return;
		{
			const nbt = record.getCompoundTag("tile");
			const x = nbt.getInteger("x"),
				y = nbt.getInteger("y"),
				z = nbt.getInteger("z");
			const prior = world.getTileEntity(
				nbt.getInteger("spX"),
				nbt.getInteger("spY"),
				nbt.getInteger("spZ"),
			);
			if (
				!(prior instanceof TileEntityLargeRailCore) ||
				this.getRailPositionCandidateKey(prior) !==
					record.getString("key")
			)
				return;
			const empty = world.isAirBlock(x, y, z);
			if (empty)
				world.setBlock(
					x,
					y,
					z,
					Block.getBlockById(record.getInteger("block")),
					record.getInteger("metadata"),
					2,
				);
			const tile = world.getTileEntity(x, y, z);
			if (
				tile instanceof TileEntityLargeRailBase &&
				!(tile instanceof TileEntityLargeRailCore)
			) {
				const owner = tile.getStartPoint();
				if (
					!empty &&
					(owner[0] !== x || owner[1] !== y || owner[2] !== z)
				)
					return;
				if (
					Block.getIdFromBlock(world.getBlock(x, y, z)) !==
					record.getInteger("block")
				)
					return;
				tile.readFromNBT(nbt);
				SRBXKaizRoadbedData.set(
					tile,
					nbt.getCompoundTag("SRBXRoadbedData"),
				);
				tile.markDirty();
				world.markBlockForUpdate(x, y, z);
			}
		}
	}

	private static writeRoadbedSnapshot(
		tile: TileEntityLargeRailBase,
		nbt: NBTTagCompound,
	): void {
		tile.writeToNBT(nbt);
		nbt.setTag("SRBXRoadbedData", SRBXKaizRoadbedData.get(tile) as NBTBase);
	}

	private static savePromotionMetadata(
		core: TileEntityLargeRailCore,
		promotion: NBTTagCompound | null,
	): void {
		const data = new NBTTagCompound();
		SRBXRoadbedOwnership.attachPromotion(data, promotion);
		SRBXKaizRoadbedData.set(core, data);
	}

	private static placeBuilderRoadbed(
		world: net.minecraft.world.World,
		railMap: RailSectionMap,
		coreX: number,
		coreY: number,
		coreZ: number,
		property: RailProperty,
		protectedRailKeys: { [key: string]: boolean },
		preserveSectionCores = false,
		replacementEndpoint?: [number, number, number],
		overwriteForeignRoadbeds = false,
		onPlaced?: (position: number[], tile: unknown) => void,
	): number {
		void protectedRailKeys;
		void preserveSectionCores;
		void replacementEndpoint;
		void overwriteForeignRoadbeds;
		const blocks = this.getBuilderRoadbedBlocks(railMap, property);
		let replaced = 0,
			retained = 0,
			added = 0;
		const samples: string[] = [];
		for (let i = 0; i < blocks.length; i++) {
			const pos = blocks[i];
			const existingTile = world.getTileEntity(pos[0], pos[1], pos[2]);
			const beforeBlock = world.getBlock(pos[0], pos[1], pos[2]);
			// Roadbed placement never transfers existing ownership. Core
			// installation is a separate step and may promote a roadbed tile.
			if (
				existingTile instanceof TileEntityLargeRailBase ||
				beforeBlock instanceof BlockLargeRailBase
			) {
				retained++;
				if (samples.length < 4) {
					const prior =
						existingTile instanceof TileEntityLargeRailBase
							? existingTile.getStartPoint()
							: null;
					samples.push(
						`${pos[0]},${pos[1]},${pos[2]}:${prior ? `${prior[0]},${prior[1]},${prior[2]}` : "missing_tile"}`,
					);
				}
				continue;
			}
			const beforeMetadata = world.getBlockMetadata(
				pos[0],
				pos[1],
				pos[2],
			);
			if (!world.isAirBlock(pos[0], pos[1], pos[2])) replaced++;
			const changed = world.setBlock(
				pos[0],
				pos[1],
				pos[2],
				RTMRail.largeRailBase0,
				0,
				2,
			);
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (onPlaced) onPlaced(pos, tile);
			if (!(tile instanceof TileEntityLargeRailBase))
				throw new Error(
					`builder roadbed tile missing at ${pos[0]},${pos[1]},${pos[2]}: changed=${changed}, before=${beforeBlock}/${beforeMetadata}, after=${world.getBlock(pos[0], pos[1], pos[2])}/${world.getBlockMetadata(pos[0], pos[1], pos[2])}, tile=${tile}`,
				);
			tile.setStartPoint(coreX, coreY, coreZ);
			tile.markDirty();
			added++;
		}
		NGTLog.debug(
			`[SuperRailBuilderX roadbed] target=kaizpatch, added=${added}, retained=${retained}, owner=${coreX},${coreY},${coreZ}, samples=${samples.join(";")}`,
		);
		return replaced;
	}

	private static getBuilderProtectedRailKeys(
		world: net.minecraft.world.World,
		start: BuilderPoint,
		end: BuilderPoint,
	): { [key: string]: boolean } {
		const result: { [key: string]: boolean } = {};
		const points = [start, end];
		for (let i = 0; i < points.length; i++) {
			const point = points[i];
			if (point.kind !== "rail" || !point.core) continue;
			const tile = world.getTileEntity(
				point.core[0],
				point.core[1],
				point.core[2],
			);
			if (!(tile instanceof TileEntityLargeRailBase)) continue;
			const core = tile.getRailCore();
			if (core) result[this.getRailPositionCandidateKey(core)] = true;
		}
		return result;
	}

	private static validateBuilderPlacement(
		world: net.minecraft.world.World,
		maps: RailSectionMap[],
		property: RailProperty,
		protectedRailKeys: { [key: string]: boolean },
		preserveSectionCores = false,
	): string {
		const coreBlocks: {
			[key: string]: {
				position: [number, number, number];
				core: TileEntityLargeRailCore;
				railKey: string;
			};
		} = {};
		for (let mapIndex = 0; mapIndex < maps.length; mapIndex++) {
			const blocks = this.getBuilderRoadbedBlocks(
				maps[mapIndex],
				property,
			);
			for (let i = 0; i < blocks.length; i++) {
				const pos = blocks[i];
				const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
				if (!(tile instanceof TileEntityLargeRailCore)) continue;
				const core = tile.getRailCore();
				if (!core) continue;
				const key = this.getRailPositionCandidateKey(core);
				coreBlocks[`${pos[0]},${pos[1]},${pos[2]}`] = {
					position: [pos[0], pos[1], pos[2]],
					core,
					railKey: key,
				};
			}
		}
		const keys = Object.keys(coreBlocks);
		for (let i = 0; i < keys.length; i++) {
			const target = coreBlocks[keys[i]];
			if (protectedRailKeys[target.railKey]) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] protected connection core preserved: pos=${target.position[0]},${target.position[1]},${target.position[2]}, railKey=${target.railKey}`,
				);
				continue;
			}
			if (preserveSectionCores && this.isSectionCore(target.core)) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] crossing section core accepted for normal rail: pos=${target.position[0]},${target.position[1]},${target.position[2]}, railKey=${target.railKey}`,
				);
				continue;
			}
			NGTLog.debug(
				`[SuperRailBuilderX builder1] crossing rail core preserved: pos=${target.position[0]},${target.position[1]},${target.position[2]}, railKey=${target.railKey}`,
			);
			// Keep the existing core block; only a new core at this position conflicts.
			continue;
		}
		return "ok";
	}

	private static hasOnlyBuilderSectionCoreCrossings(
		world: net.minecraft.world.World,
		railMap: RailSectionMap,
		property: RailProperty,
		protectedRailKeys: { [key: string]: boolean },
		start: RailPosition,
	): boolean {
		const blocks = this.getBuilderRoadbedBlocks(railMap, property);
		let found = false;
		for (let i = 0; i < blocks.length; i++) {
			const pos = blocks[i];
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			if (!(tile instanceof TileEntityLargeRailCore)) continue;
			const core = tile.getRailCore();
			if (!core) continue;
			const railKey = this.getRailPositionCandidateKey(core);
			if (protectedRailKeys[railKey]) continue;
			if (
				(pos[0] === start.blockX &&
					pos[1] === start.blockY &&
					pos[2] === start.blockZ) ||
				!this.isSectionCore(core)
			)
				return false;
			found = true;
		}
		return found;
	}

	private static isBuilderRoadbedLoaded(
		world: net.minecraft.world.World,
		railMap: RailSectionMap,
		property: RailProperty,
	): boolean {
		const blocks = this.getBuilderRoadbedBlocks(railMap, property);
		for (let i = 0; i < blocks.length; i++) {
			const pos = blocks[i];
			if (!world.blockExists(pos[0], pos[1], pos[2])) return false;
		}
		return true;
	}

	private static prepareBuilderSectionCorePositions(
		world: net.minecraft.world.World,
		source: RailMapBasic,
		sections: java.util.List<RailSectionPlan>,
		property: RailProperty,
	): string {
		const used: { [key: string]: boolean } = {};
		for (let i = 0; i < sections.size(); i++) {
			const rp = sections.get(i).getStartRP();
			used[`${rp.blockX},${rp.blockY},${rp.blockZ}`] = true;
		}
		for (let i = 0; i < sections.size(); i++) {
			const section = sections.get(i);
			const start = section.getStartRP();
			const existing = world.getBlock(
				start.blockX,
				start.blockY,
				start.blockZ,
			);
			if (!(existing instanceof BlockLargeRailBase)) continue;
			if (!existing.isCore()) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] section core will replace normal roadbed: pos=${start.blockX},${start.blockY},${start.blockZ}`,
				);
				continue;
			}
			if (i === 0) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] logical start core position is occupied by rail: pos=${start.blockX},${start.blockY},${start.blockZ}`,
				);
				return "section_core_conflict";
			}
			const sectionMap =
				new Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailMapSection(
					source,
					start,
					section.getEndRP(),
					section.getStartRatio(),
					section.getEndRatio(),
				);
			const blocks = this.getBuilderRoadbedBlocks(sectionMap, property);
			let replacement: [number, number, number] | null = null;
			for (let blockIndex = 0; blockIndex < blocks.length; blockIndex++) {
				const candidate = blocks[blockIndex];
				const key = `${candidate[0]},${candidate[1]},${candidate[2]}`;
				if (
					used[key] ||
					candidate[0] >> 4 !== start.blockX >> 4 ||
					candidate[2] >> 4 !== start.blockZ >> 4
				)
					continue;
				const block = world.getBlock(
					candidate[0],
					candidate[1],
					candidate[2],
				);
				if (
					world.isAirBlock(
						candidate[0],
						candidate[1],
						candidate[2],
					) ||
					block instanceof BlockMarker ||
					(block instanceof BlockLargeRailBase && !block.isCore())
				) {
					replacement = candidate;
					break;
				}
			}
			if (!replacement) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] no safe section core position in chunk: original=${start.blockX},${start.blockY},${start.blockZ}`,
				);
				return "section_core_conflict";
			}
			const old = `${start.blockX},${start.blockY},${start.blockZ}`;
			start.blockX = replacement[0];
			start.blockY = replacement[1];
			start.blockZ = replacement[2];
			const previousEnd = sections.get(i - 1).getEndRP();
			previousEnd.blockX = replacement[0];
			previousEnd.blockY = replacement[1];
			previousEnd.blockZ = replacement[2];
			used[`${replacement[0]},${replacement[1]},${replacement[2]}`] =
				true;
			NGTLog.debug(
				`[SuperRailBuilderX builder1] section core relocated from occupied roadbed: from=${old}, to=${replacement[0]},${replacement[1]},${replacement[2]}`,
			);
		}
		return "ok";
	}

	private static createBuilderNormalRail(
		world: net.minecraft.world.World,
		source: RailMapBasic,
		positions: RailPosition[],
		property: RailProperty,
		protectedRailKeys: { [key: string]: boolean },
		preserveSectionCores = false,
		overwriteForeignRoadbeds = false,
	): TileEntityLargeRailCore | null {
		const start = positions[0];
		const replaced = this.placeBuilderRoadbed(
			world,
			source,
			start.blockX,
			start.blockY,
			start.blockZ,
			property,
			protectedRailKeys,
			preserveSectionCores,
			[positions[1].blockX, positions[1].blockY, positions[1].blockZ],
			overwriteForeignRoadbeds,
		);
		const startBase = world.getTileEntity(
			start.blockX,
			start.blockY,
			start.blockZ,
		);
		const promotion =
			startBase instanceof TileEntityLargeRailBase
				? SRBXRoadbedOwnership.capturePromotion(
						startBase,
						Block.getIdFromBlock(
							world.getBlock(
								start.blockX,
								start.blockY,
								start.blockZ,
							),
						),
						world.getBlockMetadata(
							start.blockX,
							start.blockY,
							start.blockZ,
						),
						(c) => this.getRailPositionCandidateKey(c),
						(tile, nbt) => {
							this.writeRoadbedSnapshot(tile, nbt);
						},
					)
				: null;
		let success = false;
		try {
			if (startBase instanceof TileEntityLargeRailBase) {
				startBase.setStartPoint(
					start.blockX,
					start.blockY,
					start.blockZ,
				);
				startBase.markDirty();
			}
			world.setBlock(
				start.blockX,
				start.blockY,
				start.blockZ,
				RTMRail.largeRailCore0,
				0,
				2,
			);
			const tile = world.getTileEntity(
				start.blockX,
				start.blockY,
				start.blockZ,
			);
			if (!(tile instanceof TileEntityLargeRailCore)) return null;
			const core = tile as NormalRailCore;
			core.setRailPositions(this.toRailPositionArray(positions));
			core.setProperty(property);
			core.setStartPoint(start.blockX, start.blockY, start.blockZ);
			core.fixRTMRailMapVersion = source.fixRTMRailMapVersion;
			core.createRailMap();
			this.savePromotionMetadata(core, promotion);
			this.markCoreDirty(core);
			this.sendRailCorePacket(core);
			world.markBlockForUpdate(start.blockX, start.blockY, start.blockZ);
			NGTLog.debug(
				`[SuperRailBuilderX builder1] destructive normal rail created: replacedBlocks=${replaced}`,
			);
			success = true;
			return core;
		} finally {
			if (!success) {
				const placed = world.getTileEntity(
					start.blockX,
					start.blockY,
					start.blockZ,
				);
				if (
					placed instanceof TileEntityLargeRailCore &&
					placed !== startBase
				) {
					placed.breaking = true;
					world.setBlockToAir(
						start.blockX,
						start.blockY,
						start.blockZ,
					);
				}
				this.restorePromotedRoadbed(world, promotion);
			}
		}
	}

	private static createBuilderSectionedRail(
		world: net.minecraft.world.World,
		source: RailMapBasic,
		sections: java.util.List<RailSectionPlan>,
		positions: RailPosition[],
		property: RailProperty,
		protectedRailKeys: { [key: string]: boolean },
		overwriteForeignRoadbeds = false,
	): TileEntityLargeRailCore | null {
		if (sections.size() <= 1) return null;
		const groupId = java.util.UUID.randomUUID();
		const logicalArray = this.toRailPositionArray(
			this.copyRailPositions(positions),
		);
		const corePositions = new ArrayList<number[]>();
		for (let i = 0; i < sections.size(); i++) {
			const rp = sections.get(i).getStartRP();
			corePositions.add(
				this.createIntPosition(rp.blockX, rp.blockY, rp.blockZ),
			);
		}
		let replaced = 0;
		for (let i = 0; i < sections.size(); i++) {
			const section = sections.get(i);
			const sectionMap =
				new Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailMapSection(
					source,
					section.getStartRP(),
					section.getEndRP(),
					section.getStartRatio(),
					section.getEndRatio(),
				);
			const rp = section.getStartRP();
			replaced += this.placeBuilderRoadbed(
				world,
				sectionMap,
				rp.blockX,
				rp.blockY,
				rp.blockZ,
				property,
				protectedRailKeys,
				false,
				[positions[1].blockX, positions[1].blockY, positions[1].blockZ],
				overwriteForeignRoadbeds,
			);
		}
		let firstCore: TileEntityLargeRailCore | null = null;
		const installed: {
			pos: [number, number, number];
			before: unknown;
			promotion: NBTTagCompound | null;
		}[] = [];
		let success = false;
		try {
			for (let i = 0; i < sections.size(); i++) {
				const section = sections.get(i);
				const sectionStart = RailPosition.readFromNBT(
					section.getStartRP().writeToNBT(),
				);
				const sectionEnd = RailPosition.readFromNBT(
					section.getEndRP().writeToNBT(),
				);
				const beforeBlock = world.getBlock(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				const beforeMetadata = world.getBlockMetadata(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				const coreBase = world.getTileEntity(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				const promotion =
					coreBase instanceof TileEntityLargeRailBase
						? SRBXRoadbedOwnership.capturePromotion(
								coreBase,
								Block.getIdFromBlock(beforeBlock),
								beforeMetadata,
								(c) => this.getRailPositionCandidateKey(c),
								(tile, nbt) => {
									this.writeRoadbedSnapshot(tile, nbt);
								},
							)
						: null;
				installed.push({
					pos: [
						sectionStart.blockX,
						sectionStart.blockY,
						sectionStart.blockZ,
					],
					before: coreBase,
					promotion,
				});
				if (coreBase instanceof TileEntityLargeRailBase) {
					coreBase.setStartPoint(
						sectionStart.blockX,
						sectionStart.blockY,
						sectionStart.blockZ,
					);
					coreBase.markDirty();
				}
				const changed = world.setBlock(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
					RTMRail.largeRailCore0,
					1,
					2,
				);
				const tile = world.getTileEntity(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				if (
					!(tile instanceof TileEntityLargeRailCore) ||
					!this.isSectionCore(tile)
				)
					throw new Error(
						`builder section core tile missing at ${sectionStart.blockX},${sectionStart.blockY},${sectionStart.blockZ}: changed=${changed}, before=${beforeBlock}/${beforeMetadata}, after=${world.getBlock(sectionStart.blockX, sectionStart.blockY, sectionStart.blockZ)}/${world.getBlockMetadata(sectionStart.blockX, sectionStart.blockY, sectionStart.blockZ)}, tile=${tile}`,
					);
				tile.configureRailSection(
					groupId,
					logicalArray,
					this.toRailPositionArray([sectionStart, sectionEnd]),
					section.getStartRatio(),
					section.getEndRatio(),
					corePositions,
				);
				tile.setProperty(property);
				tile.setStartPoint(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				tile.fixRTMRailMapVersion = source.fixRTMRailMapVersion;
				tile.createRailMap();
				this.savePromotionMetadata(tile, promotion);
				this.markCoreDirty(tile);
				this.sendRailCorePacket(tile);
				world.markBlockForUpdate(
					sectionStart.blockX,
					sectionStart.blockY,
					sectionStart.blockZ,
				);
				if (!firstCore) firstCore = tile;
			}
			NGTLog.debug(
				`[SuperRailBuilderX builder1] destructive sectioned rail created: sections=${sections.size()}, replacedBlocks=${replaced}`,
			);
			success = true;
			return firstCore;
		} finally {
			if (!success) {
				for (let i = 0; i < installed.length; i++) {
					const item = installed[i],
						p = item.pos;
					const tile = world.getTileEntity(p[0], p[1], p[2]);
					if (
						tile instanceof TileEntityLargeRailCore &&
						tile !== item.before
					) {
						tile.breaking = true;
						world.setBlockToAir(p[0], p[1], p[2]);
					}
				}
				for (let i = 0; i < installed.length; i++)
					this.restorePromotedRoadbed(world, installed[i].promotion);
			}
		}
	}

	static createBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		start: BuilderPoint,
		end: BuilderPoint,
		additionalProtectedRailKeys?: string[],
		sourceRail?: SourceRail,
		fallbackProperty?: RailProperty,
		forceNormal = false,
		preferFallbackProperty = false,
		overwriteForeignRoadbeds = false,
		propertySourcePoint?: BuilderPoint,
		replaceProtectedCoreRoadbedAt?: [number, number, number],
		preserveEndpointGeometry = false,
		requireHeldRailItem = false,
		mapVersion = RailMapBasic.fixRTMRailMapVersionCurrent,
	) {
		const startValidation = this.validateBuilderPoint(start);
		if (startValidation !== "ok") return { status: startValidation };
		const endValidation = this.validateBuilderPoint(end);
		if (endValidation !== "ok") return { status: endValidation };
		if (!preserveEndpointGeometry) {
			start = SRBXRailBoundary.normalizePoint(start);
			end = SRBXRailBoundary.normalizePoint(end);
			if (
				!SRBXRailBoundary.isBoundary(start.position, start.anchorYaw) ||
				!SRBXRailBoundary.isBoundary(end.position, end.anchorYaw)
			)
				return { status: "endpoint_not_on_block_boundary" };
		}
		const dx = end.position[0] - start.position[0];
		const dy = end.position[1] - start.position[1];
		const dz = end.position[2] - start.position[2];
		const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
		if (length < 0.01) return { status: "rail_too_short" };
		if (
			start.anchorLength > Math.max(1, length * 4) ||
			end.anchorLength > Math.max(1, length * 4)
		)
			return { status: "invalid_anchor_length" };
		if (
			!world.blockExists(
				Math.floor(start.position[0]),
				Math.floor(start.position[1]),
				Math.floor(start.position[2]),
			) ||
			!world.blockExists(
				Math.floor(end.position[0]),
				Math.floor(end.position[1]),
				Math.floor(end.position[2]),
			)
		)
			return { status: "endpoint_unloaded" };
		const sourceProperty = this.createBuilderSourceProperty(
			world,
			sourceRail,
		);
		if (sourceRail && !sourceProperty)
			return { status: "source_rail_changed" };
		const heldProperty = this.createBuilderProperty(player);
		if (requireHeldRailItem && !heldProperty)
			return { status: "hold_rail_item" };
		const property =
			(preferFallbackProperty && fallbackProperty
				? this.cloneRailProperty(fallbackProperty)
				: null) ||
			heldProperty ||
			sourceProperty ||
			(propertySourcePoint
				? this.createBuilderEndpointProperty(world, propertySourcePoint)
				: null) ||
			this.createBuilderEndpointProperty(world, start) ||
			this.createBuilderEndpointProperty(world, end) ||
			(fallbackProperty
				? this.cloneRailProperty(fallbackProperty)
				: null);
		if (!property)
			return {
				status: sourceRail ? "source_rail_changed" : "hold_rail_item",
			};
		let startRP: RailPosition | null = null;
		let endRP: RailPosition | null = null;
		if (start.kind === "rail")
			startRP = this.resolveBuilderRailPoint(
				world,
				start,
				sourceRail?.preserveEndpointCant === true,
			);
		else
			startRP = this.createBuilderFreePoint(
				start,
				preserveEndpointGeometry,
			);
		if (end.kind === "rail")
			endRP = this.resolveBuilderRailPoint(
				world,
				end,
				sourceRail?.preserveEndpointCant === true,
			);
		else endRP = this.createBuilderFreePoint(end, preserveEndpointGeometry);
		if (!startRP || !endRP) return { status: "rail_endpoint_changed" };
		if (start.zeroCant)
			startRP.cantEdge = startRP.cantCenter = startRP.cantRandom = 0;
		if (end.zeroCant)
			endRP.cantEdge = endRP.cantCenter = endRP.cantRandom = 0;
		if (
			!preserveEndpointGeometry &&
			!this.areBoundaryPositions([startRP, endRP])
		)
			return { status: "endpoint_not_on_block_boundary" };
		startRP.anchorLengthHorizontal = start.anchorLength;
		endRP.anchorLengthHorizontal = end.anchorLength;
		startRP.anchorLengthVertical =
			start.anchorLengthVertical === undefined
				? start.anchorLength
				: start.anchorLengthVertical;
		endRP.anchorLengthVertical =
			end.anchorLengthVertical === undefined
				? end.anchorLength
				: end.anchorLengthVertical;
		if (
			!world.blockExists(
				startRP.blockX,
				startRP.blockY,
				startRP.blockZ,
			) ||
			!world.blockExists(endRP.blockX, endRP.blockY, endRP.blockZ)
		)
			return { status: "endpoint_unloaded" };
		NGTLog.debug(
			`[SuperRailBuilderX builder1] creation plan: kinds=${start.kind}->${end.kind}, startBlock=${startRP.blockX},${startRP.blockY},${startRP.blockZ}, startPos=${startRP.posX},${startRP.posY},${startRP.posZ}, startDir=${startRP.direction}, startYaw=${startRP.anchorYaw}, startPitch=${startRP.anchorPitch}, startLengthH=${startRP.anchorLengthHorizontal}, startLengthV=${startRP.anchorLengthVertical}, endBlock=${endRP.blockX},${endRP.blockY},${endRP.blockZ}, endPos=${endRP.posX},${endRP.posY},${endRP.posZ}, endDir=${endRP.direction}, endYaw=${endRP.anchorYaw}, endPitch=${endRP.anchorPitch}, endLengthH=${endRP.anchorLengthHorizontal}, endLengthV=${endRP.anchorLengthVertical}`,
		);
		let positions =
			// Curve subdivision can differ by a few ULPs on a horizontal rail.
			// Preserve its planned core; only a real descent changes the order.
			(
				startRP.posY <= endRP.posY + 1e-9
					? [startRP, endRP]
					: [endRP, startRP]
			) as RailPosition[];
		NGTLog.debug(
			`[SuperRailBuilderX builder1] generation order: ${positions[0] === startRP ? "selected" : "reversed_to_lower_y"}`,
		);
		let source = new RailMapBasic(positions[0], positions[1], mapVersion);
		let sections =
			Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailChunkSectioner.split(
				source,
			);
		const protectedRailKeys = this.getBuilderProtectedRailKeys(
			world,
			start,
			end,
		);
		if (additionalProtectedRailKeys)
			for (let i = 0; i < additionalProtectedRailKeys.length; i++)
				protectedRailKeys[additionalProtectedRailKeys[i]] = true;
		let preserveSectionCores =
			sections.size() > 1 &&
			this.hasOnlyBuilderSectionCoreCrossings(
				world,
				source,
				property,
				protectedRailKeys,
				positions[0],
			);
		const normalLimit = RTMConfig.railGeneratingDistance;
		if (forceNormal && source.getLength() > normalLimit)
			return { status: "normal_rail_too_long" };
		let createAsNormal = forceNormal || sections.size() <= 1;
		let unsafeSectionCoreFallback = false;
		if (forceNormal) property.autoSplit = false;
		if (preserveSectionCores && createAsNormal) {
			property.autoSplit = false;
			NGTLog.debug(
				"[SuperRailBuilderX builder1] section-core crossing will be created as one normal rail",
			);
		}
		if (!createAsNormal) {
			let corePreparation = this.prepareBuilderSectionCorePositions(
				world,
				source,
				sections,
				property,
			);
			if (corePreparation === "section_core_conflict") {
				const reversed = [positions[1], positions[0]];
				const reverseSource = new RailMapBasic(
					reversed[0],
					reversed[1],
					mapVersion,
				);
				const reverseSections =
					Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailChunkSectioner.split(
						reverseSource,
					);
				if (
					this.prepareBuilderSectionCorePositions(
						world,
						reverseSource,
						reverseSections,
						property,
					) === "ok"
				) {
					positions = reversed;
					source = reverseSource;
					sections = reverseSections;
					corePreparation = "ok";
					NGTLog.debug(
						"[SuperRailBuilderX builder1] section core conflict resolved by reversed generation",
					);
				}
			}
			if (corePreparation !== "ok") {
				let startBlock = world.getBlock(
					positions[0].blockX,
					positions[0].blockY,
					positions[0].blockZ,
				);
				if (
					startBlock instanceof BlockLargeRailBase &&
					startBlock.isCore()
				) {
					const otherBlock = world.getBlock(
						positions[1].blockX,
						positions[1].blockY,
						positions[1].blockZ,
					);
					if (!(
						otherBlock instanceof BlockLargeRailBase &&
						otherBlock.isCore()
					)) {
						positions = [positions[1], positions[0]];
						source = new RailMapBasic(
							positions[0],
							positions[1],
							mapVersion,
						);
						startBlock = otherBlock;
					}
				}
				if (
					corePreparation === "section_core_conflict" &&
					source.getLength() <= normalLimit &&
					!(
						startBlock instanceof BlockLargeRailBase &&
						startBlock.isCore()
					)
				) {
					createAsNormal = true;
					unsafeSectionCoreFallback = true;
					preserveSectionCores = false;
					property.autoSplit = false;
					NGTLog.debug(
						"[SuperRailBuilderX builder1] unsafe section core placement will be created as one normal rail",
					);
				} else return { status: corePreparation };
			}
		} else {
			const firstTile = world.getTileEntity(
				positions[0].blockX,
				positions[0].blockY,
				positions[0].blockZ,
			);
			const otherTile = world.getTileEntity(
				positions[1].blockX,
				positions[1].blockY,
				positions[1].blockZ,
			);
			if (
				firstTile instanceof TileEntityLargeRailCore &&
				!(otherTile instanceof TileEntityLargeRailCore)
			) {
				positions = [positions[1], positions[0]];
				source = new RailMapBasic(
					positions[0],
					positions[1],
					mapVersion,
				);
			}
			const startTile = world.getTileEntity(
				positions[0].blockX,
				positions[0].blockY,
				positions[0].blockZ,
			);
			const startOwner =
				startTile instanceof TileEntityLargeRailBase
					? startTile.getRailCore()
					: null;
			const canReplaceProtectedStartRoadbed =
				replaceProtectedCoreRoadbedAt &&
				positions[0].blockX === replaceProtectedCoreRoadbedAt[0] &&
				positions[0].blockY === replaceProtectedCoreRoadbedAt[1] &&
				positions[0].blockZ === replaceProtectedCoreRoadbedAt[2] &&
				startTile instanceof TileEntityLargeRailBase &&
				!(startTile instanceof TileEntityLargeRailCore) &&
				startOwner &&
				protectedRailKeys[this.getRailPositionCandidateKey(startOwner)];
			if (canReplaceProtectedStartRoadbed)
				NGTLog.debug(
					`[SuperRailBuilderX splitter] shared split endpoint roadbed will be replaced by core: pos=${positions[0].blockX},${positions[0].blockY},${positions[0].blockZ}`,
				);
			else if (startTile instanceof TileEntityLargeRailCore) {
				NGTLog.debug(
					`[SuperRailBuilderX builder1] normal core position is occupied by rail: pos=${positions[0].blockX},${positions[0].blockY},${positions[0].blockZ}`,
				);
				return { status: "section_core_conflict" };
			}
		}
		if (createAsNormal && source.getLength() > normalLimit)
			return { status: "normal_rail_too_long" };
		const placementMaps: RailSectionMap[] = [];
		if (!createAsNormal) {
			for (let i = 0; i < sections.size(); i++) {
				const section = sections.get(i);
				const sectionMap =
					new Packages.jp.kaiz.kaizpatch.rtm.rail.util.RailMapSection(
						source,
						section.getStartRP(),
						section.getEndRP(),
						section.getStartRatio(),
						section.getEndRatio(),
					);
				if (!this.isBuilderRoadbedLoaded(world, sectionMap, property))
					return { status: "path_unloaded" };
				placementMaps.push(sectionMap);
			}
		} else if (!this.isBuilderRoadbedLoaded(world, source, property)) {
			return { status: "path_unloaded" };
		} else placementMaps.push(source);
		const preparation = this.validateBuilderPlacement(
			world,
			placementMaps,
			property,
			protectedRailKeys,
			preserveSectionCores,
		);
		if (preparation !== "ok") return { status: preparation };
		let core: TileEntityLargeRailCore | null = null;
		try {
			core = !createAsNormal
				? this.createBuilderSectionedRail(
						world,
						source,
						sections,
						positions,
						property,
						protectedRailKeys,
						overwriteForeignRoadbeds,
					)
				: this.createBuilderNormalRail(
						world,
						source,
						positions,
						property,
						protectedRailKeys,
						preserveSectionCores,
						overwriteForeignRoadbeds,
					);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX builder1] destructive rail creation exception: ${error}`,
			);
			return { status: "create_failed" };
		}
		if (!core) return { status: "create_failed" };
		this.assignEndpointRoadbeds(
			world,
			source,
			[
				positions[0],
				!createAsNormal
					? sections.get(sections.size() - 1).getStartRP()
					: positions[0],
			],
			property,
		);
		const corePos = this.getRailCorePos(core);
		const createdKey = this.getRailPositionCandidateKey(core);
		this.logBuilderTransitionState(
			world,
			createdKey,
			corePos,
			positions[0],
			positions[1],
		);
		this.logCantDiagnostics(world, core, "created");
		if (sourceRail) {
			try {
				const sourceTile = world.getTileEntity(
					sourceRail.core[0],
					sourceRail.core[1],
					sourceRail.core[2],
				);
				if (sourceTile instanceof TileEntityLargeRailBase) {
					const sourceCore = sourceTile.getRailCore();
					if (sourceCore)
						this.logCantDiagnostics(
							world,
							sourceCore,
							"copy-source",
						);
				}
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX cant-profile] operation=copy-source, diagnostic unavailable: ${error}`,
				);
			}
		}
		return {
			status: "ok",
			undoCore: corePos,
			undoKey: createdKey,
			createdAsNormalCrossing:
				preserveSectionCores || unsafeSectionCoreFallback,
		};
	}

	private static logCantDiagnostics(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
		operation: string,
	): void {
		// Diagnostics must never turn a successful world edit into a failure.
		try {
			const positions = this.getEditableRailPositions(core);
			if (!positions || positions.length !== 2) return;
			const cants: string[] = [];
			let hasCant = false;
			for (let i = 0; i < positions.length; i++) {
				const rp = positions[i];
				cants.push(
					[rp.cantEdge, rp.cantCenter, rp.cantRandom].join("/"),
				);
				if (rp.cantEdge || rp.cantCenter || rp.cantRandom)
					hasCant = true;
			}
			if (!hasCant) return;
			const map = this.getLogicalRailMap(core);
			if (!map) return;
			const maps = [];
			if (this.isSectionCore(core)) {
				const group = core.getRailGroupCorePositions();
				for (let i = 0; group && i < group.size(); i++) {
					const pos = group.get(i);
					const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
					if (!(tile instanceof TileEntityLargeRailCore))
						throw new Error("section unavailable");
					const sectionMap = tile.getRailMap(null);
					if (!sectionMap) throw new Error("section map unavailable");
					maps.push(sectionMap);
				}
			} else maps.push(map);
			NGTLog.debug(
				`[SuperRailBuilderX cant-profile] operation=${operation}, railKey=${this.getRailPositionCandidateKey(core)}, model=${core.getProperty().railModel}, edge/center/random=${cants.join(";")}, ${SRBXCantDiagnostics.profile(map)}, ${SRBXCantDiagnostics.seams(maps)}`,
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX cant-profile] operation=${operation}, diagnostic unavailable: ${error}`,
			);
		}
	}

	private static builderEndpointOwner(
		world: net.minecraft.world.World,
		x: number,
		y: number,
		z: number,
	): string {
		const tile = world.getTileEntity(x, y, z);
		if (!(tile instanceof TileEntityLargeRailBase))
			return `none(block=${world.getBlock(x, y, z)})`;
		const owner = tile.getRailCore();
		return owner
			? this.getRailPositionCandidateKey(owner)
			: "rail_without_core";
	}

	private static logBuilderTransitionState(
		world: net.minecraft.world.World,
		railKey: string,
		core: [number, number, number],
		start: RailPosition,
		end: RailPosition,
	): void {
		const startConnection = this.getBuilderConnectionBlock(start);
		const endConnection = this.getBuilderConnectionBlock(end);
		NGTLog.debug(
			`[SuperRailBuilderX transition] created: railKey=${railKey}, core=${core[0]},${core[1]},${core[2]}, startPos=${start.posX},${start.posY},${start.posZ}, startBlock=${start.blockX},${start.blockY},${start.blockZ}, startOwner=${this.builderEndpointOwner(world, start.blockX, start.blockY, start.blockZ)}, startConnection=${startConnection[0]},${startConnection[1]},${startConnection[2]}, startConnectionOwner=${this.builderEndpointOwner(world, startConnection[0], startConnection[1], startConnection[2])}, endPos=${end.posX},${end.posY},${end.posZ}, endBlock=${end.blockX},${end.blockY},${end.blockZ}, endOwner=${this.builderEndpointOwner(world, end.blockX, end.blockY, end.blockZ)}, endConnection=${endConnection[0]},${endConnection[1]},${endConnection[2]}, endConnectionOwner=${this.builderEndpointOwner(world, endConnection[0], endConnection[1], endConnection[2])}`,
		);
	}

	static undoBuilderRail(
		world: net.minecraft.world.World,
		coreX: number,
		coreY: number,
		coreZ: number,
		expectedKey: string,
	): string {
		const tile = world.getTileEntity(coreX, coreY, coreZ);
		if (!(tile instanceof TileEntityLargeRailBase)) {
			NGTLog.debug(
				`[SuperRailBuilderX builder1] undo rail not found: core=${coreX},${coreY},${coreZ}, expectedKey=${expectedKey}, block=${world.getBlock(coreX, coreY, coreZ)}, tile=${tile}`,
			);
			return "undo_rail_not_found";
		}
		const core = tile.getRailCore();
		if (!core) {
			NGTLog.debug(
				`[SuperRailBuilderX builder1] undo rail core missing: core=${coreX},${coreY},${coreZ}, expectedKey=${expectedKey}, tile=${tile}`,
			);
			return "undo_rail_not_found";
		}
		const actualKey = this.getRailPositionCandidateKey(core);
		if (actualKey !== expectedKey) {
			NGTLog.debug(
				`[SuperRailBuilderX builder1] undo rail changed: core=${coreX},${coreY},${coreZ}, expectedKey=${expectedKey}, actualKey=${actualKey}`,
			);
			return "undo_rail_changed";
		}
		if (core.isLogicalRailOccupied()) return "rail_occupied";
		const correctedRoadbeds: Array<{
			position: [number, number, number];
			tile: TileEntityLargeRailBase;
		}> = [];
		const syncBlocks: Array<[number, number, number]> = [
			[coreX, coreY, coreZ],
		];
		let cleanupMap = core.getRailMap(null) as unknown as RailSectionMap;
		if (this.isSectionCore(core)) {
			const logical = core.getLogicalRailPositions();
			if (logical && logical.length >= 2)
				cleanupMap = new RailMapBasic(
					logical[0],
					logical[1],
					core.fixRTMRailMapVersion,
				) as unknown as RailSectionMap;
		}
		if (cleanupMap) {
			const blocks = this.getBuilderRoadbedBlocks(
				cleanupMap,
				core.getProperty(),
			);
			for (let i = 0; i < blocks.length; i++) {
				const pos = blocks[i];
				syncBlocks.push(pos);
				const roadbed = world.getTileEntity(pos[0], pos[1], pos[2]);
				if (!(roadbed instanceof TileEntityLargeRailBase)) continue;
				const owner = roadbed.getRailCore();
				if (owner && core.isSameLogicalRail(owner))
					correctedRoadbeds.push({ position: pos, tile: roadbed });
			}
		}
		this.breakOwnedRail(core);
		let correctedRemoved = 0;
		for (let i = 0; i < correctedRoadbeds.length; i++) {
			const target = correctedRoadbeds[i];
			const current = world.getTileEntity(
				target.position[0],
				target.position[1],
				target.position[2],
			);
			if (current !== target.tile) continue;
			const currentOwner = target.tile.getRailCore();
			if (currentOwner && !core.isSameLogicalRail(currentOwner)) continue;
			world.setBlockToAir(
				target.position[0],
				target.position[1],
				target.position[2],
			);
			world.removeTileEntity(
				target.position[0],
				target.position[1],
				target.position[2],
			);
			world.markBlockForUpdate(
				target.position[0],
				target.position[1],
				target.position[2],
			);
			correctedRemoved++;
		}
		for (let i = 0; i < syncBlocks.length; i++) {
			const pos = syncBlocks[i];
			world.markBlockForUpdate(pos[0], pos[1], pos[2]);
		}
		NGTLog.debug(
			`[SuperRailBuilderX builder1] generated logical rail removed by undo: core=${coreX},${coreY},${coreZ}, correctedRoadbeds=${correctedRemoved}, syncedBlocks=${syncBlocks.length}`,
		);
		return "ok";
	}

	static getLogicalRailMap(core: TileEntityLargeRailCore) {
		if (!core || core instanceof TileEntityLargeRailSwitchCore) return null;
		if (this.isSectionCore(core)) {
			let positions: JavaObjectArray<RailPosition> | null = null;
			try {
				if (!core.isRailSection()) return null;
				positions = core.getLogicalRailPositions();
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX RailPosition] invalid logical rail map ignored: ${error}`,
				);
				return null;
			}
			if (!positions || positions.length !== 2) return null;
			return new RailMapBasic(
				positions[0],
				positions[1],
				core.fixRTMRailMapVersion,
			);
		}
		const positions = this.getEditableRailPositions(core);
		if (!positions || positions.length !== 2) return null;
		const currentMap = core.getRailMap(null),
			mapVersion =
				currentMap instanceof RailMapBasic
					? currentMap.fixRTMRailMapVersion
					: RailMapBasic.fixRTMRailMapVersionCurrent;
		return new RailMapBasic(positions[0], positions[1], mapVersion);
	}

	private static cloneRailProperty(property: RailProperty): RailProperty {
		const nbt = new NBTTagCompound();
		property.writeToNBT(nbt);
		return RailProperty.readFromNBT(nbt);
	}

	private static lerpSplitPoint(
		a: [number, number],
		b: [number, number],
		t: number,
	): [number, number] {
		return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
	}

	private static cubicSplitPoint(
		points: Array<[number, number]>,
		t: number,
	): [number, number] {
		const q0 = this.lerpSplitPoint(points[0], points[1], t);
		const q1 = this.lerpSplitPoint(points[1], points[2], t);
		const q2 = this.lerpSplitPoint(points[2], points[3], t);
		const r0 = this.lerpSplitPoint(q0, q1, t);
		const r1 = this.lerpSplitPoint(q1, q2, t);
		return this.lerpSplitPoint(r0, r1, t);
	}

	private static splitHorizontalBezier(
		start: RailPosition,
		end: RailPosition,
		targetX: number,
		targetZ: number,
	) {
		const startYaw = (start.anchorYaw * Math.PI) / 180;
		const endYaw = (end.anchorYaw * Math.PI) / 180;
		const chord = Math.sqrt(
			Math.pow(end.posX - start.posX, 2) +
				Math.pow(end.posZ - start.posZ, 2),
		);
		const startLength =
			start.anchorLengthHorizontal > 0
				? start.anchorLengthHorizontal
				: chord / 3;
		const endLength =
			end.anchorLengthHorizontal > 0
				? end.anchorLengthHorizontal
				: chord / 3;
		const points: Array<[number, number]> = [
			[start.posX, start.posZ],
			[
				start.posX + Math.sin(startYaw) * startLength,
				start.posZ + Math.cos(startYaw) * startLength,
			],
			[
				end.posX + Math.sin(endYaw) * endLength,
				end.posZ + Math.cos(endYaw) * endLength,
			],
			[end.posX, end.posZ],
		];
		let low = 0;
		let high = 1;
		for (let i = 0; i < 56; i++) {
			const t0 = low + (high - low) / 3;
			const t1 = high - (high - low) / 3;
			const p0 = this.cubicSplitPoint(points, t0);
			const p1 = this.cubicSplitPoint(points, t1);
			const d0 =
				Math.pow(p0[0] - targetX, 2) + Math.pow(p0[1] - targetZ, 2);
			const d1 =
				Math.pow(p1[0] - targetX, 2) + Math.pow(p1[1] - targetZ, 2);
			if (d0 < d1) high = t1;
			else low = t0;
		}
		const t = (low + high) / 2;
		const q0 = this.lerpSplitPoint(points[0], points[1], t);
		const q1 = this.lerpSplitPoint(points[1], points[2], t);
		const q2 = this.lerpSplitPoint(points[2], points[3], t);
		const r0 = this.lerpSplitPoint(q0, q1, t);
		const r1 = this.lerpSplitPoint(q1, q2, t);
		const split = this.lerpSplitPoint(r0, r1, t);
		const distance = (a: [number, number], b: [number, number]) =>
			Math.sqrt(Math.pow(a[0] - b[0], 2) + Math.pow(a[1] - b[1], 2));
		const yaw = (a: [number, number], b: [number, number]) =>
			this.normalizeDegrees(
				(Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI,
			);
		return {
			t,
			firstStartLength: distance(points[0], q0),
			firstEndLength: distance(split, r0),
			firstEndYaw: yaw(split, r0),
			secondStartLength: distance(split, r1),
			secondStartYaw: yaw(split, r1),
			secondEndLength: distance(points[3], q2),
		};
	}

	private static verticalLengthForPitch(
		horizontalLength: number,
		pitch: number,
	): number {
		const cosine = Math.abs(Math.cos((pitch * Math.PI) / 180));
		return Math.max(0.01, horizontalLength / Math.max(0.001, cosine));
	}

	private static splitPointFromRailPosition(
		rp: RailPosition,
		anchorLength: number,
		anchorLengthVertical: number,
	): BuilderPoint {
		return {
			kind: "free",
			position: [rp.posX, rp.posY, rp.posZ],
			direction: rp.direction,
			anchorYaw: rp.anchorYaw,
			anchorPitch: rp.anchorPitch,
			anchorLength,
			anchorLengthVertical,
			markerPosition: [rp.posX, rp.posY, rp.posZ],
			ownerBlock: [rp.blockX, rp.blockY, rp.blockZ],
			cantEdge: rp.cantEdge,
			cantCenter: rp.cantCenter,
			cantRandom: rp.cantRandom,
		};
	}

	private static restoreSplitSource(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		record: SplitUndoRecord,
	): SplitCreatedRail | null {
		try {
			if (record.positions.length === 4) {
				const core = this.createBuilderBasicSwitch(
					world,
					this.copyRailPositions(record.positions),
					this.cloneRailProperty(record.property),
					[],
				);
				if (
					!core ||
					!this.applyBuilderRailState(
						world,
						{ undoCore: this.getRailCorePos(core) },
						record.signal,
						record.subRails,
					)
				)
					return null;
				return {
					core: this.getRailCorePos(core),
					key: this.getRailPositionCandidateKey(core),
				};
			}
			const protectedKeys: { [key: string]: boolean } = {};
			for (let i = 0; i < record.positions.length; i++) {
				const rp = record.positions[i];
				const candidates = [
					[rp.blockX, rp.blockY, rp.blockZ],
					this.getBuilderConnectionBlock(rp),
				];
				for (let j = 0; j < candidates.length; j++) {
					const pos = candidates[j];
					const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
					if (!(tile instanceof TileEntityLargeRailBase)) continue;
					const owner = tile.getRailCore();
					if (owner)
						protectedKeys[this.getRailPositionCandidateKey(owner)] =
							true;
				}
			}
			const restored = this.createBuilderRail(
				world,
				player,
				this.splitPointFromRailPosition(
					record.positions[0],
					record.positions[0].anchorLengthHorizontal,
					record.positions[0].anchorLengthVertical,
				),
				this.splitPointFromRailPosition(
					record.positions[1],
					record.positions[1].anchorLengthHorizontal,
					record.positions[1].anchorLengthVertical,
				),
				Object.keys(protectedKeys),
				undefined,
				record.property,
				!record.wasSectioned,
				true,
				false,
				undefined,
				undefined,
				true,
			);
			if (
				restored.status !== "ok" ||
				!restored.undoCore ||
				!restored.undoKey
			) {
				NGTLog.debug(
					`[SuperRailBuilderX splitter] source restore failed: result=${restored.status}`,
				);
				return null;
			}
			if (
				!this.applyBuilderRailState(
					world,
					restored,
					record.signal,
					record.subRails,
				)
			) {
				this.undoBuilderRail(
					world,
					restored.undoCore[0],
					restored.undoCore[1],
					restored.undoCore[2],
					restored.undoKey,
				);
				return null;
			}
			return { core: restored.undoCore, key: restored.undoKey };
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX splitter] source restore exception: ${error}`,
			);
			return null;
		}
	}

	static consumeLastSplitClientUpdate(): SplitClientUpdate | null {
		const result = this.lastSplitClientUpdate;
		this.lastSplitClientUpdate = null;
		return result;
	}

	static getRailMapsForTool(
		core: TileEntityLargeRailCore,
	): import("jp.ngt.rtm.rail.util").RailMap[] {
		if (core instanceof TileEntityLargeRailSwitchCore)
			return Array.prototype.slice.call(core.getAllRailMaps());
		const map = this.getLogicalRailMap(core);
		return map ? [map] : [];
	}

	static getSingleCrossoverSplitPlan(
		core: TileEntityLargeRailCore,
	): SRBXSingleCrossoverSplitPlan | null {
		if (!(core instanceof TileEntityLargeRailSwitchCore)) return null;
		const positions = this.getEditableRailPositions(core),
			maps = this.getRailMapsForTool(core);
		if (!positions || positions.length !== 4) return null;
		let count = 0;
		for (let i = 0; i < positions.length; i++)
			if (positions[i].switchType === 1) count++;

		if (count === 4 && maps.length === 4) {
			const point = (rp: RailPosition) =>
				this.splitPointFromRailPosition(
					rp,
					rp.anchorLengthHorizontal,
					rp.anchorLengthVertical,
				);
			const mains = maps
				.filter((map) => {
					const m = map as unknown as {
						startDir: unknown;
						endDir: unknown;
					};
					return String(m.startDir) !== String(m.endDir);
				})
				.map((map) => [
					point((map as RailMapBasic).getStartRP()),
					point((map as RailMapBasic).getEndRP()),
				]);
			const ordered = SRBXSingleCrossoverSplit.orderScissors(mains);
			if (!ordered) return null;
			return SRBXSingleCrossoverSplit.scissorsFromPoints(
				ordered,
				(a, b, ratio) => {
					const map = new RailMapBasic(
							this.createBuilderFreePoint(a, true),
							this.createBuilderFreePoint(b, true),
							RailMapBasic.fixRTMRailMapVersionCurrent,
						),
						p = map.getRailPos(3, Math.round(ratio * 3));
					return {
						midpoint: [
							p[1],
							map.getRailHeight(3, Math.round(ratio * 3)),
							p[0],
						] as [number, number, number],
						length: map.getLength(),
					};
				},
			);
		}
		if (count !== 2 || maps.length !== 3) return null;

		return SRBXSingleCrossoverSplit.plan(
			maps.map((map) => {
				const basic = map as RailMapBasic,
					a = basic.getStartRP(),
					b = basic.getEndRP(),
					p = map.getRailPos(2, 1);
				return {
					start: this.splitPointFromRailPosition(
						a,
						a.anchorLengthHorizontal,
						a.anchorLengthVertical,
					),
					end: this.splitPointFromRailPosition(
						b,
						b.anchorLengthHorizontal,
						b.anchorLengthVertical,
					),
					startSwitch: a.switchType === 1,
					endSwitch: b.switchType === 1,
					midpoint: [p[1], map.getRailHeight(2, 1), p[0]] as [
						number,
						number,
						number,
					],
					length: map.getLength(),
				};
			}),
		);
	}

	private static splitSingleCrossover(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		core: TileEntityLargeRailCore | null,
		expectedKey: string,
		direct?: {
			plan: SRBXSingleCrossoverSplitPlan;
			record: SplitUndoRecord;
			property: RailProperty;
			protectedKeys: string[];
			external: { core: TileEntityLargeRailCore; index: number }[];
		},
	) {
		if (core && this.getRailPositionCandidateKey(core) !== expectedKey)
			return { status: "rail_changed" };
		if (core && core.isLogicalRailOccupied())
			return { status: "rail_occupied" };
		const plan = direct
			? direct.plan
			: core
				? this.getSingleCrossoverSplitPlan(core)
				: null;
		if (!plan) return { status: "single_crossover_only" };
		const originals = direct
			? direct.record.positions
			: this.copyRailPositions(this.getEditableRailPositions(core!));
		const property = this.cloneRailProperty(
			direct ? direct.property : core!.getProperty(),
		);
		property.autoSplit = false;
		const subRails = new ArrayList<RailProperty>();
		if (!direct)
			for (let i = 0; i < core!.subRails.size(); i++)
				subRails.add(this.cloneRailProperty(core!.subRails.get(i)));
		const record: SplitUndoRecord = direct
			? direct.record
			: {
					positions: originals,
					property: this.cloneRailProperty(core!.getProperty()),
					signal: core!.getSignal(),
					subRails,
					wasSectioned: false,
					created: [],
				};
		const source = core
			? { core: this.getRailCorePos(core), key: expectedKey }
			: null;
		const sourceRefs = source ? [source] : [];
		const connected = direct
			? direct.external
			: this.findConnectedCantEndpoints(world, core!, originals);
		for (const endpoint of connected)
			if (endpoint.core.isLogicalRailOccupied())
				return { status: "rail_occupied" };
		const protectedKeys = direct
			? direct.protectedKeys
			: this.getBuilderMoveProtectedRailKeys(core!, originals);
		const switches = plan.switches.map((points) =>
			points.map((p, i) =>
				this.withSwitchType(
					this.createBuilderFreePoint(p, true),
					i === 0 ? 1 : 0,
				),
			),
		);
		const normals = plan.normals.map((points) =>
			points.map((p) => this.createBuilderFreePoint(p, true)),
		);
		const reserved: { [key: string]: boolean } = {};
		const key = (rp: RailPosition) =>
			[rp.blockX, rp.blockY, rp.blockZ].join(",");

		const roots = switches
			.map((p) => p[0])
			.concat(normals.map((p) => p[0]));
		const rootMaps: RailMapBasic[][] = [];
		for (const points of switches) {
			const shape = new RailMaker(
				world,
				this.toRailPositionArray(points),
				RailMapBasic.fixRTMRailMapVersionCurrent,
			).getSwitch();
			if (!shape) return { status: "invalid_switch_layout" };
			rootMaps.push(Array.prototype.slice.call(shape.getAllRailMap()));
		}
		for (const points of normals)
			rootMaps.push([
				new RailMapBasic(
					points[0],
					points[1],
					RailMapBasic.fixRTMRailMapVersionCurrent,
				),
			]);
		const foreignCore = (p: number[]) => {
			const tile = world.getTileEntity(p[0], p[1], p[2]);
			return (
				tile instanceof TileEntityLargeRailCore &&
				this.getRailPositionCandidateKey(tile.getRailCore()) !==
					expectedKey
			);
		};
		// Reserve the roots that can stay before assigning any displaced root. A new
		// core remains beside its outer endpoint; its physical endpoint never moves.
		const displaced: number[] = [];
		for (let i = 0; i < roots.length; i++) {
			const rp = roots[i],
				k = key(rp);
			if (reserved[k] || foreignCore([rp.blockX, rp.blockY, rp.blockZ]))
				displaced.push(i);
			else reserved[k] = true;
		}
		for (const i of displaced) {
			const rp = roots[i],
				yaw = (rp.anchorYaw * Math.PI) / 180;
			const old = key(rp);
			let best: number[] | null = null,
				score = 6.25;
			for (const map of rootMaps[i]) {
				if (
					!this.isBuilderRoadbedLoaded(
						world,
						map as unknown as RailSectionMap,
						property,
					)
				)
					return { status: "path_unloaded" };
				const blocks = this.getBuilderRoadbedBlocks(
					map as unknown as RailSectionMap,
					property,
				);
				for (const p of blocks) {
					if (
						p[1] !== rp.blockY ||
						reserved[p.join(",")] ||
						foreignCore(p)
					)
						continue;
					const dx = p[0] + 0.5 - rp.posX,
						dz = p[2] + 0.5 - rp.posZ;
					if (dx * Math.sin(yaw) + dz * Math.cos(yaw) < -0.001)
						continue;
					const d = dx * dx + dz * dz;
					if (d < score) {
						score = d;
						best = p;
					}
				}
			}
			if (!best) {
				NGTLog.debug(
					`[SuperRailBuilderX crossover] outer core owner unavailable: index=${i}, owner=${old}, position=${rp.posX},${rp.posY},${rp.posZ}`,
				);
				return { status: "core_conflict" };
			}
			const pos = [rp.posX, rp.posY, rp.posZ],
				owner = best as number[];
			rp.blockX = owner[0];
			rp.blockY = owner[1];
			rp.blockZ = owner[2];
			rp.setPosition(pos[0], pos[1], pos[2]);
			reserved[key(rp)] = true;
			NGTLog.debug(
				`[SuperRailBuilderX crossover] outer core owner relocated: index=${i}, from=${old}, to=${key(rp)}, position=${pos.join(",")}`,
			);
		}
		// All auxiliary owners are planned before removing the four-marker source.
		// Keep both normal cores at their original outer endpoints, and give the
		// two coincident diagonal endpoints separate owned base blocks.
		for (const points of switches) {
			const maker = new RailMaker(
					world,
					this.toRailPositionArray(points),
					RailMapBasic.fixRTMRailMapVersionCurrent,
				),
				shape = maker.getSwitch();
			if (!shape) return { status: "invalid_switch_layout" };
			const maps = shape.getAllRailMap();
			for (let i = 0; i < maps.length; i++)
				if (
					!this.isBuilderRoadbedLoaded(
						world,
						maps[i] as unknown as RailSectionMap,
						property,
					)
				)
					return { status: "path_unloaded" };
			for (let i = 1; i < points.length; i++) {
				const rp = points[i];
				let best: number[] | null = null,
					score = 6.25;
				const consider = (p: number[]) => {
					const k = p.join(",");
					if (reserved[k] || p[1] !== rp.blockY) return;
					const yaw = (rp.anchorYaw * Math.PI) / 180;
					if (
						(p[0] + 0.5 - rp.posX) * Math.sin(yaw) +
							(p[2] + 0.5 - rp.posZ) * Math.cos(yaw) <
						-0.001
					)
						return;
					const tile = world.getTileEntity(p[0], p[1], p[2]);
					if (tile instanceof TileEntityLargeRailCore) return;
					const d =
						Math.pow(p[0] + 0.5 - rp.posX, 2) +
						Math.pow(p[2] + 0.5 - rp.posZ, 2);
					if (d < score) {
						score = d;
						best = p;
					}
				};
				consider([rp.blockX, rp.blockY, rp.blockZ]);
				for (let j = 0; j < maps.length; j++) {
					const blocks = this.getBuilderRoadbedBlocks(
						maps[j] as unknown as RailSectionMap,
						property,
					);
					for (let k = 0; k < blocks.length; k++) consider(blocks[k]);
				}
				if (!best) return { status: "switch_owner_overlap" };
				const position: [number, number, number] = [
						rp.posX,
						rp.posY,
						rp.posZ,
					],
					owner = best as number[];
				rp.blockX = owner[0];
				rp.blockY = owner[1];
				rp.blockZ = owner[2];
				rp.setPosition(position[0], position[1], position[2]);
				reserved[owner.join(",")] = true;
			}
		}
		for (const points of normals) {
			const map = new RailMapBasic(
				points[0],
				points[1],
				RailMapBasic.fixRTMRailMapVersionCurrent,
			);
			if (map.getLength() > RTMConfig.railGeneratingDistance)
				return { status: "normal_rail_too_long" };
			if (
				!this.isBuilderRoadbedLoaded(
					world,
					map as unknown as RailSectionMap,
					property,
				)
			)
				return { status: "path_unloaded" };
		}
		const rollback = (status: string) => {
			const removed = record.created.slice();
			for (let i = record.created.length - 1; i >= 0; i--) {
				const p = record.created[i];
				const r = this.undoBuilderRail(
					world,
					p.core[0],
					p.core[1],
					p.core[2],
					p.key,
				);
				if (r !== "ok") {
					this.lastSplitClientUpdate = {
						removed: sourceRefs.concat(removed),
						refreshed: record.created.slice(0, i + 1),
					};
					return { status: "split_rollback_failed" };
				}
			}
			record.created = [];
			const restored = source
				? this.restoreSplitSource(world, player, record)
				: null;
			const restoredCants = record.cants
				? this.restoreCantRecords(world, record.cants)
				: { status: "ok", refreshed: [] as SplitCreatedRail[] };
			this.lastSplitClientUpdate = {
				removed: sourceRefs.concat(removed),
				refreshed: (restored ? [restored] : []).concat(
					restoredCants.refreshed,
				),
			};
			return {
				status:
					(!source || restored) && restoredCants.status === "ok"
						? status
						: "split_rollback_failed",
			};
		};
		if (core) this.breakOwnedRail(core);
		try {
			for (const positions of switches) {
				const created = this.createBuilderBasicSwitch(
					world,
					positions,
					property,
					protectedKeys.concat(record.created.map((p) => p.key)),
				);
				if (!created) return rollback("switch_create_failed");
				const ref = {
					core: this.getRailCorePos(created),
					key: this.getRailPositionCandidateKey(created),
				};
				record.created.push(ref);
				if (
					!this.applyBuilderRailState(
						world,
						{ undoCore: ref.core },
						record.signal,
						record.subRails,
					)
				)
					return rollback("rail_state_failed");
			}
			for (let i = 0; i < normals.length; i++) {
				const points = normals[i];
				const result = this.createBuilderRail(
					world,
					player,
					this.splitPointFromRailPosition(
						points[0],
						points[0].anchorLengthHorizontal,
						points[0].anchorLengthVertical,
					),
					this.splitPointFromRailPosition(
						points[1],
						points[1].anchorLengthHorizontal,
						points[1].anchorLengthVertical,
					),
					protectedKeys.concat(record.created.map((p) => p.key)),
					undefined,
					property,
					true,
					true,
					false,
					undefined,
					undefined,
					true,
				);
				if (
					result.status !== "ok" ||
					!result.undoCore ||
					!result.undoKey
				)
					return rollback(result.status);
				record.created.push({
					core: result.undoCore,
					key: result.undoKey,
				});
				if (result.undoCore.join(",") !== key(points[0])) {
					NGTLog.debug(
						`[SuperRailBuilderX splitter] normal core mismatch: index=${i}, expected=${key(points[0])}, actual=${result.undoCore.join(",")}, startY=${points[0].posY}, endY=${points[1].posY}`,
					);
					return rollback("normal_core_changed");
				}
				if (
					!this.applyBuilderRailState(
						world,
						result,
						record.signal,
						record.subRails,
					)
				)
					return rollback("rail_state_failed");
			}
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX splitter] crossover split exception: ${error}`,
			);
			return rollback("split_create_failed");
		}
		const externalRefresh: SplitCreatedRail[] = [];
		if (direct) {
			try {
				const cants = record.cants || (record.cants = []);
				for (const e of direct.external) {
					const changed = this.zeroRailCants(
						world,
						e.core,
						[e.index],
						cants,
					);
					for (const pos of changed)
						externalRefresh.push({
							core: pos,
							key: this.getRailPositionCandidateKey(e.core),
						});
				}
			} catch (error) {
				return rollback("cant_update_failed");
			}
		}
		const token = java.util.UUID.randomUUID().toString();
		if (!direct) this.splitUndoRecords[token] = record;
		this.lastSplitClientUpdate = {
			removed: sourceRefs,
			refreshed: record.created.slice().concat(externalRefresh),
		};
		NGTLog.debug(
			`[SuperRailBuilderX splitter] single crossover split: original=${expectedKey}, switches=${switches.length}, normals=${normals.length}, normalCores=${record.created
				.slice(switches.length)
				.map((p) => p.core.join(","))
				.join(";")}, token=${token}`,
		);
		return direct ? { status: "ok" } : { status: "ok", undoToken: token };
	}

	static splitBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		corePosition: [number, number, number],
		expectedKey: string,
		ratio: number,
	) {
		this.lastSplitClientUpdate = null;
		if (!isFinite(ratio) || ratio <= 0 || ratio >= 1)
			return { status: "invalid_split_position" };
		const tile = world.getTileEntity(
			corePosition[0],
			corePosition[1],
			corePosition[2],
		);
		if (!(tile instanceof TileEntityLargeRailBase))
			return { status: "rail_not_found" };
		const core = tile.getRailCore();
		if (!core) return { status: "rail_not_found" };
		if (core instanceof TileEntityLargeRailSwitchCore)
			return this.splitSingleCrossover(world, player, core, expectedKey);
		if (this.getRailPositionCandidateKey(core) !== expectedKey)
			return { status: "rail_changed" };
		if (core.isLogicalRailOccupied()) return { status: "rail_occupied" };
		const railMap = this.getLogicalRailMap(core);
		if (!railMap) return { status: "invalid_rail" };
		const length = railMap.getLength();
		if (length <= 6) return { status: "rail_too_short" };
		const boundary = SRBXRailBoundary.findMapBoundary(
			railMap,
			ratio,
			3 / length + 0.000001,
			1 - 3 / length - 0.000001,
		);
		if (!boundary) return { status: "no_block_boundary" };
		ratio = boundary.ratio;
		const positions = this.isSectionCore(core)
			? core.getLogicalRailPositions()
			: core.getRailPositions();
		if (!positions || positions.length !== 2)
			return { status: "invalid_rail" };
		if (!this.areBoundaryPositions(positions))
			return { status: "endpoint_not_on_block_boundary" };
		const original = this.copyRailPositions(positions);
		const property = this.cloneRailProperty(core.getProperty());
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(core.subRails.get(i)));
		const record: SplitUndoRecord = {
			positions: original,
			property,
			signal: core.getSignal(),
			subRails,
			created: [],
			wasSectioned: this.isSectionCore(core),
		};
		const leftLength = length * ratio;
		const rightLength = length - leftLength;
		if (leftLength <= 3 || rightLength <= 3)
			return { status: "rail_too_short" };
		const x = boundary.position[0];
		const sampleIndex = Math.round(ratio * 1000000);
		const cant = railMap.getCant(1000000, sampleIndex);
		const cantLift = Math.abs(Math.sin((cant * Math.PI) / 180) * 1.5);
		const y = boundary.position[1] - cantLift;
		const z = boundary.position[2];
		const sampledYaw = railMap.getRailYaw(1000000, sampleIndex);
		const pitch = railMap.getRailPitch(
			1000000,
			Math.round(ratio * 1000000),
		);
		const horizontal = this.splitHorizontalBezier(
			original[0],
			original[1],
			x,
			z,
		);
		const direction = SRBXRailBoundary.direction(
			[x, y, z],
			horizontal.secondStartYaw,
		);
		const splitOwner = SRBXRailBoundary.owner(
			[x, y, z],
			horizontal.secondStartYaw,
		);
		const splitStart = new RailPosition(
			splitOwner[0],
			splitOwner[1],
			splitOwner[2],
			direction,
		);
		splitStart.anchorYaw = horizontal.secondStartYaw;
		splitStart.anchorPitch = pitch;
		splitStart.anchorLengthHorizontal = Math.max(
			0.01,
			horizontal.secondStartLength,
		);
		splitStart.anchorLengthVertical = this.verticalLengthForPitch(
			splitStart.anchorLengthHorizontal,
			pitch,
		);
		splitStart.cantEdge = cant;
		splitStart.cantCenter = railMap.getCant(
			1000000,
			Math.round(((ratio + 1) / 2) * 1000000),
		);
		splitStart.setPosition(x, y, z);
		const splitEnd = RailPosition.readFromNBT(splitStart.writeToNBT());
		const splitEndBlock = this.getBuilderConnectionBlock(splitStart);
		splitEnd.blockX = splitEndBlock[0];
		splitEnd.blockY = splitEndBlock[1];
		splitEnd.blockZ = splitEndBlock[2];
		splitEnd.direction = (splitStart.direction + 4) & 7;
		splitEnd.anchorYaw = horizontal.firstEndYaw;
		splitEnd.direction = SRBXRailBoundary.direction(
			[x, y, z],
			splitEnd.anchorYaw,
		);
		splitEnd.anchorPitch = -splitStart.anchorPitch;
		splitEnd.anchorLengthHorizontal = Math.max(
			0.01,
			horizontal.firstEndLength,
		);
		splitEnd.anchorLengthVertical = this.verticalLengthForPitch(
			splitEnd.anchorLengthHorizontal,
			splitEnd.anchorPitch,
		);
		splitEnd.cantEdge = -splitStart.cantEdge;
		splitEnd.cantCenter = railMap.getCant(
			1000000,
			Math.round((ratio / 2) * 1000000),
		);
		splitEnd.setPosition(x, y, z);
		const firstStart = this.splitPointFromRailPosition(
			original[0],
			Math.max(0.01, horizontal.firstStartLength),
			this.verticalLengthForPitch(
				horizontal.firstStartLength,
				original[0].anchorPitch,
			),
		);
		const firstEnd = this.splitPointFromRailPosition(
			splitEnd,
			splitEnd.anchorLengthHorizontal,
			splitEnd.anchorLengthVertical,
		);
		const secondStart = this.splitPointFromRailPosition(
			splitStart,
			splitStart.anchorLengthHorizontal,
			splitStart.anchorLengthVertical,
		);
		const secondEnd = this.splitPointFromRailPosition(
			original[1],
			Math.max(0.01, horizontal.secondEndLength),
			this.verticalLengthForPitch(
				horizontal.secondEndLength,
				original[1].anchorPitch,
			),
		);
		const connectedRailKeys = this.getBuilderMoveProtectedRailKeys(
			core,
			original,
		);
		this.breakOwnedRail(core);
		const first = this.createBuilderRail(
			world,
			player,
			firstStart,
			firstEnd,
			connectedRailKeys,
			undefined,
			property,
			leftLength <= 64 && rightLength <= 64,
			false,
			false,
			undefined,
			firstEnd.ownerBlock,
		);
		if (first.status !== "ok" || !first.undoCore || !first.undoKey) {
			const restored = this.restoreSplitSource(world, player, record);
			if (restored)
				this.lastSplitClientUpdate = {
					removed: [{ core: corePosition, key: expectedKey }],
					refreshed: [restored],
				};
			return {
				status: restored ? first.status : "split_rollback_failed",
			};
		}
		record.created.push({ core: first.undoCore, key: first.undoKey });
		const second = this.createBuilderRail(
			world,
			player,
			secondStart,
			secondEnd,
			connectedRailKeys.concat([first.undoKey]),
			undefined,
			property,
			leftLength <= 64 && rightLength <= 64,
			false,
			false,
			undefined,
			secondStart.ownerBlock,
		);
		if (second.status !== "ok" || !second.undoCore || !second.undoKey) {
			this.undoBuilderRail(
				world,
				first.undoCore[0],
				first.undoCore[1],
				first.undoCore[2],
				first.undoKey,
			);
			const restored = this.restoreSplitSource(world, player, record);
			if (restored)
				this.lastSplitClientUpdate = {
					removed: [
						{ core: corePosition, key: expectedKey },
						{ core: first.undoCore, key: first.undoKey },
					],
					refreshed: [restored],
				};
			return {
				status: restored ? second.status : "split_rollback_failed",
			};
		}
		record.created.push({ core: second.undoCore, key: second.undoKey });
		const token = java.util.UUID.randomUUID().toString();
		this.splitUndoRecords[token] = record;
		this.lastSplitClientUpdate = {
			removed: [{ core: corePosition, key: expectedKey }],
			refreshed: record.created.slice(),
		};
		NGTLog.debug(
			`[SuperRailBuilderX splitter] split succeeded: ratio=${ratio}, bezierT=${horizontal.t}, sampledYaw=${sampledYaw}, lengths=${leftLength}/${rightLength}, token=${token}`,
		);
		return { status: "ok", undoToken: token };
	}

	static undoSplitBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		undoToken: string,
	): string {
		this.lastSplitClientUpdate = null;
		const record = this.splitUndoRecords[undoToken];
		if (!record) return "nothing_to_undo";
		// Preflight all dependencies before deleting a generated rail. Otherwise
		// a later failure can leave only part of the Undo applied.
		for (let i = 0; i < record.created.length; i++) {
			const rail = record.created[i],
				tile = world.getTileEntity(
					rail.core[0],
					rail.core[1],
					rail.core[2],
				);
			if (!(tile instanceof TileEntityLargeRailBase))
				return "undo_rail_not_found";
			const core = tile.getRailCore();
			if (!core || this.getRailPositionCandidateKey(core) !== rail.key)
				return "undo_rail_changed";
			if (core.isLogicalRailOccupied()) return "rail_occupied";
		}
		if (record.cants)
			for (let i = 0; i < record.cants.length; i++) {
				const core = this.resolveCantRecordCore(world, record.cants[i]);
				if (!core) return "undo_rail_not_found";
				if (core.isLogicalRailOccupied()) return "rail_occupied";
			}
		const removed: SplitCreatedRail[] = [];
		for (let i = record.created.length - 1; i >= 0; i--) {
			const rail = record.created[i];
			const result = this.undoBuilderRail(
				world,
				rail.core[0],
				rail.core[1],
				rail.core[2],
				rail.key,
			);
			if (result !== "ok") {
				if (removed.length > 0)
					this.lastSplitClientUpdate = {
						removed,
						refreshed: [],
					};
				return result;
			}
			removed.push(rail);
		}
		const restored =
			record.positions.length > 0
				? this.restoreSplitSource(world, player, record)
				: null;
		if (record.positions.length > 0 && !restored)
			return "undo_restore_failed";
		const cantRestore = record.cants
			? this.restoreCantRecords(world, record.cants)
			: { status: "ok", refreshed: [] as SplitCreatedRail[] };
		if (cantRestore.status !== "ok") return cantRestore.status;
		this.lastSplitClientUpdate = {
			removed,
			refreshed: (restored ? [restored] : []).concat(
				cantRestore.refreshed,
			),
		};
		delete this.splitUndoRecords[undoToken];
		return "undo_ok";
	}

	private static updateCantRail(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
		positions: RailPosition[],
	): Array<[number, number, number]> {
		const refreshed: Array<[number, number, number]> = [];
		const apply = (target: TileEntityLargeRailCore) => {
			if (this.isSectionCore(target)) {
				const nbt = new NBTTagCompound();
				target.writeSectionData(nbt);
				const section = nbt.getCompoundTag("RailSection");
				if (!section || !section.hasKey("LogicalStartRP")) return;
				const setTag = (
					compound: NBTTagCompound,
					key: string,
					value: NBTTagCompound,
				) =>
					(
						compound as unknown as {
							func_74782_a(name: string, tag: unknown): void;
						}
					).func_74782_a(key, value);
				setTag(section, "LogicalStartRP", positions[0].writeToNBT());
				setTag(section, "LogicalEndRP", positions[1].writeToNBT());
				setTag(nbt, "RailSection", section);
				target.readSectionData(nbt);
			} else {
				const targetPositions = this.getEditableRailPositions(target);
				if (
					!targetPositions ||
					targetPositions.length !== positions.length
				)
					return;
				for (let i = 0; i < positions.length; i++) {
					targetPositions[i].cantEdge = positions[i].cantEdge;
					targetPositions[i].cantCenter = positions[i].cantCenter;
					targetPositions[i].cantRandom = positions[i].cantRandom;
				}
				target.setRailPositions(targetPositions);
			}
			target.createRailMap();
			// Kaiz strips this client-only field on dedicated servers.
			if (world.isRemote) target.shouldRerenderRail = true;
			this.markCoreDirty(target);
			this.sendRailCorePacket(target);
			world.markBlockForUpdate(
				target.xCoord,
				target.yCoord,
				target.zCoord,
			);
			refreshed.push([target.xCoord, target.yCoord, target.zCoord]);
		};
		if (this.isSectionCore(core)) {
			const group = core.getRailGroupCorePositions();
			if (group)
				for (let i = 0; i < group.size(); i++) {
					const pos = group.get(i);
					const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
					if (tile instanceof TileEntityLargeRailCore) apply(tile);
				}
		} else apply(core);
		this.refreshRoadbedCache(world, core);
		this.logCantDiagnostics(world, core, "cant-update");
		return refreshed;
	}

	private static zeroRailCants(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
		indices: number[] | null,
		records?: CantUndoRecord,
	): Array<[number, number, number]> {
		const positions = this.copyRailPositions(
			this.getEditableRailPositions(core),
		);
		if (!positions || positions.length < 2) return [];
		const key = this.getRailPositionCandidateKey(core);
		if (records) {
			let recorded = false;
			for (let i = 0; i < records.length; i++)
				if (records[i].railKey === key) recorded = true;
			if (!recorded)
				records.push({
					core: this.getRailCorePos(core),
					railKey: key,
					positions: this.copyRailPositions(positions),
				});
		}
		const targets = indices || positions.map((_position, index) => index);
		for (let i = 0; i < targets.length; i++) {
			const index = targets[i];
			if (index < 0 || index >= positions.length) continue;
			positions[index].cantEdge = 0;
			positions[index].cantRandom = 0;
		}
		if (positions.length === 2) {
			const center = (positions[0].cantEdge - positions[1].cantEdge) / 2;
			positions[0].cantCenter = center;
			positions[1].cantCenter = center;
		} else
			for (let i = 0; i < positions.length; i++)
				positions[i].cantCenter = 0;
		return this.updateCantRail(world, core, positions);
	}

	private static findConnectedCantEndpoints(
		world: net.minecraft.world.World,
		sourceCore: TileEntityLargeRailCore,
		positions: { length: number; [index: number]: RailPosition },
	): Array<{ core: TileEntityLargeRailCore; index: number }> {
		const result: Array<{ core: TileEntityLargeRailCore; index: number }> =
			[];
		const seen: { [key: string]: boolean } = {};
		for (let i = 0; i < positions.length; i++) {
			const source = positions[i];
			const block = this.getBuilderConnectionBlock(source);
			const tile = world.getTileEntity(block[0], block[1], block[2]);
			// A free endpoint/borrowed roadbed can resolve to this rail (or no
			// rail), even though another logical rail shares its precise endpoint.
			// Use the same loaded-core search as the client's affected highlight.
			const candidates = this.getLoadedRailCores(
				world,
				source.posX,
				source.posZ,
				48,
			);
			if (tile instanceof TileEntityLargeRailBase) {
				const neighbor = tile.getRailCore();
				if (neighbor) candidates.push(neighbor);
			}
			for (let c = 0; c < candidates.length; c++) {
				const core = candidates[c];
				if (
					!core ||
					core === sourceCore ||
					sourceCore.isSameLogicalRail(core)
				)
					continue;
				const connected = this.getEditableRailPositions(core);
				for (let index = 0; index < connected.length; index++) {
					const rp = connected[index];
					if (
						Math.abs(rp.posX - source.posX) > 0.001 ||
						Math.abs(rp.posY - source.posY) > 0.001 ||
						Math.abs(rp.posZ - source.posZ) > 0.001
					)
						continue;
					const id = `${this.getRailPositionCandidateKey(core)}:${index}`;
					if (!seen[id]) {
						seen[id] = true;
						result.push({ core, index });
					}
				}
			}
		}
		return result;
	}

	private static restoreCantRecords(
		world: net.minecraft.world.World,
		records: CantUndoRecord,
	): { status: string; refreshed: SplitCreatedRail[] } {
		const refreshed: SplitCreatedRail[] = [];
		for (let i = 0; i < records.length; i++) {
			const record = records[i];
			const core = this.resolveCantRecordCore(world, record);
			if (!core) return { status: "undo_rail_not_found", refreshed };
			if (core.isLogicalRailOccupied())
				return { status: "rail_occupied", refreshed };
			const cores = this.updateCantRail(world, core, record.positions);
			for (let j = 0; j < cores.length; j++)
				refreshed.push({ core: cores[j], key: record.railKey });
		}
		return { status: "ok", refreshed };
	}

	private static resolveCantRecordCore(
		world: net.minecraft.world.World,
		record: { core: [number, number, number]; railKey: string },
	): TileEntityLargeRailCore | null {
		const tile = world.getTileEntity(
			record.core[0],
			record.core[1],
			record.core[2],
		);
		let core =
			tile instanceof TileEntityLargeRailBase ? tile.getRailCore() : null;
		if (
			!core ||
			this.getRailPositionCandidateKey(core) !== record.railKey
		) {
			core = null;
			const loaded = this.getLoadedRailCores(
				world,
				record.core[0],
				record.core[2],
				192,
			);
			for (let j = 0; j < loaded.length; j++)
				if (
					this.getRailPositionCandidateKey(loaded[j]) ===
					record.railKey
				) {
					core = loaded[j];
					break;
				}
		}
		return core;
	}

	static applyRailCants(
		world: net.minecraft.world.World,
		targets: CantTarget[],
	) {
		this.lastCantClientUpdate = [];
		if (!targets || targets.length === 0) return { status: "no_selection" };
		const records: CantUndoRecord = [];
		const pending: {
			[key: string]: {
				core: TileEntityLargeRailCore;
				positions: RailPosition[];
			};
		} = {};
		const getPending = (core: TileEntityLargeRailCore) => {
			const railKey = this.getRailPositionCandidateKey(core);
			let entry = pending[railKey];
			if (!entry) {
				const positions = this.copyRailPositions(
					this.getEditableRailPositions(core),
				);
				if (!positions || positions.length !== 2) return null;
				records.push({
					core: this.getRailCorePos(core),
					railKey,
					positions: this.copyRailPositions(positions),
				});
				entry = { core, positions };
				pending[railKey] = entry;
			}
			return entry;
		};
		for (let i = 0; i < targets.length; i++) {
			const target = targets[i];
			if (
				!target ||
				!isFinite(target.angle) ||
				Math.abs(target.angle) > 9
			)
				return { status: "invalid_cant" };
			const tile = world.getTileEntity(
				target.core[0],
				target.core[1],
				target.core[2],
			);
			if (!(tile instanceof TileEntityLargeRailBase))
				return { status: "rail_not_found" };
			const core = tile.getRailCore();
			if (!core || this.getRailPositionUnsupportedReason(core) !== "")
				return { status: "unsupported_rail" };
			if (this.getRailPositionCandidateKey(core) !== target.railKey)
				return { status: "rail_changed" };
			if (core.isLogicalRailOccupied())
				return { status: "rail_occupied" };
			const entry = getPending(core);
			if (!entry) return { status: "invalid_rail" };
			if (!this.areBoundaryPositions(entry.positions))
				return { status: "endpoint_not_on_block_boundary" };
			const isCenter = target.mode === "center";
			if (
				!isCenter &&
				(target.index < 0 || target.index >= entry.positions.length)
			)
				return { status: "invalid_endpoint" };
			const rp = isCenter ? null : entry.positions[target.index];
			if (
				!isCenter &&
				(!rp ||
					Math.abs(rp.posX - target.position[0]) > 0.001 ||
					Math.abs(rp.posY - target.position[1]) > 0.001 ||
					Math.abs(rp.posZ - target.position[2]) > 0.001)
			)
				return { status: "rail_changed" };
			if (isCenter) {
				entry.positions[0].cantCenter = target.angle;
				entry.positions[1].cantCenter = target.angle;
				continue;
			}
			const referenceYaw = isFinite(target.yaw as number)
				? (target.yaw as number)
				: this.getHorizontalAnchorYaw(rp!);
			rp!.cantEdge = target.angle;
			const connected = this.findConnectedCantEndpoints(world, core, [
				rp!,
			]);
			for (let j = 0; j < connected.length; j++) {
				const neighbor = connected[j];
				if (this.getRailPositionUnsupportedReason(neighbor.core) !== "")
					return { status: "unsupported_rail" };
				if (neighbor.core.isLogicalRailOccupied())
					return { status: "rail_occupied" };
				const neighborEntry = getPending(neighbor.core);
				if (!neighborEntry) return { status: "invalid_rail" };
				const neighborYaw = this.getHorizontalAnchorYaw(
						neighborEntry.positions[neighbor.index],
					),
					difference = Math.abs(
						((((neighborYaw - referenceYaw) % 360) + 540) % 360) -
							180,
					);
				neighborEntry.positions[neighbor.index].cantEdge =
					difference > 90 ? -target.angle : target.angle;
			}
		}
		const keys = Object.keys(pending);
		for (let i = 0; i < keys.length; i++)
			if (!this.areBoundaryPositions(pending[keys[i]].positions))
				return { status: "endpoint_not_on_block_boundary" };
		for (let i = 0; i < keys.length; i++) {
			const entry = pending[keys[i]];
			let hasCenterTarget = false;
			for (let j = 0; j < targets.length; j++)
				if (
					targets[j].railKey === keys[i] &&
					targets[j].mode === "center"
				)
					hasCenterTarget = true;
			if (!hasCenterTarget) {
				const center =
					(entry.positions[0].cantEdge -
						entry.positions[1].cantEdge) /
					2;
				entry.positions[0].cantCenter = center;
				entry.positions[1].cantCenter = center;
			}
			this.lastCantClientUpdate = this.lastCantClientUpdate.concat(
				this.updateCantRail(world, entry.core, entry.positions),
			);
		}
		NGTLog.debug(
			`[SuperRailBuilderX cant] affected rails: count=${keys.length}, keys=${keys.slice(0, 32).join(";")}`,
		);
		const token = java.util.UUID.randomUUID().toString();
		this.cantUndoRecords[token] = records;
		return { status: "ok", undoToken: token };
	}

	static undoRailCants(
		world: net.minecraft.world.World,
		undoToken: string,
	): string {
		this.lastCantClientUpdate = [];
		const records = this.cantUndoRecords[undoToken];
		if (!records) return "nothing_to_undo";
		const cores: TileEntityLargeRailCore[] = [];
		for (let i = 0; i < records.length; i++) {
			const record = records[i];
			const tile = world.getTileEntity(
				record.core[0],
				record.core[1],
				record.core[2],
			);
			if (!(tile instanceof TileEntityLargeRailBase))
				return "undo_rail_not_found";
			const core = tile.getRailCore();
			if (
				!core ||
				this.getRailPositionCandidateKey(core) !== record.railKey
			)
				return "undo_rail_changed";
			if (core.isLogicalRailOccupied()) return "rail_occupied";
			cores.push(core);
		}
		// Validate every connected rail before restoring any of them.
		for (let i = 0; i < records.length; i++) {
			this.lastCantClientUpdate = this.lastCantClientUpdate.concat(
				this.updateCantRail(world, cores[i], records[i].positions),
			);
		}
		delete this.cantUndoRecords[undoToken];
		return "undo_ok";
	}

	static consumeLastCantClientUpdate(): Array<[number, number, number]> {
		const result = this.lastCantClientUpdate;
		this.lastCantClientUpdate = [];
		return result;
	}

	private static withSwitchType(
		source: RailPosition,
		switchType: number,
	): RailPosition {
		const nbt = source.writeToNBT();
		nbt.setByte("SwitchType", switchType);
		return RailPosition.readFromNBT(nbt);
	}

	private static createBuilderBasicSwitch(
		world: net.minecraft.world.World,
		positions: RailPosition[],
		property: RailProperty,
		protectedKeys: string[],
		mapVersion = RailMapBasic.fixRTMRailMapVersionCurrent,
	): TileEntityLargeRailSwitchCore | null {
		const root = positions[0];
		for (let i = 0; i < positions.length; i++) {
			const rp = positions[i];
			if (
				world.getTileEntity(rp.blockX, rp.blockY, rp.blockZ) instanceof
				TileEntityLargeRailCore
			)
				return null;
		}
		const maker = new RailMaker(
			world,
			this.toRailPositionArray(positions),
			mapVersion,
		);
		const railSwitch = maker.getSwitch();
		if (!railSwitch) return null;
		const maps = railSwitch.getAllRailMap();
		const protectedMap: { [key: string]: boolean } = {};
		for (let i = 0; i < protectedKeys.length; i++)
			protectedMap[protectedKeys[i]] = true;
		// Snapshot non-rail blocks before any placement. Existing rail ownership
		// is restored separately through promotion records.
		const snapshots: {
			[key: string]: {
				pos: number[];
				block: net.minecraft.block.Block;
				metadata: number;
				nbt?: NBTTagCompound;
				touched: boolean;
				placed?: unknown;
			};
		} = {};
		const snapshot = (pos: number[]) => {
			const key = pos.join(",");
			if (snapshots[key]) return;
			const tile = world.getTileEntity(pos[0], pos[1], pos[2]);
			const block = world.getBlock(pos[0], pos[1], pos[2]);
			if (
				tile instanceof TileEntityLargeRailBase ||
				block instanceof BlockLargeRailBase
			)
				return;
			let nbt: NBTTagCompound | undefined;
			if (tile) {
				nbt = new NBTTagCompound();
				tile.writeToNBT(nbt);
			}
			snapshots[key] = {
				pos: pos.slice(),
				block,
				metadata: world.getBlockMetadata(pos[0], pos[1], pos[2]),
				nbt,
				touched: false,
			};
		};
		for (let i = 0; i < maps.length; i++) {
			const blocks = this.getBuilderRoadbedBlocks(
				maps[i] as unknown as RailSectionMap,
				property,
			);
			for (let j = 0; j < blocks.length; j++) snapshot(blocks[j]);
		}
		for (let i = 0; i < positions.length; i++)
			snapshot([
				positions[i].blockX,
				positions[i].blockY,
				positions[i].blockZ,
			]);
		const promotions: NBTTagCompound[] = [];
		const installed: RailPosition[] = [];
		let success = false;
		try {
			for (let i = 0; i < maps.length; i++)
				this.placeBuilderRoadbed(
					world,
					maps[i] as unknown as RailSectionMap,
					root.blockX,
					root.blockY,
					root.blockZ,
					property,
					protectedMap,
					false,
					undefined,
					true,
					(pos, tile) => {
						const saved = snapshots[pos.join(",")];
						if (saved) {
							saved.touched = true;
							saved.placed = tile;
						}
					},
				);

			for (let i = 0; i < positions.length; i++) {
				const rp = positions[i];
				const prior = world.getTileEntity(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
				);
				if (prior instanceof TileEntityLargeRailBase) {
					const record = SRBXRoadbedOwnership.capturePromotion(
						prior,
						Block.getIdFromBlock(
							world.getBlock(rp.blockX, rp.blockY, rp.blockZ),
						),
						world.getBlockMetadata(rp.blockX, rp.blockY, rp.blockZ),
						(c) => this.getRailPositionCandidateKey(c),
						(base, nbt) => {
							this.writeRoadbedSnapshot(base, nbt);
						},
					);
					if (record) promotions.push(record);
					prior.setStartPoint(rp.blockX, rp.blockY, rp.blockZ);
					prior.markDirty();
				}
				const saved =
					snapshots[[rp.blockX, rp.blockY, rp.blockZ].join(",")];
				if (saved) saved.touched = true;
				installed.push(rp);
				world.setBlock(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
					RTMRail.largeRailSwitchBase0,
					0,
					2,
				);
				const base = world.getTileEntity(
					rp.blockX,
					rp.blockY,
					rp.blockZ,
				);
				if (base instanceof TileEntityLargeRailBase)
					base.setStartPoint(root.blockX, root.blockY, root.blockZ);
			}
			world.setBlock(
				root.blockX,
				root.blockY,
				root.blockZ,
				RTMRail.largeRailSwitchCore0,
				0,
				0,
			);
			const tile = world.getTileEntity(
				root.blockX,
				root.blockY,
				root.blockZ,
			);
			if (!(tile instanceof TileEntityLargeRailSwitchCore)) return null;
			tile.setProperty(property);
			tile.setStartPoint(root.blockX, root.blockY, root.blockZ);
			(tile as unknown as NormalRailCore).fixRTMRailMapVersion =
				mapVersion;
			// setRailPositions invokes onBlockChanged and constructs the map.
			// Its version must match the one used for roadbed placement above.
			this.invalidateSwitchRailMap(tile);
			tile.setRailPositions(this.toRailPositionArray(positions));
			tile.createRailMap();
			const promotionData = new NBTTagCompound();
			for (let i = 0; i < promotions.length; i++)
				SRBXRoadbedOwnership.attachPromotion(
					promotionData,
					promotions[i],
				);
			SRBXKaizRoadbedData.set(tile, promotionData);
			this.markCoreDirty(tile);
			this.sendRailCorePacket(tile);
			world.markBlockForUpdate(root.blockX, root.blockY, root.blockZ);
			for (let i = 0; i < maps.length; i++)
				this.assignEndpointRoadbeds(
					world,
					maps[i] as unknown as RailSectionMap,
					[root, root],
					property,
				);
			success = true;
			return tile;
		} finally {
			if (!success) {
				for (let i = 0; i < installed.length; i++) {
					const rp = installed[i],
						tile = world.getTileEntity(
							rp.blockX,
							rp.blockY,
							rp.blockZ,
						);
					if (tile instanceof TileEntityLargeRailCore)
						tile.breaking = true;
					else if (tile instanceof TileEntityLargeRailBase)
						tile.setStartPoint(rp.blockX, rp.blockY, rp.blockZ);
					world.setBlockToAir(rp.blockX, rp.blockY, rp.blockZ);
				}
				for (let i = 0; i < promotions.length; i++)
					this.restorePromotedRoadbed(world, promotions[i]);
				for (const key in snapshots) {
					const saved = snapshots[key],
						p = saved.pos;
					if (!saved.touched) continue;
					const tile = world.getTileEntity(p[0], p[1], p[2]);
					if (
						!world.isAirBlock(p[0], p[1], p[2]) &&
						tile !== saved.placed
					)
						continue;
					if (tile instanceof TileEntityLargeRailCore) continue;
					if (tile instanceof TileEntityLargeRailBase) {
						const owner = tile.getStartPoint();
						if (
							!owner ||
							owner[0] !== root.blockX ||
							owner[1] !== root.blockY ||
							owner[2] !== root.blockZ
						)
							continue;
					}
					world.setBlock(
						p[0],
						p[1],
						p[2],
						saved.block,
						saved.metadata,
						2,
					);
					const restored = world.getTileEntity(p[0], p[1], p[2]);
					if (restored && saved.nbt) {
						restored.readFromNBT(saved.nbt);
						if (restored instanceof TileEntityLargeRailCore)
							SRBXRailChanges.touch(restored);
						restored.markDirty();
					}
					world.markBlockForUpdate(p[0], p[1], p[2]);
				}
			}
		}
	}

	static isHorizontalBuilderRail(core: TileEntityLargeRailCore): boolean {
		return this.isFlatBuilderRail(core);
	}

	private static isFlatBuilderRail(core: TileEntityLargeRailCore): boolean {
		const map = this.getLogicalRailMap(core);
		return (
			!!map &&
			Math.abs(map.getRailPitch(1000, 0)) <= 0.001 &&
			Math.abs(map.getRailPitch(1000, 500)) <= 0.001 &&
			Math.abs(map.getRailPitch(1000, 1000)) <= 0.001
		);
	}

	private static createEndpointBranchBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		sourceCore: TileEntityLargeRailCore,
		resolvedEnd: RailPosition,
		resolvedEndCore: TileEntityLargeRailCore | null,
		request: {
			core: [number, number, number];
			railKey: string;
			ratio: number;
			branchStart: BuilderPoint;
			branchEnd: BuilderPoint;
		},
	) {
		const sourcePositions = this.copyRailPositions(
			this.getEditableRailPositions(sourceCore),
		);
		if (!sourcePositions || sourcePositions.length !== 2)
			return { status: "invalid_source_rail" };
		if (!this.areBoundaryPositions(sourcePositions))
			return { status: "endpoint_not_on_block_boundary" };
		const rootIndex = request.ratio === 0 ? 0 : 1;
		const sourceRoot = sourcePositions[rootIndex];
		if (
			Math.abs(
				this.builderAngleDifference(
					sourceRoot.anchorYaw,
					request.branchStart.anchorYaw,
				),
			) > 0.001 ||
			Math.abs(sourceRoot.anchorPitch - request.branchStart.anchorPitch) >
				0.001
		)
			return { status: "rail_changed" };
		const connectedEndpoints = this.findConnectedCantEndpoints(
			world,
			sourceCore,
			sourcePositions,
		);
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < sourceCore.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(sourceCore.subRails.get(i)));
		const record: SplitUndoRecord = {
			positions: this.copyRailPositions(sourcePositions),
			property: this.cloneRailProperty(sourceCore.getProperty()),
			signal: sourceCore.getSignal(),
			subRails,
			created: [],
			wasSectioned: this.isSectionCore(sourceCore),
		};
		const root = this.withSwitchType(sourcePositions[rootIndex], 1);
		const trunk = this.withSwitchType(sourcePositions[1 - rootIndex], 0);
		const branch = this.withSwitchType(resolvedEnd, 0);
		branch.anchorLengthHorizontal = request.branchEnd.anchorLength;
		branch.anchorLengthVertical =
			request.branchEnd.anchorLengthVertical === undefined
				? request.branchEnd.anchorLength
				: request.branchEnd.anchorLengthVertical;
		const switchPositions = [root, trunk, branch];
		for (let i = 0; i < switchPositions.length; i++) {
			switchPositions[i].cantEdge = 0;
			switchPositions[i].cantCenter = 0;
			switchPositions[i].cantRandom = 0;
		}
		const protectedKeys = this.getBuilderMoveProtectedRailKeys(
			sourceCore,
			sourcePositions,
		);
		if (resolvedEndCore)
			protectedKeys.push(
				this.getRailPositionCandidateKey(resolvedEndCore),
			);
		const held = this.createBuilderProperty(player);
		const property = held || this.cloneRailProperty(record.property);
		property.autoSplit = false;
		NGTLog.debug(
			`[SuperRailBuilderX branch] endpoint switch plan: rootIndex=${rootIndex}, rootPos=${root.posX},${root.posY},${root.posZ}, rootYaw=${root.anchorYaw}, rootLength=${root.anchorLengthHorizontal}, trunkPos=${trunk.posX},${trunk.posY},${trunk.posZ}, branchPos=${branch.posX},${branch.posY},${branch.posZ}, branchYaw=${branch.anchorYaw}, branchLength=${branch.anchorLengthHorizontal}`,
		);
		this.breakOwnedRail(sourceCore);
		let switchCore: TileEntityLargeRailSwitchCore | null = null;
		try {
			switchCore = this.createBuilderBasicSwitch(
				world,
				switchPositions,
				property,
				protectedKeys,
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX branch] endpoint switch creation exception: ${error}`,
			);
		}
		if (!switchCore) {
			const restored = this.restoreSplitSource(world, player, record);
			if (restored)
				this.lastSplitClientUpdate = {
					removed: [{ core: request.core, key: request.railKey }],
					refreshed: [restored],
				};
			return {
				status: restored
					? "switch_create_failed"
					: "split_rollback_failed",
			};
		}
		switchCore.setSignal(record.signal);
		for (let i = 0; i < record.subRails.size(); i++)
			switchCore.addSubRail(
				this.cloneRailProperty(record.subRails.get(i)),
			);
		this.markCoreDirty(switchCore);
		this.sendRailCorePacket(switchCore);
		const created = {
			core: this.getRailCorePos(switchCore),
			key: this.getRailPositionCandidateKey(switchCore),
		};
		record.created.push(created);
		const postConnected = this.findConnectedCantEndpoints(
			world,
			switchCore,
			switchPositions,
		);
		for (let i = 0; i < postConnected.length; i++) {
			const candidate = postConnected[i],
				id = `${this.getRailPositionCandidateKey(candidate.core)}:${candidate.index}`;
			let duplicate = false;
			for (let j = 0; j < connectedEndpoints.length; j++)
				if (
					`${this.getRailPositionCandidateKey(connectedEndpoints[j].core)}:${connectedEndpoints[j].index}` ===
					id
				)
					duplicate = true;
			if (!duplicate) connectedEndpoints.push(candidate);
		}
		record.cants = [];
		let refreshed: SplitCreatedRail[] = [created];
		const appendRefresh = (
			core: TileEntityLargeRailCore,
			positions: Array<[number, number, number]>,
		) => {
			const key = this.getRailPositionCandidateKey(core);
			for (let i = 0; i < positions.length; i++)
				refreshed.push({ core: positions[i], key });
		};
		for (let i = 0; i < connectedEndpoints.length; i++) {
			const endpoint = connectedEndpoints[i];
			appendRefresh(
				endpoint.core,
				this.zeroRailCants(
					world,
					endpoint.core,
					[endpoint.index],
					record.cants,
				),
			);
		}
		if (
			resolvedEndCore &&
			request.branchEnd.index !== undefined &&
			resolvedEndCore !== sourceCore
		)
			appendRefresh(
				resolvedEndCore,
				this.zeroRailCants(
					world,
					resolvedEndCore,
					[request.branchEnd.index],
					record.cants,
				),
			);
		const token = java.util.UUID.randomUUID().toString();
		this.splitUndoRecords[token] = record;
		const seen: { [key: string]: boolean } = {};
		refreshed = refreshed.filter((rail) => {
			const id = `${rail.core[0]},${rail.core[1]},${rail.core[2]}`;
			if (seen[id]) return false;
			seen[id] = true;
			return true;
		});
		this.lastSplitClientUpdate = {
			removed: [{ core: request.core, key: request.railKey }],
			refreshed,
		};
		return { status: "ok", undoToken: token };
	}

	static createBranchBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		request: {
			core: [number, number, number];
			railKey: string;
			ratio: number;
			branchStart: BuilderPoint;
			branchEnd: BuilderPoint;
		},
	) {
		this.lastSplitClientUpdate = null;
		if (
			!request ||
			this.validateBuilderPoint(request.branchStart) !== "ok" ||
			this.validateBuilderPoint(request.branchEnd) !== "ok"
		)
			return { status: "invalid_request" };
		request = {
			...request,
			branchEnd: SRBXRailBoundary.normalizePoint(request.branchEnd),
		};
		if (
			!SRBXRailBoundary.isBoundary(
				request.branchEnd.position,
				request.branchEnd.anchorYaw,
			)
		)
			return { status: "endpoint_not_on_block_boundary" };
		const sourceTile = world.getTileEntity(
			request.core[0],
			request.core[1],
			request.core[2],
		);
		if (!(sourceTile instanceof TileEntityLargeRailBase))
			return { status: "rail_not_found" };
		const sourceCore = sourceTile.getRailCore();
		if (
			!sourceCore ||
			this.getRailPositionCandidateKey(sourceCore) !== request.railKey ||
			!this.isFlatBuilderRail(sourceCore)
		)
			return { status: "sloped_or_changed_rail" };
		const sourceMap = this.getLogicalRailMap(sourceCore);
		const endpoint = request.ratio === 0 || request.ratio === 1;
		if (
			!sourceMap ||
			!isFinite(request.ratio) ||
			request.ratio < 0 ||
			request.ratio > 1
		)
			return { status: "invalid_split_position" };
		if (
			(endpoint && request.branchStart.kind !== "rail") ||
			(!endpoint && request.branchStart.kind !== "free")
		)
			return { status: "invalid_branch_start" };
		if (
			endpoint &&
			(!request.branchStart.core ||
				request.branchStart.core[0] !== request.core[0] ||
				request.branchStart.core[1] !== request.core[1] ||
				request.branchStart.core[2] !== request.core[2] ||
				request.branchStart.index !== (request.ratio === 0 ? 0 : 1))
		)
			return { status: "invalid_branch_start" };
		if (!endpoint) {
			const boundary = SRBXRailBoundary.findMapBoundary(
				sourceMap,
				request.ratio,
				3 / sourceMap.getLength() + 0.000001,
				1 - 3 / sourceMap.getLength() - 0.000001,
			);
			if (!boundary) return { status: "no_block_boundary" };
			request = { ...request, ratio: boundary.ratio };
		}
		const sampleIndex = Math.round(request.ratio * 1000000);
		const sourcePositions = this.getEditableRailPositions(sourceCore);
		if (!sourcePositions || sourcePositions.length !== 2)
			return { status: "invalid_source_rail" };
		const sampledPosition: [number, number, number] = endpoint
			? [
					sourcePositions[request.ratio === 0 ? 0 : 1].posX,
					sourcePositions[request.ratio === 0 ? 0 : 1].posY,
					sourcePositions[request.ratio === 0 ? 0 : 1].posZ,
				]
			: (() => {
					const sampled = sourceMap.getRailPos(1000000, sampleIndex);
					const sampledCant = sourceMap.getCant(1000000, sampleIndex);
					return [
						sampled[1],
						sourceMap.getRailHeight(1000000, sampleIndex) -
							Math.abs(
								Math.sin((sampledCant * Math.PI) / 180) * 1.5,
							),
						sampled[0],
					] as [number, number, number];
				})();
		if (
			Math.abs(sampledPosition[0] - request.branchStart.position[0]) >
				0.01 ||
			Math.abs(sampledPosition[1] - request.branchStart.position[1]) >
				0.01 ||
			Math.abs(sampledPosition[2] - request.branchStart.position[2]) >
				0.01
		)
			return { status: "rail_changed" };
		let resolvedEnd: RailPosition | null = null;
		let resolvedEndCore: TileEntityLargeRailCore | null = null;
		if (request.branchEnd.kind === "rail") {
			const endTile = request.branchEnd.core
				? world.getTileEntity(
						request.branchEnd.core[0],
						request.branchEnd.core[1],
						request.branchEnd.core[2],
					)
				: null;
			const endCore =
				endTile instanceof TileEntityLargeRailBase
					? endTile.getRailCore()
					: null;
			if (!endCore || !this.isFlatBuilderRail(endCore))
				return { status: "sloped_or_changed_rail" };
			resolvedEndCore = endCore;
			resolvedEnd = this.resolveBuilderRailPoint(
				world,
				request.branchEnd,
			);
		} else resolvedEnd = this.createBuilderFreePoint(request.branchEnd);
		if (!resolvedEnd) return { status: "invalid_branch_end" };
		if (!this.areBoundaryPositions([resolvedEnd]))
			return { status: "endpoint_not_on_block_boundary" };
		if (endpoint)
			return this.createEndpointBranchBuilderRail(
				world,
				player,
				sourceCore,
				resolvedEnd,
				resolvedEndCore,
				request,
			);
		const connectedEndpoints = this.findConnectedCantEndpoints(
			world,
			sourceCore,
			sourcePositions,
		);
		const split = this.splitBuilderRail(
			world,
			player,
			request.core,
			request.railKey,
			request.ratio,
		);
		if (split.status !== "ok" || !split.undoToken) return split;
		const record = this.splitUndoRecords[split.undoToken];
		if (!record || record.created.length !== 2)
			return { status: "branch_split_failed" };
		const splitPosition = request.branchStart.position;
		const vx = request.branchEnd.position[0] - splitPosition[0],
			vz = request.branchEnd.position[2] - splitPosition[2];
		const sx = record.positions[0].posX - splitPosition[0],
			sz = record.positions[0].posZ - splitPosition[2];
		const ex = record.positions[1].posX - splitPosition[0],
			ez = record.positions[1].posZ - splitPosition[2];
		const selectedIndex = vx * sx + vz * sz >= vx * ex + vz * ez ? 0 : 1;
		const selected = record.created[selectedIndex];
		const selectedTile = world.getTileEntity(
			selected.core[0],
			selected.core[1],
			selected.core[2],
		);
		if (!(selectedTile instanceof TileEntityLargeRailBase))
			return { status: "branch_split_failed" };
		const selectedCore = selectedTile.getRailCore();
		if (!selectedCore) return { status: "branch_split_failed" };
		const half = this.copyRailPositions(
			this.getEditableRailPositions(selectedCore),
		);
		let rootIndex = 0;
		if (
			Math.pow(half[1].posX - splitPosition[0], 2) +
				Math.pow(half[1].posZ - splitPosition[2], 2) <
			Math.pow(half[0].posX - splitPosition[0], 2) +
				Math.pow(half[0].posZ - splitPosition[2], 2)
		)
			rootIndex = 1;
		const rootSource = half[rootIndex],
			trunkSource = half[1 - rootIndex];
		const removedStatus = this.undoBuilderRail(
			world,
			selected.core[0],
			selected.core[1],
			selected.core[2],
			selected.key,
		);
		if (removedStatus !== "ok") return { status: removedStatus };
		record.created.splice(selectedIndex, 1);
		const root = this.withSwitchType(rootSource, 1);
		const trunk = this.withSwitchType(trunkSource, 0);
		const branch = this.withSwitchType(resolvedEnd, 0);
		const switchPositions = [root, trunk, branch];
		for (let i = 0; i < switchPositions.length; i++) {
			switchPositions[i].cantEdge = 0;
			switchPositions[i].cantCenter = 0;
			switchPositions[i].cantRandom = 0;
		}
		branch.anchorLengthHorizontal = request.branchEnd.anchorLength;
		branch.anchorLengthVertical =
			request.branchEnd.anchorLengthVertical === undefined
				? request.branchEnd.anchorLength
				: request.branchEnd.anchorLengthVertical;
		const held = this.createBuilderProperty(player);
		const property = held || this.cloneRailProperty(record.property);
		property.autoSplit = false;
		let switchCore: TileEntityLargeRailSwitchCore | null = null;
		try {
			switchCore = this.createBuilderBasicSwitch(
				world,
				[root, trunk, branch],
				property,
				record.created.map((rail) => rail.key),
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX branch] switch creation exception: ${error}`,
			);
		}
		if (!switchCore) {
			for (let i = record.created.length - 1; i >= 0; i--) {
				const rail = record.created[i];
				this.undoBuilderRail(
					world,
					rail.core[0],
					rail.core[1],
					rail.core[2],
					rail.key,
				);
			}
			record.created = [];
			const restored = this.restoreSplitSource(world, player, record);
			if (restored)
				this.lastSplitClientUpdate = {
					removed: [
						{ core: request.core, key: request.railKey },
						selected,
					],
					refreshed: [restored],
				};
			delete this.splitUndoRecords[split.undoToken];
			return {
				status: restored
					? "switch_create_failed"
					: "split_rollback_failed",
			};
		}
		const created = {
			core: this.getRailCorePos(switchCore),
			key: this.getRailPositionCandidateKey(switchCore),
		};
		// Undo removes entries from the end. Keep the switch first so connected
		// normal rails are removed before breakLogicalRail() is called on it.
		record.created.unshift(created);
		const postConnected = this.findConnectedCantEndpoints(
			world,
			switchCore,
			switchPositions,
		);
		for (let i = 0; i < postConnected.length; i++) {
			const candidate = postConnected[i],
				id = `${this.getRailPositionCandidateKey(candidate.core)}:${candidate.index}`;
			let duplicate = false;
			for (let j = 0; j < connectedEndpoints.length; j++)
				if (
					`${this.getRailPositionCandidateKey(connectedEndpoints[j].core)}:${connectedEndpoints[j].index}` ===
					id
				)
					duplicate = true;
			if (!duplicate) connectedEndpoints.push(candidate);
		}
		record.cants = [];
		let refreshed = record.created.slice();
		const zeroAndRefresh = (
			core: TileEntityLargeRailCore,
			indices: number[] | null,
			recordChanges: boolean,
		) => {
			const key = this.getRailPositionCandidateKey(core);
			let recordExternalChanges = recordChanges;
			for (let i = 0; i < record.created.length; i++)
				if (record.created[i].key === key)
					recordExternalChanges = false;
			const cores = this.zeroRailCants(
				world,
				core,
				indices,
				recordExternalChanges ? record.cants : undefined,
			);
			for (let i = 0; i < cores.length; i++)
				refreshed.push({ core: cores[i], key });
		};
		for (let i = 0; i < record.created.length; i++) {
			const rail = record.created[i];
			const tile = world.getTileEntity(
				rail.core[0],
				rail.core[1],
				rail.core[2],
			);
			if (tile instanceof TileEntityLargeRailBase) {
				const core = tile.getRailCore();
				if (core) zeroAndRefresh(core, null, false);
			}
		}
		for (let i = 0; i < connectedEndpoints.length; i++)
			zeroAndRefresh(
				connectedEndpoints[i].core,
				[connectedEndpoints[i].index],
				true,
			);
		if (
			resolvedEndCore &&
			request.branchEnd.index !== undefined &&
			resolvedEndCore !== sourceCore
		)
			zeroAndRefresh(resolvedEndCore, [request.branchEnd.index], true);
		const refreshedSeen: { [key: string]: boolean } = {};
		refreshed = refreshed.filter((rail) => {
			const id = `${rail.core[0]},${rail.core[1]},${rail.core[2]}`;
			if (refreshedSeen[id]) return false;
			refreshedSeen[id] = true;
			return true;
		});
		this.lastSplitClientUpdate = {
			removed: [{ core: request.core, key: request.railKey }, selected],
			refreshed,
		};
		return { status: "ok", undoToken: split.undoToken };
	}

	static createCrossoverBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		plan: SRBXCrossoverPlan,
	) {
		this.lastSplitClientUpdate = null;
		const validation = validateCrossoverPlan(plan);
		if (validation !== "ok") return { status: validation };
		let sourceCore: TileEntityLargeRailCore | null = null;
		let record: SplitUndoRecord | undefined;
		if (plan.source) {
			const source = plan.source;
			if (!source.core || !source.startPosition || !source.endPosition)
				return { status: "invalid_source_rail" };
			const tile = world.getTileEntity(
				source.core[0],
				source.core[1],
				source.core[2],
			);
			sourceCore =
				tile instanceof TileEntityLargeRailBase
					? tile.getRailCore()
					: null;
			if (
				!sourceCore ||
				this.getRailPositionCandidateKey(sourceCore) !==
					source.railKey ||
				this.getRailPositionUnsupportedReason(sourceCore) !== "" ||
				!this.isFlatBuilderRail(sourceCore)
			)
				return { status: "sloped_or_changed_rail" };
			if (sourceCore.isLogicalRailOccupied())
				return { status: "rail_occupied" };
			const positions = this.copyRailPositions(
				this.getEditableRailPositions(sourceCore),
			);
			if (!positions || positions.length !== 2)
				return { status: "invalid_source_rail" };
			for (let i = 0; i < 2; i++) {
				const rp = positions[i],
					point = plan.points[i],
					expected =
						i === 0 ? source.startPosition : source.endPosition;
				if (
					[rp.posX, rp.posY, rp.posZ].some(
						(v, j) =>
							Math.abs(v - point.position[j]) > 0.001 ||
							Math.abs(v - expected[j]) > 0.001,
					) ||
					Math.abs(
						this.builderAngleDifference(
							rp.anchorYaw,
							point.anchorYaw,
						),
					) > 0.001 ||
					Math.abs(rp.anchorLengthHorizontal - point.anchorLength) >
						0.001 ||
					Math.abs(
						rp.anchorLengthVertical -
							(point.anchorLengthVertical === undefined
								? point.anchorLength
								: point.anchorLengthVertical),
					) > 0.001
				)
					return { status: "rail_changed" };
			}
			const subRails = new ArrayList<RailProperty>();
			for (let i = 0; i < sourceCore.subRails.size(); i++)
				subRails.add(
					this.cloneRailProperty(sourceCore.subRails.get(i)),
				);
			record = {
				positions,
				property: this.cloneRailProperty(sourceCore.getProperty()),
				signal: sourceCore.getSignal(),
				subRails,
				created: [],
				wasSectioned: this.isSectionCore(sourceCore),
				cants: [],
			};
		}
		let property = record
			? this.cloneRailProperty(record.property)
			: this.createBuilderProperty(player);
		if (!property)
			for (let i = 0; i < plan.points.length; i++) {
				const p = plan.points[i];
				if (p.kind !== "rail" || !p.core) continue;
				const tile = world.getTileEntity(
					p.core[0],
					p.core[1],
					p.core[2],
				);
				const core =
					tile instanceof TileEntityLargeRailBase
						? tile.getRailCore()
						: null;
				if (core) {
					property = this.cloneRailProperty(core.getProperty());
					break;
				}
			}
		if (!property) return { status: "rail_item_required" };
		property.autoSplit = false;
		const positions: RailPosition[] = [],
			external: { core: TileEntityLargeRailCore; index: number }[] = [];
		const protectedKeys: string[] =
			sourceCore && record
				? this.getBuilderMoveProtectedRailKeys(
						sourceCore,
						record.positions,
					)
				: [];
		for (let i = 0; i < 4; i++) {
			const p = plan.points[i];
			if (this.validateBuilderPoint(p) !== "ok")
				return { status: "invalid_point" };
			let rp: RailPosition | null;
			if (i < 2 && record) rp = record.positions[i];
			else if (p.kind === "rail") {
				const tile = world.getTileEntity(
					p.core![0],
					p.core![1],
					p.core![2],
				);
				const core =
					tile instanceof TileEntityLargeRailBase
						? tile.getRailCore()
						: null;
				if (
					!core ||
					core === sourceCore ||
					core.isLogicalRailOccupied()
				)
					return { status: "invalid_connection" };
				const other = this.getEditableRailPositions(core);
				if (
					!other ||
					p.index! < 0 ||
					p.index! >= other.length ||
					Math.abs(other[p.index!].anchorPitch) > 0.001
				)
					return { status: "sloped_or_changed_rail" };
				const nearby = this.getLoadedRailCores(
					world,
					p.position[0],
					p.position[2],
					2,
				);
				for (let j = 0; j < nearby.length; j++) {
					if (
						this.getRailPositionCandidateKey(nearby[j]) ===
						this.getRailPositionCandidateKey(core)
					)
						continue;
					const endpoints = this.getEditableRailPositions(nearby[j]);
					for (let k = 0; k < endpoints.length; k++)
						if (
							Math.abs(endpoints[k].posX - p.position[0]) <=
								0.001 &&
							Math.abs(endpoints[k].posY - p.position[1]) <=
								0.001 &&
							Math.abs(endpoints[k].posZ - p.position[2]) <= 0.001
						)
							return { status: "endpoint_already_connected" };
				}
				rp = this.resolveBuilderRailPoint(world, p);
				external.push({ core, index: p.index! });
				protectedKeys.push(this.getRailPositionCandidateKey(core));
			} else rp = this.createBuilderFreePoint(p, true);
			if (!rp) return { status: "invalid_connection" };
			rp = this.withSwitchType(rp, plan.switchTypes[i]);
			if (!record || i >= 2) {
				rp.anchorLengthHorizontal = p.anchorLength;
				rp.anchorLengthVertical =
					p.anchorLengthVertical === undefined
						? p.anchorLength
						: p.anchorLengthVertical;
			}
			rp.cantEdge = rp.cantCenter = rp.cantRandom = 0;
			positions.push(rp);
		}

		const baseline = new RailMapBasic(
			positions[0],
			positions[1],
			RailMapBasic.fixRTMRailMapVersionCurrent,
		);
		if (baseline.getLength() < 29.999) return { status: "rail_too_short" };
		if (sourceCore && record)
			external.push(
				...this.findConnectedCantEndpoints(
					world,
					sourceCore,
					record.positions,
				),
			);
		const point = (rp: RailPosition) =>
			this.splitPointFromRailPosition(
				rp,
				rp.anchorLengthHorizontal,
				rp.anchorLengthVertical,
			);
		const sample = (a: BuilderPoint, b: BuilderPoint, ratio = 0.5) => {
			const map = new RailMapBasic(
				this.createBuilderFreePoint(a, true),
				this.createBuilderFreePoint(b, true),
				RailMapBasic.fixRTMRailMapVersionCurrent,
			);
			const split = ratio === 0.5 ? 2 : 3,
				index = Math.round(ratio * split),
				p = map.getRailPos(split, index);
			return {
				midpoint: [p[1], map.getRailHeight(split, index), p[0]] as [
					number,
					number,
					number,
				],
				length: map.getLength(),
			};
		};
		const points = positions.map(point);
		const divided =
			plan.switchTypes.join(",") === "1,1,1,1"
				? SRBXSingleCrossoverSplit.scissorsFromPoints(points, sample)
				: SRBXSingleCrossoverSplit.fromPoints(
						points,
						plan.switchTypes,
						sample,
					);
		if (!divided) return { status: "invalid_switch_layout" };
		const directRecord: SplitUndoRecord = record || {
			positions: [],
			property: this.cloneRailProperty(property),
			signal: 0,
			subRails: new ArrayList<RailProperty>(),
			created: [],
			wasSectioned: false,
			cants: [],
		};
		return this.splitSingleCrossover(
			world,
			player,
			sourceCore,
			plan.source ? plan.source.railKey : "",
			{
				plan: divided,
				record: directRecord,
				property,
				protectedKeys,
				external,
			},
		);
	}

	static undoCrossoverBuilderRail(
		_world: net.minecraft.world.World,
		_player: EntityPlayer,
		_token: string,
	): string {
		return "undo_disabled";
	}

	static undoBranchBuilderRail(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		undoToken: string,
	): string {
		return this.undoSplitBuilderRail(world, player, undoToken);
	}

	static consumeLastBranchClientUpdate(): SplitClientUpdate | null {
		return this.consumeLastSplitClientUpdate();
	}

	static validateRailDeleteCore(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
	): string {
		if (world.isRemote) return "invalid_request";
		if (core.isLogicalRailOccupied()) return "rail_occupied";
		if (this.isSectionCore(core)) {
			const group = core.getRailGroupCorePositions();
			if (!group || !group.size()) return "invalid_rail";
			for (let i = 0; i < group.size(); i++) {
				const p = group.get(i);
				if (!world.blockExists(p[0], p[1], p[2]))
					return "path_unloaded";
				const tile = world.getTileEntity(p[0], p[1], p[2]);
				if (
					!(tile instanceof TileEntityLargeRailCore) ||
					!core.isSameLogicalRail(tile)
				)
					return "rail_changed";
				if (tile.isLogicalRailOccupied()) return "rail_occupied";
			}
		}
		const maps: import("jp.ngt.rtm.rail.util").RailMap[] =
			this.getRailMapsForTool(core);
		if (!maps.length || maps.length > 32) return "invalid_rail";
		for (const map of maps) {
			if (
				!map ||
				!isFinite(map.getLength()) ||
				map.getLength() <= 0 ||
				map.getLength() > 4096
			)
				return "invalid_rail";
			const blocks: java.util.List<JavaIntArray> = map.getRailBlockList(
				core.getProperty(),
			);
			for (let i = 0; i < blocks.size(); i++) {
				const p = blocks.get(i);
				if (!world.blockExists(p[0], p[1], p[2]))
					return "path_unloaded";
			}
		}
		return "ok";
	}

	static captureRailDelete(
		core: TileEntityLargeRailCore,
		selected: number[],
	): any {
		const maps: import("jp.ngt.rtm.rail.util").RailMap[] =
			this.getRailMapsForTool(core);
		const world = this.getCoreWorld(core);
		const positions = this.getEditableRailPositions(core);
		if (!positions || positions.length < 2) return null;
		const subRails = new ArrayList<RailProperty>();
		for (let i = 0; i < core.subRails.size(); i++)
			subRails.add(this.cloneRailProperty(core.subRails.get(i)));
		const nativeMap = core.getRailMap(null);
		const versionData = new NBTTagCompound();
		core.writeToNBT(versionData);
		const source: SplitUndoRecord = {
			mapVersion:
				nativeMap instanceof RailMapBasic
					? nativeMap.fixRTMRailMapVersion
					: versionData.hasKey("fixRTMRailMapVersion")
						? versionData.getInteger("fixRTMRailMapVersion")
						: RailMapBasic.fixRTMRailMapVersionCurrent,
			positions: this.copyRailPositions(positions),
			property: this.cloneRailProperty(core.getProperty()),
			signal: core.getSignal(),
			subRails,
			created: [],
			wasSectioned: this.isSectionCore(core),
		};
		const normals: RailPosition[][] = [],
			footprints: Array<Array<[number, number, number]>> = [];
		if (core instanceof TileEntityLargeRailSwitchCore)
			for (let i = 0; i < maps.length; i++) {
				if (selected.indexOf(i) >= 0) continue;
				normals.push([
					this.withSwitchType(maps[i].getStartRP(), 0),
					this.withSwitchType(maps[i].getEndRP(), 0),
				]);
				const blocks: java.util.List<JavaIntArray> = maps[
					i
				].getRailBlockList(source.property);
				const footprint: Array<[number, number, number]> = [];
				for (let j = 0; j < blocks.size(); j++) {
					const p = blocks.get(j);
					footprint.push([p[0], p[1], p[2]]);
				}
				footprints.push(footprint);
			}
		const owners = normals.map((group) =>
			group.map((rp) => ({
				block: [rp.blockX, rp.blockY, rp.blockZ] as [
					number,
					number,
					number,
				],
				point: [rp.posX, rp.posY, rp.posZ] as [number, number, number],
				yaw: rp.anchorYaw,
			})),
		);
		if (
			!SRBXRailDelete.reserveOwners(owners, footprints, (p) => {
				const tile = world.getTileEntity(p[0], p[1], p[2]);
				return (
					tile instanceof TileEntityLargeRailCore &&
					!core.isSameLogicalRail(tile)
				);
			})
		)
			return null;
		for (let i = 0; i < normals.length; i++)
			for (let j = 0; j < normals[i].length; j++) {
				const rp = normals[i][j],
					owner = owners[i][j];
				rp.blockX = owner.block[0];
				rp.blockY = owner.block[1];
				rp.blockZ = owner.block[2];
				rp.setPosition(owner.point[0], owner.point[1], owner.point[2]);
			}
		return { source, normals };
	}

	static removeRailDeleteCore(
		world: net.minecraft.world.World,
		core: TileEntityLargeRailCore,
	): void {
		const pos = this.getRailCorePos(core),
			status = this.undoBuilderRail(
				world,
				pos[0],
				pos[1],
				pos[2],
				this.getRailPositionCandidateKey(core),
			);
		if (status !== "ok") throw new Error("delete rejected: " + status);
	}

	static createRailDeleteRecord(
		world: net.minecraft.world.World,
		player: EntityPlayer,
		record: { source: SplitUndoRecord; normals: RailPosition[][] },
		survivors: boolean,
	): Array<{ core: [number, number, number]; key: string }> | null {
		const source = record.source as SplitUndoRecord;
		const mapVersion =
			source.mapVersion === undefined
				? RailMapBasic.fixRTMRailMapVersionCurrent
				: source.mapVersion;
		const groups: RailPosition[][] = survivors
			? record.normals
			: [source.positions];
		const created: Array<{ core: [number, number, number]; key: string }> =
			[];
		try {
			for (const group of groups) {
				let ref: {
					core: [number, number, number];
					key: string;
				} | null = null;
				if (group.length > 2) {
					const core = this.createBuilderBasicSwitch(
						world,
						this.copyRailPositions(group),
						this.cloneRailProperty(source.property),
						[],
						mapVersion,
					);
					if (core)
						ref = {
							core: this.getRailCorePos(core),
							key: this.getRailPositionCandidateKey(core),
						};
				} else {
					const result = this.createBuilderRail(
						world,
						player,
						this.splitPointFromRailPosition(
							group[0],
							group[0].anchorLengthHorizontal,
							group[0].anchorLengthVertical,
						),
						this.splitPointFromRailPosition(
							group[1],
							group[1].anchorLengthHorizontal,
							group[1].anchorLengthVertical,
						),
						[],
						undefined,
						this.cloneRailProperty(source.property),
						!survivors && !source.wasSectioned,
						true,
						false,
						undefined,
						undefined,
						true,
						false,
						mapVersion,
					);
					if (
						result.status === "ok" &&
						result.undoCore &&
						result.undoKey
					)
						ref = { core: result.undoCore, key: result.undoKey };
				}
				if (!ref) throw new Error("rail recreate failed");
				created.push(ref);
				if (
					!this.applyBuilderRailState(
						world,
						{ undoCore: ref.core },
						source.signal,
						source.subRails,
					)
				)
					throw new Error("rail metadata restore failed");
			}
			return created;
		} catch (error) {
			NGTLog.debug(
				"[SuperRailBuilderX delete] recreate exception: " + error,
			);
			for (let i = created.length - 1; i >= 0; i--) {
				const ref = created[i],
					status = this.undoBuilderRail(
						world,
						ref.core[0],
						ref.core[1],
						ref.core[2],
						ref.key,
					);
				if (status !== "ok")
					throw new Error(
						"partial recreation cleanup failed: " + status,
					);
			}
			return null;
		}
	}
}
