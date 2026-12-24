import { SRBXStartupDiagnostics } from "./SRBXStartupDiagnostics";
import { SRBXRailHighlight } from "./SRBXRailHighlight";
import { SRBXVersionGuard } from "./SRBXVersionGuard";
import { SRBXToolWheel } from "./SRBXToolWheel";
import { SRBXToolGui } from "./SRBXToolGui";
import { ResourceLocation } from "net.minecraft.util";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { MCWrapperClient, NGTUtilClient } from "jp.ngt.ngtlib.util";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { ModelSetVehicle } from "jp.ngt.rtm.modelpack.modelset";
import { ModelObject, Parts, VehiclePartsRenderer } from "jp.ngt.rtm.render";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { RailMap } from "jp.ngt.rtm.rail.util";
import { ICommandSender } from "net.minecraft.command";
import { EntityPlayer } from "net.minecraft.entity.player";
import { WeakHashMap } from "java.util";
import { Mouse } from "org.lwjgl.input";
import { GL11 } from "org.lwjgl.opengl";
import { SRBXInputManager as InputManager } from "./SRBXInputManager";
import { NGTOBuilderUtil } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtil";
import { NGTOBuilderUtilClient } from "../lib_srbxtoolkit_1_0/lib_NGTOBuilderUtilClient";
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { RailLockTarget, RailLockRequest } from "./server_rail_locking";

declare const renderer: VehiclePartsRenderer;
const GUI_TOOL_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_locking.png",
);
const COLOR_SELECTED_UNLOCKED = "ff66aa";
const COLOR_SELECTED_LOCKED = "99cc33";
const COLOR_HOVER_UNLOCKED = "cc3377";
const COLOR_HOVER_LOCKED = "668800";
const COLOR_NEARBY_LOCKED = "ff3333";

type Candidate = RailLockTarget & {
	position: [number, number, number];
	locked: boolean;
};
type Resolved = { core: TileEntityLargeRailCore; map: RailMap };
type State = { selected: Candidate[]; awaiting: boolean };
const states: WeakHashMap<EntityVehicle, State> = new WeakHashMap();
const protectionStates: WeakHashMap<
	EntityVehicle,
	{ json: string; locked: { [position: string]: boolean } }
> = new WeakHashMap();

function isLocked(
	entity: EntityVehicle,
	core: TileEntityLargeRailCore,
): boolean {
	const json = entity
		.getResourceState()
		.getDataMap()
		.getString("railLockingStates");
	let snapshot = protectionStates.get(entity);
	if (!snapshot || snapshot.json !== json) {
		let locked: { [position: string]: boolean } = {};
		try {
			if (json) locked = JSON.parse(decodeURIComponent(json));
		} catch (error) {
			reportLookupError(error);
		}
		snapshot = { json, locked };
		protectionStates.put(entity, snapshot);
	}
	return (
		snapshot.locked[SRBXApiCompat.getRailCorePos(core).join(",")] === true
	);
}
let keys: InputManager;
let body: Parts;

