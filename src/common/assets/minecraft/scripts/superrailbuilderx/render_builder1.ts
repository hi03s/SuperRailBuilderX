import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
import { SRBXVersionGuard } from "./SRBXVersionGuard";
import { SRBXCrossoverGeometry, SRBXCrossoverPlan } from "./SRBXCrossoverPlan";
import { SRBXCrossoverClient } from "./SRBXCrossoverClient";
import { SRBXSingleCrossoverSplit } from "./SRBXSingleCrossoverSplit";
import { SRBXToolWheel } from "./SRBXToolWheel";
import { SRBXAcceleratedRepeat } from "./SRBXAcceleratedRepeat";
import { SRBXEndpointAvailability } from "./SRBXEndpointAvailability";
import { SRBXToolGui } from "./SRBXToolGui";
import { SRBXBuilderSettingsGui } from "./SRBXBuilderSettingsGui";
import { SRBXTransitionRules } from "./SRBXTransitionRules";
import {
	SRBX_CURVE_TYPES,
	SRBX_RAIL_TYPES,
	builderSettingsText,
} from "./SRBXBuilderSettings";
import { SRBXRailBoundary } from "./SRBXRailBoundary";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { MCWrapperClient, NGTUtilClient } from "jp.ngt.ngtlib.util";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ModelSetVehicle } from "jp.ngt.rtm.modelpack.modelset";
import { ModelObject, Parts, VehiclePartsRenderer } from "jp.ngt.rtm.render";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailPosition } from "jp.ngt.rtm.rail.util";
import { ICommandSender } from "net.minecraft.command";
import { EntityPlayer } from "net.minecraft.entity.player";
import { ResourceLocation } from "net.minecraft.util";
import { System } from "java.lang";
import { WeakHashMap } from "java.util";
import { Mouse } from "org.lwjgl.input";
import { GL11 } from "org.lwjgl.opengl";
import { ErrorLogger } from "../lib_srbxtoolkit_1_0/lib_ErrorLogger";
import { SRBXInputManager as InputManager } from "./SRBXInputManager";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_srbxtoolkit_1_0/lib_RTMApiCompat";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import { NGTOBuilderUtilClient } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtilClient";
import {
	SRBXApiCompat,
	SRBXBuilderPoint,
	SRBXSourceRail,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXMath, SRBXVec3 } from "./SRBXMath";
import { SRBXBuilderGeometry, SRBXBuilderDesign } from "./SRBXBuilderGeometry";
import { Builder1Request } from "./server_builder1";
import { SRBXPatchBootstrap } from "../srbx_patch/bootstrap";

declare const renderer: VehiclePartsRenderer;

const ENDPOINT_SEARCH_RADIUS = 0.8;
const SELECTED_LINE_MODEL_LENGTH = 0.6225;
const DEFAULT_RAIL_HEIGHT = 1 / 16;
const MAX_CURVE_RADIUS = 10000;
const DEFAULT_VERTICAL_CURVE_RADIUS = 1000;
const VERTICAL_CURVE_RADIUS_STEP = 1000;
const KEY_REPEAT_DELAY_MS = 350;
const KEY_REPEAT_INTERVAL_MS = 75;
const GUI_TOOL_NAME = "レール生成A";
const GUI_TOOL_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_builder1.png",
);
const GUI_BUILDER2_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_builder2.png",
);
let builderB = false;
let crossoverBuilder = false;
const CROSSOVER_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_crossover_builder.png",
);
const CROSSOVER_NAMES = [
	"右片渡り / 右複線",
	"左片渡り / 右複線",
	"シーサス / 右複線",
	"右片渡り / 左複線",
	"左片渡り / 左複線",
	"シーサス / 左複線",
];
function dataKey(suffix: string): string {
	return (crossoverBuilder ? "crossoverBuilder" : "builder1") + suffix;
}
type BuilderState = {
	selected: SRBXBuilderPoint[];
	crossoverMode: number;
	crossoverSpacing: number;
	crossoverSource?: SRBXSourceRail;
	crossoverBase?: [SRBXBuilderPoint, SRBXBuilderPoint];
	lastCrossoverSource?: SRBXSourceRail;
	lastCrossoverBase?: [SRBXBuilderPoint, SRBXBuilderPoint];
	lastBuiltSelection: SRBXBuilderPoint[] | null;
	snapMode: "off" | "distance" | "block";
	snapAngleIndex: number;
	curveRadiusLocked: boolean;
	curveRadius: number;
	curveSide: number;
	radiusStraightStopped: boolean;
	designLength: number;
	lastFiniteRadius: number;
	curveType: number;
	designSpeed: number;
	railType: number;
	heightOffsetSixteenths: number;
	groundTargetY?: number;
	lengthRepeat: SRBXAcceleratedRepeat;
	radiusRepeat: SRBXAcceleratedRepeat;
	curveStartYaw: number | null;
	curveKeepSelectedEndpoints: boolean;
	slopePermil: number | null;
	verticalCurveRadius: number;
	keyRepeatAt: { [name: string]: number };
	awaitingResult: boolean;
	pendingAction: "create" | "undo" | null;
};

type RailCandidate = {
	point: SRBXBuilderPoint;
	distanceSquared: number;
};

let keys: InputManager;
let body: Parts;
let selectCursor: Parts;
let selectCursorMarker: Parts;
let snapCursorMarker: Parts;
let selectedCursor: Parts;
let selectedLine: Parts;
let cantLine: Parts;
let directionMarkers: Parts[];
let curvePanelRadius: Parts;
let curvePanelLeft: Parts;
let curvePanelRight: Parts;
let curvePanelMeter: Parts;
let curvePanelInfinity: Parts;
let curvePanelDigits: Parts[];
let slopePanelSlope: Parts;
let slopePanelPermil: Parts;
let slopePanelDigits: Parts[];
const snapAngles = [1, 5, 15];
const states: WeakHashMap<EntityVehicle, BuilderState> = new WeakHashMap();
const loggedScanErrors: { [key: string]: boolean } = {};

function init(par1: ModelSetVehicle, par2: ModelObject): void {
	SRBXStartupDiagnostics.mark("render_builder1", "init_begin");
	try {
		void par1;
		void par2;
		crossoverBuilder =
			String(par1.getConfig().getName()) ===
			"SuperRailBuilderX_CrossoverBuilder";
		builderB =
			crossoverBuilder ||
			String(par1.getConfig().getName()) === "SuperRailBuilderX_builder2";
		SRBXPatchBootstrap.start();
		keys = new InputManager(
			crossoverBuilder ? "crossover" : builderB ? "builder2" : "builder1",
		);
		keys.registerAction("help", "ヘルプを表示");
		keys.registerAction("exit", "ツールを終了");
		keys.registerAction("build", "レールを生成");
		if (builderB && !crossoverBuilder)
			keys.registerAction(
				"settings",
				builderSettingsText(
					"751f 6210 42 306e 8a2d 5b9a 753b 9762 3092 958b 304f",
				),
			);
		keys.registerAction(
			"clear",
			crossoverBuilder
				? "長さ・半径・間隔・高さと選択をリセット"
				: "選択を全解除",
		);
		keys.registerAction("reset", "全状態をリセット");
		keys.registerAction("snap", "スナップOFF→距離→ブロック");
		keys.registerAction("snapAngle", "距離スナップの角度を変更");
		keys.registerAction("radiusLock", "曲線半径固定ON/OFF");
		if (builderB && !crossoverBuilder)
			keys.registerAction(
				"curveQuickSettings",
				"生成Bの軌間・速度を簡易設定",
			);
		keys.registerAction("radiusIncrease", "曲線半径+1m");
		keys.registerAction("radiusDecrease", "曲線半径-1m");
		keys.registerAction("radiusIncreaseFast", "曲線半径+100m");
		keys.registerAction("radiusDecreaseFast", "曲線半径-100m");
		keys.registerAction("heightUp", "目標勾配+1‰");
		keys.registerAction("heightDown", "目標勾配-1‰");
		keys.registerAction("heightUpFine", "縦曲線半径+1000m");
		keys.registerAction("heightDownFine", "縦曲線半径-1000m");
		if (builderB) keys.registerAction("lengthDecrease", "生成長-0.1m");
		if (builderB)
			keys.registerAction(
				"lengthIncrease",
				"生成長+0.1m（長押しで加速）",
			);
		keys.registerAction("startHeightUp", "始点選択高さ+1/16m");
		keys.registerAction("startHeightDown", "始点選択高さ-1/16m");
		keys.registerAction("startHeightUpFast", "始点選択高さ+1m");
		keys.registerAction("startHeightDownFast", "始点選択高さ-1m");
		if (builderB)
			keys.registerAction(
				"lengthDecreaseFast",
				"生成長-10m（長押しで加速）",
			);
		if (builderB)
			keys.registerAction(
				"lengthIncreaseFast",
				"生成長+10m（長押しで加速）",
			);
		if (!crossoverBuilder)
			keys.registerAction("slopeGroundAlign", "0‰側を地上レール高へ延長");
		if (!crossoverBuilder)
			keys.registerAction("undo", "直前の生成を取り消す");
		body = renderer.registerParts(new Parts("body"));
		selectCursor = renderer.registerParts(new Parts("selectCursor"));
		selectCursorMarker = renderer.registerParts(
			new Parts("selectCursorMarker"),
		);
		snapCursorMarker = renderer.registerParts(
			new Parts("snapCursorMarker"),
		);
		selectedCursor = renderer.registerParts(new Parts("selectedCursor"));
		selectedLine = renderer.registerParts(new Parts("selectedLine"));
		cantLine = renderer.registerParts(new Parts("cantLine"));
		directionMarkers = [];
		for (let i = 0; i < 8; i++)
			directionMarkers.push(
				renderer.registerParts(new Parts(`marker${i}`)),
			);
		curvePanelRadius = renderer.registerParts(
			new Parts("curvePanel_Radius"),
		);
		curvePanelLeft = renderer.registerParts(new Parts("curvePanel_L"));
		curvePanelRight = renderer.registerParts(new Parts("curvePanel_R"));
		curvePanelMeter = renderer.registerParts(new Parts("curvePanel_m"));
		curvePanelInfinity = renderer.registerParts(
			new Parts("curvePanel_infinity"),
		);
		curvePanelDigits = [];
		slopePanelDigits = [];
		for (let i = 0; i <= 9; i++) {
			curvePanelDigits.push(
				renderer.registerParts(new Parts(`curvePanel_${i}`)),
			);
			slopePanelDigits.push(
				renderer.registerParts(new Parts(`slopePanel_${i}`)),
			);
		}
		slopePanelSlope = renderer.registerParts(new Parts("slopePanel_slope"));
		slopePanelPermil = renderer.registerParts(
			new Parts("slopePanel_permil"),
		);
	} catch (error) {
		SRBXStartupDiagnostics.failed("render_builder1", error);
		throw error;
	}
	SRBXStartupDiagnostics.mark("render_builder1", "init_complete");
}

function createDefaultState(): BuilderState {
	return {
		selected: [],
		crossoverMode: 0,
		crossoverSpacing: 4,
		lastBuiltSelection: null,
		snapMode: "off",
		snapAngleIndex: 1,
		curveRadiusLocked: builderB,
		curveRadius: MAX_CURVE_RADIUS,
		curveSide: 1,
		radiusStraightStopped: false,
		designLength: crossoverBuilder ? 60 : 40,
		lastFiniteRadius: 1000,
		curveType: 0,
		designSpeed: 100,
		railType: 0,
		heightOffsetSixteenths: 0,
		lengthRepeat: new SRBXAcceleratedRepeat(),
		radiusRepeat: new SRBXAcceleratedRepeat(),
		curveStartYaw: null,
		curveKeepSelectedEndpoints: false,
		slopePermil: 0,
		verticalCurveRadius: DEFAULT_VERTICAL_CURVE_RADIUS,
		keyRepeatAt: {},
		awaitingResult: false,
		pendingAction: null,
	};
}

