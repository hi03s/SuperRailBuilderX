import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";

export type RailChanges = {
	changed: TileEntityLargeRailCore[];
	removed: TileEntityLargeRailCore[];
};

/** Explicit writes from the current server operation, never a world observer. */
export class SRBXRailChanges {
	private static batches: RailChanges[] = [];

	static begin(): void {
		this.batches.push({ changed: [], removed: [] });
	}

	static touch(core: TileEntityLargeRailCore): void {
		const batch = this.batches[this.batches.length - 1];
		if (batch && core && batch.changed.indexOf(core) < 0)
			batch.changed.push(core);
	}

	static remove(core: TileEntityLargeRailCore): void {
		const batch = this.batches[this.batches.length - 1];
		if (batch && core && batch.removed.indexOf(core) < 0)
			batch.removed.push(core);
	}

	static finish(): RailChanges {
		return this.batches.pop() || { changed: [], removed: [] };
	}
}
