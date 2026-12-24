import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
import { SRBXRailProtectionSession } from "./SRBXRailProtectionSession";
import { SRBXToolSwitchServer } from "./SRBXToolSwitchServer";
import { SRBXEndpointSlide, SlideRequest } from "./SRBXEndpointSlide";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ScriptExecuter } from "jp.ngt.rtm.modelpack";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { WeakHashMap } from "java.util";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { ErrorLogger } from "../lib_srbxtoolkit_1_0/lib_ErrorLogger";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import {
	RailCorePos,
	SRBXApiCompat,
	SRBXBuilderPoint,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";

const VERSION = "1.1.2";

export type RailPositionMoveTarget = {
	core: [number, number, number];
	railKey?: string;
	index: number;
	original: [number, number, number];
};

export type RailPositionConnectedMove = {
	target: RailPositionMoveTarget;
	destination: RailCorePos;
};

export type RailPositionParallelMoveRequest = {
	action?: "move";
	mode: "parallel";
	core: RailCorePos;
	railKey: string;
	originalStart: RailCorePos;
	originalEnd: RailCorePos;
	originalStartPoint: SRBXBuilderPoint;
	originalEndPoint: SRBXBuilderPoint;
	start: SRBXBuilderPoint;
	end: SRBXBuilderPoint;
	connectedMoves?: RailPositionConnectedMove[];
};

export type RailPositionMoveRequest =
	| { action: "undo" }
	| SlideRequest
	| {
			action?: "move";
			mode?: "endpoint";
			targets: RailPositionMoveTarget[];
			destination: RailCorePos;
			destinationEndpoint?: RailPositionMoveTarget;
	  }
	| RailPositionParallelMoveRequest
	| {
			action?: "move";
			mode: "parallel_multi";
			plans: RailPositionParallelMoveRequest[];
	  };

const hosts: WeakHashMap<Entity, EntityPlayer> = new WeakHashMap();
type RemovedRail = { core: RailCorePos; key: string };
type EndpointUndoOperation = {
	originalPoint?: SRBXBuilderPoint;
	mode: "endpoint";
	core: RailCorePos;
	railKey: string;
	index: number;
	original: RailCorePos;
	destination: RailCorePos;
};
type ParallelUndoOperation = {
	mode: "parallel";
	core: RailCorePos;
	railKey: string;
	originalStart: RailCorePos;
	originalEnd: RailCorePos;
	start: SRBXBuilderPoint;
	end: SRBXBuilderPoint;
};
type UndoOperation = EndpointUndoOperation | ParallelUndoOperation;
const undoRecords: WeakHashMap<EntityVehicle, { operations: UndoOperation[] }> =
	new WeakHashMap();

function validateEndpointSnap(
	world: net.minecraft.world.World,
	request: Extract<RailPositionMoveRequest, { targets: unknown }>,
): string {
	if (request.mode === "slide") return "ok";
	if (!request.destinationEndpoint) return "ok";
	const endpoint = request.destinationEndpoint;
	if (
		request.targets.length !== 1 ||
		!request.targets[0] ||
		!request.targets[0].core ||
		!request.targets[0].original ||
		!endpoint.core ||
		!endpoint.original ||
		!samePosition(endpoint.original, request.destination) ||
		!isFinite(endpoint.index) ||
		Math.floor(endpoint.index) !== endpoint.index
	)
		return "invalid_destination_endpoint";
	const core = resolveCurrentCore(world, endpoint.core, endpoint.railKey);
	const source = resolveCurrentCore(
		world,
		request.targets[0].core,
		request.targets[0].railKey,
	);
	if (
		!core ||
		!source ||
		SRBXApiCompat.getRailPositionCandidateKey(source) ===
			SRBXApiCompat.getRailPositionCandidateKey(core)
	)
		return "destination_endpoint_changed";
	const positions = SRBXApiCompat.getEditableRailPositions(core);
	const rp = positions[endpoint.index];
	if (!rp || !samePosition([rp.posX, rp.posY, rp.posZ], request.destination))
		return "destination_endpoint_changed";
	const near = SRBXApiCompat.getLoadedRailCores(world, rp.posX, rp.posZ, 48);
	for (let i = 0; i < near.length; i++) {
		const key = SRBXApiCompat.getRailPositionCandidateKey(near[i]);
		const ends = SRBXApiCompat.getEditableRailPositions(near[i]);
		for (let j = 0; j < ends.length; j++) {
			const p = ends[j];
			if (
				key !== SRBXApiCompat.getRailPositionCandidateKey(core) &&
				samePosition([p.posX, p.posY, p.posZ], request.destination)
			)
				return "destination_endpoint_connected";
			if (
				key !== SRBXApiCompat.getRailPositionCandidateKey(source) &&
				samePosition(
					[p.posX, p.posY, p.posZ],
					request.targets[0].original,
				)
			)
				return "source_endpoint_connected";
		}
	}
	return "ok";
}

function isMoveSuccess(result: string): boolean {
	return (
		result === "ok" ||
		result === "ok_sectioned" ||
		result === "ok_normal_crossing"
	);
}

function samePosition(a: RailCorePos, b: RailCorePos): boolean {
	return (
		Math.abs(a[0] - b[0]) <= 0.001 &&
		Math.abs(a[1] - b[1]) <= 0.001 &&
		Math.abs(a[2] - b[2]) <= 0.001
	);
}

function resolveCurrentCore(
	world: any,
	position: RailCorePos,
	expectedKey?: string,
): TileEntityLargeRailCore | null {
	const tile = SRBXApiCompat.getTileEntity(
		world,
		position[0],
		position[1],
		position[2],
	);
	if (tile instanceof TileEntityLargeRailBase) {
		const core = tile.getRailCore();
		if (
			core &&
			(!expectedKey ||
				SRBXApiCompat.getRailPositionCandidateKey(core) === expectedKey)
		)
			return core;
	}
	if (!expectedKey) return null;
	const loaded = SRBXApiCompat.getLoadedRailCores(
		world,
		position[0],
		position[2],
		192,
	);
	for (let i = 0; i < loaded.length; i++)
		if (
			SRBXApiCompat.getRailPositionCandidateKey(loaded[i]) === expectedKey
		)
			return loaded[i];
	// Keep the identity check strict: never edit a nearby replacement rail.
	try {
		const actual =
			tile instanceof TileEntityLargeRailBase ? tile.getRailCore() : null;
		const actualKey = actual
			? SRBXApiCompat.getRailPositionCandidateKey(actual)
			: "none";
		const samples: string[] = [];
		for (let i = 0; i < loaded.length && samples.length < 6; i++)
			samples.push(SRBXApiCompat.getRailPositionCandidateKey(loaded[i]));
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] core resolution failed: requested=${position.join(",")}, expectedKey=${expectedKey}, tile=${tile ? "present" : "missing"}, actualKey=${actualKey}, loaded=${loaded.length}, samples=${samples.join(";")}`,
		);
	} catch (error) {
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] core resolution diagnostic failed: ${error}`,
		);
	}
	return null;
}