function getState(entity: EntityVehicle): BuilderState {
	let state = states.get(entity);
	if (!state) {
		state = createDefaultState();
		states.put(entity, state);
	}
	return state;
}

function resetState(state: BuilderState): void {
	const reset = createDefaultState();
	const lastBuiltSelection = state.lastBuiltSelection;
	state.selected = reset.selected;
	state.crossoverMode = reset.crossoverMode;
	state.crossoverSpacing = reset.crossoverSpacing;
	state.crossoverSource = undefined;
	state.crossoverBase = undefined;
	state.lastBuiltSelection = lastBuiltSelection;
	state.snapMode = reset.snapMode;
	state.snapAngleIndex = reset.snapAngleIndex;
	state.curveRadiusLocked = reset.curveRadiusLocked;
	state.curveRadius = reset.curveRadius;
	state.curveSide = reset.curveSide;
	state.radiusStraightStopped = reset.radiusStraightStopped;
	state.designLength = reset.designLength;
	state.lastFiniteRadius = reset.lastFiniteRadius;
	state.curveType = reset.curveType;
	state.designSpeed = reset.designSpeed;
	state.railType = reset.railType;
	state.heightOffsetSixteenths = reset.heightOffsetSixteenths;
	state.groundTargetY = undefined;
	state.lengthRepeat = reset.lengthRepeat;
	state.radiusRepeat = reset.radiusRepeat;
	state.curveStartYaw = reset.curveStartYaw;
	state.curveKeepSelectedEndpoints = reset.curveKeepSelectedEndpoints;
	state.slopePermil = reset.slopePermil;
	state.verticalCurveRadius = reset.verticalCurveRadius;
	state.keyRepeatAt = reset.keyRepeatAt;
	state.awaitingResult = reset.awaitingResult;
	state.pendingAction = reset.pendingAction;
}

function copyPoint(point: SRBXBuilderPoint): SRBXBuilderPoint {
	return {
		kind: point.kind,
		position: [point.position[0], point.position[1], point.position[2]],
		direction: point.direction,
		anchorYaw: point.anchorYaw,
		anchorPitch: point.anchorPitch,
		anchorLength: point.anchorLength,
		anchorLengthVertical: point.anchorLengthVertical,
		markerPosition: [
			point.markerPosition[0],
			point.markerPosition[1],
			point.markerPosition[2],
		],
		curveRadius: point.curveRadius,
		ownerBlock: point.ownerBlock
			? [point.ownerBlock[0], point.ownerBlock[1], point.ownerBlock[2]]
			: undefined,
		slopeTarget: point.slopeTarget,
		verticalCurveRadius: point.verticalCurveRadius,
		verticalProfile: point.verticalProfile,
		core: point.core
			? [point.core[0], point.core[1], point.core[2]]
			: undefined,
		index: point.index,
	};
}

function getFreeCursorPosition(
	partialTicks: number,
	state: BuilderState,
): SRBXVec3 | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(partialTicks);
	if (!looking) return null;
	const startHeightOffset =
		state.selected.length === 0
			? (state.heightOffsetSixteenths || 0) / 16
			: 0;
	// Snap the support surface on the world grid, retaining the normal rail height.
	// Block mode bypasses endpoint pitch and polar angle/distance snapping.
	if (state.snapMode === "block") {
		const position = SRBXMath.roundPosition(
			[looking.posX, looking.posY, looking.posZ],
			0.5,
		);
		position[1] += DEFAULT_RAIL_HEIGHT + startHeightOffset;
		const start = state.selected.length > 0 ? state.selected[0] : null;
		if (start && start.kind === "free" && !builderB)
			position[1] =
				start.position[1] +
				(SRBXMath.horizontalDistance(start.position, position) *
					(state.slopePermil || 0)) /
					1000;
		return position;
	}
	const raw = [
		looking.posX,
		looking.posY + DEFAULT_RAIL_HEIGHT + startHeightOffset,
		looking.posZ,
	] as SRBXVec3;
	const freeStart =
		state.selected.length > 0 &&
		state.selected[0].kind === "free" &&
		!builderB
			? state.selected[0]
			: null;
	if (freeStart)
		raw[1] =
			freeStart.position[1] +
			(SRBXMath.horizontalDistance(freeStart.position, raw) *
				(state.slopePermil || 0)) /
				1000;
	let result: SRBXVec3;
	if (state.snapMode === "off") result = SRBXMath.roundPosition(raw, 0.001);
	else {
		const start = state.selected.length > 0 ? state.selected[0] : null;
		if (!start || start.kind !== "free") {
			result = SRBXMath.roundPosition(
				[looking.posX, looking.posY, looking.posZ],
				0.5,
			);
			result[1] += DEFAULT_RAIL_HEIGHT + startHeightOffset;
		} else {
			const distance = SRBXMath.distance(start.position, raw);
			if (distance < 0.001) result = copyPoint(start).position;
			else {
				const horizontal = SRBXMath.horizontalDistance(
					start.position,
					raw,
				);
				const pitch =
					(Math.atan2(raw[1] - start.position[1], horizontal) * 180) /
					Math.PI;
				const yaw = SRBXMath.snapDegrees(
					SRBXMath.horizontalYaw(start.position, raw),
					snapAngles[state.snapAngleIndex],
				);
				result = SRBXMath.pointAtYawPitchDistance(
					start.position,
					yaw,
					pitch,
					SRBXMath.roundToStep(distance, 0.5),
				);
			}
		}
	}
	const start = state.selected.length === 1 ? state.selected[0] : null;
	if (start && start.kind === "rail") {
		const horizontal = SRBXMath.horizontalDistance(start.position, result);
		result[1] =
			start.position[1] +
			horizontal * Math.tan((start.anchorPitch * Math.PI) / 180);
	} else if (freeStart)
		result[1] =
			freeStart.position[1] +
			(SRBXMath.horizontalDistance(freeStart.position, result) *
				(state.slopePermil || 0)) /
				1000;
	return SRBXMath.roundPosition(result, 0.0005);
}

function freeMarkerPosition(position: SRBXVec3): SRBXVec3 {
	return [
		Math.floor(position[0]) + 0.5,
		Math.floor(position[1]) + DEFAULT_RAIL_HEIGHT,
		Math.floor(position[2]) + 0.5,
	];
}

function markerPositionForDirection(
	position: SRBXVec3,
	direction: number,
): SRBXVec3 {
	return SRBXMath.markerBlockDisplayPosition(
		position,
		direction,
		DEFAULT_RAIL_HEIGHT,
	);
}

function ownerBlockForDirection(
	position: SRBXVec3,
	direction: number,
): [number, number, number] {
	const marker = markerPositionForDirection(position, direction);
	return [
		Math.floor(marker[0]),
		Math.floor(position[1] - DEFAULT_RAIL_HEIGHT + 0.000001),
		Math.floor(marker[2]),
	];
}

function updateFreePointMarker(point: SRBXBuilderPoint): void {
	if (point.kind !== "free") return;
	if (SRBXApiCompat.requiresRailBoundarySnap()) {
		point.position = SRBXRailBoundary.snap(
			point.position,
			point.anchorYaw,
			point.anchorPitch,
		);
		point.direction = SRBXRailBoundary.direction(
			point.position,
			point.anchorYaw,
		);
		point.ownerBlock = SRBXRailBoundary.owner(
			point.position,
			point.anchorYaw,
		);
		point.markerPosition = [
			point.ownerBlock[0] + 0.5,
			point.position[1],
			point.ownerBlock[2] + 0.5,
		];
		return;
	}
	point.ownerBlock = ownerBlockForDirection(point.position, point.direction);
	point.markerPosition = markerPositionForDirection(
		point.position,
		point.direction,
	);
}

function logScanErrorOnce(
	phase: string,
	x: number,
	y: number,
	z: number,
	error: unknown,
): void {
	const key = `${phase}:${x},${y},${z}`;
	if (loggedScanErrors[key]) return;
	loggedScanErrors[key] = true;
	ErrorLogger.log("SuperRailBuilderX builder1", phase, error, { x, y, z });
}

function findRailCandidate(
	entity: EntityVehicle,
	partialTicks: number,
): SRBXBuilderPoint | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(partialTicks);
	if (!looking) return null;
	const world = SRBXApiCompat.getWorld(entity);
	const loadedCores = SRBXApiCompat.getLoadedRailCores(
		world,
		looking.posX,
		looking.posZ,
		2,
	);
	const seen: { [key: string]: boolean } = {};
	let nearest: RailCandidate | null = null;
	const centerX = Math.floor(looking.posX);
	const centerY = Math.floor(looking.posY);
	const centerZ = Math.floor(looking.posZ);
	for (let x = centerX - 2; x <= centerX + 2; x++) {
		for (let y = centerY - 2; y <= centerY + 2; y++) {
			for (let z = centerZ - 2; z <= centerZ + 2; z++) {
				let phase = "getTileEntity";
				try {
					const tile = SRBXApiCompat.getTileEntity(world, x, y, z);
					if (!(tile instanceof TileEntityLargeRailBase)) continue;
					phase = "getRailCore";
					const core = tile.getRailCore();
					if (!core) continue;
					phase = "getRailPositionCandidateKey";
					const railKey =
						SRBXApiCompat.getRailPositionCandidateKey(core);
					if (seen[railKey]) continue;
					seen[railKey] = true;
					phase = "getRailPositionUnsupportedReason";
					const unsupported =
						SRBXApiCompat.getRailPositionUnsupportedReason(core);
					if (unsupported !== "" && unsupported !== "switch")
						continue;
					phase = "getEditableRailPositions";
					const positions =
						SRBXApiCompat.getEditableRailPositions(core);
					const corePos = SRBXApiCompat.getRailCorePos(core);
					if (!positions) continue;
					for (let index = 0; index < positions.length; index++) {
						const rp = positions[index] as RailPosition;
						if (!rp) continue;
						if (
							SRBXApiCompat.requiresRailBoundarySnap() &&
							!SRBXRailBoundary.isBoundary(
								[rp.posX, rp.posY, rp.posZ],
								SRBXApiCompat.getHorizontalAnchorYaw(rp),
							)
						)
							continue;
						const dx = rp.posX - looking.posX;
						const dy = rp.posY - looking.posY;
						const dz = rp.posZ - looking.posZ;
						const distanceSquared = dx * dx + dy * dy + dz * dz;
						if (
							distanceSquared >
							ENDPOINT_SEARCH_RADIUS * ENDPOINT_SEARCH_RADIUS
						)
							continue;
						if (
							!SRBXEndpointAvailability.isAvailable(
								world,
								core,
								rp,
								loadedCores,
							)
						)
							continue;
						if (
							!nearest ||
							distanceSquared < nearest.distanceSquared
						) {
							nearest = {
								distanceSquared,
								point: {
									kind: "rail",
									position: [rp.posX, rp.posY, rp.posZ],
									direction: (rp.direction + 4) & 7,
									anchorYaw: SRBXMath.normalizeDegrees(
										SRBXApiCompat.getHorizontalAnchorYaw(
											rp,
										) + 180,
									),
									anchorPitch:
										-SRBXApiCompat.getRailPositionAnchorPitch(
											rp,
										),
									anchorLength: 0,
									markerPosition:
										SRBXApiCompat.getRailPositionConnectionMarkerPosition(
											rp,
										),
									core: corePos,
									index,
								},
							};
						}
					}
				} catch (error) {
					logScanErrorOnce(phase, x, y, z, error);
				}
			}
		}
	}
	return nearest ? nearest.point : null;
}

