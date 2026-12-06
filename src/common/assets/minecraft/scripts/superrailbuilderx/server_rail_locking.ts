import { SRBXRailProtection } from "./SRBXRailProtection";
import { SRBXRailProtectionSession } from "./SRBXRailProtectionSession";
import { SRBXToolSwitchServer } from "./SRBXToolSwitchServer";
import { SRBXVersionGuard } from "./SRBXVersionGuard";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { Entity } from "net.minecraft.entity";
import { EntityPlayer } from "net.minecraft.entity.player";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ScriptExecuter } from "jp.ngt.rtm.modelpack";
import { WeakHashMap } from "java.util";
import { ErrorLogger } from "../lib_srbxtoolkit_1_0/lib_ErrorLogger";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";

const VERSION = "1.0.0";
const MAX_TARGETS = 256;
const MAX_DISTANCE = 64;

function integer(value: number): boolean {
	return isFinite(value) && Math.floor(value) === value;
}

export type RailLockTarget = {
	core: [number, number, number];
	railKey: string;
	mapIndex: number;
};
export type RailLockRequest = { action: "toggle"; targets: RailLockTarget[] };

const hosts: WeakHashMap<Entity, EntityPlayer> = new WeakHashMap();

function process(
	entity: EntityVehicle,
	player: EntityPlayer,
	request: RailLockRequest,
): string {
	const world = SRBXApiCompat.getWorld(entity);
	if (
		!request ||
		request.action !== "toggle" ||
		!Array.isArray(request.targets) ||
		request.targets.length === 0 ||
		request.targets.length > MAX_TARGETS ||
		!player ||
		world.isRemote
	)
		return "invalid_request";
	const playerPos = SRBXApiCompat.getPlayerPosition(player);
	const cores: { core: any; key: string; snapshot: any }[] = [];
	const seen: { [key: string]: boolean } = {};
	for (let i = 0; i < request.targets.length; i++) {
		const target = request.targets[i];
		if (
			!target ||
			!Array.isArray(target.core) ||
			target.core.length !== 3 ||
			target.core.some((value) => !integer(value)) ||
			!target.railKey ||
			!integer(target.mapIndex) ||
			target.mapIndex < 0
		)
			return "invalid_request";
		const core = SRBXApiCompat.getRailCoreAt(
			world,
			target.core[0],
			target.core[1],
			target.core[2],
		);
		if (!core) return "rail_changed";
		if (SRBXApiCompat.getRailPositionCandidateKey(core) !== target.railKey)
			return "rail_changed";
		const maps = SRBXApiCompat.getRailMapsForTool(core);
		if (!maps[target.mapIndex]) return "rail_changed";
		const position = SRBXApiCompat.getRailCorePos(core);
		const distance =
			Math.pow(position[0] + 0.5 - playerPos[0], 2) +
			Math.pow(position[1] + 0.5 - playerPos[1], 2) +
			Math.pow(position[2] + 0.5 - playerPos[2], 2);
		if (!isFinite(distance) || distance > MAX_DISTANCE * MAX_DISTANCE)
			return "too_far";
		const key = position.join(",");
		if (seen[key]) continue;
		seen[key] = true;
		if (SRBXRailProtection.isExternallyLocked(core))
			return "external_locked";
		cores.push({ core, key, snapshot: SRBXRailProtection.capture(core) });
	}
	try {
		for (let i = 0; i < cores.length; i++) {
			const result = SRBXRailProtection.toggle(cores[i].core);
			if (result === "external") throw new Error("external_locked");
		}
		return "ok";
	} catch (error) {
		for (let i = 0; i < cores.length; i++)
			SRBXRailProtection.restore(cores[i].core, cores[i].snapshot);
		return String(error).indexOf("external_locked") >= 0
			? "external_locked"
			: "internal_error";
	}
}

function onUpdate(entity: EntityVehicle, scriptExecuter: ScriptExecuter): void {
	SRBXRailProtectionSession.retry();
	void scriptExecuter;
	entity.rotationYaw = 0;
	const dataMap = entity.getResourceState().getDataMap();
	let host = hosts.get(entity) || SRBXToolSwitchServer.restoreHost(entity);
	if (host) hosts.put(entity, host);
	const rider = SRBXApiCompat.getRider(entity) as unknown as EntityPlayer;
	const riding = SRBXApiCompat.getRidingEntity(entity);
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
		} else if (riding instanceof EntityPlayer) {
			host = riding;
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
	const request = NGTOBuilderUtil.getJsonData<RailLockRequest>(
		dataMap,
		"railLockingRequest",
	);
	if (!request) return;
	try {
		const result = SRBXRailProtectionSession.run(
			SRBXApiCompat.getWorld(entity),
			() => process(entity, host!, request),
		);
		dataMap.setString("railLockingResult", result, 1);
		NGTLog.debug(
			`[SuperRailBuilderX locking] result=${result}, selected=${request.targets.length}`,
		);
	} catch (error) {
		ErrorLogger.log(
			"SuperRailBuilderX locking",
			"processRequest",
			error,
			{},
		);
		dataMap.setString("railLockingResult", "internal_error", 1);
	} finally {
		NGTOBuilderUtil.resetJsonData(dataMap, "railLockingRequest");
	}
}
