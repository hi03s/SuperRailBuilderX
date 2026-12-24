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
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import {
	SRBXRailDeleteCompat,
	SRBXRailDeleteTarget,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXRailDeleteCompat";

const VERSION = "1.1.2";
export type RailDeleteRequest = {
	action: "apply";
	targets: SRBXRailDeleteTarget[];
};
const hosts: WeakHashMap<Entity, EntityPlayer> = new WeakHashMap();

function process(
	entity: EntityVehicle,
	player: EntityPlayer,
	request: RailDeleteRequest,
) {
	if (
		!request ||
		request.action !== "apply" ||
		!Array.isArray(request.targets) ||
		request.targets.length === 0
	)
		return { status: "invalid_request", refreshed: [], removed: [] };
	return SRBXRailDeleteCompat.deleteRails(
		SRBXApiCompat.getWorld(entity),
		request.targets,
		player,
		SRBXApiCompat,
	);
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
	const request = NGTOBuilderUtil.getJsonData<RailDeleteRequest>(
		dataMap,
		"railDeleteRequest",
	);
	if (!request) return;
	try {
		const result = SRBXRailProtectionSession.run(
			SRBXApiCompat.getWorld(entity),
			() => process(entity, host, request),
		);
		NGTOBuilderUtil.sendJsonData(
			dataMap,
			"railDeleteClientUpdate",
			result.refreshed,
		);
		NGTOBuilderUtil.sendJsonData(
			dataMap,
			"railDeleteRemovedRails",
			result.removed,
		);
		dataMap.setString("railDeleteResult", result.status, 1);
		NGTLog.debug(
			`[SuperRailBuilderX delete] result=${result.status}, selected=${request.targets ? request.targets.length : 0}, player=${host.getEntityId()}`,
		);
	} catch (error) {
		ErrorLogger.log(
			"SuperRailBuilderX delete",
			"processRequest",
			error,
			{},
		);
		dataMap.setString("railDeleteResult", "internal_error", 1);
	} finally {
		NGTOBuilderUtil.resetJsonData(dataMap, "railDeleteRequest");
	}
}

SRBXStartupDiagnostics.mark("server_rail_delete", "evaluated");