function getHoverPoint(
	entity: EntityVehicle,
	partialTicks: number,
	state: BuilderState,
): SRBXBuilderPoint | null {
	const rail = findRailCandidate(entity, partialTicks);
	if (rail)
		return crossoverBuilder && Math.abs(rail.anchorPitch) > 0.0001
			? null
			: rail;
	if (crossoverBuilder) {
		const base = SRBXCrossoverClient.base(entity, partialTicks);
		if (base) return base.points[0];
	}
	const position = getFreeCursorPosition(partialTicks, state);
	if (!position) return null;
	if (
		!builderB &&
		state.curveRadiusLocked &&
		!state.curveKeepSelectedEndpoints &&
		state.selected.length === 1
	) {
		const start = state.selected[0];
		const directYaw = SRBXMath.horizontalYaw(start.position, position);
		const startYaw =
			start.kind === "rail"
				? start.anchorYaw
				: state.curveStartYaw === null
					? directYaw
					: state.curveStartYaw;
		const side =
			SRBXMath.relativeDegrees(directYaw, startYaw) <= 0 ? 1 : -1;
		const curve = SRBXMath.continueCircularCurve(
			start.position,
			startYaw,
			state.curveRadius * side,
			SRBXMath.horizontalDistance(start.position, position),
		);
		position[0] = curve.position[0];
		position[2] = curve.position[2];
	}
	return {
		kind: "free",
		position,
		direction: 0,
		anchorYaw: 0,
		anchorPitch: 0,
		anchorLength: 0,
		markerPosition: freeMarkerPosition(position),
	};
}

function orientPair(
	startSource: SRBXBuilderPoint,
	endSource: SRBXBuilderPoint,
	state?: BuilderState,
): [SRBXBuilderPoint, SRBXBuilderPoint] {
	const start = copyPoint(startSource);
	const end = copyPoint(endSource);
	start.curveRadius = undefined;
	end.curveRadius = undefined;
	if (start.kind === "free" && end.kind === "free") {
		const yaw = SRBXMath.horizontalYaw(start.position, end.position);
		const horizontal = SRBXMath.horizontalDistance(
			start.position,
			end.position,
		);
		const pitch =
			(Math.atan2(end.position[1] - start.position[1], horizontal) *
				180) /
			Math.PI;
		start.anchorYaw = yaw;
		start.anchorPitch = pitch;
		start.direction = SRBXMath.directionFromYaw(yaw);
		end.anchorYaw = SRBXMath.normalizeDegrees(yaw + 180);
		end.anchorPitch = -pitch;
		end.direction = SRBXMath.directionFromYaw(end.anchorYaw);
		start.anchorLength =
			SRBXMath.horizontalDistance(start.position, end.position) / 3;
		end.anchorLength = start.anchorLength;
		start.markerPosition = markerPositionForDirection(
			start.position,
			start.direction,
		);
		end.markerPosition = markerPositionForDirection(
			end.position,
			end.direction,
		);
		if (
			state &&
			state.curveRadiusLocked &&
			!state.curveKeepSelectedEndpoints &&
			state.curveRadius < MAX_CURVE_RADIUS &&
			state.curveStartYaw !== null
		) {
			const directYaw = SRBXMath.horizontalYaw(
				start.position,
				end.position,
			);
			const radiusSign =
				SRBXMath.relativeDegrees(directYaw, state.curveStartYaw) <= 0
					? 1
					: -1;
			const radius = state.curveRadius * radiusSign;
			const chord = SRBXMath.horizontalDistance(
				start.position,
				end.position,
			);
			const angle =
				(2 *
					Math.asin(Math.min(1, chord / (2 * state.curveRadius))) *
					180) /
				Math.PI;
			start.anchorYaw = state.curveStartYaw;
			end.anchorYaw = SRBXMath.normalizeDegrees(
				state.curveStartYaw - angle * radiusSign + 180,
			);
			start.direction = SRBXMath.directionFromYaw(start.anchorYaw);
			end.direction = SRBXMath.directionFromYaw(end.anchorYaw);
			start.anchorLength = SRBXMath.circularAnchorLength(radius, angle);
			end.anchorLength = start.anchorLength;
			start.curveRadius = radius;
			start.markerPosition = markerPositionForDirection(
				start.position,
				start.direction,
			);
			end.markerPosition = markerPositionForDirection(
				end.position,
				end.direction,
			);
		}
	} else if (start.kind === "rail" && end.kind === "rail") {
		start.anchorLength = SRBXMath.fixedPairAnchorLength(
			start.position,
			start.anchorYaw,
			start.anchorPitch,
			end.position,
			end.anchorYaw,
			end.anchorPitch,
		);
		end.anchorLength = start.anchorLength;
		const startControl = SRBXMath.pointAtYawPitchDistance(
			start.position,
			start.anchorYaw,
			start.anchorPitch,
			start.anchorLength,
		);
		const endControl = SRBXMath.pointAtYawPitchDistance(
			end.position,
			end.anchorYaw,
			end.anchorPitch,
			end.anchorLength,
		);
		const radius = SRBXMath.approximateBezierRadius(
			start.position,
			startControl,
			endControl,
			end.position,
		);
		if (isFinite(radius)) start.curveRadius = radius;
	} else {
		const fixed = start.kind === "rail" ? start : end;
		const free = start.kind === "free" ? start : end;
		const circular = SRBXMath.circularConnection(
			fixed.position,
			fixed.anchorYaw,
			fixed.anchorPitch,
			free.position,
		);
		fixed.anchorLength = circular.anchorLength;
		free.anchorYaw = circular.freeYaw;
		free.anchorPitch = circular.freePitch;
		free.anchorLength = circular.anchorLength;
		free.direction = SRBXMath.directionFromYaw(free.anchorYaw);
		free.markerPosition = markerPositionForDirection(
			free.position,
			free.direction,
		);
		if (isFinite(circular.radius))
			start.curveRadius =
				fixed === start ? circular.radius : -circular.radius;
	}
	if (
		SRBXApiCompat.requiresRailBoundarySnap() &&
		!(start.kind === "rail" && end.kind === "rail")
	) {
		const locked =
			state &&
			state.curveRadiusLocked &&
			!state.curveKeepSelectedEndpoints &&
			state.curveRadius < MAX_CURVE_RADIUS;
		const origin =
			start.kind === "rail" ? start : end.kind === "rail" ? end : start;
		const free = origin === start ? end : start;
		if (origin.kind === "free") {
			if (locked && state && state.curveStartYaw !== null)
				origin.anchorYaw = state.curveStartYaw;
			updateFreePointMarker(origin);
		}
		const magnitude =
			locked && state
				? state.curveRadius
				: Math.abs(
						start.curveRadius === undefined
							? Infinity
							: start.curveRadius,
					);
		if (isFinite(magnitude) && magnitude < MAX_CURVE_RADIUS) {
			const side =
				SRBXMath.relativeDegrees(
					SRBXMath.horizontalYaw(origin.position, free.position),
					origin.anchorYaw,
				) <= 0
					? 1
					: -1;
			const radius = magnitude * side;
			const chord = SRBXMath.horizontalDistance(
				origin.position,
				free.position,
			);
			const arcLength =
				2 * magnitude * Math.asin(Math.min(1, chord / (2 * magnitude)));
			const boundary = SRBXRailBoundary.findCircularBoundary(
				origin.position,
				origin.anchorYaw,
				radius,
				arcLength,
			);
			if (boundary) {
				const oldY = free.position[1];
				free.position = boundary.position;
				free.position[1] =
					arcLength > 0.000001
						? origin.position[1] +
							((oldY - origin.position[1]) * boundary.arcLength) /
								arcLength
						: oldY;
				free.anchorYaw = SRBXMath.normalizeDegrees(
					boundary.endYaw + 180,
				);
				origin.anchorLength = SRBXMath.circularAnchorLength(
					radius,
					boundary.angle,
				);
				free.anchorLength = origin.anchorLength;
				if (origin.kind === "free") {
					origin.anchorPitch =
						(Math.atan2(
							free.position[1] - origin.position[1],
							SRBXMath.horizontalDistance(
								origin.position,
								free.position,
							),
						) *
							180) /
						Math.PI;
					free.anchorPitch = -origin.anchorPitch;
				} else {
					const circular = SRBXMath.circularConnection(
						origin.position,
						origin.anchorYaw,
						origin.anchorPitch,
						free.position,
					);
					free.anchorPitch = circular.freePitch;
				}
				start.curveRadius = origin === start ? radius : -radius;
			} else if (locked) {
				start.curveRadius = undefined;
			}
		}
	}
	const beforeBoundaryStart = start.position.slice(0) as SRBXVec3;
	const beforeBoundaryEnd = end.position.slice(0) as SRBXVec3;
	updateFreePointMarker(start);
	updateFreePointMarker(end);
	if (
		SRBXApiCompat.requiresRailBoundarySnap() &&
		state &&
		state.curveRadiusLocked &&
		!state.curveKeepSelectedEndpoints &&
		(SRBXMath.distance(beforeBoundaryStart, start.position) > 0.000001 ||
			SRBXMath.distance(beforeBoundaryEnd, end.position) > 0.000001)
	) {
		start.curveRadius = undefined;
		end.curveRadius = undefined;
	}
	if (state && start.kind === "free" && end.kind === "free") {
		SRBXBuilderGeometry.straightSlope(start, end, state.slopePermil || 0);
		updateFreePointMarker(start);
		updateFreePointMarker(end);
	}
	if (state && state.slopePermil !== null) {
		const pitch = SRBXMath.pitchFromPermil(state.slopePermil);
		if (start.kind === "rail" && end.kind === "free") {
			end.anchorPitch = -pitch;
			end.slopeTarget = true;
			end.verticalCurveRadius = state.verticalCurveRadius;
		}
		if (start.kind === "free" && end.kind === "rail") {
			start.anchorPitch = pitch;
			start.slopeTarget = true;
			start.verticalCurveRadius = state.verticalCurveRadius;
		}
		const verticalSegments = SRBXMath.planVerticalRailSegments(
			start,
			end,
			SRBXApiCompat.requiresRailBoundarySnap(),
		);
		if (verticalSegments.length === 0) return [start, end];
		const plannedStart = verticalSegments[0][0];
		const plannedEnd = verticalSegments[verticalSegments.length - 1][1];
		// Keep the unsplit horizontal cubic: preview and server split it later.
		// The outer anchors of the split pieces are not the original anchors.
		plannedStart.anchorLength = start.anchorLength;
		plannedEnd.anchorLength = end.anchorLength;
		return [plannedStart, plannedEnd];
	}
	return [start, end];
}

function renderAt(
	entity: EntityVehicle,
	partialTicks: number,
	position: SRBXVec3,
	parts: Parts,
): void {
	const entityPos = NGTOBuilderUtilClient.getInterpolatedPos(
		entity,
		partialTicks,
	);
	GL11.glPushMatrix();
	GL11.glTranslatef(
		position[0] - entityPos[0],
		position[1] - entityPos[1],
		position[2] - entityPos[2],
	);
	parts.render(renderer);
	GL11.glPopMatrix();
}

function renderPossibleMarkerPositions(
	entity: EntityVehicle,
	partialTicks: number,
	point: SRBXBuilderPoint,
): void {
	if (point.kind === "rail") {
		renderAt(entity, partialTicks, point.markerPosition, snapCursorMarker);
		return;
	}
	const seen: { [key: string]: boolean } = {};
	for (let direction = 0; direction < 8; direction++) {
		const position = markerPositionForDirection(point.position, direction);
		const key = `${position[0]},${position[1]},${position[2]}`;
		if (seen[key]) continue;
		seen[key] = true;
		renderAt(entity, partialTicks, position, selectCursorMarker);
	}
}

