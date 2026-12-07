import { NGTLog } from "jp.ngt.ngtlib.io";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
import { System } from "java.lang";
import { HashMap } from "java.util";
import { MinecraftForge } from "net.minecraftforge.common";
import { RenderGameOverlayEvent } from "net.minecraftforge.client.event";
import { EventBus, EventPriority } from "cpw.mods.fml.common.eventhandler";

declare const Packages: {
	net: {
		minecraft: {
			launchwrapper: {
				Launch: { blackboard: java.util.Map<string, unknown> };
			};
		};
	};
	cpw: {
		mods: {
			fml: { common: { eventhandler: { IEventListener: unknown } } };
		};
	};
	java: { lang: { Runnable: unknown } };
};
declare const Java: {
	extend(type: unknown, overrides: unknown): new () => any;
};

/** Kaiz renders vehicles before the hand. Flush one HUD after the hand instead. */
export class SRBXHudOverlay {
	private static failed = false;
	static defer(draw: () => void): boolean {
		if (this.failed) return false;
		try {
			const registry =
				Packages.net.minecraft.launchwrapper.Launch.blackboard;
			const key = "SuperRailBuilderX.hudOverlay.v1";
			let queue = registry.get(key) as java.util.HashMap<string, unknown>;
			if (!queue) {
				queue = new HashMap<string, unknown>();
				const bus = MinecraftForge.EVENT_BUS;
				const field = EventBus.class.getDeclaredField("busID");
				field.setAccessible(true);
				const busID = field.getInt(bus);
				const Overlay = RenderGameOverlayEvent;
				const post = new Overlay.Post(
					new Overlay(0, null, 0, 0),
					Overlay.ElementType.ALL,
				);
				const shared = queue;
				const Listener = Java.extend(
					Packages.cpw.mods.fml.common.eventhandler.IEventListener,
					{
						invoke: (event: RenderGameOverlayEvent): void => {
							if (event.type !== Overlay.ElementType.ALL) return;
							const pending = shared.remove("draw") as {
								run(): void;
							};
							const at = shared.remove("at");
							if (
								!pending ||
								!at ||
								System.currentTimeMillis() - Number(at) > 250
							)
								return;
							if (
								NGTUtilClient.getMinecraft().currentScreen !==
								null
							)
								return;
							try {
								pending.run();
							} catch (e) {
								NGTLog.debug(
									"[SuperRailBuilderX HUD] overlay draw failed: " +
										e,
								);
							}
						},
					},
				);
				const listener = new Listener();
				post.getListenerList().register(
					busID,
					EventPriority.LOWEST,
					listener,
				);
				queue.put("listener", listener);
				registry.put(key, queue);
			}
			const Task = Java.extend(Packages.java.lang.Runnable, {
				run: draw,
			});
			queue.put("draw", new Task());
			queue.put("at", System.currentTimeMillis());
			return true;
		} catch (e) {
			this.failed = true;
			NGTLog.debug(
				"[SuperRailBuilderX HUD] overlay unavailable, using world HUD: " +
					e,
			);
			return false;
		}
	}
}
