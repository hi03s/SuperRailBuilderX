import { NGTLog } from "jp.ngt.ngtlib.io";
import { Thread } from "java.lang";

/** Small, bounded startup markers; no timers, workers or model/world scans. */
export class SRBXStartupDiagnostics {
	static mark(script: string, stage: string): void {
		try {
			NGTLog.debug(
				"[SuperRailBuilderX startup] script=" +
					script +
					", stage=" +
					stage +
					", thread=" +
					Thread.currentThread().getName(),
			);
		} catch (_) {
			// Diagnostics must never prevent the model from loading.
		}
	}
	static failed(script: string, error: unknown): void {
		try {
			this.mark(script, "init_failed: " + String(error));
		} catch (_) {
			// Even a broken exception.toString() must not replace the original.
		}
	}
}

// This file is deliberately the first include in each SRBX model script.
// With logging enabled, an absent marker also directs investigation toward
// resource loading, include expansion, compilation, or Java class resolution.
SRBXStartupDiagnostics.mark("pending", "dependencies_begin");