function renderSelectedPoint(
	entity: EntityVehicle,
	partialTicks: number,
	point: SRBXBuilderPoint,
): void {
	renderAt(entity, partialTicks, point.position, selectedCursor);
	const direction = point.direction & 7;
	renderAt(
		entity,
		partialTicks,
		point.markerPosition,
		directionMarkers[direction],
	);
}

function renderLine(
	entity: EntityVehicle,
	partialTicks: number,
	start: SRBXVec3,
	end: SRBXVec3,
): void {
	const length = SRBXMath.distance(start, end);
	if (length < 0.001) return;
	const entityPos = NGTOBuilderUtilClient.getInterpolatedPos(
		entity,
		partialTicks,
	);
	const dx = end[0] - start[0];
	const dy = end[1] - start[1];
	const dz = end[2] - start[2];
	const horizontal = Math.sqrt(dx * dx + dz * dz);
	const yaw = (Math.atan2(dx, dz) * 180) / Math.PI;
	const pitch = (-Math.atan2(dy, horizontal) * 180) / Math.PI;
	GL11.glPushMatrix();
	GL11.glTranslatef(
		(start[0] + end[0]) / 2 - entityPos[0],
		(start[1] + end[1]) / 2 - entityPos[1],
		(start[2] + end[2]) / 2 - entityPos[2],
	);
	GL11.glRotatef(yaw, 0, 1, 0);
	GL11.glRotatef(pitch, 1, 0, 0);
	GL11.glScalef(1, 1, length / SELECTED_LINE_MODEL_LENGTH);
	selectedLine.render(renderer);
	GL11.glPopMatrix();
}

function renderBezierSegment(
	entity: EntityVehicle,
	partialTicks: number,
	start: SRBXBuilderPoint,
	end: SRBXBuilderPoint,
): number {
	const startHorizontalControl = SRBXMath.pointAtYawPitchDistance(
		start.position,
		start.anchorYaw,
		0,
		start.anchorLength,
	);
	const endHorizontalControl = SRBXMath.pointAtYawPitchDistance(
		end.position,
		end.anchorYaw,
		0,
		end.anchorLength,
	);
	const startVerticalLength =
		start.anchorLengthVertical === undefined
			? start.anchorLength
			: start.anchorLengthVertical;
	const endVerticalLength =
		end.anchorLengthVertical === undefined
			? end.anchorLength
			: end.anchorLengthVertical;
	const startControl: SRBXVec3 = [
		startHorizontalControl[0],
		start.position[1] +
			Math.sin((start.anchorPitch * Math.PI) / 180) * startVerticalLength,
		startHorizontalControl[2],
	];
	const endControl: SRBXVec3 = [
		endHorizontalControl[0],
		end.position[1] +
			Math.sin((end.anchorPitch * Math.PI) / 180) * endVerticalLength,
		endHorizontalControl[2],
	];
	const split = Math.max(
		8,
		Math.min(
			96,
			Math.ceil(SRBXMath.distance(start.position, end.position) * 2),
		),
	);
	let previous = start.position;
	let length = 0;
	for (let i = 1; i <= split; i++) {
		const current = SRBXMath.cubicBezierPoint(
			start.position,
			startControl,
			endControl,
			end.position,
			i / split,
		);
		renderLine(entity, partialTicks, previous, current);
		length += SRBXMath.distance(previous, current);
		previous = current;
	}
	return length;
}

function boundaryPlanError(
	start: SRBXBuilderPoint,
	end: SRBXBuilderPoint,
	state: BuilderState,
): string {
	if (!SRBXApiCompat.requiresRailBoundarySnap()) return "";
	if (
		state.curveRadiusLocked &&
		!state.curveKeepSelectedEndpoints &&
		state.curveRadius < MAX_CURVE_RADIUS &&
		start.curveRadius === undefined
	)
		return "境界への補正で固定半径を維持できません。端点位置を変更するか、半径固定を解除してください。";
	if (
		state.curveRadiusLocked &&
		!state.curveKeepSelectedEndpoints &&
		state.curveRadius < MAX_CURVE_RADIUS
	) {
		const side =
			SRBXMath.relativeDegrees(
				SRBXMath.horizontalYaw(start.position, end.position),
				start.anchorYaw,
			) <= 0
				? 1
				: -1;
		const expected = SRBXMath.continueCircularCurve(
			start.position,
			start.anchorYaw,
			state.curveRadius * side,
			2 *
				state.curveRadius *
				Math.asin(
					Math.min(
						1,
						SRBXMath.horizontalDistance(
							start.position,
							end.position,
						) /
							(2 * state.curveRadius),
					),
				),
		);
		if (
			SRBXMath.horizontalDistance(expected.position, end.position) > 0.001
		)
			return "境界端点と固定半径の円弧が一致しません。端点位置を変更するか、半径固定を解除してください。";
	}
	const segments = SRBXMath.planVerticalRailSegments(
		start,
		end,
		SRBXApiCompat.requiresRailBoundarySnap(),
	);
	if (!segments.length)
		return "境界へ補正すると縦曲線の区間が短すぎます。端点位置を変更してください。";
	if (segments.length === 0)
		return "境界への補正で縦曲線の区間が短くなりすぎます。位置・勾配・縦曲線半径を変更してください。";
	for (let i = 0; i < segments.length; i++) {
		for (let j = 0; j < 2; j++) {
			const p = segments[i][j];
			if (!SRBXRailBoundary.isBoundary(p.position, p.anchorYaw))
				return "縦曲線の端点または途中の接続点がブロック境界にありません。位置・勾配・縦曲線半径を変更してください。";
		}
	}
	return "";
}

function renderBezier(
	entity: EntityVehicle,
	partialTicks: number,
	start: SRBXBuilderPoint,
	end: SRBXBuilderPoint,
): number {
	const segments = SRBXMath.planVerticalRailSegments(
		start,
		end,
		SRBXApiCompat.requiresRailBoundarySnap(),
	);
	let length = 0;
	for (let i = 0; i < segments.length; i++)
		length += renderBezierSegment(
			entity,
			partialTicks,
			segments[i][0],
			segments[i][1],
		);
	if (segments.length > 1) {
		const split = segments[0][1];
		const entityPosition = NGTOBuilderUtilClient.getInterpolatedPos(
			entity,
			partialTicks,
		);
		GL11.glPushMatrix();
		GL11.glTranslatef(
			split.position[0] - entityPosition[0],
			split.position[1] - entityPosition[1],
			split.position[2] - entityPosition[2],
		);
		GL11.glRotatef(split.anchorYaw, 0, 1, 0);
		cantLine.render(renderer);
		GL11.glPopMatrix();
	}
	return length;
}

function orientPanelToPlayer(
	entity: EntityVehicle,
	partialTicks: number,
	position: SRBXVec3,
): void {
	const entityPosition = NGTOBuilderUtilClient.getInterpolatedPos(
		entity,
		partialTicks,
	);
	const horizontal = SRBXMath.horizontalDistance(position, entityPosition);
	const pitch =
		(Math.atan2(entityPosition[1] - position[1], horizontal) * 180) /
		Math.PI;
	GL11.glTranslatef(
		position[0] - entityPosition[0],
		position[1] - entityPosition[1],
		position[2] - entityPosition[2],
	);
	GL11.glRotatef(
		SRBXMath.horizontalYaw(position, entityPosition) + 180,
		0,
		1,
		0,
	);
	GL11.glRotatef(pitch, 1, 0, 0);
}

function renderRadiusPanelAt(
	entity: EntityVehicle,
	partialTicks: number,
	position: SRBXVec3,
	radius: number,
): void {
	GL11.glPushMatrix();
	orientPanelToPlayer(entity, partialTicks, position);
	if (!isFinite(radius) || Math.abs(radius) >= MAX_CURVE_RADIUS) {
		curvePanelRadius.render(renderer);
		curvePanelInfinity.render(renderer);
		curvePanelMeter.render(renderer);
		GL11.glPopMatrix();
		return;
	}
	const digits = String(Math.floor(Math.abs(radius)));
	GL11.glTranslatef((digits.length - 1) / 2, 0, 0);
	for (let i = 0; i < digits.length; i++) {
		const digit = Number(digits.substring(i, i + 1));
		GL11.glPushMatrix();
		GL11.glTranslatef(-i, 0, 0);
		curvePanelDigits[digit].render(renderer);
		if (i === 0) {
			curvePanelRadius.render(renderer);
			if (radius > 0) curvePanelRight.render(renderer);
			if (radius < 0) curvePanelLeft.render(renderer);
		}
		if (i === digits.length - 1) curvePanelMeter.render(renderer);
		GL11.glPopMatrix();
	}
	GL11.glPopMatrix();
}

function renderCurveRadius(
	entity: EntityVehicle,
	partialTicks: number,
	start: SRBXBuilderPoint,
	end: SRBXBuilderPoint,
): void {
	const radius = start.curveRadius;
	if (radius === undefined || !isFinite(radius)) return;
	const startControl = SRBXMath.pointAtYawPitchDistance(
		start.position,
		start.anchorYaw,
		start.anchorPitch,
		start.anchorLength,
	);
	const endControl = SRBXMath.pointAtYawPitchDistance(
		end.position,
		end.anchorYaw,
		end.anchorPitch,
		end.anchorLength,
	);
	const panelPosition = SRBXMath.cubicBezierPoint(
		start.position,
		startControl,
		endControl,
		end.position,
		0.5,
	);
	renderRadiusPanelAt(entity, partialTicks, panelPosition, radius);
}

function renderSlopePanelAt(
	entity: EntityVehicle,
	partialTicks: number,
	point: SRBXBuilderPoint,
): void {
	const digits = String(
		Math.round(Math.abs(SRBXMath.permilFromPitch(point.anchorPitch))),
	);
	GL11.glPushMatrix();
	orientPanelToPlayer(entity, partialTicks, point.position);
	GL11.glTranslatef((digits.length - 1) / 2, 1, 0);
	for (let i = 0; i < digits.length; i++) {
		const digit = Number(digits.substring(i, i + 1));
		GL11.glPushMatrix();
		GL11.glTranslatef(-i, 0, 0);
		slopePanelDigits[digit].render(renderer);
		if (i === 0) slopePanelSlope.render(renderer);
		if (i === digits.length - 1) slopePanelPermil.render(renderer);
		GL11.glPopMatrix();
	}
	GL11.glPopMatrix();
}

function sendRequest(
	entity: EntityVehicle,
	state: BuilderState,
	request:
		| Builder1Request
		| { action: "create"; plan: SRBXCrossoverPlan }
		| { action: "undo" },
): void {
	const dataMap = entity.getResourceState().getDataMap();
	if (!SRBXVersionGuard.send(dataMap, dataKey("Request"), request)) return;
	dataMap.setString(dataKey("Result"), "waiting", 1);
	state.awaitingResult = true;
	state.pendingAction = request.action;
}

