import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
import { SRBXRailProtectionSession } from "./SRBXRailProtectionSession";
import { SRBXToolSwitchServer } from "./SRBXToolSwitchServer";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ScriptExecuter } from "jp.ngt.rtm.modelpack";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { WeakHashMap } from "java.util";
import { ErrorLogger } from "../lib_srbxtoolkit_1_0/lib_ErrorLogger";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import {
	RailCorePos,
	SRBXApiCompat,
	SRBXBuilderPoint,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXMath } from "./SRBXMath";
import { TileEntityLargeRailBase } from "jp.ngt.rtm.rail";

const VERSION = "1.1.2";
const MAX_COPY_RAILS = 128;
const MIN_RAIL_LENGTH = 2;

export type DoubleTrackCopyPlan = {
	sourceCore: RailCorePos;
	sourceRailKey: string;
	sourceStart: RailCorePos;
	sourceEnd: RailCorePos;
	start: SRBXBuilderPoint;
	end: SRBXBuilderPoint;
};

export type DoubleTrackCopyRequest =
	{ action: "create"; plans: DoubleTrackCopyPlan[] } | { action: "undo" };

type CreatedRail = { core: RailCorePos; key: string };
type UndoRecord = { rails: CreatedRail[] };

function sourceCantPoints(
	world: net.minecraft.world.World,
	plan: DoubleTrackCopyPlan,
): [SRBXBuilderPoint, SRBXBuilderPoint] | null {
	for (const position of [plan.sourceCore, plan.sourceStart, plan.sourceEnd])
		if (
			!position ||
			position.length !== 3 ||
			!position.every(
				(value) => typeof value === "number" && isFinite(value),
			)
		)
			return null;
	const tile = SRBXApiCompat.getTileEntity(
		world,
		plan.sourceCore[0],
		plan.sourceCore[1],
		plan.sourceCore[2],
	);
	if (!(tile instanceof TileEntityLargeRailBase)) return null;
	const core = tile.getRailCore();
	if (
		!core ||
		SRBXApiCompat.getRailPositionCandidateKey(core) !== plan.sourceRailKey
	)
		return null;
	const positions = SRBXApiCompat.getEditableRailPositions(core);
	if (!positions || positions.length !== 2) return null;
	const expected = [plan.sourceStart, plan.sourceEnd];
	const points = [plan.start, plan.end];
	for (let i = 0; i < 2; i++) {
		const rp = positions[i];
		if (
			Math.abs(rp.posX - expected[i][0]) > 0.001 ||
			Math.abs(rp.posY - expected[i][1]) > 0.001 ||
			Math.abs(rp.posZ - expected[i][2]) > 0.001
		)
			return null;
		const cantEdge = SRBXApiCompat.getRailPositionCantEdge(rp);
		const cantCenter = SRBXApiCompat.getRailPositionCantCenter(rp);
		const cantRandom = SRBXApiCompat.getRailPositionCantRandom(rp);
		if (
			![cantEdge, cantCenter, cantRandom].every(
				(value) => typeof value === "number" && isFinite(value),
			)
		)
			return null;
		points[i] = { ...points[i], cantEdge, cantCenter, cantRandom };
	}
	return [points[0], points[1]];
}

const hosts: WeakHashMap<Entity, EntityPlayer> = new WeakHashMap();
const undoRecords: WeakHashMap<EntityVehicle, UndoRecord> = new WeakHashMap();

function pointControl(point: SRBXBuilderPoint): RailCorePos {
	const horizontal = SRBXMath.pointAtYawPitchDistance(
		point.position,
		point.anchorYaw,
		0,
		point.anchorLength,
	);
	const verticalLength =
		point.anchorLengthVertical === undefined
			? point.anchorLength
			: point.anchorLengthVertical;
	return [
		horizontal[0],
		point.position[1] +
			Math.sin((point.anchorPitch * Math.PI) / 180) * verticalLength,
		horizontal[2],
	];
}

function plannedLength(plan: DoubleTrackCopyPlan): number {
	return SRBXMath.cubicBezierLength(
		plan.start.position,
		pointControl(plan.start),
		pointControl(plan.end),
		plan.end.position,
	);
}

function rollback(
	world: net.minecraft.world.World,
	created: CreatedRail[],
): void {
	for (let i = created.length - 1; i >= 0; i--) {
		const rail = created[i];
		const result = SRBXApiCompat.undoBuilderRail(
			world,
			rail.core[0],
			rail.core[1],
			rail.core[2],
			rail.key,
		);
		NGTLog.debug(
			`[SuperRailBuilderX double-track-copy] rollback: index=${i}, core=${rail.core[0]},${rail.core[1]},${rail.core[2]}, key=${rail.key}, result=${result}`,
		);
	}
}

