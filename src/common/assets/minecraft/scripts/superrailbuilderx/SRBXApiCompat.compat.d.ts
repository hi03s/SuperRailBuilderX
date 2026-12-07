import { SRBXSingleCrossoverSplitPlan } from "./SRBXSingleCrossoverSplit";
import { SRBXCrossoverPlan } from "./SRBXCrossoverPlan";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { RailMap, RailPosition, RailProperty } from "jp.ngt.rtm.rail.util";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { TileEntity } from "net.minecraft.tileentity";
import { World } from "net.minecraft.world";

export type RailCorePos = [x: number, y: number, z: number];

export type SRBXBuilderPoint = {
	kind: "free" | "rail";
	position: RailCorePos;
	direction: number;
	anchorYaw: number;
	anchorPitch: number;
	anchorLength: number;
	anchorLengthVertical?: number;
	markerPosition: RailCorePos;
	ownerBlock?: RailCorePos;
	curveRadius?: number;
	slopeTarget?: boolean;
	verticalCurveRadius?: number;
	verticalProfile?:
		| "circular_straight"
		| "straight_circular"
		| "circular_limited"
		| "straight";
	cantEdge?: number;
	zeroCant?: boolean;
	zeroCant?: boolean;
	cantCenter?: number;
	cantRandom?: number;
	core?: RailCorePos;
	index?: number;
};

export type SRBXSourceRail = {
	preserveEndpointCant?: boolean;
	core: RailCorePos;
	railKey: string;
	startPosition: RailCorePos;
	endPosition: RailCorePos;
};

export type SRBXBuilderCreateResult = {
	status: string;
	undoCore?: RailCorePos;
	undoKey?: string;
	createdAsNormalCrossing?: boolean;
};

export type SRBXRailSplitResult = {
	status: string;
	undoToken?: string;
};

export type SRBXCantTarget = {
	core: RailCorePos;
	railKey: string;
	index: number;
	position: RailCorePos;
	angle: number;
	mode?: "edge" | "center" | "split";
	ratio?: number;
	yaw?: number;
};

export type SRBXBranchRequest = {
	core: RailCorePos;
	railKey: string;
	ratio: number;
	branchStart: SRBXBuilderPoint;
	branchEnd: SRBXBuilderPoint;
};

import { SRBXGuiGLState } from "./SRBXGuiGLState";
export class SRBXApiCompat {
	static getUncantedRailHeight(
		map: RailMap,
		split: number,
		index: number,
	): number;
	static makeSlidePreviewMap(
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
	): RailMap | null;
	static getUncantedRailHeight(
		map: RailMap,
		split: number,
		index: number,
	): number;
	static makeSlidePreviewMap(
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
	): RailMap | null;
	static deferToolHud(draw: () => void): boolean;
	static getToolModel(entity: unknown): string;
	static switchToolModel(entity: unknown, model: string): boolean;
	static usesMountedToolHost(): boolean;
	static usesMountedToolHost(): boolean;
	static drawGuiTextWithShadow(
		text: string,
		x: number,
		y: number,
		color: number,
	): void;
	static syncGuiGLState(state: SRBXGuiGLState): void;
	static requiresRailBoundarySnap(): boolean;