function showHelp(sender: ICommandSender): void {
	if (crossoverBuilder) {
		const lines = [
			"--- SuperRailBuilderX 渡り線生成 ---",
			"[右クリック] 自由始点・未接続端点、または水平な既設レールを選択",
			"[左クリック] 選択を解除",
			keys.label("build") + " 渡り線を生成",
			keys.label("radiusLock") + " 片渡り・シーサスと複線側を切り替え",
			keys.label("heightUp") + " 複線間隔+0.1m",
			keys.label("heightDown") + " 複線間隔-0.1m",
			keys.label("heightUpFine") + " 複線間隔+1m",
			keys.label("heightDownFine") + " 複線間隔-1m",
			keys.label("radiusDecrease") + " L側の半径を変更",
			keys.label("radiusIncrease") + " R側の半径を変更",
			keys.label("lengthDecrease") + " 長さを減少",
			keys.label("lengthIncrease") + " 長さを増加",
			keys.label("radiusDecreaseFast") + " 半径を100m単位で変更",
			keys.label("radiusIncreaseFast") + " 半径を100m単位で変更",
			keys.label("lengthDecreaseFast") + " 長さを10m単位で減少",
			keys.label("lengthIncreaseFast") + " 長さを10m単位で増加",
			keys.label("snap") + " スナップOFF→距離→ブロック",
			keys.label("snapAngle") + " 角度スナップを切り替え",
			keys.label("startHeightUp") + " 始点高さ+1/16m",
			keys.label("startHeightDown") + " 始点高さ-1/16m",
			keys.label("startHeightUpFast") + " 始点高さ+1m",
			keys.label("startHeightDownFast") + " 始点高さ-1m",
			keys.label("clear") + " 選択を解除",
			keys.label("reset") + " 設定をリセット",
			keys.label("exit") + " 終了",
			"勾配のあるレールは選択できません。既設基準線の長さ・半径は維持します。",
			"長さの下限は30mです。生成後のUndoはできません。",
		];
		for (let i = 0; i < lines.length; i++)
			NGTLog.sendChatMessage(sender, lines[i]);
		SRBXToolGui.helpFooter(sender);
		return;
	}
	if (SRBXApiCompat.requiresRailBoundarySnap())
		NGTLog.sendChatMessage(
			sender,
			"接続端点はブロック境界へ合わせます。固定半径・縦曲線の接続点を維持できない配置は生成できません。",
		);
	NGTLog.sendChatMessage(
		sender,
		builderB
			? "--- SuperRailBuilderX レール生成B ---"
			: "--- SuperRailBuilderX レール生成A ---",
	);
	NGTLog.sendChatMessage(
		sender,
		builderB
			? "[右クリック] 始点を選択（終点は設定から決定）"
			: "[右クリック] 始点→終点を選択",
	);
	NGTLog.sendChatMessage(sender, "[左クリック] 最後の選択を解除");
	NGTLog.sendChatMessage(sender, keys.getDescription("build"));
	NGTLog.sendChatMessage(sender, keys.getDescription("clear"));
	NGTLog.sendChatMessage(sender, keys.getDescription("reset"));
	NGTLog.sendChatMessage(sender, keys.getDescription("snap"));
	NGTLog.sendChatMessage(sender, keys.getDescription("snapAngle"));
	if (!builderB)
		NGTLog.sendChatMessage(sender, keys.getDescription("radiusLock"));
	else if (!crossoverBuilder) {
		NGTLog.sendChatMessage(
			sender,
			builderSettingsText(
				"5b 4f 5d 20 6b63 5186 2192 7de9 548c 5165 53e3 2192 7de9 548c 51fa 53e3 20 5b 43 74 72 6c 2b 4f 5d 20 624b 6301 3061 30ec 30fc 30eb 304b 3089 7c21 6613 8a2d 5b9a",
			)
				.split("[O]")
				.join(keys.label("radiusLock"))
				.split("[Ctrl+O]")
				.join(keys.label("curveQuickSettings")),
		);
	}
	NGTLog.sendChatMessage(
		sender,
		builderB
			? keys.label("radiusDecrease") +
					" L側へ半径を1m変更（R側では直線へ近づく）"
			: keys.label("radiusDecrease") + " 固定半径を1m減少",
	);
	NGTLog.sendChatMessage(
		sender,
		builderB
			? keys.label("radiusIncrease") +
					" R側へ半径を1m変更（L側では直線へ近づく）"
			: keys.label("radiusIncrease") + " 固定半径を1m増加",
	);
	NGTLog.sendChatMessage(
		sender,
		builderB
			? keys.label("radiusDecreaseFast") + " L側へ半径を100m変更"
			: keys.label("radiusDecreaseFast") + " 固定半径を100m減少",
	);
	NGTLog.sendChatMessage(
		sender,
		builderB
			? keys.label("radiusIncreaseFast") + " R側へ半径を100m変更"
			: keys.label("radiusIncreaseFast") + " 固定半径を100m増加",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("heightUp") + " 目標勾配を1‰増加",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("heightDown") + " 目標勾配を1‰減少",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("heightUpFine") + " 縦曲線半径を1000m増加",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("heightDownFine") + " 縦曲線半径を1000m減少",
	);
	if (builderB) {
		NGTLog.sendChatMessage(sender, keys.getDescription("lengthDecrease"));
		NGTLog.sendChatMessage(sender, keys.getDescription("lengthIncrease"));
		NGTLog.sendChatMessage(
			sender,
			keys.getDescription("lengthDecreaseFast"),
		);
		NGTLog.sendChatMessage(
			sender,
			keys.getDescription("lengthIncreaseFast"),
		);
		NGTLog.sendChatMessage(
			sender,
			"長押しで累積変更量に応じて単位が10倍になります（長さは最大512m）。半径も長押しで加速しますが、高速半径操作は100m単位のままです。",
		);
		if (builderB)
			NGTLog.sendChatMessage(
				sender,
				"半径操作は直線で一旦停止します。キーを離して押し直すと反対側へ曲がります。",
			);
	}
	NGTLog.sendChatMessage(sender, keys.getDescription("startHeightUp"));
	NGTLog.sendChatMessage(sender, keys.getDescription("startHeightDown"));
	NGTLog.sendChatMessage(sender, keys.getDescription("startHeightUpFast"));
	NGTLog.sendChatMessage(sender, keys.getDescription("startHeightDownFast"));
	NGTLog.sendChatMessage(
		sender,
		"高さ変更は未接続の始点選択前だけに適用します。",
	);
	NGTLog.sendChatMessage(sender, keys.getDescription("slopeGroundAlign"));
	NGTLog.sendChatMessage(sender, keys.getDescription("undo"));
	NGTLog.sendChatMessage(sender, keys.getDescription("exit"));
	if (builderB && !crossoverBuilder)
		NGTLog.sendChatMessage(sender, keys.getDescription("settings"));
	SRBXToolGui.helpFooter(sender);
}

function renderToolGui(
	state: BuilderState,
	previewLength: number | null,
	previewRadius: number | null = null,
): void {
	const transition = builderB && !crossoverBuilder && state.curveType !== 0;
	const minimum = transition
		? SRBXTransitionRules.minimumLength(
				state.curveRadius,
				state.designSpeed,
				state.railType,
			)
		: 0;
	const tooShort = transition && state.designLength + 1e-8 < minimum;
	const tooFast =
		builderB &&
		!crossoverBuilder &&
		state.designSpeed >
			SRBXTransitionRules.speedLimit(state.curveRadius, state.railType);
	const labels = [
		state.snapMode === "block"
			? "ブロック"
			: state.snapMode === "distance"
				? `${snapAngles[state.snapAngleIndex]}°`
				: "",
		state.curveRadiusLocked
			? state.curveRadius >= MAX_CURVE_RADIUS
				? "直線"
				: `${state.curveRadius} m`
			: state.selected.length > 0 && previewRadius !== null
				? isFinite(previewRadius)
					? `${Math.round(Math.abs(previewRadius))} m`
					: "直線"
				: "",
		state.selected.length > 0 &&
		previewLength !== null &&
		isFinite(previewLength)
			? `${previewLength.toFixed(2)} m`
			: "",
	];
	SRBXToolGui.render(
		crossoverBuilder
			? "渡り線生成"
			: builderB
				? "レール生成B"
				: GUI_TOOL_NAME,
		crossoverBuilder
			? CROSSOVER_ICON
			: builderB
				? GUI_BUILDER2_ICON
				: GUI_TOOL_ICON,
		[
			{
				iconX: 4,
				iconY: 0,
				enabled: state.snapMode !== "off",
				label: labels[0],
			},
			{
				iconX: 4,
				iconY: 1,
				enabled: builderB ? undefined : state.curveRadiusLocked,
				label:
					builderB && state.curveRadius < MAX_CURVE_RADIUS
						? `${state.curveSide > 0 ? "R" : "L"} ${state.curveRadius} m`
						: labels[1],
			},
			{
				iconX: 4,
				iconY: 2,
				color: tooShort ? 0xff4444 : undefined,
				label: builderB
					? `${state.designLength.toFixed(2)} m`
					: labels[2],
			},
			{
				iconX: crossoverBuilder ? 4 : 5,
				iconY: crossoverBuilder ? 2 : 1,
				label: crossoverBuilder
					? `間隔: ${state.crossoverSpacing.toFixed(1)} m`
					: `${state.slopePermil || 0} ‰`,
			},
			{
				iconX: crossoverBuilder ? 6 : 5,
				iconY: 2,
				label: crossoverBuilder
					? CROSSOVER_NAMES[state.crossoverMode]
					: `${state.verticalCurveRadius} m`,
			},
			{
				iconX: 6,
				iconY: 1,
				label:
					builderB && !crossoverBuilder
						? `${state.heightOffsetSixteenths / 16} m`
						: `${(state.heightOffsetSixteenths || 0) >= 0 ? "+" : ""}${state.heightOffsetSixteenths || 0}/16 m`,
			},
		].concat(
			builderB && !crossoverBuilder
				? [
						{
							iconX: 4,
							iconY: 2,
							label:
								builderSettingsText("66f2 7dda 3a 20") +
								SRBX_CURVE_TYPES[state.curveType],
						},
						{
							iconX: 5,
							iconY: 0,
							color: tooFast ? 0xff4444 : undefined,
							label:
								builderSettingsText("8a2d 8a08 901f 5ea6 3a") +
								state.designSpeed +
								"km/h",
						},
						{
							iconX: 4,
							iconY: 2,
							label:
								builderSettingsText("7a2e 985e 3a") +
								SRBX_RAIL_TYPES[state.railType],
						},
					]
				: [],
		),
	);
}

function resultMessage(result: string): string {
	if (result === "transition_too_short")
		return builderSettingsText(
			"7de9 548c 66f2 7dda 9577 304c 4e0d 8db3 3057 3066 3044 307e 3059",
		);
	if (result === "invalid_design")
		return "長さ・半径の設定を確認してください（1区間のカーブは180度未満）";
	if (result === "hold_rail_item") return "レールを手に持ってください";
	if (result === "rail_endpoint_changed")
		return "選択した既設レール端部が変更されています";
	if (result === "rail_occupied") return "対象レールに列車が在線しています";
	if (result === "rail_core_conflict")
		return "生成経路が既設レールコアと重なっています";
	if (result === "normal_rail_too_long")
		return "通常レールとして生成する交差線路は64 m以下にしてください";
	if (result === "section_core_conflict")
		return "セクションコアを安全に配置できる空き位置がありません";
	if (result === "nothing_to_undo") return "取り消せる生成がありません";
	return result;
}

