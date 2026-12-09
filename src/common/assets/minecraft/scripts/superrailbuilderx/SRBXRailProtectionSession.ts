import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { World } from "net.minecraft.world";
import { IdentityHashMap } from "java.util";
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
	private static hinted: TileEntityLargeRailCore[] | null = null;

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
		if (cores.length === 0) return;
		if (this.hinted) {
			this.hinted.push(...cores);
			return;
		}
		this.pending.push({ removed: [], changed: cores, attempts: 0 });
		this.retry();
	}

	static touchPositions(
		world: World,
		positions: Array<[number, number, number]>,
	): void {
		const requested: { [key: string]: boolean } = {};
		for (let i = 0; i < positions.length; i++)
			requested[positions[i].join(",")] = true;
		const cores = SRBXRailProtection.getWorldCores(world);
		this.touch(
			cores.filter(
				(core) =>
					requested[SRBXApiCompat.getRailCorePos(core).join(",")],
			),
		);
	}

	static run<T>(world: World, action: () => T, label = "edit"): T {
		const started = System.nanoTime();
		this.retry();
		const retried = System.nanoTime();
		const loadedChunks: { [key: string]: boolean } = {};
		const loadedChunkKeys = SRBXRailProtection.getLoadedChunkKeys(world);
		for (let i = 0; i < loadedChunkKeys.length; i++)
			loadedChunks[loadedChunkKeys[i]] = true;
		const before = SRBXRailProtection.getWorldCores(world);
		const scannedBefore = System.nanoTime();
		const saved = new IdentityHashMap<TileEntityLargeRailCore, string>();
		for (let i = 0; i < before.length; i++)
			saved.put(before[i], SRBXRailProtection.serialize(before[i]));
		const captured = System.nanoTime();
		this.hinted = [];
		try {
			return action();
		} finally {
			const applied = System.nanoTime();
			// Also reconcile a failed/partially rolled-back operation. Unchanged
			// originals stay untouched; restored/new surviving rails are protected.
			const after = SRBXRailProtection.getWorldCores(world);
			const scannedAfter = System.nanoTime();
			let comparedCount = 0;
			const live = new IdentityHashMap<
				TileEntityLargeRailCore,
				boolean
			>();
			const changed: TileEntityLargeRailCore[] = [];
			for (let i = 0; i < after.length; i++) {
				const core = after[i];
				live.put(core, true);
				// A request may load a neighbour's chunk while resolving endpoints.
				// Existing rails discovered there are not generated/edited rails.
				// Explicit update positions account for intentional edits in new chunks.
				if (
					!saved.containsKey(core) &&
					!loadedChunks[SRBXRailProtection.getCoreChunkKey(core)]
				)
					continue;
				try {
					if (saved.containsKey(core)) comparedCount++;
					if (
						!saved.containsKey(core) ||
						String(saved.get(core)) !==
							SRBXRailProtection.serialize(core)
					)
						changed.push(core);
				} catch (error) {
					changed.push(core);
					NGTLog.debug(
						"[SuperRailBuilderX protection] post-edit core serialization failed: " +
							error,
					);
				}
			}
			const hints = this.hinted || [];
			this.hinted = null;
			for (let i = 0; i < hints.length; i++)
				if (live.containsKey(hints[i]) && changed.indexOf(hints[i]) < 0)
					changed.push(hints[i]);
			const removed: TileEntityLargeRailCore[] = [];
			for (let i = 0; i < before.length; i++)
				if (!live.containsKey(before[i])) removed.push(before[i]);
			const compared = System.nanoTime();
			if (removed.length > 0 || changed.length > 0) {
				this.pending.push({ removed, changed, attempts: 0 });
				this.retry();
			}
			const finished = System.nanoTime();
			const ms = (a: number, b: number) => Math.round((b - a) / 1000000);
			if (label !== "edit" || ms(started, finished) >= 100)
				NGTLog.debug(
					`[SuperRailBuilderX performance] operation=${label}, total_ms=${ms(started, finished)}, retry_ms=${ms(started, retried)}, scan_before_ms=${ms(retried, scannedBefore)}, snapshot_ms=${ms(scannedBefore, captured)}, action_ms=${ms(captured, applied)}, scan_after_ms=${ms(applied, scannedAfter)}, compare_ms=${ms(scannedAfter, compared)}, protection_ms=${ms(compared, finished)}, before=${before.length}, after=${after.length}, serialized_before=${before.length}, serialized_after=${comparedCount}, changed=${changed.length}, removed=${removed.length}`,
				);
		}
	}
}
