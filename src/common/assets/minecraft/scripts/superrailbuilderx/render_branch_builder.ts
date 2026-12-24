import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
import { SRBXVersionGuard } from "./SRBXVersionGuard";
import { SRBXToolGui } from "./SRBXToolGui";
import { SRBXAcceleratedRepeat } from "./SRBXAcceleratedRepeat";
import { SRBXEndpointAvailability } from "./SRBXEndpointAvailability";
import { SRBXToolWheel } from "./SRBXToolWheel";
import { ResourceLocation } from "net.minecraft.util";
import { SRBXRailBoundary } from "./SRBXRailBoundary";
import { SRBXRailHighlight } from "./SRBXRailHighlight";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { MCWrapperClient, NGTUtilClient } from "jp.ngt.ngtlib.util";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ModelSetVehicle } from "jp.ngt.rtm.modelpack.modelset";
import { ModelObject, Parts, VehiclePartsRenderer } from "jp.ngt.rtm.render";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailMap, RailPosition } from "jp.ngt.rtm.rail.util";
import { ICommandSender } from "net.minecraft.command";
import { EntityPlayer } from "net.minecraft.entity.player";
import { WeakHashMap } from "java.util";
import { Mouse } from "org.lwjgl.input";
import { GL11 } from "org.lwjgl.opengl";
import { SRBXInputManager as InputManager } from "./SRBXInputManager";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import { NGTOBuilderUtilClient } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtilClient";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_srbxtoolkit_1_0/lib_RTMApiCompat";
import {
	SRBXApiCompat,
	SRBXBranchRequest,
	SRBXBuilderPoint,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXMath, SRBXVec3 } from "./SRBXMath";
import { BranchBuilderRequest } from "./server_branch_builder";

declare const renderer: VehiclePartsRenderer;
const GUI_TOOL_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_branch_builder.png",
);
const MIN_LENGTH = 3,
	MAX_RADIUS = 10000,
	DEFAULT_HEIGHT = 1 / 16;
type SplitTarget = {
	core: [number, number, number];
	railKey: string;
	ratio: number;
	position: SRBXVec3;
	yaw: number;
	length: number;
	endpoint: SRBXBuilderPoint | null;
	inwardYaw?: number;
	endpointOptions?: SplitTarget[];
};
type BranchClientUpdate = {
	removed: Array<{ core: [number, number, number]; key: string }>;
	refreshed: Array<{ core: [number, number, number]; key: string }>;
};
type State = {
	split: SplitTarget | null;
	end: SRBXBuilderPoint | null;
	snapMode: "off" | "distance" | "block";
	snapIndex: number;
	locked: boolean;
	radius: number;
	radiusRepeat: SRBXAcceleratedRepeat;
	awaiting: boolean;
	pending: "create" | "undo" | null;
	ignored: { [k: string]: boolean };
};
const states: WeakHashMap<EntityVehicle, State> = new WeakHashMap();
const snapAngles = [1, 5, 15];
let keys: InputManager,
	body: Parts,
	hoverCursor: Parts,
	selectedCursor: Parts,
	line: Parts,
	curveRadius: Parts,
	curveLeft: Parts,
	curveRight: Parts,
	curveMeter: Parts,
	curveInfinity: Parts;