function handleResult(
	sender: ICommandSender,
	entity: EntityVehicle,
	state: BuilderState,
): void {
	if (!state.awaitingResult) return;
	const dataMap = entity.getResourceState().getDataMap();
	const result = dataMap.getString(dataKey("Result"));
	if (result === "" || result === "waiting") return;
	if (crossoverBuilder) {
		const update = NGTOBuilderUtil.getJsonData<{
			removed: Array<{ core: [number, number, number]; key: string }>;
			refreshed: Array<{ core: [number, number, number]; key: string }>;
		}>(dataMap, dataKey("ClientUpdate"));
		if (update) {
			const rawRefreshed = Array.isArray(update.refreshed)
				? update.refreshed
				: [];
			const rawRemoved = Array.isArray(update.removed)
				? update.removed
				: [];
			const refreshed = rawRefreshed.filter((rail) => !!rail);
			const removed = rawRemoved.filter((rail) => !!rail);
			if (
				refreshed.length !== rawRefreshed.length ||
				removed.length !== rawRemoved.length
			)
				NGTLog.debug(
					"[SuperRailBuilderX client update] ignored null rail entries: tool=crossover",
				);

			const world = SRBXApiCompat.getWorld(entity);
			const fresh: { [key: string]: boolean } = {};
			for (let i = 0; i < refreshed.length; i++)
				fresh[refreshed[i].key] = true;
			for (let i = 0; i < removed.length; i++)
				if (!fresh[removed[i].key])
					SRBXApiCompat.removeRailClientGhost(
						world,
						removed[i].core,
						removed[i].key,
					);
			for (let i = 0; i < refreshed.length; i++) {
				const p = refreshed[i].core;
				const tile = SRBXApiCompat.getTileEntity(
					world,
					p[0],
					p[1],
					p[2],
				);
				if (tile instanceof TileEntityLargeRailBase) {
					const core = tile.getRailCore();
					if (core) SRBXApiCompat.refreshRailCoreClient(core);
				}
			}
			NGTOBuilderUtil.resetJsonData(dataMap, dataKey("ClientUpdate"));
		}
	}
	state.awaitingResult = false;
	if (result === "ok" && state.pendingAction === "create") {
		if (builderB && !crossoverBuilder) state.curveType = 0;
		state.lastBuiltSelection = state.selected.map(copyPoint);
		state.lastCrossoverSource = state.crossoverSource;
		state.lastCrossoverBase = state.crossoverBase;
		state.crossoverSource = undefined;
		state.crossoverBase = undefined;
		state.selected = [];
		state.curveKeepSelectedEndpoints = false;
		state.curveStartYaw = null;
		state.groundTargetY = undefined;
		NGTLog.sendChatMessage(
			sender,
			"§a[SuperRailBuilderX] レールを生成しました",
		);
		if (dataMap.getBoolean(dataKey("CreatedAsNormalCrossing")))
			NGTLog.sendChatMessage(
				sender,
				"§e[SuperRailBuilderX] セクションコア交差のため通常レールとして生成しました",
			);
	} else if (result === "undo_ok" && state.pendingAction === "undo") {
		dataMap.setBoolean(dataKey("CanUndo"), false, 0);
		state.selected = state.lastBuiltSelection
			? state.lastBuiltSelection.map(copyPoint)
			: [];
		state.lastBuiltSelection = null;
		state.crossoverSource = state.lastCrossoverSource;
		state.crossoverBase = state.lastCrossoverBase;
		if (crossoverBuilder && state.crossoverSource) {
			// Restored section groups can have a new identity. Re-select the
			// baseline instead of sending the pre-Undo core key again.
			state.selected = [];
			state.crossoverSource = undefined;
			state.crossoverBase = undefined;
		}
		state.curveKeepSelectedEndpoints = state.curveRadiusLocked;
		NGTLog.sendChatMessage(
			sender,
			"§a[SuperRailBuilderX] 直前の生成を取り消しました",
		);
	} else {
		NGTLog.sendChatMessage(
			sender,
			`§c[SuperRailBuilderX] 処理失敗: ${resultMessage(result)}`,
		);
	}
	state.pendingAction = null;
	dataMap.setString(dataKey("Result"), "", 1);
}

function repeatedKey(state: BuilderState, name: string): boolean {
	if (!keys.down(name)) {
		delete state.keyRepeatAt[name];
		return false;
	}
	const now = System.currentTimeMillis();
	if (keys.pressed(name)) {
		state.keyRepeatAt[name] = now + KEY_REPEAT_DELAY_MS;
		return true;
	}
	const next = state.keyRepeatAt[name];
	if (next === undefined || now < next) return false;
	state.keyRepeatAt[name] = now + KEY_REPEAT_INTERVAL_MS;
	return true;
}

function getRadiusPreviewPair(
	entity: EntityVehicle,
	partialTicks: number,
	state: BuilderState,
): [SRBXBuilderPoint, SRBXBuilderPoint] | null {
	if (builderB) return getDesignPair(state);
	if (state.selected.length === 2)
		return orientPair(state.selected[0], state.selected[1]);
	if (state.selected.length !== 1) return null;
	const hover = getHoverPoint(entity, partialTicks, state);
	return hover ? orientPair(state.selected[0], hover) : null;
}

function getDesign(state: BuilderState): SRBXBuilderDesign {
	return {
		length: state.designLength,
		radius: state.curveRadius * state.curveSide,
		yaw: state.curveStartYaw === null ? 0 : state.curveStartYaw,
		slopePermil: state.slopePermil || 0,
		verticalCurveRadius: state.verticalCurveRadius,
		groundTargetY: state.groundTargetY,
		curveType: builderB && !crossoverBuilder ? state.curveType : undefined,
		designSpeed: state.designSpeed,
		railType: state.railType,
	};
}

function getDesignPair(
	state: BuilderState,
): [SRBXBuilderPoint, SRBXBuilderPoint] | null {
	if (state.selected.length === 0) return null;
	if (crossoverBuilder && state.crossoverBase)
		return [
			copyPoint(state.crossoverBase[0]),
			copyPoint(state.crossoverBase[1]),
		];
	const pair = SRBXBuilderGeometry.plan(state.selected[0], getDesign(state));
	if (!pair) return null;
	const segments = SRBXMath.planVerticalRailSegments(
		pair[0],
		pair[1],
		SRBXApiCompat.requiresRailBoundarySnap(),
	);
	if (!segments.length) return null;
	const result: [SRBXBuilderPoint, SRBXBuilderPoint] = [
		segments[0][0],
		segments[segments.length - 1][1],
	];
	updateFreePointMarker(result[0]);
	updateFreePointMarker(result[1]);
	return result;
}

function changeDesignLength(state: BuilderState, delta: number): void {
	state.designLength = Math.max(
		crossoverBuilder ? 30 : 1,
		Math.min(512, Math.round((state.designLength + delta) * 100) / 100),
	);
	state.groundTargetY = undefined;
}

function initializeCurveStartYaw(
	entity: EntityVehicle,
	partialTicks: number,
	state: BuilderState,
): void {
	if (state.curveStartYaw !== null || state.selected.length !== 1) return;
	const start = state.selected[0];
	if (start.kind === "rail") {
		state.curveStartYaw = start.anchorYaw;
		return;
	}
	const hover = getHoverPoint(entity, partialTicks, state);
	if (hover)
		state.curveStartYaw = SRBXMath.horizontalYaw(
			start.position,
			hover.position,
		);
}

function changeCurveRadius(
	entity: EntityVehicle,
	partialTicks: number,
	state: BuilderState,
	delta: number,
): void {
	if (!state.curveRadiusLocked) return;
	if (builderB) {
		state.groundTargetY = undefined;
		if (!crossoverBuilder && state.curveRadius < MAX_CURVE_RADIUS)
			state.lastFiniteRadius = state.curveRadius;
		const bend = (MAX_CURVE_RADIUS - state.curveRadius) * state.curveSide;
		const next = Math.max(
			-MAX_CURVE_RADIUS + 1,
			Math.min(MAX_CURVE_RADIUS - 1, bend + delta),
		);
		const reachesStraight = bend !== 0 && bend * next <= 0;
		const stopped = reachesStraight ? 0 : next;
		state.curveRadius = MAX_CURVE_RADIUS - Math.abs(stopped);
		state.curveSide = stopped < 0 ? -1 : 1;
		if (reachesStraight) {
			state.radiusStraightStopped = true;
			state.radiusRepeat.reset();
		}
		return;
	}
	initializeCurveStartYaw(entity, partialTicks, state);
	state.curveRadius = Math.max(
		1,
		Math.min(MAX_CURVE_RADIUS, state.curveRadius + delta),
	);
}

function hasSlopeAdjustment(state: BuilderState): boolean {
	if (state.selected.length === 1) return state.selected[0].kind === "rail";
	return (
		state.selected.length === 2 &&
		state.selected[0].kind !== state.selected[1].kind
	);
}

function hasSelectedRail(state: BuilderState): boolean {
	for (let i = 0; i < state.selected.length; i++)
		if (state.selected[i].kind === "rail") return true;
	return false;
}

function changeHeightOrSlope(
	sender: ICommandSender,
	state: BuilderState,
	direction: number,
	fine: boolean,
): void {
	state.groundTargetY = undefined;
	{
		if (fine) {
			state.verticalCurveRadius = Math.max(
				DEFAULT_VERTICAL_CURVE_RADIUS,
				state.verticalCurveRadius +
					direction * VERTICAL_CURVE_RADIUS_STEP,
			);
			if (builderB && !crossoverBuilder)
				state.verticalCurveRadius = Math.min(
					9000,
					state.verticalCurveRadius,
				);
			NGTLog.sendChatMessage(
				sender,
				`[SuperRailBuilderX] 縦曲線半径: ${state.verticalCurveRadius}m`,
			);
		} else if (!hasSelectedRail(state) || hasSlopeAdjustment(state)) {
			if (state.slopePermil === null) state.slopePermil = 0;
			state.slopePermil += direction;
			if (builderB && !crossoverBuilder)
				state.slopePermil = Math.max(
					-100,
					Math.min(100, state.slopePermil),
				);
			for (let i = 0; i < state.selected.length; i++)
				if (state.selected[i].kind === "free")
					state.selected[i].verticalProfile = undefined;
		}
		return;
	}
}

function alignZeroSlopeEndpointToGround(
	sender: ICommandSender,
	state: BuilderState,
): void {
	if (builderB) {
		const preview = getDesignPair(state);
		const pair =
			preview ||
			(state.selected.length === 1
				? SRBXBuilderGeometry.plan(state.selected[0], getDesign(state))
				: null);
		if (!pair || pair[0].kind !== "rail" || state.slopePermil !== 0) {
			NGTLog.sendChatMessage(
				sender,
				"§e[SuperRailBuilderX] 既設端点を選択し、終点側を0‰にしてください",
			);
			return;
		}
		// A short preview may not yet fit the vertical transition. Its inclined
		// continuation still supplies a ground-height candidate for extending it.
		const referenceY = preview
			? preview[1].position[1]
			: pair[0].position[1] +
				SRBXMath.horizontalDistance(
					pair[0].position,
					pair[1].position,
				) *
					Math.tan((pair[0].anchorPitch * Math.PI) / 180);
		const baseY =
			Math.floor(referenceY - DEFAULT_RAIL_HEIGHT + 0.000001) +
			DEFAULT_RAIL_HEIGHT;
		for (const y of [baseY, baseY + 1, baseY - 1]) {
			const length = SRBXBuilderGeometry.groundDesignLength(
				state.selected[0],
				y,
				state.curveRadius * state.curveSide,
				state.verticalCurveRadius,
			);
			if (length !== null && length > state.designLength + 0.001) {
				state.designLength = length;
				state.groundTargetY = y;
				NGTLog.sendChatMessage(
					sender,
					`§a[SuperRailBuilderX] 0‰側を地上高へ延長しました（生成長 ${length.toFixed(1)}m）`,
				);
				return;
			}
		}
		NGTLog.sendChatMessage(
			sender,
			"§e[SuperRailBuilderX] 現在の勾配・半径では512m以内で地上高へ延長できません",
		);
		return;
	}
	if (state.selected.length !== 2 || state.slopePermil !== 0) {
		NGTLog.sendChatMessage(
			sender,
			"§e[SuperRailBuilderX] 既設端点と自由点を選択し、自由点側を0‰にしてください",
		);
		return;
	}
	const railIndex = state.selected[0].kind === "rail" ? 0 : 1;
	const freeIndex = railIndex === 0 ? 1 : 0;
	const rail = state.selected[railIndex];
	const free = copyPoint(state.selected[freeIndex]);
	if (rail.kind !== "rail" || free.kind !== "free") {
		NGTLog.sendChatMessage(
			sender,
			"§e[SuperRailBuilderX] 既設端点と自由点の組み合わせで使用してください",
		);
		return;
	}
	const baseTargetY =
		Math.floor(free.position[1] - DEFAULT_RAIL_HEIGHT + 0.000001) +
		DEFAULT_RAIL_HEIGHT;
	const currentHorizontal = SRBXMath.horizontalDistance(
		rail.position,
		free.position,
	);
	let targetY: number | null = null;
	let requiredHorizontal: number | null = null;
	const targetCandidates = [baseTargetY, baseTargetY + 1, baseTargetY - 1];
	for (let i = 0; i < targetCandidates.length; i++) {
		const candidate = SRBXMath.straightThenCurveHorizontalForHeight(
			rail.position[1],
			targetCandidates[i],
			rail.anchorPitch,
			0,
			state.verticalCurveRadius,
		);
		if (
			candidate !== null &&
			candidate > currentHorizontal + 0.001 &&
			candidate <= 4096
		) {
			targetY = targetCandidates[i];
			requiredHorizontal = candidate;
			break;
		}
	}
	if (
		requiredHorizontal === null ||
		targetY === null ||
		currentHorizontal < 0.001
	) {
		NGTLog.sendChatMessage(
			sender,
			"§e[SuperRailBuilderX] 現在の勾配・高さでは直線勾配を延長して地上高へ合わせられません",
		);
		return;
	}
	const scale = requiredHorizontal / currentHorizontal;
	free.position = [
		rail.position[0] + (free.position[0] - rail.position[0]) * scale,
		targetY,
		rail.position[2] + (free.position[2] - rail.position[2]) * scale,
	];
	updateFreePointMarker(free);
	free.verticalProfile = "straight_circular";
	state.selected[freeIndex] = free;
	NGTLog.sendChatMessage(
		sender,
		`§a[SuperRailBuilderX] 0‰側を地上高へ調整しました（水平距離 ${requiredHorizontal.toFixed(2)}m）`,
	);
}