function parallelPlansAreConnected(
	plans: RailPositionParallelMoveRequest[],
): boolean {
	const connected: boolean[] = [];
	const seenRailKeys: { [key: string]: boolean } = {};
	for (let i = 0; i < plans.length; i++) {
		const plan = plans[i];
		if (
			!plan ||
			!plan.railKey ||
			!plan.originalStart ||
			!plan.originalEnd ||
			seenRailKeys[plan.railKey]
		)
			return false;
		seenRailKeys[plan.railKey] = true;
		connected[i] = i === 0;
	}
	let changed = true;
	while (changed) {
		changed = false;
		for (let i = 0; i < plans.length; i++) {
			if (connected[i]) continue;
			for (let j = 0; j < plans.length; j++) {
				if (!connected[j]) continue;
				if (
					samePosition(
						plans[i].originalStart,
						plans[j].originalStart,
					) ||
					samePosition(
						plans[i].originalStart,
						plans[j].originalEnd,
					) ||
					samePosition(
						plans[i].originalEnd,
						plans[j].originalStart,
					) ||
					samePosition(plans[i].originalEnd, plans[j].originalEnd)
				) {
					connected[i] = true;
					changed = true;
					break;
				}
			}
		}
	}
	for (let i = 0; i < connected.length; i++) if (!connected[i]) return false;
	return true;
}