let markers: Parts[] = [];
let curveDigits: Parts[] = [];
function init(a: ModelSetVehicle, b: ModelObject): void {
	SRBXStartupDiagnostics.mark("render_branch_builder", "init_begin");
	try {
		void a;
		void b;
		keys = new InputManager("branch");
		keys.registerAction("help", "ヘルプを表示");
		keys.registerAction("exit", "ツールを終了");
		keys.registerAction("build", "分岐レールを生成");
		keys.registerAction("undo", "直前の生成を取り消す");
		keys.registerAction("snap", "スナップ切替");
		keys.registerAction("snapAngle", "スナップ角度変更");
		keys.registerAction("radius", "曲線半径固定切替");
		body = renderer.registerParts(new Parts("body"));
		hoverCursor = renderer.registerParts(new Parts("selectCursor"));
		selectedCursor = renderer.registerParts(new Parts("selectedCursor"));
		line = renderer.registerParts(new Parts("selectedLine"));
		curveRadius = renderer.registerParts(new Parts("curvePanel_Radius"));
		curveLeft = renderer.registerParts(new Parts("curvePanel_L"));
		curveRight = renderer.registerParts(new Parts("curvePanel_R"));
		curveMeter = renderer.registerParts(new Parts("curvePanel_m"));
		curveInfinity = renderer.registerParts(
			new Parts("curvePanel_infinity"),
		);
		for (let i = 0; i < 8; i++)
			markers.push(renderer.registerParts(new Parts(`marker${i}`)));
		for (let i = 0; i <= 9; i++)
			curveDigits.push(
				renderer.registerParts(new Parts(`curvePanel_${i}`)),
			);
	} catch (error) {
		SRBXStartupDiagnostics.failed("render_branch_builder", error);
		throw error;
	}
	SRBXStartupDiagnostics.mark("render_branch_builder", "init_complete");
}
function getState(e: EntityVehicle): State {
	let s = states.get(e);
	if (!s) {
		s = {
			split: null,
			end: null,
			snapMode: "off",
			snapIndex: 1,
			locked: false,
			radius: MAX_RADIUS,
			radiusRepeat: new SRBXAcceleratedRepeat(),
			awaiting: false,
			pending: null,
			ignored: {},
		};
		states.put(e, s);
	}
	return s;
}
function railPoint(map: RailMap, split: number, index: number): SRBXVec3 {
	const p = map.getRailPos(split, index);
	return [p[1], map.getRailHeight(split, index), p[0]];
}
function findSplit(e: EntityVehicle, pt: number): SplitTarget | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (!looking) return null;
	const world = SRBXApiCompat.getWorld(e),
		seen: { [k: string]: boolean } = {};
	let best: SplitTarget | null = null,
		dist = 2.25;
	const endpointTargets: SplitTarget[] = [];
	for (let dx = -2; dx <= 2; dx++)
		for (let dy = -2; dy <= 2; dy++)
			for (let dz = -2; dz <= 2; dz++) {
				const tile = SRBXApiCompat.getTileEntity(
					world,
					Math.floor(looking.posX) + dx,
					Math.floor(looking.posY) + dy,
					Math.floor(looking.posZ) + dz,
				);
				if (!(tile instanceof TileEntityLargeRailBase)) continue;
				const core = tile.getRailCore();
				if (
					!core ||
					SRBXApiCompat.getRailPositionUnsupportedReason(core) !== ""
				)
					continue;
				const key = SRBXApiCompat.getRailPositionCandidateKey(core);
				if (seen[key] || getState(e).ignored[key]) continue;
				seen[key] = true;
				const map = SRBXApiCompat.getLogicalRailMap(core);
				if (!map) continue;
				if (
					Math.abs(RTMApiCompat.getRailPitch(map, 1000, 0)) > 0.001 ||
					Math.abs(RTMApiCompat.getRailPitch(map, 1000, 500)) >
						0.001 ||
					Math.abs(RTMApiCompat.getRailPitch(map, 1000, 1000)) > 0.001
				)
					continue;
				const rps = readyRailPositions(core, "split candidate");
				if (!rps) continue;
				if (
					Math.abs(SRBXApiCompat.getRailPositionAnchorPitch(rps[0])) >
						0.001 ||
					Math.abs(SRBXApiCompat.getRailPositionAnchorPitch(rps[1])) >
						0.001
				)
					continue;
				const split = Math.max(2, Math.floor(map.getLength() * 2)),
					min =
						Math.floor((MIN_LENGTH * split) / map.getLength()) + 1,
					max = split - min;
				const corePos = SRBXApiCompat.getRailCorePos(core);
				const consider = (
					index: number,
					pos: SRBXVec3,
					endpoint: SRBXBuilderPoint | null,
					directionPoint?: SRBXVec3,
				) => {
					if (!endpoint && SRBXApiCompat.requiresRailBoundarySnap()) {
						const boundary = SRBXRailBoundary.findMapBoundary(
							map,
							index / split,
							min / split,
							max / split,
						);
						if (!boundary) return;
						index = boundary.ratio * split;
						pos = boundary.position;
						pos[1] -= Math.abs(
							Math.sin(
								(RTMApiCompat.getCant(
									map,
									1000000,
									Math.round(boundary.ratio * 1000000),
								) *
									Math.PI) /
									180,
							) * 1.5,
						);
					}
					const d =
						Math.pow(pos[0] - looking.posX, 2) +
						Math.pow(pos[1] - looking.posY, 2) +
						Math.pow(pos[2] - looking.posZ, 2);
					const target: SplitTarget = {
						core: corePos,
						railKey: key,
						ratio: index / split,
						position: pos,
						yaw: endpoint
							? endpoint.anchorYaw
							: RTMApiCompat.getRailYaw(
									map,
									1000000,
									Math.round((index / split) * 1000000),
								),
						length: map.getLength(),
						endpoint,
						inwardYaw: directionPoint
							? SRBXMath.horizontalYaw(pos, directionPoint)
							: undefined,
					};
					if (endpoint) endpointTargets.push(target);
					if (d >= dist) return;
					dist = d;
					best = target;
				};
				if (map.getLength() > 6 && min <= max) {
					const index = Math.max(
						min,
						Math.min(
							max,
							map.getNearlestPoint(
								split,
								looking.posX,
								looking.posZ,
							),
						),
					);
					const pos = railPoint(map, split, index);
					pos[1] -= Math.abs(
						Math.sin(
							(RTMApiCompat.getCant(map, split, index) *
								Math.PI) /
								180,
						) * 1.5,
					);
					consider(index, pos, null);
				}
				for (let index = 0; index < 2; index++) {
					const rp = rps[index] as RailPosition;
					if (
						SRBXApiCompat.requiresRailBoundarySnap() &&
						!SRBXRailBoundary.isBoundary(
							[rp.posX, rp.posY, rp.posZ],
							SRBXApiCompat.getHorizontalAnchorYaw(rp),
						)
					)
						continue;
					const endpoint: SRBXBuilderPoint = {
						kind: "rail",
						position: [rp.posX, rp.posY, rp.posZ],
						direction: rp.direction,
						anchorYaw: SRBXApiCompat.getHorizontalAnchorYaw(rp),
						anchorPitch:
							SRBXApiCompat.getRailPositionAnchorPitch(rp),
						anchorLength:
							SRBXApiCompat.getHorizontalAnchorLength(rp),
						markerPosition:
							SRBXApiCompat.getRailPositionConnectionMarkerPosition(
								rp,
							),
						core: corePos,
						index,
					};
					consider(
						index === 0 ? 0 : split,
						endpoint.position,
						endpoint,
						railPoint(map, split, index === 0 ? 1 : split - 1),
					);
				}
			}
	if (best && best.endpoint) {
		best.endpointOptions = endpointTargets.filter(
			(target) =>
				Math.abs(target.position[0] - best!.position[0]) <= 0.001 &&
				Math.abs(target.position[1] - best!.position[1]) <= 0.001 &&
				Math.abs(target.position[2] - best!.position[2]) <= 0.001,
		);
	}
	return best;
}

