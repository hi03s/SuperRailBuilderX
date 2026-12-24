import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { NGTUtilClient, MCWrapperClient } from "jp.ngt.ngtlib.util";
import { GuiScreen } from "net.minecraft.client.gui";
import { Keyboard, Mouse } from "org.lwjgl.input";
import { System } from "java.lang";
import { SRBXToolGui } from "./SRBXToolGui";
import {
	SRBX_TOOLS,
	SRBX_TOOL_REQUESTS,
	toolIndex,
	wheelIndex,
	wheelLayout,
} from "./SRBXTools";
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXVersionGuard } from "./SRBXVersionGuard";
import { SRBXInputManager } from "./SRBXInputManager";

declare const Java: {
	extend(type: unknown, overrides: unknown): new () => GuiScreen;
};
let wheelActive = false;
let wheelReleased = false;
let wheelInputBlocked = false;
let wheelReleasePrime = false;
let wheelScreen: GuiScreen = null;
let wheelCancel: () => void = null;
let wheelRetryPending = false;
let wheelRetryAt = 0;

export class SRBXToolWheel {
	private static keys: SRBXInputManager = null;
	static inputBlocked(): boolean {
		return wheelInputBlocked;
	}
	static update(entity: EntityVehicle, primaryPass: boolean): boolean {
		const wheelKeys =
			this.keys || (this.keys = new SRBXInputManager("wheel"));
		const toolKeys = SRBXInputManager.forModel(
			SRBXApiCompat.getToolModel(entity),
		);
		wheelInputBlocked = false;
		const versionData = entity.getResourceState().getDataMap();
		const status = SRBXVersionGuard.clientStatus(versionData);
		const player = MCWrapperClient.getPlayer();
		if (status !== "ok") {
			if (
				primaryPass &&
				player &&
				(status === "version_mismatch" ||
					wheelKeys.isHeld("open") ||
					toolKeys.isHeld("build") ||
					toolKeys.isHeld("apply") ||
					toolKeys.isHeld("split") ||
					toolKeys.isHeld("undo") ||
					Mouse.isButtonDown(0) ||
					Mouse.isButtonDown(1))
			)
				SRBXVersionGuard.notifyClient(versionData, player);
			if (toolKeys.isHeld("exit"))
				versionData.setBoolean("isEndEdit", true, 1);
			return true;
		}
		if (primaryPass && player)
			SRBXVersionGuard.notifyClient(versionData, player);
		const mc = NGTUtilClient.getMinecraft();
		const data = entity.getResourceState().getDataMap();
		if (wheelActive && mc.currentScreen !== wheelScreen && wheelCancel)
			wheelCancel();
		if (wheelActive) {
			wheelInputBlocked = true;
			return true;
		}
		if (
			wheelRetryPending &&
			mc.currentScreen === null &&
			System.currentTimeMillis() >= wheelRetryAt
		) {
			if (
				typeof SRBXToolGui.retryRendering !== "function" ||
				SRBXToolGui.retryRendering()
			)
				wheelRetryPending = false;
			else wheelRetryAt = System.currentTimeMillis() + 250;
		}
		if (wheelReleased || data.getBoolean("srbxWheelInputBlocked")) {
			if (!wheelReleased) {
				wheelReleased = true;
				wheelReleasePrime = true;
			}
			wheelInputBlocked = true;
			if (wheelReleasePrime) {
				if (primaryPass) wheelReleasePrime = false;
				return false;
			}
			if (
				wheelKeys.isHeld("open") ||
				wheelKeys.isHeld("previous") ||
				wheelKeys.isHeld("next") ||
				Mouse.isButtonDown(0) ||
				Mouse.isButtonDown(1)
			)
				return false;
			wheelReleased = false;
			wheelInputBlocked = false;
			// Kaiz/RTM client writes with SYNC_FLAG only send a packet; they
			// do not update this DataMap until the server echo arrives. Clear
			// our local latch first so consecutive center releases can reopen.
			data.setBoolean("srbxWheelInputBlocked", false, 0);
			data.setBoolean("srbxWheelInputBlocked", false, 1);
		}
		if (wheelRetryPending || System.currentTimeMillis() < wheelRetryAt)
			return false;
		if (
			!primaryPass ||
			mc.currentScreen !== null ||
			!wheelKeys.isHeld("open")
		)
			return false;
		for (let i = 0; i < SRBX_TOOL_REQUESTS.length; i++)
			if (data.getString(SRBX_TOOL_REQUESTS[i])) return true;
		const current = toolIndex(SRBXApiCompat.getToolModel(entity));
		if (current < 0) return false;
		let selected = current;
		let screen: GuiScreen = null;
		let done = false;
		const closed = (): void => {
			if (done) return;
			done = true;
			if (screen !== null && wheelScreen === screen) {
				wheelActive = false;
				wheelScreen = null;
				wheelCancel = null;
				wheelReleased = true;
				wheelReleasePrime = true;
				wheelInputBlocked = true;
			}
		};
		const finish = (apply: boolean): void => {
			if (done) return;
			const visible =
				screen !== null &&
				wheelScreen === screen &&
				mc.currentScreen === screen;
			closed();
			if (apply && visible && selected !== current && !entity.isDead) {
				if (
					!SRBXVersionGuard.send(data, "srbxToolSwitchRequest", {
						target: SRBX_TOOLS[selected].model,
					})
				)
					SRBXVersionGuard.notifyClient(
						data,
						MCWrapperClient.getPlayer(),
					);
			}
			if (visible) {
				try {
					mc.displayGuiScreen(null as GuiScreen);
					mc.setIngameFocus();
				} catch (error) {
					// Only detach our own screen; never clear a replacement GUI.
					if (mc.currentScreen === screen) mc.currentScreen = null;
					fail("close", error);
				}
			}
		};
		const fail = (phase: string, error: unknown): void => {
			wheelRetryPending = true;
			wheelRetryAt = System.currentTimeMillis() + 250;
			NGTLog.debug(
				`[SuperRailBuilderX wheel] ${phase} failed; retry after release: ${String(error)}`,
			);
			finish(false);
		};
		let oldX = -1,
			oldY = -1;
		const draw = (mouseX: number, mouseY: number): void => {
			if (done || mc.currentScreen !== screen || wheelScreen !== screen)
				return;
			try {
				const visible = SRBXToolGui.renderWheel(
					selected,
					(width, height) => {
						if (mouseX !== oldX || mouseY !== oldY)
							selected = wheelIndex(
								mouseX - width / 2,
								mouseY - height / 2,
								current,
								wheelLayout(width, height).inner,
							);
						oldX = mouseX;
						oldY = mouseY;
						return selected;
					},
				);
				if (visible === false)
					throw new Error("GUI disabled after GL error");
			} catch (error) {
				fail("draw", error);
			}
		};
		const tick = (): void => {
			if (done) return;
			if (mc.currentScreen !== screen || wheelScreen !== screen) {
				finish(false);
				return;
			}
			const player = MCWrapperClient.getPlayer();
			if (
				!player ||
				entity.isDead ||
				data.getString("hostPlayerEntityId") !==
					String(player.getEntityId())
			)
				finish(false);
			else if (!wheelKeys.isHeld("open")) finish(true);
		};
		const key = (text: string, code: number): void => {
			if (done || mc.currentScreen !== screen || wheelScreen !== screen)
				return;
			if (code === Keyboard.KEY_ESCAPE) finish(false);
			else if (wheelKeys.matchesKey("previous", code))
				selected =
					(selected + SRBX_TOOLS.length - 1) % SRBX_TOOLS.length;
			else if (wheelKeys.matchesKey("next", code))
				selected = (selected + 1) % SRBX_TOOLS.length;
		};
		const click = (
			mouseX: number,
			mouseY: number,
			button: number,
		): void => {
			if (
				button !== 0 ||
				done ||
				!screen ||
				mc.currentScreen !== screen ||
				wheelScreen !== screen
			)
				return;
			selected = wheelIndex(
				mouseX - screen.width / 2,
				mouseY - screen.height / 2,
				current,
				wheelLayout(screen.width, screen.height).inner,
			);
			finish(true);
		};
		try {
			// Both mapped development and SRG runtime names use the same signatures.
			const Screen = Java.extend(GuiScreen, {
				drawScreen: draw,
				func_73863_a: draw,
				updateScreen: tick,
				func_73876_c: tick,
				keyTyped: key,
				func_73869_a: key,
				mouseClicked: click,
				func_73864_a: click,
				doesGuiPauseGame: () => false,
				func_73868_f: () => false,
				onGuiClosed: closed,
				func_146281_b: closed,
			});
			screen = new Screen();
			wheelScreen = screen;
			wheelCancel = () => finish(false);
			wheelActive = true;
			wheelInputBlocked = true;
			data.setBoolean("srbxWheelInputBlocked", true, 0);
			mc.displayGuiScreen(screen);
			if (mc.currentScreen !== screen) {
				finish(false);
				return false;
			}
			try {
				Mouse.setCursorPosition(
					Math.floor(mc.displayWidth / 2),
					Math.floor(mc.displayHeight / 2),
				);
			} catch (error) {
				NGTLog.debug(
					`[SuperRailBuilderX wheel] cursor centering skipped: ${String(error)}`,
				);
			}
		} catch (error) {
			if (!wheelScreen) {
				wheelReleased = true;
				wheelReleasePrime = true;
				wheelInputBlocked = true;
			}
			fail("open", error);
		}
		return true;
	}
}