function sendClientChanges(
	dataMap: any,
	updated: RailCorePos[],
	removed: RemovedRail[],
): void {
	if (updated.length > 0)
		NGTOBuilderUtil.sendJsonData(
			dataMap,
			"railPositionUpdatedCores",
			updated,
		);
	if (removed.length > 0)
		NGTOBuilderUtil.sendJsonData(
			dataMap,
			"railPositionRemovedRails",
			removed,
		);
}

function snapshotEndpoint(
	core: TileEntityLargeRailCore,
	index: number,
): SRBXBuilderPoint {
	const rp = SRBXApiCompat.getEditableRailPositions(core)[index];
	return {
		kind: "free",
		position: [rp.posX, rp.posY, rp.posZ],
		direction: rp.direction,
		anchorYaw: SRBXApiCompat.getHorizontalAnchorYaw(rp),
		anchorPitch: SRBXApiCompat.getRailPositionAnchorPitch(rp),
		anchorLength: SRBXApiCompat.getHorizontalAnchorLength(rp),
		anchorLengthVertical: SRBXApiCompat.getVerticalAnchorLength(rp),
		ownerBlock: [rp.blockX, rp.blockY, rp.blockZ],
		markerPosition: [rp.blockX + 0.5, rp.posY, rp.blockZ + 0.5],
	};
}

