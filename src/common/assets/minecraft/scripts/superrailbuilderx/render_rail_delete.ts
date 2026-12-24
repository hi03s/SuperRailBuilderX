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
import { TileEntityLargeRailBase } from "jp.ngt.rtm.rail";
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
import {
	SRBXRailDeleteCompat,
	SRBXRailDeleteTarget,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXRailDeleteCompat";

declare const renderer: VehiclePartsRenderer;
const GUI_TOOL_ICON = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/icon_rail_delete.png",
);
type Candidate = SRBXRailDeleteTarget & { position: [number, number, number] };
type State = { selected: Candidate[]; awaiting: boolean };
const states: WeakHashMap<EntityVehicle, State> = new WeakHashMap();
let keys: InputManager;
let body: Parts;

function init(a: ModelSetVehicle, b: ModelObject): void {
	SRBXStartupDiagnostics.mark("render_rail_delete", "init_begin");
	try {
		void a;
		void b;
		keys = new InputManager("delete");
		keys.registerAction("help", "ヘルプを表示");
		keys.registerAction("exit", "ツールを終了");
		keys.registerAction("clear", "選択をクリア");
		keys.registerAction("apply", "選択したレールを撤去");
		body = renderer.registerParts(new Parts("body"));
	} catch (error) {
		SRBXStartupDiagnostics.failed("render_rail_delete", error);
		throw error;
	}
	SRBXStartupDiagnostics.mark("render_rail_delete", "init_complete");
}
function state(entity: EntityVehicle): State {
	let s = states.get(entity);
	if (!s) {
		s = { selected: [], awaiting: false };
		states.put(entity, s);
	}
	return s;
}
function selectionKey(target: SRBXRailDeleteTarget): string {
	return target.railKey + ":" + target.mapIndex;
}
function findCandidate(entity: EntityVehicle, pt: number): Candidate | null {
	const world = SRBXApiCompat.getWorld(entity);
	const looking = NGTOBuilderUtilClient.getLookingPos(pt);
	if (!looking) return null;
	const cores = SRBXApiCompat.getLoadedRailCores(
		world,
		looking.posX,
		looking.posZ,
		48,
	);
	const seen: { [key: string]: boolean } = {};
	let best: Candidate | null = null;
	let bestDistance = 4;
	for (let i = 0; i < cores.length; i++) {
		const core = cores[i];
		if (!core) continue;
		const railKey = SRBXApiCompat.getRailPositionCandidateKey(core);
		if (seen[railKey]) continue;
		seen[railKey] = true;
		const maps = SRBXRailDeleteCompat.getMaps(core, SRBXApiCompat);
		for (let mapIndex = 0; mapIndex < maps.length; mapIndex++) {
			const map = maps[mapIndex];
			if (!map || !isFinite(map.getLength()) || map.getLength() <= 0)
				continue;
			const split = Math.max(
				2,
				Math.min(8192, Math.ceil(map.getLength() * 2)),
			);
			const near = Math.max(
				0,
				Math.min(
					split,
					map.getNearlestPoint(split, looking.posX, looking.posZ),
				),
			);
			const p = map.getRailPos(split, near);
			const position: [number, number, number] = [
				p[1],
				map.getRailHeight(split, near),
				p[0],
			];
			const distance =
				Math.pow(position[0] - looking.posX, 2) +
				Math.pow(position[1] - looking.posY, 2) +
				Math.pow(position[2] - looking.posZ, 2);
			if (!isFinite(distance) || distance >= bestDistance) continue;
			const signature = SRBXRailDeleteCompat.getSignature(
				core,
				mapIndex,
				SRBXApiCompat,
			);
			if (!signature) continue;
			bestDistance = distance;
			best = {
				core: SRBXApiCompat.getRailCorePos(core),
				railKey,
				mapIndex,
				signature,
				position,
			};
		}
	}
	return best;
}
function findSelectedMap(
	entity: EntityVehicle,
	target: SRBXRailDeleteTarget,
): RailMap | null {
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
		SRBXApiCompat.getRailPositionCandidateKey(core) !== target.railKey ||
		SRBXRailDeleteCompat.getSignature(
			core,
			target.mapIndex,
			SRBXApiCompat,
		) !== target.signature
	)
		return null;
	return (
		SRBXRailDeleteCompat.getMaps(core, SRBXApiCompat)[target.mapIndex] ||
		null
	);
}
let lookupErrorReported = false;
function reportLookupError(error: unknown): void {
	if (lookupErrorReported) return;
	lookupErrorReported = true;
	NGTLog.debug(
		"[SuperRailBuilderX delete] client rail lookup failed; selection ignored: " +
			error,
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
function selectedMap(
	entity: EntityVehicle,
	target: SRBXRailDeleteTarget,
): RailMap | null {
	try {
		return findSelectedMap(entity, target);
	} catch (error) {
		reportLookupError(error);
		return null;
	}
}
function selectionDiagnostic(
	entity: EntityVehicle,
	target: SRBXRailDeleteTarget,
): string {
	try {
		const tile = SRBXApiCompat.getTileEntity(
			SRBXApiCompat.getWorld(entity),
			target.core[0],
			target.core[1],
			target.core[2],
		);
		const core =
			tile instanceof TileEntityLargeRailBase ? tile.getRailCore() : null;
		return core
			? SRBXRailDeleteCompat.getDiagnostic(
					core,
					target.mapIndex,
					SRBXApiCompat,
				)
			: "missing_core";
	} catch (error) {
		return "diagnostic_error:" + String(error).slice(0, 200);
	}
}
function send(entity: EntityVehicle, s: State): void {
	const d = entity.getResourceState().getDataMap();
	const targets: SRBXRailDeleteTarget[] = s.selected.map((target, index) => ({
		core: target.core,
		railKey: target.railKey,
		mapIndex: target.mapIndex,
		signature: target.signature,
		diagnostic:
			index === 0
				? target.diagnostic || selectionDiagnostic(entity, target)
				: undefined,
	}));
	if (
		!SRBXVersionGuard.send(d, "railDeleteRequest", {
			action: "apply",
			targets,
		})
	)
		return;
	d.setString("railDeleteResult", "waiting", 1);
	s.awaiting = true;
}
function result(sender: ICommandSender, entity: EntityVehicle, s: State): void {
	const d = entity.getResourceState().getDataMap();
	const status = d.getString("railDeleteResult");
	if (!s.awaiting || !status || status === "waiting") return;
	s.awaiting = false;
	const world = SRBXApiCompat.getWorld(entity);
	const refreshed =
		NGTOBuilderUtil.getJsonData<Array<[number, number, number]>>(
			d,
			"railDeleteClientUpdate",
		) || [];
	const freshKeys: { [key: string]: boolean } = {};
	for (let i = 0; i < refreshed.length; i++) {
		const pos = refreshed[i];
		const tile = SRBXApiCompat.getTileEntity(world, pos[0], pos[1], pos[2]);
		if (tile instanceof TileEntityLargeRailBase) {
			const core = tile.getRailCore();
			if (core) {
				freshKeys[SRBXApiCompat.getRailPositionCandidateKey(core)] =
					true;
				SRBXApiCompat.refreshRailCoreClient(core);
			}
		}
	}
	const removed =
		NGTOBuilderUtil.getJsonData<
			Array<{ core: [number, number, number]; key: string }>
		>(d, "railDeleteRemovedRails") || [];
	for (let i = 0; i < removed.length; i++) {
		if (!freshKeys[removed[i].key])
			SRBXApiCompat.removeRailClientGhost(
				world,
				removed[i].core,
				removed[i].key,
			);
	}
	NGTOBuilderUtil.resetJsonData(d, "railDeleteClientUpdate");
	NGTOBuilderUtil.resetJsonData(d, "railDeleteRemovedRails");
	NGTLog.sendChatMessage(
		sender,
		status === "ok"
			? "§a[SuperRailBuilderX] 選択したレールを撤去しました"
			: `§c[SuperRailBuilderX] 撤去失敗: ${status}`,
	);
	if (status === "ok") s.selected = [];
	d.setString("railDeleteResult", "", 1);
}
function help(sender: ICommandSender): void {
	NGTLog.sendChatMessage(sender, "--- SuperRailBuilderX レール撤去 ---");
	NGTLog.sendChatMessage(
		sender,
		"[右クリック] 視線先のレールを撤去対象に追加・解除",
	);
	NGTLog.sendChatMessage(
		sender,
		"分岐は直線側と分岐側を別々に選択できます。残す側は通常レールとして再生成します。",
	);
	NGTLog.sendChatMessage(sender, "[左クリック] 最後に追加した選択を解除");
	NGTLog.sendChatMessage(sender, keys.label("clear") + " 選択をすべてクリア");
	NGTLog.sendChatMessage(sender, keys.getDescription("apply"));
	NGTLog.sendChatMessage(
		sender,
		"撤去は取り消せません。選択した線形を確認してください。",
	);
	NGTLog.sendChatMessage(sender, keys.getDescription("exit"));
	SRBXToolGui.helpFooter(sender);
}
function input(
	host: EntityPlayer,
	entity: EntityVehicle,
	pt: number,
	right: boolean,
	left: boolean,
): void {
	const s = state(entity);
	const sender = host as unknown as ICommandSender;
	const d = entity.getResourceState().getDataMap();
	if (keys.pressed("help")) help(sender);
	if (keys.down("exit")) d.setBoolean("isEndEdit", true, 1);
	result(sender, entity, s);
	if (s.awaiting) return;
	if (keys.pressed("clear")) s.selected = [];
	if (left) s.selected.pop();
	if (right) {
		const target = candidate(entity, pt);
		if (target) {
			const key = selectionKey(target);
			let found = -1;
			for (let i = 0; i < s.selected.length; i++)
				if (selectionKey(s.selected[i]) === key) found = i;
			if (found >= 0) s.selected.splice(found, 1);
			else {
				target.diagnostic = selectionDiagnostic(entity, target);
				s.selected.push(target);
			}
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
	const hoverKey = hover ? selectionKey(hover) : "";
	let hoverSelected = false;
	for (let i = 0; i < s.selected.length; i++) {
		const target = s.selected[i];
		if (selectionKey(target) === hoverKey) {
			hoverSelected = true;
			continue;
		}
		const map = selectedMap(entity, target);
		if (map) highlight(entity, pt, map, "ff4444");
	}
	if (hover) {
		const map = selectedMap(entity, hover);
		if (map)
			highlight(entity, pt, map, hoverSelected ? "aa2222" : "ffff00");
	}
}
function renderToolGui(s: State): void {
	SRBXToolGui.render("レール撤去", GUI_TOOL_ICON, [
		{ iconX: 5, iconY: 1, label: `撤去選択:${s.selected.length}線形` },
	]);
}
function render(entity: EntityVehicle, pass: number, pt: number): void {
	body.render(renderer);
	if (!entity) return;
	const d = entity.getResourceState().getDataMap();
	const world = SRBXApiCompat.getWorld(entity);
	const id = d.getString("hostPlayerEntityId");
	const host = id
		? (world.getEntityByID(Number(id)) as unknown as EntityPlayer)
		: null;
	if (!host || host !== MCWrapperClient.getPlayer()) return;
	SRBXApiCompat.doFollowing(entity, host);
	const primary = renderer.currentMatId === 0 && pass === 0;
	if (SRBXToolWheel.update(entity, primary)) return;
	const s = state(entity);
	const hover = candidate(entity, pt);
	renderHighlights(entity, pt, s, hover);
	if (!primary) return;
	const gui = NGTUtilClient.getMinecraft().currentScreen !== null;
	const left = Mouse.isButtonDown(0),
		right = Mouse.isButtonDown(1);
	const previousLeft = d.getBoolean("prevIsLeftClick"),
		previousRight = d.getBoolean("prevIsRightClick");
	if (left !== previousLeft) d.setBoolean("prevIsLeftClick", left, 0);
	if (right !== previousRight) d.setBoolean("prevIsRightClick", right, 0);
	keys.update();
	if (!gui) {
		if (!SRBXToolWheel.inputBlocked())
			input(
				host,
				entity,
				pt,
				!previousRight && right,
				!previousLeft && left,
			);
		renderToolGui(s);
	}
}

SRBXStartupDiagnostics.mark("render_rail_delete", "evaluated");