	static getRider(entity: unknown): Entity | null;
	static getRidingEntity(entity: unknown): Entity | null;
	static getWorld(entity: unknown): World;
	static getRailProtectionCores(
		core: TileEntityLargeRailCore,
	): TileEntityLargeRailCore[];
	static getRailCoreAt(
		world: World,
		x: number,
		y: number,
		z: number,
	): TileEntityLargeRailCore | null;
	static getPlayerPosition(player: EntityPlayer): [number, number, number];
	static getHeldBuilderRailName(player: EntityPlayer): string | null;
	static getHeldBuilderRailName(player: EntityPlayer): string | null;
	static getTileEntity(
		world: World,
		x: number,
		y: number,
		z: number,
	): TileEntity | null;
	static getLoadedRailCores(
		world: World,
		centerX: number,
		centerZ: number,
		radius: number,
	): TileEntityLargeRailCore[];
	static dismountPlayer(entity: unknown): void;
	static startRiding(entity: unknown, targetEntity: unknown): void;
	static doFollowing(entity: unknown, hostPlayer: unknown): void;
	static getHorizontalAnchorYaw(rp: RailPosition): number;
	static getHorizontalAnchorLength(rp: RailPosition): number;
	static getVerticalAnchorLength(rp: RailPosition): number;
	static getRailPositionAnchorPitch(rp: RailPosition): number;
	static getRailPositionCantEdge(rp: RailPosition): number;
	static getRailPositionCantCenter(rp: RailPosition): number;
	static getRailPositionCantRandom(rp: RailPosition): number;
	static getRailPositionConnectionMarkerPosition(
		rp: RailPosition,
	): RailCorePos;
	static getRailCorePos(core: TileEntityLargeRailCore): RailCorePos;
	static getRailPositionCandidateKey(core: TileEntityLargeRailCore): string;
	static getEditableRailPositions(
		core: TileEntityLargeRailCore,
	): JavaObjectArray<RailPosition>;
	static canMoveRailPosition(core: TileEntityLargeRailCore): boolean;
	static getRailPositionUnsupportedReason(
		core: TileEntityLargeRailCore,
	): string;
	static refreshRailPositionClient(
		core: TileEntityLargeRailCore,
		index: number,
		x: number,
		y: number,
		z: number,
	): void;
	static usesGeometryRailHighlight(): boolean;
	static needsRailClientGhostRetry(expectedKey: string): boolean;
	static removeRailClientGhost(
		world: World,
		core: RailCorePos,
		expectedKey: string,
	): void;
	static refreshRailCoreClient(core: TileEntityLargeRailCore): void;
	static consumeLastRailPositionMoveCores(): RailCorePos[];
	static validateRailPositionMove(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry?: boolean,
		restorePoint?: SRBXBuilderPoint,
	): string;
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
		preserveEndpointGeometry?: boolean,
		restorePoint?: SRBXBuilderPoint,
	): string;
	static moveBuilderRail(
		core: TileEntityLargeRailCore,
		expectedKey: string,
		originalStart: RailCorePos,
		originalEnd: RailCorePos,
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
		player?: EntityPlayer,
		preserveEndpointGeometry?: boolean,
	): string;
	static validateRailPositionMoveAsNormal(
		core: TileEntityLargeRailCore,
		index: number,
		originalX: number,
		originalY: number,
		originalZ: number,
		x: number,
		y: number,
		z: number,
		preserveEndpointGeometry?: boolean,
	): string;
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
		preserveEndpointGeometry?: boolean,
	): string;
	static createBuilderRail(
		world: World,
		player: EntityPlayer,
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
		additionalProtectedRailKeys?: string[],
		sourceRail?: SRBXSourceRail,
		fallbackProperty?: RailProperty,
		forceNormal?: boolean,
		preferFallbackProperty?: boolean,
		overwriteForeignRoadbeds?: boolean,
		propertySourcePoint?: SRBXBuilderPoint,
		replaceProtectedCoreRoadbedAt?: RailCorePos,
		preserveEndpointGeometry?: boolean,
		requireHeldRailItem?: boolean,
	): SRBXBuilderCreateResult;
	static undoBuilderRail(
		world: World,
		coreX: number,
		coreY: number,
		coreZ: number,
		expectedKey: string,
	): string;
	static getSingleCrossoverSplitPlan(
		core: TileEntityLargeRailCore,
	): SRBXSingleCrossoverSplitPlan | null;
	static getRailMapsForTool(core: TileEntityLargeRailCore): RailMap[];
	static getLogicalRailMap(core: TileEntityLargeRailCore): RailMap | null;
	static splitBuilderRail(
		world: World,
		player: EntityPlayer,
		core: RailCorePos,
		expectedKey: string,
		ratio: number,
	): SRBXRailSplitResult;
	static consumeLastSplitClientUpdate(): {
		removed: Array<{ core: RailCorePos; key: string }>;
		refreshed: Array<{ core: RailCorePos; key: string }>;
	} | null;
	static undoSplitBuilderRail(
		world: World,
		player: EntityPlayer,
		undoToken: string,
	): string;
	static applyRailCants(
		world: World,
		targets: SRBXCantTarget[],
	): { status: string; undoToken?: string };
	static undoRailCants(world: World, undoToken: string): string;
	static consumeLastCantClientUpdate(): RailCorePos[];
	static isHorizontalBuilderRail(core: TileEntityLargeRailCore): boolean;
	static createCrossoverBuilderRail(
		world: World,
		player: EntityPlayer,
		plan: SRBXCrossoverPlan,
	): SRBXRailSplitResult;
	static undoCrossoverBuilderRail(
		world: World,
		player: EntityPlayer,
		token: string,
	): string;
	static createBranchBuilderRail(
		world: World,
		player: EntityPlayer,
		request: SRBXBranchRequest,
	): SRBXRailSplitResult;
	static undoBranchBuilderRail(
		world: World,
		player: EntityPlayer,
		undoToken: string,
	): string;
	static consumeLastBranchClientUpdate(): {
		removed: Array<{ core: RailCorePos; key: string }>;
		refreshed: Array<{ core: RailCorePos; key: string }>;
	} | null;

	static validateRailDeleteCore(
		world: World,
		core: TileEntityLargeRailCore,
	): string;
	static captureRailDelete(
		core: TileEntityLargeRailCore,
		selected: number[],
	): any;
	static removeRailDeleteCore(
		world: World,
		core: TileEntityLargeRailCore,
	): void;
	static createRailDeleteRecord(
		world: World,
		player: EntityPlayer,
		record: any,
		survivors: boolean,
	): Array<{ core: RailCorePos; key: string }> | null;
}
