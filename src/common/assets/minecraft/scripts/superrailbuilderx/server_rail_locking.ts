import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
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

const VERSION = "1.1.2";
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

/** Send authoritative display state; native client protection data can lag. */
function syncProtection(entity: EntityVehicle, player: EntityPlayer): void {
	const position = SRBXApiCompat.getPlayerPosition(player);
	const cores = SRBXApiCompat.getLoadedRailCores(
		SRBXApiCompat.getWorld(entity),
		position[0],
		position[2],
		112,
	);
	const locked: { [position: string]: boolean } = {};
	for (let i = 0; i < cores.length; i++) {
		let members = [cores[i]];
		try {
			members = SRBXApiCompat.getRailProtectionCores(cores[i]);
		} catch (error) {
			// Nearby groups may cross the loaded-chunk boundary. Display their
			// representative's known state and continue syncing healthy rails.
			// Mutation still requires the complete, validated group in process().
			if (entity.ticksExisted % 100 === 0)
				NGTLog.debug(
					`[SuperRailBuilderX locking] display group incomplete: core=${SRBXApiCompat.getRailCorePos(cores[i]).join(",")}, error=${error}`,
				);
		}
		if (
			members.some((member) => {
				const snapshot = SRBXRailProtection.capture(member);
				return !!(snapshot && snapshot.getBoolean("Unbreakable"));
			})
		)
			locked[SRBXApiCompat.getRailCorePos(cores[i]).join(",")] = true;
	}
	const data = entity.getResourceState().getDataMap();
	// DataMap's native wire format uses commas as separators.
	const json = encodeURIComponent(JSON.stringify(locked));
	if (data.getString("railLockingStates") !== json)
		data.setString("railLockingStates", json, 1);
}

function refreshProtection(entity: EntityVehicle, player: EntityPlayer): void {
	try {
		syncProtection(entity, player);
	} catch (error) {
		if (entity.ticksExisted % 100 === 0)
			NGTLog.debug(
				`[SuperRailBuilderX locking] display sync deferred: ${error}`,
			);
	}
}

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
	const cores: { core: any; key: string; snapshot: any; lock: boolean }[] =
		[];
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
		const members = SRBXApiCompat.getRailProtectionCores(core);
		const snapshots = members.map((member) =>
			SRBXRailProtection.capture(member),
		);
		const lock = !snapshots.some(
			(snapshot) => snapshot && snapshot.getBoolean("Unbreakable"),
		);
		for (let j = 0; j < members.length; j++) {
			if (SRBXRailProtection.isExternallyLocked(members[j]))
				return "external_locked";
			const memberKey = SRBXApiCompat.getRailCorePos(members[j]).join(
				",",
			);
			if (cores.some((entry) => entry.key === memberKey)) continue;
			cores.push({
				core: members[j],
				key: memberKey,
				snapshot: snapshots[j],
				lock,
			});
		}
	}
	try {
		for (let i = 0; i < cores.length; i++) {
			const entry = cores[i];
			if (entry.lock) SRBXRailProtection.protect(entry.core);
			else SRBXRailProtection.remove(entry.core);
			const actual = SRBXRailProtection.capture(entry.core);
			if (!!(actual && actual.getBoolean("Unbreakable")) !== entry.lock)
				throw new Error("protection_verification_failed:" + entry.key);
		}
		return "ok";
	} catch (error) {
		for (let i = 0; i < cores.length; i++)
			// Restore every physical section if any update or verification failed.
			SRBXRailProtection.restore(cores[i].core, cores[i].snapshot);
		NGTLog.debug(
			`[SuperRailBuilderX locking] transaction failed: ${error}`,
		);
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
	if (entity.ticksExisted % 20 === 0) refreshProtection(entity, host);
	const request = NGTOBuilderUtil.getJsonData<RailLockRequest>(
		dataMap,
		"railLockingRequest",
	);
	if (!request) return;
	try {
		// Protection-only requests must not trigger geometry re-protection.
		const result = process(entity, host!, request);
		refreshProtection(entity, host);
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

SRBXStartupDiagnostics.mark("server_rail_locking", "evaluated");
