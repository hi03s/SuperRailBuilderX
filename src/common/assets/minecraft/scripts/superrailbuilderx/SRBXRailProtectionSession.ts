import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { World } from "net.minecraft.world";
import { SRBXRailChanges } from "./SRBXRailChanges";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { System } from "java.lang";
import { SRBXRailProtection } from "./SRBXRailProtection";

type ProtectionBatch = {
	removed: TileEntityLargeRailCore[];
	changed: TileEntityLargeRailCore[];
	attempts: number;
};

/** Observe only server requests, never polling/hover, and protect physical cores. */
export class SRBXRailProtectionSession {
	private static pending: ProtectionBatch[] = [];
	private static depth = 0;

	static retry(): void {
		// Keep failed batches in order: old-coordinate cleanup must precede reuse.
		while (this.pending.length > 0) {
			const batch = this.pending[0];
			try {
				for (let i = 0; i < batch.removed.length; i++)
					SRBXRailProtection.removeDeleted(batch.removed[i]);
				for (let i = 0; i < batch.changed.length; i++)
					SRBXRailProtection.protect(batch.changed[i]);
				this.pending.shift();
			} catch (error) {
				batch.attempts++;
				if (batch.attempts === 1 || batch.attempts % 100 === 0)
					NGTLog.debug(
						`[SuperRailBuilderX protection] synchronization pending: attempt=${batch.attempts}, error=${error}`,
					);
				return;
			}
		}
	}

	static touch(cores: TileEntityLargeRailCore[]): void {
		if (this.depth > 0) {
			for (let i = 0; i < cores.length; i++)
				SRBXRailChanges.touch(cores[i]);
			return;
		}
		if (cores.length)
			this.pending.push({ removed: [], changed: cores, attempts: 0 });
		this.retry();
	}

	static touchPositions(
		world: World,
		positions: Array<[number, number, number]>,
	): void {
		const cores: TileEntityLargeRailCore[] = [];
		for (let i = 0; i < positions.length; i++) {
			const p = positions[i];
			const core = SRBXApiCompat.getRailCoreAt(world, p[0], p[1], p[2]);
			if (core && cores.indexOf(core) < 0) cores.push(core);
		}
		this.touch(cores);
	}

	static run<T>(world: World, action: () => T, label = "edit"): T {
		void world;
		const started = System.nanoTime();
		this.retry();
		const retried = System.nanoTime();
		SRBXRailChanges.begin();
		this.depth++;
		try {
			return action();
		} finally {
			const applied = System.nanoTime();
			const batch = SRBXRailChanges.finish();
			this.depth--;
			// Apply removals first, including coordinate reuse and failed operations.
			// Protection validates object identity; rolled-back temporary cores are skipped.
			if (batch.changed.length || batch.removed.length)
				this.pending.push({ ...batch, attempts: 0 });
			this.retry();
			const finished = System.nanoTime();
			const ms = (a: number, b: number) => Math.round((b - a) / 1000000);
			if (label !== "edit" || ms(started, finished) >= 100)
				NGTLog.debug(
					`[SuperRailBuilderX performance] operation=${label}, total_ms=${ms(started, finished)}, retry_ms=${ms(started, retried)}, action_ms=${ms(retried, applied)}, protection_ms=${ms(applied, finished)}, changed=${batch.changed.length}, removed=${batch.removed.length}, tracking=explicit`,
				);
		}
	}
}
