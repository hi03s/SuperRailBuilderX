import { SRBXServerModelLookup } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXServerModelLookup";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailPosition } from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { RTMItem } from "jp.ngt.rtm";
import { ItemRail } from "jp.ngt.rtm.item";

import { SRBXGuiGLState } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXGuiGLState";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
export class SRBXApiCompat {
	static getUncantedRailHeight(
		map: import("jp.ngt.rtm.rail.util").RailMap,
		split: number,
		index: number,
	): number {
		return map.getRailHeight(split, index);
	}
	static makeSlidePreviewMap(start: unknown, end: unknown): null {
		return null;
	}
	static deferToolHud(draw: () => void): boolean {
		return false;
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
		return [core];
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
	static usesMountedToolHost(): boolean {
		return true;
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

	static getLoadedRailCores(
		world: net.minecraft.world.World,
		centerX: number,
		centerZ: number,
		radius: number,
	) {
		const loaded = (
				world as unknown as {
					loadedTileEntityList: java.util.List<unknown>;
				}
			).loadedTileEntityList,
			cores: TileEntityLargeRailCore[] = [],
			seen: { [key: string]: boolean } = {};
		const add = (tile: unknown) => {
			if (!(tile instanceof TileEntityLargeRailCore)) return;
			const pos = this.getRailCorePos(tile),
				currentTile = this.getTileEntity(world, pos[0], pos[1], pos[2]),
				current =
					currentTile instanceof TileEntityLargeRailBase
						? currentTile.getRailCore()
						: null;
			if (!current) return;
			const currentPos = this.getRailCorePos(current),
				key = `${currentPos[0]},${currentPos[1]},${currentPos[2]}`;
			if (seen[key]) return;
			seen[key] = true;
			cores.push(current);
		};
		const provider = world.getChunkProvider();
		for (
			let chunkX = Math.floor((centerX - radius) / 16);
			chunkX <= Math.floor((centerX + radius) / 16);
			chunkX++
		)
			for (
				let chunkZ = Math.floor((centerZ - radius) / 16);
				chunkZ <= Math.floor((centerZ + radius) / 16);
				chunkZ++
			) {
				if (!provider.chunkExists(chunkX, chunkZ)) continue;
				const iterator = provider
					.provideChunk(chunkX, chunkZ)
					.chunkTileEntityMap.values()
					.iterator();
				while (iterator.hasNext()) add(iterator.next());
			}
		if (loaded) for (let i = 0; i < loaded.size(); i++) add(loaded.get(i));
		return cores;
	}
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
		return rp.anchorDirection;
	}

	static getHorizontalAnchorLength(rp: RailPosition): number {
		return rp.anchorLength;
	}

	static getVerticalAnchorLength(rp: RailPosition): number {
		return rp.anchorLength;
	}

	static getRailPositionAnchorPitch(rp: RailPosition): number {
		void rp;
		return 0;
	}

	static getRailPositionCantEdge(rp: RailPosition): number {
		void rp;
		return 0;
	}

	static getRailPositionCantCenter(rp: RailPosition): number {
		void rp;
		return 0;
	}

	static getRailPositionCantRandom(rp: RailPosition): number {
		void rp;
		return 0;
	}

	static getRailPositionConnectionMarkerPosition(
		rp: RailPosition,
	): [number, number, number] {
		const revision = RailPosition.REVISION[rp.direction];
		return [
			Math.floor(rp.blockX + 0.5 + revision[0] * 2) + 0.5,
			rp.blockY + rp.height / 16,
			Math.floor(rp.blockZ + 0.5 + revision[1] * 2) + 0.5,
		];
	}

	static getRailCorePos(
		core: TileEntityLargeRailCore,
	): [number, number, number] {
		return [core.xCoord, core.yCoord, core.zCoord];
	}

	static getRailPositionCandidateKey(core: TileEntityLargeRailCore): string {
		return `core:${core.xCoord},${core.yCoord},${core.zCoord}`;
	}

	static getEditableRailPositions(
		core: TileEntityLargeRailCore,
	): JavaObjectArray<RailPosition> {
		return core.getRailPositions();
	}

	static canMoveRailPosition(core: TileEntityLargeRailCore): boolean {
		void core;
		return false;
	}

	static getRailPositionUnsupportedReason(
		core: TileEntityLargeRailCore,
	): string {
		void core;
		return "unsupported_target";
	}

	static refreshRailPositionClient(
		core: TileEntityLargeRailCore,
		index: number,
		x: number,
		y: number,
		z: number,
	): void {
		void core;
		void index;
		void x;
		void y;
		void z;
	}

	static usesGeometryRailHighlight(): boolean {
		return false;
	}

	static needsRailClientGhostRetry(expectedKey: string): boolean {
		void expectedKey;
		return false;
	}

	static removeRailClientGhost(
		world: net.minecraft.world.World,
		core: [number, number, number],
		expectedKey: string,
	): void {
		void world;
		void core;
		void expectedKey;
	}

	static refreshRailCoreClient(core: TileEntityLargeRailCore): void {
		void core;
	}

	static consumeLastRailPositionMoveCores(): Array<[number, number, number]> {
		return [];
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
	): string {
		void core;
		void index;
		void originalX;
		void originalY;
		void originalZ;
		void x;
		void y;
		void z;
		return "unsupported";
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
	): string {
		void core;
		void index;
		void originalX;
		void originalY;
		void originalZ;
		void x;
		void y;
		void z;
		void player;
		return "unsupported";
	}

	static moveBuilderRail(
		core: TileEntityLargeRailCore,
		expectedKey: string,
		originalStart: [number, number, number],
		originalEnd: [number, number, number],
		start: unknown,
		end: unknown,
		player?: EntityPlayer,
	): string {
		void core;
		void expectedKey;
		void originalStart;
		void originalEnd;
		void start;
		void end;
		void player;
		return "unsupported";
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
	): string {
		return "unsupported";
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
	): string {
		return "unsupported";
	}

	static createBuilderRail(
		world: net.minecraft.world.World,
		player: net.minecraft.entity.player.EntityPlayer,
		start: unknown,
		end: unknown,
		additionalProtectedRailKeys?: string[],
		sourceRail?: unknown,
		fallbackProperty?: unknown,
		forceNormal?: boolean,
		preferFallbackProperty?: boolean,
		overwriteForeignRoadbeds?: boolean,
		propertySourcePoint?: unknown,
		replaceProtectedCoreRoadbedAt?: [number, number, number],
	) {
		void world;
		void player;
		void start;
		void end;
		void additionalProtectedRailKeys;
		void sourceRail;
		void fallbackProperty;
		void forceNormal;
		void preferFallbackProperty;
		void overwriteForeignRoadbeds;
		void propertySourcePoint;
		void replaceProtectedCoreRoadbedAt;
		return { status: "unsupported" };
	}

	static undoBuilderRail(
		world: net.minecraft.world.World,
		coreX: number,
		coreY: number,
		coreZ: number,
		expectedKey: string,
	): string {
		void world;
		void coreX;
		void coreY;
		void coreZ;
		void expectedKey;
		return "unsupported";
	}

	static getSingleCrossoverSplitPlan(core: unknown): null {
		void core;
		return null;
	}
	static getRailMapsForTool(
		core: import("jp.ngt.rtm.rail").TileEntityLargeRailCore,
	): import("jp.ngt.rtm.rail.util").RailMap[] {
		const map = this.getLogicalRailMap(core);
		return map ? [map] : [];
	}
	static getLogicalRailMap(core: TileEntityLargeRailCore) {
		return core.getAllRailMaps().length === 1
			? core.getRailMap(null)
			: null;
	}

	static splitBuilderRail(
		world: net.minecraft.world.World,
		player: net.minecraft.entity.player.EntityPlayer,
		core: [number, number, number],
		expectedKey: string,
		ratio: number,
	) {
		void world;
		void player;
		void core;
		void expectedKey;
		void ratio;
		return { status: "unsupported_target" };
	}

	static undoSplitBuilderRail(
		world: net.minecraft.world.World,
		player: net.minecraft.entity.player.EntityPlayer,
		undoToken: string,
	): string {
		void world;
		void player;
		void undoToken;
		return "unsupported_target";
	}

	static consumeLastSplitClientUpdate(): null {
		return null;
	}

	static applyRailCants(world: unknown, targets: unknown[]) {
		void world;
		void targets;
		return { status: "unsupported_target" };
	}
	static undoRailCants(world: unknown, token: string): string {
		void world;
		void token;
		return "unsupported_target";
	}
	static consumeLastCantClientUpdate(): Array<[number, number, number]> {
		return [];
	}
	static createBranchBuilderRail(
		world: unknown,
		player: unknown,
		request: unknown,
	) {
		void world;
		void player;
		void request;
		return { status: "unsupported_target" };
	}
	static undoBranchBuilderRail(
		world: unknown,
		player: unknown,
		token: string,
	): string {
		void world;
		void player;
		void token;
		return "unsupported_target";
	}

	static isHorizontalBuilderRail(core: unknown): boolean {
		void core;
		return false;
	}
	static createCrossoverBuilderRail(
		world: unknown,
		player: unknown,
		plan: unknown,
	) {
		void world;
		void player;
		void plan;
		return { status: "unsupported_target" };
	}
	static undoCrossoverBuilderRail(
		world: unknown,
		player: unknown,
		token: string,
	): string {
		void world;
		void player;
		void token;
		return "unsupported_target";
	}

	static consumeLastBranchClientUpdate(): null {
		return null;
	}

	static validateRailDeleteCore(
		_world: net.minecraft.world.World,
		_core: TileEntityLargeRailCore,
	): string {
		return "unsupported_target";
	}
	static captureRailDelete(
		_core: TileEntityLargeRailCore,
		_selected: number[],
	): any {
		return null;
	}
	static removeRailDeleteCore(
		_world: net.minecraft.world.World,
		_core: TileEntityLargeRailCore,
	): void {
		throw new Error("unsupported_target");
	}
	static createRailDeleteRecord(
		_world: net.minecraft.world.World,
		_player: net.minecraft.entity.player.EntityPlayer,
		_record: any,
		_survivors: boolean,
	): Array<{ core: [number, number, number]; key: string }> | null {
		return null;
	}
}