function chooseEndpointBase(
	target: SplitTarget,
	end: SRBXBuilderPoint,
): SplitTarget {
	const options = target.endpointOptions;
	if (!options || options.length < 2) return target;
	const extensionYaw = SRBXMath.horizontalYaw(target.position, end.position);
	let best = options[0],
		difference = Number.MAX_VALUE;
	for (let i = 0; i < options.length; i++) {
		const d = Math.abs(
			SRBXMath.relativeDegrees(options[i].inwardYaw || 0, extensionYaw),
		);
		if (d < difference) {
			difference = d;
			best = options[i];
		}
	}
	best.endpointOptions = options;
	return best;
}
function findEndpoint(e: EntityVehicle, pt: number): SRBXBuilderPoint | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (!looking) return null;
	const world = SRBXApiCompat.getWorld(e),
		loadedCores = SRBXApiCompat.getLoadedRailCores(
			world,
			looking.posX,
			looking.posZ,
			2,
		),
		seen: { [k: string]: boolean } = {};
	let best: SRBXBuilderPoint | null = null,
		dist = 4;
	for (
		let x = Math.floor(looking.posX) - 2;
		x <= Math.floor(looking.posX) + 2;
		x++
	)
		for (
			let y = Math.floor(looking.posY) - 2;
			y <= Math.floor(looking.posY) + 2;
			y++
		)
			for (
				let z = Math.floor(looking.posZ) - 2;
				z <= Math.floor(looking.posZ) + 2;
				z++
			) {
				const tile = SRBXApiCompat.getTileEntity(world, x, y, z);
				if (!(tile instanceof TileEntityLargeRailBase)) continue;
				const core = tile.getRailCore();
				if (!core) continue;
				const unsupported =
					SRBXApiCompat.getRailPositionUnsupportedReason(core);
				if (unsupported !== "" && unsupported !== "switch") continue;
				const key = SRBXApiCompat.getRailPositionCandidateKey(core);
				if (
					seen[key] ||
					(getState(e).split && key === getState(e).split!.railKey)
				)
					continue;
				seen[key] = true;
				const map =
					unsupported === "switch"
						? null
						: SRBXApiCompat.getLogicalRailMap(core);
				if (
					unsupported !== "switch" &&
					(!map ||
						Math.abs(RTMApiCompat.getRailPitch(map, 1000, 0)) >
							0.001 ||
						Math.abs(RTMApiCompat.getRailPitch(map, 1000, 500)) >
							0.001 ||
						Math.abs(RTMApiCompat.getRailPitch(map, 1000, 1000)) >
							0.001)
				)
					continue;
				const rps = readyRailPositions(core, "endpoint candidate");
				if (!rps) continue;
				for (let i = 0; i < rps.length; i++) {
					const rp = rps[i] as RailPosition;
					if (!rp) continue;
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
						Math.abs(SRBXApiCompat.getRailPositionAnchorPitch(rp)) >
						0.001
					)
						continue;
					const d =
						Math.pow(rp.posX - looking.posX, 2) +
						Math.pow(rp.posY - looking.posY, 2) +
						Math.pow(rp.posZ - looking.posZ, 2);
					if (d < dist) {
						dist = d;
						best = {
							kind: "rail",
							position: [rp.posX, rp.posY, rp.posZ],
							direction: (rp.direction + 4) & 7,
							anchorYaw: SRBXMath.normalizeDegrees(
								SRBXApiCompat.getHorizontalAnchorYaw(rp) + 180,
							),
							anchorPitch:
								-SRBXApiCompat.getRailPositionAnchorPitch(rp),
							anchorLength: 0,
							markerPosition:
								SRBXApiCompat.getRailPositionConnectionMarkerPosition(
									rp,
								),
							core: SRBXApiCompat.getRailCorePos(core),
							index: i,
						};
					}
				}
			}
	return best;
}
function freePoint(
	e: EntityVehicle,
	pt: number,
	s: State,
): SRBXBuilderPoint | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (!looking) return null;
	// The selected base rail supplies the height, as in builder A's connected
	// start. A branch remains horizontal regardless of the surface under the cursor.
	let p = SRBXMath.roundPosition(
		[looking.posX, s.split!.position[1], looking.posZ],
		s.snapMode === "off" ? 0.001 : 0.5,
	);
	p[1] = s.split!.position[1];
	if (s.locked && s.radius < MAX_RADIUS) {
		const direct = SRBXMath.horizontalYaw(s.split!.position, p),
			base = bestRootYaw(s.split!, p),
			side = SRBXMath.relativeDegrees(direct, base) <= 0 ? 1 : -1;
		const curve = SRBXMath.continueCircularCurve(
			s.split!.position,
			base,
			s.radius * side,
			SRBXMath.horizontalDistance(s.split!.position, p),
		).position;
		p[0] = curve[0];
		p[2] = curve[2];
	}
	const yaw = SRBXMath.horizontalYaw(s.split!.position, p);
	return {
		kind: "free",
		position: p,
		direction: SRBXMath.directionFromYaw(yaw + 180),
		anchorYaw: SRBXMath.normalizeDegrees(yaw + 180),
		anchorPitch: 0,
		anchorLength: 0,
		markerPosition: [
			Math.floor(p[0]) + 0.5,
			Math.floor(p[1]) + DEFAULT_HEIGHT,
			Math.floor(p[2]) + 0.5,
		],
	};
}
function hoverEnd(e: EntityVehicle, pt: number, s: State) {
	return findEndpoint(e, pt) || freePoint(e, pt, s);
}
function bestRootYaw(split: SplitTarget, end: SRBXVec3): number {
	if (split.endpoint) return split.endpoint.anchorYaw;
	const direct = SRBXMath.horizontalYaw(split.position, end),
		a = split.yaw,
		b = SRBXMath.normalizeDegrees(split.yaw + 180);
	return Math.abs(SRBXMath.relativeDegrees(direct, a)) <=
		Math.abs(SRBXMath.relativeDegrees(direct, b))
		? a
		: b;
}
function plan(
	s: State,
	endSource: SRBXBuilderPoint,
): [SRBXBuilderPoint, SRBXBuilderPoint] {
	const end = {
			...endSource,
			position: endSource.position.slice() as SRBXVec3,
			markerPosition: endSource.markerPosition.slice() as SRBXVec3,
		},
		rootYaw = bestRootYaw(s.split!, end.position),
		preserveRoot = !!s.split!.endpoint,
		root: SRBXBuilderPoint = s.split!.endpoint
			? {
					...s.split!.endpoint!,
					position: s.split!.endpoint!.position.slice() as SRBXVec3,
					markerPosition:
						s.split!.endpoint!.markerPosition.slice() as SRBXVec3,
				}
			: {
					kind: "free",
					position: s.split!.position.slice() as SRBXVec3,
					direction: SRBXMath.directionFromYaw(rootYaw),
					anchorYaw: rootYaw,
					anchorPitch: 0,
					anchorLength: 0,
					markerPosition: s.split!.position.slice() as SRBXVec3,
				};
	if (s.locked && s.radius < MAX_RADIUS && end.kind === "free") {
		const direct = SRBXMath.horizontalYaw(root.position, end.position),
			sign = SRBXMath.relativeDegrees(direct, rootYaw) <= 0 ? 1 : -1,
			r = s.radius * sign,
			chord = SRBXMath.horizontalDistance(root.position, end.position),
			angle =
				(2 * Math.asin(Math.min(1, chord / (2 * s.radius))) * 180) /
				Math.PI;
		const circularLength = SRBXMath.circularAnchorLength(r, angle);
		if (!preserveRoot) root.anchorLength = circularLength;
		end.anchorYaw = SRBXMath.normalizeDegrees(rootYaw - angle * sign + 180);
		end.direction = SRBXMath.directionFromYaw(end.anchorYaw);
		end.anchorLength = circularLength;
	} else if (end.kind === "rail") {
		const length = SRBXMath.fixedPairAnchorLength(
			root.position,
			root.anchorYaw,
			0,
			end.position,
			end.anchorYaw,
			end.anchorPitch,
		);
		if (!preserveRoot) root.anchorLength = length;
		end.anchorLength = length;
	} else {
		const c = SRBXMath.circularConnection(
			root.position,
			root.anchorYaw,
			0,
			end.position,
		);
		if (!preserveRoot) root.anchorLength = c.anchorLength;
		end.anchorYaw = c.freeYaw;
		end.anchorPitch = c.freePitch;
		end.direction = SRBXMath.directionFromYaw(end.anchorYaw);
		end.anchorLength = c.anchorLength;
	}
	return [root, end];
}
function renderAt(e: EntityVehicle, pt: number, p: SRBXVec3, part: Parts) {
	const o = NGTOBuilderUtilClient.getInterpolatedPos(e, pt);
	GL11.glPushMatrix();
	GL11.glTranslatef(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
	part.render(renderer);
	GL11.glPopMatrix();
}
function segment(e: EntityVehicle, pt: number, a: SRBXVec3, b: SRBXVec3) {
	const len = SRBXMath.distance(a, b);
	if (len < 0.001) return;
	const o = NGTOBuilderUtilClient.getInterpolatedPos(e, pt),
		dx = b[0] - a[0],
		dy = b[1] - a[1],
		dz = b[2] - a[2];
	GL11.glPushMatrix();
	GL11.glTranslatef(
		(a[0] + b[0]) / 2 - o[0],
		(a[1] + b[1]) / 2 - o[1],
		(a[2] + b[2]) / 2 - o[2],
	);
	GL11.glRotatef((Math.atan2(dx, dz) * 180) / Math.PI, 0, 1, 0);
	GL11.glRotatef(
		(-Math.atan2(dy, Math.sqrt(dx * dx + dz * dz)) * 180) / Math.PI,
		1,
		0,
		0,
	);
	GL11.glScalef(1, 1, len / 2);
	line.render(renderer);
	GL11.glPopMatrix();
}
function preview(
	e: EntityVehicle,
	pt: number,
	a: SRBXBuilderPoint,
	b: SRBXBuilderPoint,
) {
	const c0 = SRBXMath.pointAtYawPitchDistance(
			a.position,
			a.anchorYaw,
			a.anchorPitch,
			a.anchorLength,
		),
		c1 = SRBXMath.pointAtYawPitchDistance(
			b.position,
			b.anchorYaw,
			b.anchorPitch,
			b.anchorLength,
		);
	let previous = a.position;
	let length = 0;
	for (let i = 1; i <= 48; i++) {
		const p = SRBXMath.cubicBezierPoint(
			a.position,
			c0,
			c1,
			b.position,
			i / 48,
		);
		segment(e, pt, previous, p);
		length += SRBXMath.distance(previous, p);
		previous = p;
	}
	return length;
}
function radiusPanel(
	e: EntityVehicle,
	pt: number,
	p: SRBXVec3,
	radius: number,
): void {
	const o = NGTOBuilderUtilClient.getInterpolatedPos(e, pt),
		dx = o[0] - p[0],
		dy = o[1] - p[1],
		dz = o[2] - p[2],
		h = Math.sqrt(dx * dx + dz * dz);
	GL11.glPushMatrix();
	GL11.glEnable(GL11.GL_BLEND);
	GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
	GL11.glColor4f(1, 1, 1, 1);
	GL11.glTranslatef(p[0] - o[0], p[1] - o[1] + 0.5, p[2] - o[2]);
	GL11.glRotatef((Math.atan2(dx, dz) * 180) / Math.PI + 180, 0, 1, 0);
	GL11.glRotatef((Math.atan2(dy, h) * 180) / Math.PI, 1, 0, 0);
	if (!isFinite(radius) || Math.abs(radius) >= MAX_RADIUS) {
		curveRadius.render(renderer);
		curveInfinity.render(renderer);
		curveMeter.render(renderer);
	} else {
		const text = String(Math.floor(Math.abs(radius)));
		GL11.glTranslatef((text.length - 1) / 2, 0, 0);
		for (let i = 0; i < text.length; i++) {
			GL11.glPushMatrix();
			GL11.glTranslatef(-i, 0, 0);
			curveDigits[Number(text.substring(i, i + 1))].render(renderer);
			if (i === 0) {
				curveRadius.render(renderer);
				if (radius > 0) curveRight.render(renderer);
				if (radius < 0) curveLeft.render(renderer);
			}
			if (i === text.length - 1) curveMeter.render(renderer);
			GL11.glPopMatrix();
		}
	}
	GL11.glDisable(GL11.GL_BLEND);
	GL11.glPopMatrix();
}
function send(e: EntityVehicle, s: State, r: BranchBuilderRequest) {
	const d = e.getResourceState().getDataMap();
	if (!SRBXVersionGuard.send(d, "branchBuilderRequest", r)) return;
	d.setString("branchBuilderResult", "waiting", 1);
	s.awaiting = true;
	s.pending = r.action;
}
function handleResult(sender: ICommandSender, e: EntityVehicle, s: State) {
	const d = e.getResourceState().getDataMap(),
		r = d.getString("branchBuilderResult");
	if (!s.awaiting || !s.pending || !r || r === "waiting") return;
	s.awaiting = false;
	if (r === "undo_ok") d.setBoolean("branchBuilderCanUndo", false, 0);
	const u = NGTOBuilderUtil.getJsonData<BranchClientUpdate>(
		d,
		"branchBuilderClientUpdate",
	);
	if (u) {
		const rawRefreshed = Array.isArray(u.refreshed) ? u.refreshed : [];
		const rawRemoved = Array.isArray(u.removed) ? u.removed : [];
		const refreshed = rawRefreshed.filter((rail) => !!rail);
		const removed = rawRemoved.filter((rail) => !!rail);
		if (
			refreshed.length !== rawRefreshed.length ||
			removed.length !== rawRemoved.length
		)
			NGTLog.debug(
				"[SuperRailBuilderX client update] ignored null rail entries: tool=branch",
			);

		const world = SRBXApiCompat.getWorld(e),
			fresh: { [k: string]: boolean } = {};
		for (let i = 0; i < refreshed.length; i++)
			fresh[refreshed[i].key] = true;
		for (let i = 0; i < removed.length; i++) {
			if (!fresh[removed[i].key]) {
				s.ignored[removed[i].key] = true;
				SRBXApiCompat.removeRailClientGhost(
					world,
					removed[i].core,
					removed[i].key,
				);
			}
		}
		for (let i = 0; i < refreshed.length; i++) {
			delete s.ignored[refreshed[i].key];
			const t = SRBXApiCompat.getTileEntity(
				world,
				refreshed[i].core[0],
				refreshed[i].core[1],
				refreshed[i].core[2],
			);
			if (t instanceof TileEntityLargeRailBase) {
				const c = t.getRailCore();
				if (c) SRBXApiCompat.refreshRailCoreClient(c);
			}
		}
	}
	NGTLog.sendChatMessage(
		sender,
		r === "ok"
			? "§a[SuperRailBuilderX] 分岐レールを生成しました"
			: r === "undo_ok"
				? "§a[SuperRailBuilderX] 分岐生成前へ戻しました"
				: `§c[SuperRailBuilderX] 処理失敗: ${r}`,
	);
	if (r === "ok") {
		s.split = null;
		s.end = null;
	}
	s.pending = null;
	d.setString("branchBuilderResult", "", 1);
}

function renderRailHighlight(
	e: EntityVehicle,
	pt: number,
	map: RailMap,
	color: string,
): void {
	const origin = NGTOBuilderUtilClient.getInterpolatedPos(e, pt);
	GL11.glPushMatrix();
	GL11.glTranslatef(-origin[0], -origin[1], -origin[2]);
	SRBXRailHighlight.render(e, map, color, 0.6);
	GL11.glPopMatrix();
}

const missingPositionReports: { [phase: string]: boolean } = {};
function readyRailPositions(core: TileEntityLargeRailCore, phase: string) {
	const positions = SRBXApiCompat.getEditableRailPositions(core);
	if (positions && positions.length >= 2 && positions[0] && positions[1])
		return positions;
	if (!missingPositionReports[phase]) {
		missingPositionReports[phase] = true;
		NGTLog.debug(
			`[SuperRailBuilderX branch] unready rail skipped: phase=${phase}, core=${SRBXApiCompat.getRailCorePos(core)}, positions=${positions ? positions.length : "null"}`,
		);
	}
	return null;
}

function renderEndpointHoverHighlights(
	e: EntityVehicle,
	pt: number,
	target: SplitTarget,
	selected: boolean,
	showAlternatives: boolean,
): void {
	const world = SRBXApiCompat.getWorld(e),
		seen: { [key: string]: boolean } = {};
	for (let dx = -2; dx <= 2; dx++)
		for (let dy = -2; dy <= 2; dy++)
			for (let dz = -2; dz <= 2; dz++) {
				const tile = SRBXApiCompat.getTileEntity(
					world,
					Math.floor(target.position[0]) + dx,
					Math.floor(target.position[1]) + dy,
					Math.floor(target.position[2]) + dz,
				);
				if (!(tile instanceof TileEntityLargeRailBase)) continue;
				const referenced = tile.getRailCore();
				if (!referenced) continue;
				const corePos = SRBXApiCompat.getRailCorePos(referenced),
					coreTile = SRBXApiCompat.getTileEntity(
						world,
						corePos[0],
						corePos[1],
						corePos[2],
					),
					core =
						coreTile instanceof TileEntityLargeRailBase
							? coreTile.getRailCore()
							: null;
				if (!core) continue;
				const key = SRBXApiCompat.getRailPositionCandidateKey(core);
				if (seen[key]) continue;
				if (selected && !showAlternatives && key !== target.railKey)
					continue;
				const positions = readyRailPositions(
					core,
					"endpoint highlight",
				);
				if (!positions) continue;
				let connected = false;
				for (let i = 0; i < positions.length; i++)
					if (
						positions[i] &&
						Math.abs(positions[i].posX - target.position[0]) <=
							0.001 &&
						Math.abs(positions[i].posY - target.position[1]) <=
							0.001 &&
						Math.abs(positions[i].posZ - target.position[2]) <=
							0.001
					)
						connected = true;
				if (!connected) continue;
				const map = SRBXApiCompat.getLogicalRailMap(core);
				if (!map) continue;
				seen[key] = true;
				renderRailHighlight(
					e,
					pt,
					map,
					selected && key === target.railKey ? "00ffff" : "ffff00",
				);
			}
}

function help(sender: ICommandSender) {
	if (SRBXApiCompat.requiresRailBoundarySnap())
		NGTLog.sendChatMessage(
			sender,
			"接続端点はブロック境界へ合わせます。既設の内部端点への接続はできません。",
		);
	NGTLog.sendChatMessage(sender, "--- SuperRailBuilderX 分岐生成 ---");
	NGTLog.sendChatMessage(
		sender,
		"[右クリック] 分割点→自由点/別レール端点を選択",
	);
	NGTLog.sendChatMessage(sender, "[左クリック] 1段階戻る");
	NGTLog.sendChatMessage(
		sender,
		keys.label("snap") + " スナップOFF→距離→ブロックを切替",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("snapAngle") + " 距離スナップの角度を1/5/15度に切替",
	);
	NGTLog.sendChatMessage(sender, keys.label("radius") + " 半径固定を切替");
	NGTLog.sendChatMessage(
		sender,
		keys.label("radiusDecrease") + " 固定半径を減少（1m、長押しで10m）",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("radiusIncrease") + " 固定半径を増加（1m、長押しで10m）",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("radiusDecreaseFast") +
			" 固定半径を減少（100m単位、長押し加速なし）",
	);
	NGTLog.sendChatMessage(
		sender,
		keys.label("radiusIncreaseFast") +
			" 固定半径を増加（100m単位、長押し加速なし）",
	);
	NGTLog.sendChatMessage(sender, keys.getDescription("build"));
	NGTLog.sendChatMessage(sender, keys.getDescription("undo"));
	NGTLog.sendChatMessage(sender, keys.getDescription("exit"));
	SRBXToolGui.helpFooter(sender);
}
function input(
	host: EntityPlayer,
	e: EntityVehicle,
	pt: number,
	right: boolean,
	left: boolean,
) {
	const s = getState(e),
		sender = host as unknown as ICommandSender,
		d = e.getResourceState().getDataMap();
	if (keys.pressed("help")) help(sender);
	if (keys.down("exit")) d.setBoolean("isEndEdit", true, 1);
	if (keys.pressed("snap")) {
		s.snapMode =
			s.snapMode === "off"
				? "distance"
				: s.snapMode === "distance"
					? "block"
					: "off";
		NGTLog.sendChatMessage(
			sender,
			`[SuperRailBuilderX] スナップ: ${s.snapMode === "off" ? "OFF" : s.snapMode === "distance" ? "\u8ddd\u96e2" : "\u30d6\u30ed\u30c3\u30af"}`,
		);
	}
	if (keys.pressed("snapAngle")) {
		s.snapIndex = (s.snapIndex + 1) % snapAngles.length;
		NGTLog.sendChatMessage(
			sender,
			`[SuperRailBuilderX] 角度スナップ: ${snapAngles[s.snapIndex]}度`,
		);
	}
	if (keys.pressed("radius")) {
		if (!s.locked && s.split) {
			const hover = s.end || hoverEnd(e, pt, s);
			if (hover) {
				const pair = plan(s, hover);
				const c0 = SRBXMath.pointAtYawPitchDistance(
					pair[0].position,
					pair[0].anchorYaw,
					pair[0].anchorPitch,
					pair[0].anchorLength,
				);
				const c1 = SRBXMath.pointAtYawPitchDistance(
					pair[1].position,
					pair[1].anchorYaw,
					pair[1].anchorPitch,
					pair[1].anchorLength,
				);
				const radius = SRBXMath.approximateBezierRadius(
					pair[0].position,
					c0,
					c1,
					pair[1].position,
				);
				s.radius = isFinite(radius)
					? Math.max(
							1,
							Math.min(MAX_RADIUS, Math.round(Math.abs(radius))),
						)
					: MAX_RADIUS;
			}
		}
		s.locked = !s.locked;
	}
	const ctrl =
		keys.isHeld("radiusIncreaseFast") || keys.isHeld("radiusDecreaseFast");
	const radiusDelta = s.radiusRepeat.update(
		Date.now(),
		s.awaiting || !s.locked
			? 0
			: Number(
					keys.isHeld("radiusIncrease") ||
						keys.isHeld("radiusIncreaseFast"),
				) -
					Number(
						keys.isHeld("radiusDecrease") ||
							keys.isHeld("radiusDecreaseFast"),
					),
		ctrl ? 100 : 1,
		!ctrl,
	);
	if (radiusDelta)
		s.radius = Math.max(1, Math.min(MAX_RADIUS, s.radius + radiusDelta));
	if (left && !s.awaiting) {
		if (s.end) s.end = null;
		else s.split = null;
	}
	if (right && !s.awaiting) {
		if (!s.split) {
			s.split = findSplit(e, pt);
			if (s.split)
				NGTLog.debug(
					`[SuperRailBuilderX branch] split selected: railKey=${s.split.railKey}, ratio=${s.split.ratio}, endpoint=${s.split.endpoint !== null}, endpointOptions=${s.split.endpointOptions ? s.split.endpointOptions.length : 0}`,
				);
		} else if (!s.end) {
			s.end = hoverEnd(e, pt, s);
			if (s.end) {
				s.split = chooseEndpointBase(s.split, s.end);
				NGTLog.debug(
					`[SuperRailBuilderX branch] base resolved: railKey=${s.split.railKey}, extensionYaw=${SRBXMath.horizontalYaw(s.split.position, s.end.position)}, inwardYaw=${s.split.inwardYaw}`,
				);
			}
		}
	}
	if (keys.pressed("build") && !s.awaiting && s.split && s.end) {
		const p = plan(s, s.end),
			request: SRBXBranchRequest = {
				core: s.split.core,
				railKey: s.split.railKey,
				ratio: s.split.ratio,
				branchStart: p[0],
				branchEnd: p[1],
			};
		send(e, s, { action: "create", plan: request });
	}
	if (
		keys.pressed("undo") &&
		!s.awaiting &&
		d.getBoolean("branchBuilderCanUndo")
	)
		send(e, s, { action: "undo" });
	handleResult(sender, e, s);
}
function renderToolGui(
	s: State,
	previewLength: number | null,
	previewRadius: number | null,
): void {
	SRBXToolGui.render("分岐生成", GUI_TOOL_ICON, [
		{
			iconX: 4,
			iconY: 0,
			enabled: s.snapMode !== "off",
			label:
				s.snapMode === "block"
					? "\u30d6\u30ed\u30c3\u30af"
					: s.snapMode === "distance"
						? snapAngles[s.snapIndex] + "°"
						: "",
		},
		{
			iconX: 4,
			iconY: 1,
			enabled: s.locked,
			label: SRBXToolGui.formatRadius(
				s.locked
					? s.radius >= MAX_RADIUS
						? Infinity
						: s.radius
					: s.split
						? previewRadius
						: null,
			),
		},
		{
			iconX: 4,
			iconY: 2,
			label: SRBXToolGui.formatLength(
				s.split ? (previewLength === null ? 0 : previewLength) : null,
			),
		},
	]);
}

function render(e: EntityVehicle, pass: number, pt: number): void {
	if (!e) {
		body.render(renderer);
		return;
	}
	body.render(renderer);
	const d = e.getResourceState().getDataMap(),
		world = SRBXApiCompat.getWorld(e),
		player = MCWrapperClient.getPlayer(),
		id = d.getString("hostPlayerEntityId"),
		host = id
			? (world.getEntityByID(Number(id)) as unknown as EntityPlayer)
			: null;
	if (!host || host !== player) return;
	SRBXApiCompat.doFollowing(e, host);
	if (SRBXToolWheel.update(e, renderer.currentMatId === 0 && pass === 0))
		return;
	const s = getState(e),
		split = s.split || findSplit(e, pt);
	let previewLength: number | null = null;
	let previewRadius: number | null = null;
	if (split) {
		if (split.endpoint && !s.awaiting)
			renderEndpointHoverHighlights(e, pt, split, !!s.split, !s.end);
		const tile = SRBXApiCompat.getTileEntity(
			world,
			split.core[0],
			split.core[1],
			split.core[2],
		);
		if (tile instanceof TileEntityLargeRailBase) {
			const core = tile.getRailCore(),
				map = core ? SRBXApiCompat.getLogicalRailMap(core) : null;
			if (map && !split.endpoint) {
				const o = NGTOBuilderUtilClient.getInterpolatedPos(e, pt);
				GL11.glPushMatrix();
				GL11.glTranslatef(-o[0], -o[1], -o[2]);
				SRBXRailHighlight.render(
					e,
					map,
					s.split ? "00ffff" : "ffff00",
					0.6,
				);
				GL11.glPopMatrix();
			}
		}
		renderAt(e, pt, split.position, s.split ? selectedCursor : hoverCursor);
	}
	if (s.split) {
		const end = s.end || hoverEnd(e, pt, s);
		if (end) {
			s.split = chooseEndpointBase(s.split, end);
			const p = plan(s, end);
			renderAt(e, pt, end.position, s.end ? selectedCursor : hoverCursor);
			renderAt(e, pt, end.markerPosition, markers[end.direction & 7]);
			previewLength = preview(e, pt, p[0], p[1]);
			const displayedRadius = s.locked
				? s.radius
				: p[0].curveRadius === undefined
					? SRBXMath.approximateBezierRadius(
							p[0].position,
							SRBXMath.pointAtYawPitchDistance(
								p[0].position,
								p[0].anchorYaw,
								p[0].anchorPitch,
								p[0].anchorLength,
							),
							SRBXMath.pointAtYawPitchDistance(
								p[1].position,
								p[1].anchorYaw,
								p[1].anchorPitch,
								p[1].anchorLength,
							),
							p[1].position,
						)
					: p[0].curveRadius;
			previewRadius = displayedRadius;
			radiusPanel(
				e,
				pt,
				[
					(p[0].position[0] + p[1].position[0]) / 2,
					(p[0].position[1] + p[1].position[1]) / 2,
					(p[0].position[2] + p[1].position[2]) / 2,
				],
				displayedRadius,
			);
		}
	}
	const gui = NGTUtilClient.getMinecraft().currentScreen !== null,
		left = Mouse.isButtonDown(0),
		right = Mouse.isButtonDown(1),
		pl = d.getBoolean("prevIsLeftClick"),
		pr = d.getBoolean("prevIsRightClick");
	if (left !== pl) d.setBoolean("prevIsLeftClick", left, 0);
	if (right !== pr) d.setBoolean("prevIsRightClick", right, 0);
	if (renderer.currentMatId === 0 && pass === 0) keys.update();
	if (!gui && renderer.currentMatId === 0 && pass === 0) {
		if (!SRBXToolWheel.inputBlocked())
			input(host, e, pt, !pr && right, !pl && left);
		renderToolGui(s, previewLength, previewRadius);
	}
}

SRBXStartupDiagnostics.mark("render_branch_builder", "evaluated");