function quickTransitionType(
	entity: EntityVehicle,
	state: BuilderState,
): number {
	const start = state.selected[0];
	if (!start || start.kind === "free") return 1;
	try {
		const core = start.core
			? SRBXApiCompat.getRailCoreAt(
					SRBXApiCompat.getWorld(entity),
					start.core[0],
					start.core[1],
					start.core[2],
				)
			: null;
		if (!core) return 0;
		const maps = SRBXApiCompat.getRailMapsForTool(core);
		for (let i = 0; i < maps.length; i++) {
			const map = maps[i],
				endpoints = [map.getStartRP(), map.getEndRP()];
			for (let end = 0; end < 2; end++) {
				const rp = endpoints[end];
				if (
					!rp ||
					SRBXMath.distance(start.position, [
						rp.posX,
						rp.posY,
						rp.posZ,
					]) > 0.001
				)
					continue;
				const from = end === 0 ? 0 : 9800,
					to = end === 0 ? 200 : 10000;
				const delta = Math.abs(
					SRBXMath.relativeDegrees(
						RTMApiCompat.getRailYaw(map, 10000, to),
						RTMApiCompat.getRailYaw(map, 10000, from),
					),
				);
				const radius =
					delta < 1e-8
						? Infinity
						: (map.getLength() * 0.02) / ((delta * Math.PI) / 180);
				if (isNaN(radius) || radius <= 0) return 0;
				return radius >= MAX_CURVE_RADIUS - 1e-6 ? 1 : 2;
			}
		}
	} catch (e) {
		logScanErrorOnce(
			"quickTransitionType",
			start.core ? start.core[0] : 0,
			start.core ? start.core[1] : 0,
			start.core ? start.core[2] : 0,
			e,
		);
	}
	return 0;
}

function handleInput(
	host: EntityPlayer,
	entity: EntityVehicle,
	partialTicks: number,
	rightClick: boolean,
	leftClick: boolean,
): void {
	const sender = host as unknown as ICommandSender;
	const dataMap = entity.getResourceState().getDataMap();
	const state = getState(entity);
	if (
		builderB &&
		!crossoverBuilder &&
		!state.awaitingResult &&
		keys.pressed("settings")
	) {
		if (state.curveRadius < MAX_CURVE_RADIUS)
			state.lastFiniteRadius = state.curveRadius;
		SRBXBuilderSettingsGui.open(
			entity,
			{
				direction:
					state.curveRadius >= MAX_CURVE_RADIUS
						? 2
						: state.curveSide > 0
							? 1
							: 0,
				radius: state.lastFiniteRadius,
				length: state.designLength,
				verticalRadius: state.verticalCurveRadius,
				slope: state.slopePermil || 0,
				height: state.heightOffsetSixteenths / 16,
				curveType: state.curveType,
				speed: state.designSpeed,
				railType: state.railType,
			},
			(value) => {
				state.lastFiniteRadius = value.radius;
				state.curveRadius =
					value.direction === 2 ? MAX_CURVE_RADIUS : value.radius;
				if (value.direction !== 2)
					state.curveSide = value.direction === 0 ? -1 : 1;
				state.curveRadiusLocked = true;
				state.radiusStraightStopped = false;
				state.designLength = value.length;
				state.verticalCurveRadius = value.verticalRadius;
				state.slopePermil = value.slope;
				state.heightOffsetSixteenths = value.height * 16;
				state.curveType = value.curveType;
				state.designSpeed = value.speed;
				state.railType = value.railType;
				state.groundTargetY = undefined;
				state.keyRepeatAt = {};
				state.lengthRepeat.reset();
				state.radiusRepeat.reset();
				for (let i = 0; i < state.selected.length; i++)
					if (state.selected[i].kind === "free")
						state.selected[i].verticalProfile = undefined;
			},
		);
		return;
	}
	if (keys.pressed("help")) showHelp(sender);
	if (builderB && !crossoverBuilder && !state.awaitingResult) {
		if (keys.pressed("radiusLock")) {
			state.curveType = (state.curveType + 1) % 3;
			state.groundTargetY = undefined;
		}
		if (keys.pressed("curveQuickSettings")) {
			if (state.curveType === 0) {
				state.curveType = quickTransitionType(entity, state);
				if (state.curveType !== 0) state.groundTargetY = undefined;
			}
			const name = SRBXApiCompat.getHeldBuilderRailName(host);
			if (name !== null)
				state.railType = SRBXTransitionRules.railTypeFromName(
					name,
					state.railType,
				);
			state.designSpeed = SRBXTransitionRules.simpleSpeed(
				state.curveRadius,
				state.railType,
			);
			if (Math.abs(state.curveRadius) < MAX_CURVE_RADIUS) {
				state.designLength = Math.max(
					1,
					SRBXTransitionRules.minimumLength(
						state.curveRadius,
						state.designSpeed,
						state.railType,
					),
				);
				state.groundTargetY = undefined;
			}
		}
	}
	if (keys.down("exit")) dataMap.setBoolean("isEndEdit", true, 1);
	if (keys.pressed("reset") && !state.awaitingResult) {
		resetState(state);
		NGTLog.sendChatMessage(
			sender,
			"§a[SuperRailBuilderX] 選択設定を完全リセットしました（Undoは維持）",
		);
	}
	if (keys.pressed("snap")) {
		state.snapMode =
			state.snapMode === "off"
				? "distance"
				: state.snapMode === "distance"
					? "block"
					: "off";
		NGTLog.sendChatMessage(
			sender,
			`[SuperRailBuilderX] スナップ: ${state.snapMode === "off" ? "OFF" : state.snapMode === "distance" ? "距離" : "ブロック"}`,
		);
	}
	if (keys.pressed("snapAngle")) {
		state.snapAngleIndex = (state.snapAngleIndex + 1) % snapAngles.length;
		NGTLog.sendChatMessage(
			sender,
			`[SuperRailBuilderX] 角度スナップ: ${snapAngles[state.snapAngleIndex]}度`,
		);
	}
	if (!builderB && keys.pressed("radiusLock") && !state.awaitingResult) {
		if (state.curveRadiusLocked) {
			state.curveRadiusLocked = false;
			state.curveKeepSelectedEndpoints = false;
			state.curveStartYaw = null;
		} else {
			const pair = getRadiusPreviewPair(entity, partialTicks, state);
			const displayedRadius = pair ? pair[0].curveRadius : undefined;
			state.curveRadius =
				displayedRadius !== undefined && isFinite(displayedRadius)
					? Math.max(
							1,
							Math.min(
								MAX_CURVE_RADIUS,
								Math.round(Math.abs(displayedRadius)),
							),
						)
					: MAX_CURVE_RADIUS;
			state.curveRadiusLocked = true;
			state.curveKeepSelectedEndpoints = state.selected.length === 2;
			if (pair) state.curveStartYaw = pair[0].anchorYaw;
		}
	}
	if (
		!state.awaitingResult &&
		!state.crossoverSource &&
		(builderB || state.curveRadiusLocked)
	) {
		const fast =
			keys.isHeld("radiusIncreaseFast") ||
			keys.isHeld("radiusDecreaseFast");
		const direction = fast
			? Number(keys.isHeld("radiusIncreaseFast")) -
				Number(keys.isHeld("radiusDecreaseFast"))
			: Number(keys.isHeld("radiusIncrease")) -
				Number(keys.isHeld("radiusDecrease"));
		if (
			!keys.isHeld("radiusIncreaseFast") &&
			!keys.isHeld("radiusDecreaseFast") &&
			!keys.isHeld("radiusIncrease") &&
			!keys.isHeld("radiusDecrease")
		)
			state.radiusStraightStopped = false;
		const delta = state.radiusRepeat.update(
			System.currentTimeMillis(),
			builderB && state.radiusStraightStopped ? 0 : direction,
			fast ? 100 : 1,
			!fast,
		);
		if (delta) changeCurveRadius(entity, partialTicks, state, delta);
	} else state.radiusRepeat.reset();
	if (crossoverBuilder && keys.pressed("radiusLock") && !state.awaitingResult)
		state.crossoverMode = (state.crossoverMode + 1) % 6;
	if (!crossoverBuilder && repeatedKey(state, "heightUp"))
		changeHeightOrSlope(sender, state, 1, false);
	if (!crossoverBuilder && repeatedKey(state, "heightDown"))
		changeHeightOrSlope(sender, state, -1, false);
	if (!crossoverBuilder && repeatedKey(state, "heightUpFine"))
		changeHeightOrSlope(sender, state, 1, true);
	if (!crossoverBuilder && repeatedKey(state, "heightDownFine"))
		changeHeightOrSlope(sender, state, -1, true);
	if (crossoverBuilder && !state.awaitingResult) {
		const delta =
			(repeatedKey(state, "heightUp") ? 0.1 : 0) -
			(repeatedKey(state, "heightDown") ? 0.1 : 0) +
			(repeatedKey(state, "heightUpFine") ? 1 : 0) -
			(repeatedKey(state, "heightDownFine") ? 1 : 0);
		state.crossoverSpacing = Math.max(
			0.1,
			Math.min(
				64,
				Math.round((state.crossoverSpacing + delta) * 10) / 10,
			),
		);
	}
	if (builderB && !state.crossoverSource && !state.awaitingResult) {
		const now = System.currentTimeMillis();
		const fast =
			keys.isHeld("lengthIncreaseFast") ||
			keys.isHeld("lengthDecreaseFast");
		const lengthDirection = fast
			? Number(keys.isHeld("lengthIncreaseFast")) -
				Number(keys.isHeld("lengthDecreaseFast"))
			: Number(keys.isHeld("lengthIncrease")) -
				Number(keys.isHeld("lengthDecrease"));
		const lengthDelta = state.lengthRepeat.update(
			now,
			lengthDirection,
			fast ? 10 : 0.1,
		);
		if (lengthDelta) changeDesignLength(state, lengthDelta);
	} else if (builderB) {
		state.lengthRepeat.reset();
	}
	if (!state.awaitingResult && state.selected.length === 0) {
		if (repeatedKey(state, "startHeightUp")) state.heightOffsetSixteenths++;
		if (repeatedKey(state, "startHeightDown"))
			state.heightOffsetSixteenths--;
		if (repeatedKey(state, "startHeightUpFast"))
			state.heightOffsetSixteenths += 16;
		if (repeatedKey(state, "startHeightDownFast"))
			state.heightOffsetSixteenths -= 16;
		if (builderB && !crossoverBuilder)
			state.heightOffsetSixteenths = Math.max(
				-1600,
				Math.min(1600, state.heightOffsetSixteenths),
			);
	}
	if (
		!crossoverBuilder &&
		keys.pressed("slopeGroundAlign") &&
		(!builderB || state.curveType === 0) &&
		!state.awaitingResult
	)
		alignZeroSlopeEndpointToGround(sender, state);
	if (keys.pressed("clear") && !state.awaitingResult) {
		if (crossoverBuilder) resetState(state);
		state.groundTargetY = undefined;
		state.selected = [];
		state.crossoverSource = undefined;
		state.crossoverBase = undefined;
		state.curveKeepSelectedEndpoints = false;
		state.curveStartYaw = null;
	}
	if (leftClick && !state.awaitingResult && state.selected.length > 0) {
		state.groundTargetY = undefined;
		state.selected.pop();
		state.crossoverSource = undefined;
		state.crossoverBase = undefined;
		state.curveKeepSelectedEndpoints = false;
		if (state.selected.length === 0) state.curveStartYaw = null;
	}
	if (
		rightClick &&
		!state.awaitingResult &&
		state.selected.length < (builderB ? 1 : 2)
	) {
		const point = getHoverPoint(entity, partialTicks, state);
		if (point) {
			const existing =
				crossoverBuilder && point.kind !== "rail"
					? SRBXCrossoverClient.base(entity, partialTicks)
					: null;
			if (existing) {
				state.crossoverSource = existing.source;
				state.crossoverBase = existing.points;
			}
			state.selected.push(copyPoint(point));
			if (state.selected.length === 1) {
				state.groundTargetY = undefined;
				state.curveKeepSelectedEndpoints = false;
				state.curveStartYaw =
					point.kind === "rail"
						? point.anchorYaw
						: builderB ||
							  (state.curveRadiusLocked &&
									state.curveRadius < MAX_CURVE_RADIUS)
							? SRBXMath.normalizeDegrees(-host.rotationYaw)
							: null;
				state.slopePermil =
					point.kind === "rail"
						? Math.round(
								SRBXMath.permilFromPitch(point.anchorPitch),
							)
						: state.slopePermil;
				if (
					builderB &&
					point.kind === "free" &&
					state.snapMode === "distance"
				)
					state.curveStartYaw = SRBXMath.snapDegrees(
						state.curveStartYaw,
						snapAngles[state.snapAngleIndex],
					);
			} else if (
				state.selected[0].kind === "free" &&
				point.kind === "rail"
			) {
				state.slopePermil = Math.round(
					SRBXMath.permilFromPitch(-point.anchorPitch),
				);
			}
		}
	}
	if (
		keys.pressed("build") &&
		!state.awaitingResult &&
		state.selected.length === (builderB ? 1 : 2)
	) {
		if (
			builderB &&
			!crossoverBuilder &&
			state.curveType !== 0 &&
			state.designLength + 1e-8 <
				SRBXTransitionRules.minimumLength(
					state.curveRadius,
					state.designSpeed,
					state.railType,
				)
		) {
			NGTLog.sendChatMessage(
				sender,
				"§c[SuperRailBuilderX] " +
					resultMessage("transition_too_short"),
			);
			return;
		}
		const pair = builderB
			? getDesignPair(state)
			: orientPair(state.selected[0], state.selected[1], state);
		if (!pair) {
			NGTLog.sendChatMessage(sender, resultMessage("invalid_design"));
			return;
		}
		const boundaryError = boundaryPlanError(pair[0], pair[1], state);
		if (boundaryError) {
			NGTLog.sendChatMessage(
				sender,
				"§c[SuperRailBuilderX] " + boundaryError,
			);
			return;
		}
		if (!builderB)
			state.selected = [copyPoint(pair[0]), copyPoint(pair[1])];
		if (crossoverBuilder) {
			const plan = getCrossoverPlan(entity, state, pair);
			if (!plan) {
				NGTLog.sendChatMessage(
					sender,
					"§c[SuperRailBuilderX] 水平な線形と複線間隔を確認してください",
				);
				return;
			}
			sendRequest(entity, state, { action: "create", plan });
		} else
			sendRequest(entity, state, {
				action: "create",
				start: pair[0],
				end: pair[1],
				design: builderB ? getDesign(state) : undefined,
			});
		NGTLog.sendChatMessage(sender, "[SuperRailBuilderX] レール生成中...");
	}
	if (
		!crossoverBuilder &&
		keys.pressed("undo") &&
		!state.awaitingResult &&
		dataMap.getBoolean(dataKey("CanUndo"))
	) {
		sendRequest(entity, state, { action: "undo" });
		NGTLog.sendChatMessage(sender, "[SuperRailBuilderX] Undo...");
	}
	handleResult(sender, entity, state);
}

