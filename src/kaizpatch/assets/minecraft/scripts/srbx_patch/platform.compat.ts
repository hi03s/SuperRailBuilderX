import { NGTLog } from "jp.ngt.ngtlib.io";
import { ModelPackManager } from "jp.ngt.rtm.modelpack";
import { ModelSetRailClient } from "jp.ngt.rtm.modelpack.modelset";
import { Minecraft } from "net.minecraft.client";
import { Thread } from "java.lang";

type RailPatchTarget = {
	engine: javax.script.ScriptEngine | null;
	modelName: string;
	scriptPath: string;
	packName: string | null;
};

export class SRBXPatchPlatform {
	private static localModelsField: java.lang.reflect.Field = null;

	static isSupported(): boolean {
		return true;
	}

	static scheduleWhenReady(
		task: () => void,
		onFailure: (error: unknown) => void,
	): void {
		try {
			const worker = new Thread(() => {
				try {
					NGTLog.debug(
						"[SRBX rail patch] waiting for KaizPatchX model construction",
					);
					let ready = false;
					for (let attempt = 0; attempt < 6000; attempt++) {
						if (this.isReady()) {
							ready = true;
							break;
						}
						Thread.sleep(100);
					}
					if (!ready)
						throw new Error(
							"KaizPatchX model construction timed out",
						);
					Minecraft.getMinecraft().func_152344_a(task as any);
				} catch (error) {
					onFailure(error);
				}
			}, "SRBX Rail Patch Bootstrap");
			worker.setDaemon(true);
			worker.start();
		} catch (error) {
			onFailure(error);
		}
	}

	static getRailPatchTargets(): RailPatchTarget[] {
		const sets = this.getLocalRailModels();
		NGTLog.debug(
			`[SRBX rail patch] local rail registry: models=${sets.length}`,
		);
		const targets: RailPatchTarget[] = [];
		for (const set of sets) {
			const config = set.getConfig();
			const model = set.model;
			const renderer = model ? model.renderer : null;
			targets.push({
				engine: renderer ? renderer.getScript() : null,
				modelName: String(config.getName()),
				scriptPath:
					config.model && config.model.rendererPath
						? String(config.model.rendererPath)
						: "",
				packName: null,
			});
		}
		return targets;
	}

	private static getLocalRailModels(): ModelSetRailClient[] {
		// getModelList switches to the SMP allowlist even on the main menu.
		// Renderer engines belong to the local registry, which is populated
		// independently of connecting to a server. Kaiz exposes no public getter.
		if (!this.localModelsField) {
			const field =
				ModelPackManager.class.getDeclaredField("allModelSetMap");
			field.setAccessible(true);
			this.localModelsField = field;
		}
		const registry = this.localModelsField.get(
			ModelPackManager.INSTANCE,
		) as java.util.Map<string, java.util.Map<string, ModelSetRailClient>>;
		const rails = registry ? registry.get("ModelRail") : null;
		if (!rails)
			throw new Error("KaizPatchX local ModelRail registry unavailable");
		const sets: ModelSetRailClient[] = [];
		const iterator = rails.values().iterator();
		while (iterator.hasNext()) sets.push(iterator.next());
		return sets;
	}

	static loadExcludeJson(): string {
		return String(
			ModelPackManager.INSTANCE.getScript(
				"scripts/srbx_patch/exclude.json",
			),
		);
	}

	private static isReady(): boolean {
		const iterator = Thread.getAllStackTraces().keySet().iterator();
		while (iterator.hasNext()) {
			const thread = iterator.next();
			if (
				thread.isAlive() &&
				String(thread.getName()) === "RTM ModelPack Load"
			)
				return false;
		}

		const sets = this.getLocalRailModels();
		if (sets.length === 0) return false;
		for (const set of sets) {
			if (!set || !set.model || !set.model.renderer) return false;
		}
		return true;
	}
}