function processRequest(
	entity: EntityVehicle,
	host: EntityPlayer,
	request: DoubleTrackCopyRequest,
): string {
	const world = SRBXApiCompat.getWorld(entity);
	if (!request || (request.action !== "create" && request.action !== "undo"))
		return "invalid_request";
	if (request.action === "undo") {
		const undo = undoRecords.get(entity);
		if (!undo) return "nothing_to_undo";
		for (let i = undo.rails.length - 1; i >= 0; i--) {
			const rail = undo.rails[i];
			const result = SRBXApiCompat.undoBuilderRail(
				world,
				rail.core[0],
				rail.core[1],
				rail.core[2],
				rail.key,
			);
			if (result !== "ok") return result;
		}
		NGTOBuilderUtil.sendJsonData(
			entity.getResourceState().getDataMap(),
			"doubleTrackCopyRemovedRails",
			undo.rails,
		);
		undoRecords.remove(entity);
		return "undo_ok";
	}
	if (
		!request.plans ||
		request.plans.length === 0 ||
		request.plans.length > MAX_COPY_RAILS
	)
		return "invalid_plan_count";
	for (let i = 0; i < request.plans.length; i++)
		if (plannedLength(request.plans[i]) <= MIN_RAIL_LENGTH)
			return "rail_too_short";
	const sourceKeys = request.plans.map((plan) => plan.sourceRailKey);
	const created: CreatedRail[] = [];
	for (let i = 0; i < request.plans.length; i++) {
		const plan = request.plans[i];
		// Re-read the source on the server. Snapped endpoints retain its cant,
		// even when the neighbour deliberately has a different edge cant.
		const points = sourceCantPoints(world, plan);
		if (!points) {
			rollback(world, created);
			return "source_rail_changed";
		}
		const result = SRBXApiCompat.createBuilderRail(
			world,
			host,
			points[0],
			points[1],
			sourceKeys.concat(created.map((rail) => rail.key)),
			{
				preserveEndpointCant: true,
				core: plan.sourceCore,
				railKey: plan.sourceRailKey,
				startPosition: plan.sourceStart,
				endPosition: plan.sourceEnd,
			},
		);
		if (result.status !== "ok" || !result.undoCore || !result.undoKey) {
			NGTLog.debug(
				`[SuperRailBuilderX double-track-copy] creation failed: plan=${i + 1}/${request.plans.length}, sourceKey=${plan.sourceRailKey}, sourceCore=${plan.sourceCore[0]},${plan.sourceCore[1]},${plan.sourceCore[2]}, start=${plan.start.position[0]},${plan.start.position[1]},${plan.start.position[2]}, end=${plan.end.position[0]},${plan.end.position[1]},${plan.end.position[2]}, created=${created.length}, result=${result.status}`,
			);
			rollback(world, created);
			return result.status;
		}
		created.push({ core: result.undoCore, key: result.undoKey });
	}
	undoRecords.put(entity, { rails: created });
	return "ok";
}

function onUpdate(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	SRBXRailProtectionSession.retry();
	void scriptExecuter;
	entity.rotationYaw = 0;
	const dataMap = entity.getResourceState().getDataMap();
	let host = hosts.get(entity) || SRBXToolSwitchServer.restoreHost(entity);
	if (host) hosts.put(entity, host);
	const rider = SRBXApiCompat.getRider(entity) as unknown as EntityPlayer;
	const ridingEntity = SRBXApiCompat.getRidingEntity(entity);
	if (dataMap.getString("VERSIONS") === "")
		dataMap.setString("VERSIONS", VERSION, 1);
	if (!host) {
		if (rider) {
			host = rider;
			hosts.put(entity, host);
			dataMap.setString(
				"hostPlayerEntityId",
				String(host.getEntityId()),
				1,
			);
			SRBXApiCompat.dismountPlayer(entity);
			SRBXApiCompat.startRiding(entity, host);
		} else if (ridingEntity instanceof EntityPlayer) {
			host = ridingEntity;
			hosts.put(entity, host);
			dataMap.setString(
				"hostPlayerEntityId",
				String(host.getEntityId()),
				1,
			);
		}
		return;
	}
	SRBXApiCompat.doFollowing(entity, host);
	if (rider) {
		SRBXApiCompat.dismountPlayer(entity);
		dataMap.setBoolean("isEndEdit", true, 1);
	}
	if (dataMap.getBoolean("isEndEdit")) {
		entity.setDead();
		return;
	}
	if (SRBXToolSwitchServer.update(entity, host)) return;
	const canUndo = undoRecords.get(entity) !== null;
	if (dataMap.getBoolean("doubleTrackCopyCanUndo") !== canUndo)
		dataMap.setBoolean("doubleTrackCopyCanUndo", canUndo, 1);
	const request = NGTOBuilderUtil.getJsonData<DoubleTrackCopyRequest>(
		dataMap,
		"doubleTrackCopyRequest",
	);
	if (!request) return;
	try {
		const result = SRBXRailProtectionSession.run(
			SRBXApiCompat.getWorld(entity),
			() => processRequest(entity, host, request),
		);
		dataMap.setString("doubleTrackCopyResult", result, 1);
		const updatedCanUndo = undoRecords.get(entity) !== null;
		if (dataMap.getBoolean("doubleTrackCopyCanUndo") !== updatedCanUndo)
			dataMap.setBoolean("doubleTrackCopyCanUndo", updatedCanUndo, 1);
		NGTLog.debug(
			`[SuperRailBuilderX double-track-copy] request completed: action=${request.action}, result=${result}`,
		);
	} catch (error) {
		ErrorLogger.log(
			"SuperRailBuilderX double-track-copy",
			"processRequest",
			error,
			{ action: request.action },
		);
		dataMap.setString("doubleTrackCopyResult", "internal_error", 1);
	} finally {
		NGTOBuilderUtil.resetJsonData(dataMap, "doubleTrackCopyRequest");
	}
}

SRBXStartupDiagnostics.mark("server_double_track_copy", "evaluated");
