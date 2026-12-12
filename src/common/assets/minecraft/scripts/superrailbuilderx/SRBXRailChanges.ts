import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";

export type RailChanges = {
	changed: TileEntityLargeRailCore[];
	removed: TileEntityLargeRailCore[];
};

/** Explicit writes from the current server operation, never a world observer. */
export class SRBXRailChanges {
	// RTMX includes this library both globally and inside compat loader functions.
	// Those class copies must share one request stack in this script engine.
	// Never store this in JVM-wide properties: other engines/worlds are isolated.
	private static state = (() => {
		const scope = Function("return this")() as {
			__superRailBuilderXRailChanges_v1?: { batches: RailChanges[] };
		};
		return (
			scope.__superRailBuilderXRailChanges_v1 ||
			(scope.__superRailBuilderXRailChanges_v1 = { batches: [] })
		);
	})();

	static begin(): void {
		this.state.batches.push({ changed: [], removed: [] });
	}

	static touch(core: TileEntityLargeRailCore): void {
		const batch = this.state.batches[this.state.batches.length - 1];
		if (batch && core && batch.changed.indexOf(core) < 0)
			batch.changed.push(core);
	}

	static remove(core: TileEntityLargeRailCore): void {
		const batch = this.state.batches[this.state.batches.length - 1];
		if (batch && core && batch.removed.indexOf(core) < 0)
			batch.removed.push(core);
	}

	static finish(): RailChanges {
		return this.state.batches.pop() || { changed: [], removed: [] };
	}
}