function init(a: ModelSetVehicle, b: ModelObject): void {
	SRBXStartupDiagnostics.mark("render_rail_locking", "init_begin");
	try {
		void a;
		void b;
		keys = new InputManager("locking");
		keys.registerAction("help", "ヘルプを表示");
		keys.registerAction("exit", "ツールを終了");
		keys.registerAction("clear", "選択をクリア");
		keys.registerAction("apply", "レール保護を切替");
		body = renderer.registerParts(new Parts("body"));
	} catch (error) {
		SRBXStartupDiagnostics.failed("render_rail_locking", error);
		throw error;
	}
	SRBXStartupDiagnostics.mark("render_rail_locking", "init_complete");
}
function state(entity: EntityVehicle): State {
	let s = states.get(entity);
	if (!s) {
		s = { selected: [], awaiting: false };
		states.put(entity, s);
	}
	return s;
}
function selectionKey(target: RailLockTarget): string {
	return target.railKey + ":" + target.mapIndex;
}
function mapPosition(
	map: RailMap,
	looking: { posX: number; posY: number; posZ: number },
): [number, number, number] | null {
	const length = map.getLength();
	if (!isFinite(length) || length <= 0) return null;
	const split = Math.max(2, Math.min(8192, Math.ceil(length * 2)));
	const near = Math.max(
		0,
		Math.min(
			split,
			map.getNearlestPoint(split, looking.posX, looking.posZ),
		),
	);
	const p = map.getRailPos(split, near);
	return [p[1], map.getRailHeight(split, near), p[0]];
}
function findCandidate(entity: EntityVehicle, pt: number): Candidate | null {
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (!looking) return null;
	const cores = SRBXApiCompat.getLoadedRailCores(
		SRBXApiCompat.getWorld(entity),
		looking.posX,
		looking.posZ,
		48,
	);
	let best: Candidate | null = null;
	let bestDistance = 4;
	const seen: { [key: string]: boolean } = {};
	for (let i = 0; i < cores.length; i++) {
		const core = cores[i];
		if (!core) continue;
		const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
		if (seen[railKey]) continue;
		seen[railKey] = true;
		const maps = SRBXApiCompat.getRailMapsForTool(core);
		for (let mapIndex = 0; mapIndex < maps.length; mapIndex++) {
			const position = mapPosition(maps[mapIndex], looking);
			if (!position) continue;
			const distance =
				Math.pow(position[0] - looking.posX, 2) +
				Math.pow(position[1] - looking.posY, 2) +
				Math.pow(position[2] - looking.posZ, 2);
			if (!isFinite(distance) || distance >= bestDistance) continue;
			bestDistance = distance;
			best = {
				core: SRBXApiCompat.getRailCorePos(core),
				railKey,
				mapIndex,
				position,
				locked: isLocked(entity, core),
			};
		}
	}
	return best;
}
function resolve(
	entity: EntityVehicle,
	target: RailLockTarget,
): Resolved | null {
	const tile = SRBXApiCompat.getTileEntity(
		SRBXApiCompat.getWorld(entity),
		target.core[0],
		target.core[1],
		target.core[2],
	);
	const core =
		tile instanceof TileEntityLargeRailBase ? tile.getRailCore() : null;
	if (
		!core ||
		SRBXApiCompat.getRailPositionCandidateKey(core) !== target.railKey
	)
		return null;
	const map = SRBXApiCompat.getRailMapsForTool(core)[target.mapIndex];
	return map ? { core, map } : null;
}
let lookupErrorReported = false;
function reportLookupError(error: unknown): void {
	if (lookupErrorReported) return;
	lookupErrorReported = true;
	NGTLog.debug(
		"[SuperRailBuilderX locking] client rail lookup failed: " + error,
	);
}
function candidate(entity: EntityVehicle, pt: number): Candidate | null {
	try {
		return findCandidate(entity, pt);
	} catch (error) {
		reportLookupError(error);
		return null;
	}
}
function resolved(
	entity: EntityVehicle,
	target: RailLockTarget,
): Resolved | null {
	try {
		return resolve(entity, target);
	} catch (error) {
		reportLookupError(error);
		return null;
	}
}
function send(entity: EntityVehicle, s: State): void {
	const data = entity.getResourceState().getDataMap();
	const targets: RailLockTarget[] = s.selected.map((target) => ({
		core: target.core,
		railKey: target.railKey,
		mapIndex: target.mapIndex,
	}));
	if (
		!SRBXVersionGuard.send(data, "railLockingRequest", {
			action: "toggle",
			targets,
		} as RailLockRequest)
	)
		return;
	data.setString("railLockingResult", "waiting", 1);
	s.awaiting = true;
}
function result(sender: ICommandSender, entity: EntityVehicle, s: State): void {
	const data = entity.getResourceState().getDataMap();
	const status = data.getString("railLockingResult");
	if (!s.awaiting || !status || status === "waiting") return;
	s.awaiting = false;
	const message =
		status === "ok"
			? "§a[SuperRailBuilderX] レール保護を切り替えました"
			: status === "external_locked"
				? "§c[SuperRailBuilderX] 他Modの保護済みレールは変更できません"
				: `§c[SuperRailBuilderX] 保護切替失敗: ${status}`;
	NGTLog.sendChatMessage(sender, message);
	if (status === "ok") s.selected = [];
	data.setString("railLockingResult", "", 1);
}
function help(sender: ICommandSender): void {
	NGTLog.sendChatMessage(sender, "--- SuperRailBuilderX レール保護 ---");
	NGTLog.sendChatMessage(sender, "[右クリック] 視線先のレールを選択・解除");
	NGTLog.sendChatMessage(sender, "[左クリック] 最後に追加した選択を解除");
	NGTLog.sendChatMessage(sender, keys.label("clear") + " 選択をすべてクリア");
	NGTLog.sendChatMessage(sender, keys.getDescription("apply"));
	NGTLog.sendChatMessage(sender, "選択レールの保護状態を反転します。");
	NGTLog.sendChatMessage(sender, keys.getDescription("exit"));
	SRBXToolGui.helpFooter(sender);
}
function input(
	entity: EntityVehicle,
	host: EntityPlayer,
	pt: number,
	right: boolean,
	left: boolean,
): void {
	const s = state(entity);
	const sender = host as unknown as ICommandSender;
	const data = entity.getResourceState().getDataMap();
	if (keys.pressed("help")) help(sender);
	if (keys.down("exit")) data.setBoolean("isEndEdit", true, 1);
	result(sender, entity, s);
	if (s.awaiting) return;
	if (keys.pressed("clear")) s.selected = [];
	if (left) s.selected.pop();
	if (right) {
		const target = candidate(entity, pt);
		if (target) {
			const key = selectionKey(target);
			let index = -1;
			for (let i = 0; i < s.selected.length; i++)
				if (selectionKey(s.selected[i]) === key) index = i;
			if (index >= 0) s.selected.splice(index, 1);
			else s.selected.push(target);
		}
	}
	if (keys.pressed("apply") && s.selected.length > 0) send(entity, s);
}
function highlight(
	entity: EntityVehicle,
	pt: number,
	map: RailMap,
	color: string,
): void {
	const origin = NGTOBuilderUtilClient.getInterpolatedPos(entity, pt);
	GL11.glPushMatrix();
	try {
		GL11.glTranslatef(-origin[0], -origin[1], -origin[2]);
		SRBXRailHighlight.render(entity, map, color, 0.65);
	} catch (error) {
		reportLookupError(error);
	} finally {
		GL11.glPopMatrix();
	}
}
function renderHighlights(
	entity: EntityVehicle,
	pt: number,
	s: State,
	hover: Candidate | null,
): void {
	const selectedKeys: { [key: string]: boolean } = {};
	for (let i = 0; i < s.selected.length; i++) {
		const target = s.selected[i];
		selectedKeys[selectionKey(target)] = true;
	}
	if (hover) selectedKeys[selectionKey(hover)] = true;
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (looking) {
		const cores = SRBXApiCompat.getLoadedRailCores(
			SRBXApiCompat.getWorld(entity),
			looking.posX,
			looking.posZ,
			48,
		);
		for (let i = 0; i < cores.length; i++) {
			const core = cores[i];
			if (!core || !isLocked(entity, core)) continue;
			const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
			const maps = SRBXApiCompat.getRailMapsForTool(core);
			for (let mapIndex = 0; mapIndex < maps.length; mapIndex++) {
				if (!selectedKeys[railKey + ":" + mapIndex])
					highlight(entity, pt, maps[mapIndex], COLOR_NEARBY_LOCKED);
			}
		}
	}
	for (let i = 0; i < s.selected.length; i++) {
		const target = s.selected[i];
		const value = resolved(entity, target);
		if (value)
			highlight(
				entity,
				pt,
				value.map,
				isLocked(entity, value.core)
					? COLOR_SELECTED_LOCKED
					: COLOR_SELECTED_UNLOCKED,
			);
	}
	if (hover) {
		const value = resolved(entity, hover);
		if (value)
			highlight(
				entity,
				pt,
				value.map,
				hover.locked ? COLOR_HOVER_LOCKED : COLOR_HOVER_UNLOCKED,
			);
	}
}
function renderToolGui(s: State): void {
	SRBXToolGui.render("レール保護", GUI_TOOL_ICON, [
		{ iconX: 5, iconY: 1, label: `保護選択:${s.selected.length}線形` },
	]);
}
function render(entity: EntityVehicle, pass: number, pt: number): void {
	body.render(renderer);
	if (!entity) return;
	const data = entity.getResourceState().getDataMap();
	const world = SRBXApiCompat.getWorld(entity);
	const id = data.getString("hostPlayerEntityId");
	const host = id
		? (world.getEntityByID(Number(id)) as unknown as EntityPlayer)
		: null;
	if (!host || host !== MCWrapperClient.getPlayer()) return;
	SRBXApiCompat.doFollowing(entity, host);
	const primary = renderer.currentMatId === 0 && pass === 0;
	if (SRBXToolWheel.update(entity, primary)) return;
	const s = state(entity);
	renderHighlights(entity, pt, s, candidate(entity, pt));
	if (!primary) return;
	const gui = NGTUtilClient.getMinecraft().currentScreen !== null;
	const left = Mouse.isButtonDown(0),
		right = Mouse.isButtonDown(1);
	const previousLeft = data.getBoolean("prevIsLeftClick"),
		previousRight = data.getBoolean("prevIsRightClick");
	if (left !== previousLeft) data.setBoolean("prevIsLeftClick", left, 0);
	if (right !== previousRight) data.setBoolean("prevIsRightClick", right, 0);
	keys.update();
	if (!gui) {
		if (!SRBXToolWheel.inputBlocked())
			input(
				entity,
				host,
				pt,
				!previousRight && right,
				!previousLeft && left,
			);
		renderToolGui(s);
	}
}

SRBXStartupDiagnostics.mark("render_rail_locking", "evaluated");