function findEndpointUndoOperation(
	world: net.minecraft.world.World,
	corePositions: RailCorePos[],
	currentPosition: RailCorePos,
	destination: RailCorePos,
	originalPoint?: SRBXBuilderPoint,
): EndpointUndoOperation | null {
	const seen: { [key: string]: boolean } = {};
	for (let i = 0; i < corePositions.length; i++) {
		const tile = SRBXApiCompat.getTileEntity(
			world,
			corePositions[i][0],
			corePositions[i][1],
			corePositions[i][2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) continue;
		const core = tile.getRailCore();
		if (!core) continue;
		const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
		if (seen[railKey]) continue;
		seen[railKey] = true;
		const positions = SRBXApiCompat.getEditableRailPositions(core);
		for (let index = 0; index < positions.length; index++) {
			const rp = positions[index];
			if (!samePosition([rp.posX, rp.posY, rp.posZ], currentPosition))
				continue;
			return {
				mode: "endpoint",
				originalPoint,
				core: SRBXApiCompat.getRailCorePos(core),
				railKey,
				index,
				original: currentPosition,
				destination,
			};
		}
	}
	return null;
}

function findParallelUndoOperation(
	world: net.minecraft.world.World,
	corePositions: RailCorePos[],
	request: RailPositionParallelMoveRequest,
): ParallelUndoOperation | null {
	const seen: { [key: string]: boolean } = {};
	for (let i = 0; i < corePositions.length; i++) {
		const tile = SRBXApiCompat.getTileEntity(
			world,
			corePositions[i][0],
			corePositions[i][1],
			corePositions[i][2],
		);
		if (!(tile instanceof TileEntityLargeRailBase)) continue;
		const core = tile.getRailCore();
		if (!core) continue;
		const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
		if (seen[railKey]) continue;
		seen[railKey] = true;
		const positions = SRBXApiCompat.getEditableRailPositions(core);
		if (!positions || positions.length !== 2) continue;
		const currentStart: RailCorePos = [
			positions[0].posX,
			positions[0].posY,
			positions[0].posZ,
		];
		const currentEnd: RailCorePos = [
			positions[1].posX,
			positions[1].posY,
			positions[1].posZ,
		];
		const ordered =
			samePosition(currentStart, request.start.position) &&
			samePosition(currentEnd, request.end.position);
		const reversed =
			samePosition(currentStart, request.end.position) &&
			samePosition(currentEnd, request.start.position);
		if (!ordered && !reversed) continue;
		return {
			mode: "parallel",
			core: SRBXApiCompat.getRailCorePos(core),
			railKey,
			originalStart: currentStart,
			originalEnd: currentEnd,
			start: ordered
				? request.originalStartPoint
				: request.originalEndPoint,
			end: ordered
				? request.originalEndPoint
				: request.originalStartPoint,
		};
	}
	return null;
}

function applyUndo(
	entity: EntityVehicle,
	player: EntityPlayer,
	dataMap: any,
	pendingUpdated: RailCorePos[] = [],
	pendingRemoved: RemovedRail[] = [],
): string {
	const record = undoRecords.get(entity);
	if (!record) return "nothing_to_undo";
	const world = SRBXApiCompat.getWorld(entity);
	const updated: RailCorePos[] = pendingUpdated.slice();
	const removed: RemovedRail[] = pendingRemoved.slice();
	for (let i = record.operations.length - 1; i >= 0; i--) {
		const operation = record.operations[i];
		const core = resolveCurrentCore(
			world,
			operation.core,
			operation.railKey,
		);
		if (!core) {
			record.operations = record.operations.slice(0, i + 1);
			sendClientChanges(dataMap, updated, removed);
			return "undo_rail_not_found";
		}
		const result =
			operation.mode === "endpoint"
				? SRBXApiCompat.moveRailPosition(
						core,
						operation.index,
						operation.original[0],
						operation.original[1],
						operation.original[2],
						operation.destination[0],
						operation.destination[1],
						operation.destination[2],
						player,
						true,
						operation.originalPoint,
					)
				: SRBXApiCompat.moveBuilderRail(
						core,
						operation.railKey,
						operation.originalStart,
						operation.originalEnd,
						operation.start,
						operation.end,
						player,
						true,
					);
		const moved = SRBXApiCompat.consumeLastRailPositionMoveCores();
		for (let j = 0; j < moved.length; j++) updated.push(moved[j]);
		if (!isMoveSuccess(result)) {
			if (moved.length > 0) {
				removed.push({ core: operation.core, key: operation.railKey });
				// AE rollback recreates the group with a new identity. Keep Undo retryable.
				const restored = resolveCurrentCore(world, moved[0]);
				if (restored) {
					operation.core = moved[0];
					operation.railKey =
						SRBXApiCompat.getRailPositionCandidateKey(restored);
				}
			}
			record.operations = record.operations.slice(0, i + 1);
			sendClientChanges(dataMap, updated, removed);
			return `undo_${i}:${result}`;
		}
		removed.push({ core: operation.core, key: operation.railKey });
	}
	undoRecords.remove(entity);
	sendClientChanges(dataMap, updated, removed);
	return "undo_ok";
}

function applyRequest(
	entity: EntityVehicle,
	player: EntityPlayer,
	request: RailPositionMoveRequest,
	preserveEndpointGeometry = false,
): string {
	const world = SRBXApiCompat.getWorld(entity);
	const dataMap = entity.getResourceState().getDataMap();
	NGTOBuilderUtil.resetJsonData(dataMap, "railPositionUpdatedCores");
	NGTOBuilderUtil.resetJsonData(dataMap, "railPositionRemovedRails");
	if (request.action === "undo") return applyUndo(entity, player, dataMap);
	if (request.mode === "slide") {
		if (!request.originals || request.originals.length !== 2)
			return "invalid_slide";
		const slide = SRBXEndpointSlide.plan(
			world,
			request.targets,
			request.guide,
			request.ratio,
			request.originals,
		);
		if (!slide) return "slide_changed_or_invalid";
		for (const target of request.targets) {
			const core = resolveCurrentCore(world, target.core, target.railKey);
			if (!core) return "rail_not_found";
			const p = target.original;
			const valid = SRBXApiCompat.validateRailPositionMove(
				core,
				target.index,
				p[0],
				p[1],
				p[2],
				p[0],
				p[1],
				p[2],
				true,
			);
			if (valid !== "ok") return valid;
		}
		const previous = undoRecords.get(entity),
			operations: UndoOperation[] = [],
			updated: RailCorePos[] = [],
			removed: RemovedRail[] = [];
		let fallback = false;
		undoRecords.remove(entity);
		for (const plan of slide.plans) {
			let status = "internal_error";
			let threw = false;
			try {
				status = applyRequest(
					entity,
					player,
					{
						mode: "parallel",
						core: plan.target.core,
						railKey: plan.target.railKey,
						originalStart: plan.originalStartPoint.position,
						originalEnd: plan.originalEndPoint.position,
						originalStartPoint: plan.originalStartPoint,
						originalEndPoint: plan.originalEndPoint,
						start: plan.start,
						end: plan.end,
						connectedMoves: [],
					},
					true,
				);
			} catch (e) {
				threw = true;
				NGTLog.debug("[SuperRailBuilderX slide] apply exception: " + e);
			}
			const localUndo = undoRecords.get(entity);
			if (localUndo) operations.push(...localUndo.operations);
			updated.push(
				...(NGTOBuilderUtil.getJsonData<RailCorePos[]>(
					dataMap,
					"railPositionUpdatedCores",
				) || []),
			);
			removed.push(
				...(NGTOBuilderUtil.getJsonData<RemovedRail[]>(
					dataMap,
					"railPositionRemovedRails",
				) || []),
			);
			undoRecords.remove(entity);
			if (
				!isMoveSuccess(status) ||
				!localUndo ||
				localUndo.operations.length !== 1
			) {
				const untracked = threw || isMoveSuccess(status);
				let restored = operations.length === 0 && !untracked;
				if (operations.length > 0) {
					undoRecords.put(entity, { operations });
					try {
						restored =
							applyUndo(
								entity,
								player,
								dataMap,
								updated,
								removed,
							) === "undo_ok" && !untracked;
					} catch (e) {
						NGTLog.debug(
							"[SuperRailBuilderX slide] rollback exception: " +
								e,
						);
					}
				} else sendClientChanges(dataMap, updated, removed);
				if (restored && previous && operations.length === 0)
					undoRecords.put(entity, previous);
				NGTLog.debug(
					"[SuperRailBuilderX slide] aborted: result=" +
						status +
						", restored=" +
						restored,
				);
				return restored
					? "slide_failed:" + status
					: "slide_rollback_failed:" + status;
			}
			fallback = fallback || status === "ok_normal_crossing";
		}
		undoRecords.put(entity, { operations });
		sendClientChanges(dataMap, updated, removed);
		return fallback ? "ok_normal_crossing" : "ok";
	}
	if (request.mode === "parallel_multi") {
		if (!request.plans || request.plans.length === 0) return "no_targets";
		if (request.plans.length > 16) return "too_many_targets";
		if (!parallelPlansAreConnected(request.plans))
			return "disconnected_targets";
		const previousUndo = undoRecords.get(entity);
		undoRecords.remove(entity);
		const operations: UndoOperation[] = [];
		const updated: RailCorePos[] = [];
		const removed: RemovedRail[] = [];
		let usedNormalFallback = false;
		for (let i = 0; i < request.plans.length; i++) {
			const result = applyRequest(entity, player, request.plans[i]);
			const planUpdated =
				NGTOBuilderUtil.getJsonData<RailCorePos[]>(
					dataMap,
					"railPositionUpdatedCores",
				) || [];
			const planRemoved =
				NGTOBuilderUtil.getJsonData<RemovedRail[]>(
					dataMap,
					"railPositionRemovedRails",
				) || [];
			for (let j = 0; j < planUpdated.length; j++)
				updated.push(planUpdated[j]);
			for (let j = 0; j < planRemoved.length; j++)
				removed.push(planRemoved[j]);
			const planUndo = undoRecords.get(entity);
			if (planUndo)
				for (let j = 0; j < planUndo.operations.length; j++)
					operations.push(planUndo.operations[j]);
			undoRecords.remove(entity);
			if (!isMoveSuccess(result)) {
				if (operations.length > 0)
					undoRecords.put(entity, { operations });
				else if (previousUndo) undoRecords.put(entity, previousUndo);
				NGTOBuilderUtil.resetJsonData(
					dataMap,
					"railPositionUpdatedCores",
				);
				NGTOBuilderUtil.resetJsonData(
					dataMap,
					"railPositionRemovedRails",
				);
				sendClientChanges(dataMap, updated, removed);
				return i > 0
					? `partial_parallel_${i}:${result}`
					: `parallel_${i}:${result}`;
			}
			if (result === "ok_normal_crossing") usedNormalFallback = true;
		}
		if (operations.length > 0) undoRecords.put(entity, { operations });
		NGTLog.debug(
			`[SuperRailBuilderX/RailMover] parallel multi undo recorded: plans=${request.plans.length}, operations=${operations.length}`,
		);
		NGTOBuilderUtil.resetJsonData(dataMap, "railPositionUpdatedCores");
		NGTOBuilderUtil.resetJsonData(dataMap, "railPositionRemovedRails");
		sendClientChanges(dataMap, updated, removed);
		return usedNormalFallback ? "ok_normal_crossing" : "ok";
	}
	if (request.mode === "parallel") {
		if (
			!request.core ||
			!request.railKey ||
			!request.originalStart ||
			!request.originalEnd ||
			!request.originalStartPoint ||
			!request.originalEndPoint ||
			!request.start ||
			!request.end
		)
			return "invalid_parallel_request";
		const core = resolveCurrentCore(world, request.core, request.railKey);
		if (!core) return "rail_not_found";
		const connectedMoves = request.connectedMoves || [];
		if (connectedMoves.length > 16) return "too_many_connected_targets";
		const resolvedConnected: Array<{
			core: TileEntityLargeRailCore;
			railKey: string;
			move: RailPositionConnectedMove;
			originalPoint: SRBXBuilderPoint;
		}> = [];
		const seenConnected: { [key: string]: boolean } = {};
		for (let i = 0; i < connectedMoves.length; i++) {
			const move = connectedMoves[i];
			const sourceEnd = samePosition(
				move.target.original,
				request.originalStart,
			)
				? request.start.position
				: samePosition(move.target.original, request.originalEnd)
					? request.end.position
					: null;
			if (!sourceEnd || !samePosition(move.destination, sourceEnd))
				return `connected_${i}:invalid_destination`;
			const connectedCore = resolveCurrentCore(
				world,
				move.target.core,
				move.target.railKey,
			);
			if (!connectedCore) return `connected_${i}:rail_not_found`;
			const railKey =
				SRBXApiCompat.getRailPositionCandidateKey(connectedCore);
			const connectedKey = `${railKey}:${move.target.index}`;
			if (seenConnected[connectedKey]) continue;
			seenConnected[connectedKey] = true;
			if (
				SRBXApiCompat.getRailPositionCandidateKey(connectedCore) ===
				request.railKey
			)
				return `connected_${i}:source_rail`;
			const validation = SRBXApiCompat.validateRailPositionMove(
				connectedCore,
				move.target.index,
				move.target.original[0],
				move.target.original[1],
				move.target.original[2],
				move.destination[0],
				move.destination[1],
				move.destination[2],
			);
			if (validation !== "ok") return `connected_${i}:${validation}`;
			resolvedConnected.push({
				core: connectedCore,
				railKey,
				move,
				originalPoint: snapshotEndpoint(
					connectedCore,
					move.target.index,
				),
			});
		}
		const result = SRBXApiCompat.moveBuilderRail(
			core,
			request.railKey,
			request.originalStart,
			request.originalEnd,
			request.start,
			request.end,
			player,
			preserveEndpointGeometry,
		);
		const movedCores = SRBXApiCompat.consumeLastRailPositionMoveCores();
		if (!isMoveSuccess(result)) {
			sendClientChanges(
				dataMap,
				movedCores,
				movedCores.length > 0
					? [{ core: request.core, key: request.railKey }]
					: [],
			);
			return result;
		}
		const operations: UndoOperation[] = [];
		const removed: RemovedRail[] = [
			{ core: request.core, key: request.railKey },
		];
		const sourceUndo = findParallelUndoOperation(
			world,
			movedCores,
			request,
		);
		if (sourceUndo) operations.push(sourceUndo);
		else
			NGTLog.debug(
				"[SuperRailBuilderX RailPosition] parallel undo identity was not found",
			);
		for (let i = 0; i < resolvedConnected.length; i++) {
			const item = resolvedConnected[i];
			const connectedResult = SRBXApiCompat.moveRailPosition(
				item.core,
				item.move.target.index,
				item.move.target.original[0],
				item.move.target.original[1],
				item.move.target.original[2],
				item.move.destination[0],
				item.move.destination[1],
				item.move.destination[2],
				player,
			);
			const connectedCores =
				SRBXApiCompat.consumeLastRailPositionMoveCores();
			for (let j = 0; j < connectedCores.length; j++)
				movedCores.push(connectedCores[j]);
			if (!isMoveSuccess(connectedResult)) {
				if (connectedCores.length > 0)
					removed.push({
						core: item.move.target.core,
						key: item.railKey,
					});
				if (operations.length > 0)
					undoRecords.put(entity, { operations });
				sendClientChanges(dataMap, movedCores, removed);
				return `partial_connected_${i}:${connectedResult}`;
			}
			const undo = findEndpointUndoOperation(
				world,
				connectedCores,
				item.move.destination,
				item.move.target.original,
				item.originalPoint,
			);
			if (undo) {
				operations.push(undo);
				removed.push({
					core: item.move.target.core,
					key: item.railKey,
				});
			}
		}
		if (operations.length > 0) undoRecords.put(entity, { operations });
		sendClientChanges(dataMap, movedCores, removed);
		NGTLog.debug(
			`[SuperRailBuilderX RailPosition] parallel undo recorded: operations=${operations.length}`,
		);
		return result;
	}
	if (!request.targets || request.targets.length === 0) return "no_targets";
	if (request.targets.length > 16) return "too_many_targets";
	if (
		!request.destination ||
		!isFinite(request.destination[0]) ||
		!isFinite(request.destination[1]) ||
		!isFinite(request.destination[2])
	)
		return "invalid_destination";
	const snapValidation = validateEndpointSnap(world, request);
	if (snapValidation !== "ok") return snapValidation;
	const sharedPosition = request.targets[0].original;
	if (!sharedPosition) return "invalid_target";
	const resolved: Array<{
		core: TileEntityLargeRailCore;
		railKey: string;
		target: RailPositionMoveTarget;
		originalPoint: SRBXBuilderPoint;
	}> = [];
	const seen: { [key: string]: boolean } = {};
	const updatedCores: Array<[number, number, number]> = [];
	const removedRails: RemovedRail[] = [];
	const operations: UndoOperation[] = [];
	let usedNormalFallback = false;
	for (let i = 0; i < request.targets.length; i++) {
		const target = request.targets[i];
		if (
			!target ||
			!target.core ||
			!target.original ||
			!isFinite(target.index) ||
			Math.floor(target.index) !== target.index ||
			Math.abs(target.original[0] - sharedPosition[0]) > 0.001 ||
			Math.abs(target.original[1] - sharedPosition[1]) > 0.001 ||
			Math.abs(target.original[2] - sharedPosition[2]) > 0.001
		)
			return `target_${i}:not_connected`;
		const core = resolveCurrentCore(world, target.core, target.railKey);
		if (!core) return `target_${i}:rail_not_found`;
		const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
		const key = `${railKey}:${target.index}`;
		if (seen[key]) continue;
		seen[key] = true;
		const validation = SRBXApiCompat.validateRailPositionMove(
			core,
			target.index,
			target.original[0],
			target.original[1],
			target.original[2],
			request.destination[0],
			request.destination[1],
			request.destination[2],
		);
		if (validation !== "ok") return `target_${i}:${validation}`;
		resolved.push({
			core,
			railKey,
			target,
			originalPoint: snapshotEndpoint(core, target.index),
		});
	}
	NGTLog.debug(
		`[SuperRailBuilderX RailPosition] applying connected endpoint: targets=${resolved.length}`,
	);
	// A normal rail can move its section core onto the switch's future owner.
	// Reserve the switch first; normal placement can then use reverse/fallback.
	const isSwitch = (item: (typeof resolved)[number]) =>
		SRBXApiCompat.getRailPositionUnsupportedReason(item.core) === "switch";
	const ordered = resolved
		.filter(isSwitch)
		.concat(resolved.filter((item) => !isSwitch(item)));
	const previousUndo = undoRecords.get(entity);
	for (let i = 0; i < ordered.length; i++) {
		const item = ordered[i];
		let result: string;
		try {
			result = SRBXApiCompat.moveRailPosition(
				item.core,
				item.target.index,
				item.target.original[0],
				item.target.original[1],
				item.target.original[2],
				request.destination[0],
				request.destination[1],
				request.destination[2],
				player,
			);
		} catch (error) {
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] connected endpoint exception: target=${i}, error=${error}`,
			);
			result = "internal_error";
		}
		const movedCores = SRBXApiCompat.consumeLastRailPositionMoveCores();
		for (let j = 0; j < movedCores.length; j++)
			updatedCores.push(movedCores[j]);
		if (result === "ok_normal_crossing") usedNormalFallback = true;
		if (
			result !== "ok" &&
			result !== "ok_sectioned" &&
			result !== "ok_normal_crossing"
		) {
			if (movedCores.length > 0)
				removedRails.push({
					core: item.target.core,
					key: item.railKey,
				});
			if (operations.length > 0) {
				undoRecords.put(entity, { operations });
				const rollback = applyUndo(
					entity,
					player,
					dataMap,
					updatedCores,
					removedRails,
				);
				if (rollback === "undo_ok") {
					if (previousUndo) undoRecords.put(entity, previousUndo);
					NGTLog.debug(
						`[SuperRailBuilderX RailPosition] connected endpoint rolled back: target=${i}, result=${result}`,
					);
					return `target_${i}:${result}:rolled_back`;
				}
				return `partial_target_${i}:${result}:rollback_${rollback}`;
			}
			SRBXRailProtectionSession.touchPositions(world, updatedCores);
			sendClientChanges(dataMap, updatedCores, removedRails);
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] connected endpoint apply failed: target=${i}, applied=${i}, result=${result}`,
			);
			return i > 0
				? `partial_target_${i}:${result}`
				: `target_${i}:${result}`;
		}
		const undo = findEndpointUndoOperation(
			world,
			movedCores,
			request.destination,
			item.target.original,
			item.originalPoint,
		);
		if (undo) {
			operations.push(undo);
			removedRails.push({ core: item.target.core, key: item.railKey });
		}
	}
	if (operations.length > 0) undoRecords.put(entity, { operations });
	SRBXRailProtectionSession.touchPositions(world, updatedCores);
	sendClientChanges(dataMap, updatedCores, removedRails);
	NGTLog.debug(
		`[SuperRailBuilderX RailPosition] endpoint undo recorded: operations=${operations.length}`,
	);
	return usedNormalFallback ? "ok_normal_crossing" : "ok";
}

