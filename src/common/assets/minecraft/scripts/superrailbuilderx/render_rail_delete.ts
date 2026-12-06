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
import { Keyboard, Mouse } from "org.lwjgl.input";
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
	void a;
	void b;
	keys = new InputManager();
	keys.setOptionKey(Keyboard.KEY_LCONTROL);
	keys.register("help", Keyboard.KEY_H, false, "ヘルプを表示");
	keys.register("exit", Keyboard.KEY_Q, false, "ツールを終了");
	keys.register("apply", Keyboard.KEY_RETURN, false, "選択したレールを撤去");
	body = renderer.registerParts(new Parts("body"));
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
function send(entity: EntityVehicle, s: State): void {
	const d = entity.getResourceState().getDataMap();
	const targets: SRBXRailDeleteTarget[] = s.selected.map((target) => ({
		core: target.core,
		railKey: target.railKey,
		mapIndex: target.mapIndex,
		signature: target.signature,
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
			: status === "unsupported_rail_version"
				? "§c[SuperRailBuilderX] 旧形式のレールは撤去できません"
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
	if (left) s.selected.pop();
	if (right) {
		const target = candidate(entity, pt);
		if (target) {
			const key = selectionKey(target);
			let found = -1;
			for (let i = 0; i < s.selected.length; i++)
				if (selectionKey(s.selected[i]) === key) found = i;
			if (found >= 0) s.selected.splice(found, 1);
			else s.selected.push(target);
		}
	}
	if (keys.pressed("apply") && s.selected.length > 0) send(entity, s);
}
// Draw the selected RailMap geometry explicitly: a model-based switch highlight
// can render both branches and obscure which side is selected for removal.
function highlight(
	entity: EntityVehicle,
	pt: number,
	map: RailMap,
	color: number,
): void {
	const length = map.getLength();
	if (!isFinite(length) || length <= 0) return;
	const split = Math.max(2, Math.min(8192, Math.ceil(length * 2)));
	const origin = NGTOBuilderUtilClient.getInterpolatedPos(entity, pt);
	GL11.glPushMatrix();
	GL11.glPushAttrib(GL11.GL_ALL_ATTRIB_BITS);
	try {
		GL11.glTranslatef(-origin[0], -origin[1], -origin[2]);
		GL11.glDisable(GL11.GL_TEXTURE_2D);
		GL11.glDisable(GL11.GL_LIGHTING);
		GL11.glEnable(GL11.GL_BLEND);
		GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
		GL11.glColor4f(
			((color >> 16) & 255) / 255,
			((color >> 8) & 255) / 255,
			(color & 255) / 255,
			0.85,
		);
		GL11.glLineWidth(5);
		GL11.glBegin(GL11.GL_LINE_STRIP);
		try {
			for (let i = 0; i <= split; i++) {
				const p = map.getRailPos(split, i);
				GL11.glVertex3d(p[1], map.getRailHeight(split, i) + 0.12, p[0]);
			}
		} finally {
			GL11.glEnd();
		}
	} finally {
		GL11.glPopAttrib();
		GL11.glPopMatrix();
	}
}
function renderToolGui(s: State): void {
	SRBXToolGui.render("レール撤去", GUI_TOOL_ICON, [
		{ iconX: 5, iconY: 1, label: `撤去選択:${s.selected.length}線形` },
		{
			iconX: 4,
			iconY: 1,
			label: s.awaiting
				? "撤去処理中"
				: "Enter:撤去 / 右クリック:選択切替",
		},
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
	if (!primary) return;
	const s = state(entity);
	const hover = candidate(entity, pt);
	const hoverKey = hover ? selectionKey(hover) : "";
	let hoverSelected = false;
	for (let i = 0; i < s.selected.length; i++) {
		const target = s.selected[i];
		if (selectionKey(target) === hoverKey) {
			hoverSelected = true;
			continue;
		}
		const map = selectedMap(entity, target);
		if (map) highlight(entity, pt, map, 0xff4444);
	}
	if (hover) {
		const map = selectedMap(entity, hover);
		if (map)
			highlight(entity, pt, map, hoverSelected ? 0xaa2222 : 0xffff00);
	}
	const gui = NGTUtilClient.getMinecraft().currentScreen !== null;
	const left = Mouse.isButtonDown(0),
		right = Mouse.isButtonDown(1);
	const previousLeft = d.getBoolean("prevIsLeftClick"),
		previousRight = d.getBoolean("prevIsRightClick");
	if (left !== previousLeft) d.setBoolean("prevIsLeftClick", left, 0);
	if (right !== previousRight) d.setBoolean("prevIsRightClick", right, 0);
	keys.update();
	if (!gui) {
		input(host, entity, pt, !previousRight && right, !previousLeft && left);
		renderToolGui(s);
	}
}