function render(
	entity: EntityVehicle,
	pass: number,
	partialTicks: number,
): void {
	if (!entity) {
		body.render(renderer);
		return;
	}
	crossoverBuilder =
		SRBXApiCompat.getToolModel(entity) ===
		"SuperRailBuilderX_CrossoverBuilder";
	builderB =
		crossoverBuilder ||
		SRBXApiCompat.getToolModel(entity) === "SuperRailBuilderX_builder2";
	body.render(renderer);
	const dataMap = entity.getResourceState().getDataMap();
	const world = SRBXApiCompat.getWorld(entity);
	const player = MCWrapperClient.getPlayer();
	const hostId = dataMap.getString("hostPlayerEntityId");
	const host = hostId
		? (world.getEntityByID(Number(hostId)) as unknown as EntityPlayer)
		: null;
	if (!host || host !== player) return;
	SRBXApiCompat.doFollowing(entity, host);
	if (SRBXBuilderSettingsGui.blocked()) return;
	if (SRBXToolWheel.update(entity, renderer.currentMatId === 0 && pass === 0))
		return;
	const state = getState(entity);
	const hover =
		state.selected.length < (builderB ? 1 : 2)
			? getHoverPoint(entity, partialTicks, state)
			: null;
	if (crossoverBuilder)
		SRBXCrossoverClient.highlight(
			entity,
			partialTicks,
			state.crossoverSource,
		);
	let displayPoints = state.selected.map(copyPoint);
	if (builderB && displayPoints.length > 0)
		displayPoints = getDesignPair(state) || displayPoints;
	else if (displayPoints.length === 1 && hover)
		displayPoints = orientPair(displayPoints[0], hover, state);
	else if (displayPoints.length === 2)
		displayPoints = orientPair(displayPoints[0], displayPoints[1], state);
	if (hover) {
		const displayHover =
			state.selected.length === 1 && displayPoints.length === 2
				? displayPoints[1]
				: hover;
		renderAt(entity, partialTicks, displayHover.position, selectCursor);
		renderPossibleMarkerPositions(entity, partialTicks, displayHover);
	}
	for (let i = 0; i < state.selected.length; i++)
		renderSelectedPoint(entity, partialTicks, displayPoints[i]);
	let previewLength: number | null = state.selected.length > 0 ? 0 : null;
	if (
		!crossoverBuilder &&
		state.selected.length >= 1 &&
		displayPoints.length >= 2
	)
		previewLength = renderBezier(
			entity,
			partialTicks,
			displayPoints[0],
			displayPoints[1],
		);
	if (state.selected.length >= 1 && displayPoints.length >= 2)
		renderCurveRadius(
			entity,
			partialTicks,
			displayPoints[0],
			displayPoints[1],
		);
	if (
		crossoverBuilder &&
		displayPoints.length >= 2 &&
		state.selected.length > 0
	) {
		const plan = getCrossoverPlan(entity, state, [
			displayPoints[0],
			displayPoints[1],
		]);
		if (plan) {
			previewLength = SRBXBuilderGeometry.horizontalLength(
				displayPoints[0],
				displayPoints[1],
			);
			const divided = SRBXSingleCrossoverSplit.preview(
				plan.points,
				plan.switchTypes,
			);
			if (divided) {
				for (const points of divided.switches) {
					renderBezier(entity, partialTicks, points[0], points[1]);
					renderBezier(entity, partialTicks, points[0], points[2]);
				}
				for (const points of divided.normals)
					renderBezier(entity, partialTicks, points[0], points[1]);
			} else {
				renderBezier(
					entity,
					partialTicks,
					plan.points[0],
					plan.points[1],
				);
				renderBezier(
					entity,
					partialTicks,
					plan.points[2],
					plan.points[3],
				);
				if (plan.switchTypes[0] === 1)
					renderBezier(
						entity,
						partialTicks,
						plan.points[0],
						plan.points[3],
					);
				if (plan.switchTypes[1] === 1)
					renderBezier(
						entity,
						partialTicks,
						plan.points[2],
						plan.points[1],
					);
			}
		}
	}
	if (!crossoverBuilder && displayPoints.length >= 2) {
		renderSlopePanelAt(entity, partialTicks, displayPoints[0]);
		renderSlopePanelAt(entity, partialTicks, displayPoints[1]);
	}
	if (state.curveRadiusLocked) {
		const radiusPanelPosition = getFreeCursorPosition(partialTicks, state);
		if (radiusPanelPosition)
			renderRadiusPanelAt(
				entity,
				partialTicks,
				radiusPanelPosition,
				state.curveRadius,
			);
	}
	const isOpenGUI = NGTUtilClient.getMinecraft().currentScreen !== null;
	const left = Mouse.isButtonDown(0);
	const right = Mouse.isButtonDown(1);
	const prevLeft = dataMap.getBoolean("prevIsLeftClick");
	const prevRight = dataMap.getBoolean("prevIsRightClick");
	if (left !== prevLeft) dataMap.setBoolean("prevIsLeftClick", left, 0);
	if (right !== prevRight) dataMap.setBoolean("prevIsRightClick", right, 0);
	if (renderer.currentMatId === 0 && pass === 0) keys.update();
	if (!isOpenGUI && renderer.currentMatId === 0 && pass === 0) {
		if (!SRBXToolWheel.inputBlocked())
			handleInput(
				host,
				entity,
				partialTicks,
				!prevRight && right,
				!prevLeft && left,
			);
		const previewRadius =
			displayPoints.length >= 2
				? displayPoints[0].curveRadius === undefined
					? Infinity
					: Math.abs(displayPoints[0].curveRadius)
				: null;
		renderToolGui(state, previewLength, previewRadius);
	}
}

function getCrossoverPlan(
	entity: EntityVehicle,
	state: BuilderState,
	pair: [SRBXBuilderPoint, SRBXBuilderPoint],
): SRBXCrossoverPlan | null {
	const plan = SRBXCrossoverGeometry.plan(
		pair,
		state.crossoverSpacing,
		state.crossoverMode,
		state.crossoverSource,
	);
	if (!plan) return null;
	for (let i = 2; i < 4; i++) {
		updateFreePointMarker(plan.points[i]);
		plan.points[i] = SRBXCrossoverClient.snap(
			entity,
			plan.points[i],
			state.crossoverSource,
		);
	}
	return SRBXCrossoverGeometry.flat(plan.points) ? plan : null;
}

SRBXStartupDiagnostics.mark("render_builder1", "evaluated");