function onUpdate(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	SRBXRailProtectionSession.retry();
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
	if (dataMap.getBoolean("railMoverCanUndo") !== canUndo)
		dataMap.setBoolean("railMoverCanUndo", canUndo, 1);
	const request = NGTOBuilderUtil.getJsonData<RailPositionMoveRequest>(
		dataMap,
		"railPositionMove",
	);
	if (request) {
		try {
			const result = SRBXRailProtectionSession.run(
				SRBXApiCompat.getWorld(entity),
				() => applyRequest(entity, host, request),
			);
			dataMap.setString("applyResult", result, 1);
			NGTLog.debug(
				`[SuperRailBuilderX RailPosition] request completed: action=${request.action || "move"}, mode=${request.action === "undo" ? "undo" : request.mode || "endpoint"}, result=${result}`,
			);
		} catch (error) {
			ErrorLogger.log(
				"SuperRailBuilderX RailPosition apply",
				"applyRequest",
				error,
				{
					action: request.action || "move",
					mode:
						request.action === "undo"
							? "undo"
							: request.mode || "endpoint",
					targetCount:
						request.action === "undo"
							? 0
							: request.mode === "parallel"
								? 1
								: request.mode === "parallel_multi"
									? request.plans.length
									: request.targets.length,
				},
			);
			dataMap.setString("applyResult", "internal_error", 1);
		} finally {
			NGTOBuilderUtil.resetJsonData(dataMap, "railPositionMove");
			const updatedCanUndo = undoRecords.get(entity) !== null;
			if (dataMap.getBoolean("railMoverCanUndo") !== updatedCanUndo)
				dataMap.setBoolean("railMoverCanUndo", updatedCanUndo, 1);
		}
	}
}

SRBXStartupDiagnostics.mark("server_rail_mover", "evaluated");
