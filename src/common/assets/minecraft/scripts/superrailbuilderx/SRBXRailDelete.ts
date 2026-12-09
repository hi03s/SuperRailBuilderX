export type SRBXRailDeletePosition = {
	blockX: number;
	blockY: number;
	blockZ: number;
	posX: number;
	posY: number;
	posZ: number;
	direction: number;
	switchType: number;
	anchorYaw: number;
	anchorPitch: number;
	anchorLengthHorizontal: number;
	anchorLengthVertical: number;
	cantEdge: number;
	cantCenter: number;
	cantRandom: number;
};
/** Inject the common dispatcher; target compat exports are scoped, not globals. */
export type SRBXRailDeleteApi = {
	getRailMapsForTool(core: any): any[];
	getRailPositionCandidateKey(core: any): string;
	getEditableRailPositions(core: any): {
		length: number;
		[index: number]: unknown;
	};
	getRailCorePos(core: any): [number, number, number];
	validateRailDeleteCore(world: any, core: any): string;
	captureRailDelete(core: any, selected: number[]): any;
	removeRailDeleteCore(world: any, core: any): void;
	createRailDeleteRecord(
		world: any,
		player: any,
		record: any,
		survivors: boolean,
	): SRBXRailDeleteRef[] | null;
};
export type SRBXRailDeleteMap = {
	length: number;
	geometry: number[];
	point(index: number): [number, number, number];
};
export type SRBXRailDeleteOwner = {
	block: [number, number, number];
	point: [number, number, number];
	yaw: number;
};
export type SRBXRailDeleteTarget = {
	core: [number, number, number];
	railKey: string;
	mapIndex: number;
	signature: string;
	diagnostic?: string;
};
export type SRBXRailDeleteRef = {
	core: [number, number, number];
	key: string;
};
export type SRBXRailDeleteResult = {
	status: string;
	refreshed: Array<[number, number, number]>;
	removed: SRBXRailDeleteRef[];
};
export type SRBXRailDeleteAdapter = {
	resolve(target: SRBXRailDeleteTarget): any;
	key(core: any): string;
	position(core: any): [number, number, number];
	maps(core: any): SRBXRailDeleteMap[];
	signature(core: any, index: number): string;
	validate(core: any): string;
	capture(core: any, selected: number[]): any;
	remove(core: any): void;
	create(record: any, survivors: boolean): SRBXRailDeleteRef[] | null;
	resolveRef(ref: SRBXRailDeleteRef): any;
	log(message: string): void;
};

/** Shared, server-side transaction; adapters own every version-specific API. */
export class SRBXRailDelete {
	/** Persisted definition, independent of temporary/cached RailMap endpoints. */
	static definitionSignature(
		positions: { length: number; [index: number]: SRBXRailDeletePosition },
		mapCount: number,
		index: number,
	): string {
		if (
			!positions ||
			positions.length < 2 ||
			positions.length > 16 ||
			!isFinite(mapCount) ||
			mapCount !== Math.floor(mapCount) ||
			mapCount < 1 ||
			index !== Math.floor(index) ||
			index < 0 ||
			index >= mapCount
		)
			return "";
		const values: number[] = [mapCount, index, positions.length];
		for (let i = 0; i < positions.length; i++) {
			const rp = positions[i];
			if (!rp) return "";
			values.push(
				rp.blockX,
				rp.blockY,
				rp.blockZ,
				rp.posX,
				rp.posY,
				rp.posZ,
				rp.direction,
				rp.switchType,
				rp.anchorYaw,
				rp.anchorPitch,
				rp.anchorLengthHorizontal,
				rp.anchorLengthVertical,
				rp.cantEdge,
				rp.cantCenter,
				rp.cantRandom,
			);
		}
		if (values.some((v) => typeof v !== "number" || !isFinite(v)))
			return "";
		return "rp2:" + values.join(",");
	}
	static signature(maps: SRBXRailDeleteMap[], index: number): string {
		if (index !== Math.floor(index) || index < 0 || index >= maps.length)
			return "";
		const values: number[] = [maps.length, index];
		for (const map of maps) {
			if (!map || !isFinite(map.length)) return "";
			// Length is a locally derived approximation, not persisted identity.
			// The full endpoint/anchor geometry below defines the same rail even
			// when client math libraries calculate a different cached length.
			for (const value of map.geometry) values.push(value);
		}
		for (let i = 0; i < values.length; i++)
			if (!isFinite(values[i])) return "";
		return values.join(",");
	}

	static near(
		map: SRBXRailDeleteMap,
		player: { posX: number; posY: number; posZ: number },
	): boolean {
		// Sample the actual map, rather than rejecting a long logical rail whose
		// representative core happens to be far from its clicked section.
		for (let i = 0; i <= 128; i++) {
			const p = map.point(i);
			const d =
				Math.pow(p[0] - player.posX, 2) +
				Math.pow(p[1] - player.posY, 2) +
				Math.pow(p[2] - player.posZ, 2);
			if (d <= 64 * 64) return true;
		}
		return false;
	}

	/** Reserve distinct endpoint owners before breaking the original switch. */
	static reserveOwners(
		points: SRBXRailDeleteOwner[][],
		footprints: Array<Array<[number, number, number]>>,
		blocked: (pos: [number, number, number]) => boolean,
	): boolean {
		const used: { [key: string]: boolean } = {};
		for (let i = 0; i < points.length; i++) {
			for (const rp of points[i]) {
				const original = rp.block;
				let owner: [number, number, number] | null = null;
				if (!used[original.join(",")] && !blocked(original))
					owner = original;
				let best = 6.25;
				if (!owner)
					for (const p of footprints[i]) {
						if (
							p[1] !== rp.block[1] ||
							used[p.join(",")] ||
							blocked(p)
						)
							continue;
						const angle = (rp.yaw * Math.PI) / 180;
						if (
							(p[0] + 0.5 - rp.point[0]) * Math.sin(angle) +
								(p[2] + 0.5 - rp.point[2]) * Math.cos(angle) <
							-0.001
						)
							continue;
						const d =
							Math.pow(p[0] + 0.5 - rp.point[0], 2) +
							Math.pow(p[2] + 0.5 - rp.point[2], 2);
						if (d < best) {
							best = d;
							owner = p;
						}
					}
				if (!owner) return false;
				rp.block = owner;
				used[owner.join(",")] = true;
			}
		}
		return true;
	}

	static run(
		targets: SRBXRailDeleteTarget[],
		player: { posX: number; posY: number; posZ: number },
		api: SRBXRailDeleteAdapter,
	): SRBXRailDeleteResult {
		const result: SRBXRailDeleteResult = {
			status: "invalid_request",
			refreshed: [],
			removed: [],
		};
		if (
			!targets ||
			!Array.isArray(targets) ||
			!targets.length ||
			targets.length > 256
		)
			return result;
		const groups: Array<{
			core: any;
			key: string;
			selected: number[];
			record: any;
			ref: SRBXRailDeleteRef;
		}> = [];
		const byKey: { [key: string]: number } = {};
		try {
			for (const target of targets) {
				if (
					!target ||
					!Array.isArray(target.core) ||
					target.core.length !== 3 ||
					typeof target.railKey !== "string" ||
					typeof target.signature !== "string" ||
					!isFinite(target.mapIndex) ||
					Math.floor(target.mapIndex) !== target.mapIndex
				)
					return result;
				for (const n of target.core)
					if (
						!isFinite(n) ||
						Math.floor(n) !== n ||
						Math.abs(n) > 30000000
					)
						return result;
				const core = api.resolve(target);
				if (!core || api.key(core) !== target.railKey) {
					api.log(
						`preflight mismatch: stage=core, core=${target.core.join(",")}, map=${target.mapIndex}, requestedKey=${target.railKey}, actualKey=${core ? api.key(core) : "missing"}`,
					);
					result.status = "rail_changed";
					return result;
				}
				const maps = api.maps(core),
					signature = api.signature(core, target.mapIndex) || "";
				if (!signature || signature !== target.signature) {
					let at = 0;
					while (
						at < signature.length &&
						at < target.signature.length &&
						signature.charAt(at) === target.signature.charAt(at)
					)
						at++;
					api.log(
						`preflight mismatch: stage=signature, core=${target.core.join(",")}, map=${target.mapIndex}, firstDiff=${at}, expected=${JSON.stringify(target.signature.slice(Math.max(0, at - 24), at + 72))}, actual=${JSON.stringify(signature.slice(Math.max(0, at - 24), at + 72))}`,
					);
					if (typeof target.diagnostic === "string")
						api.log(
							"client snapshot: " +
								JSON.stringify(
									target.diagnostic.slice(0, 1800),
								),
						);
					result.status = "rail_changed";
					return result;
				}
				if (!this.near(maps[target.mapIndex], player)) {
					result.status = "rail_too_far";
					return result;
				}
				const validation = api.validate(core);
				if (validation !== "ok") {
					result.status = validation;
					return result;
				}
				let at = byKey[target.railKey];
				if (at === undefined) {
					at = groups.length;
					byKey[target.railKey] = at;
					groups.push({
						core,
						key: target.railKey,
						selected: [],
						record: null,
						ref: { core: api.position(core), key: target.railKey },
					});
				}
				if (groups[at].selected.indexOf(target.mapIndex) !== -1)
					return result;
				groups[at].selected.push(target.mapIndex);
			}
			// Capture and plan every survivor before the first world mutation.
			for (const group of groups) {
				group.record = api.capture(group.core, group.selected);
				if (!group.record) {
					result.status = "invalid_rail";
					return result;
				}
			}
		} catch (error) {
			api.log("preflight exception: " + error);
			result.status = "invalid_rail";
			return result;
		}
		const started: typeof groups = [],
			created: SRBXRailDeleteRef[] = [];
		try {
			for (const group of groups) {
				started.push(group);
				result.removed.push(group.ref);
				api.remove(group.core);
			}
			for (const group of groups) {
				const refs = api.create(group.record, true);
				if (!refs)
					throw new Error("survivor recreation failed: " + group.key);
				for (const ref of refs) {
					created.push(ref);
					result.refreshed.push(ref.core);
				}
			}
			result.status = "ok";
			return result;
		} catch (error) {
			api.log("delete failed; restoring originals: " + error);
			let restored = true;
			for (let i = created.length - 1; i >= 0; i--) {
				try {
					const core = api.resolveRef(created[i]);
					if (!core || api.key(core) !== created[i].key) {
						restored = false;
						continue;
					}
					api.remove(core);
					result.removed.push(created[i]);
				} catch (rollbackError) {
					restored = false;
					api.log("survivor cleanup failed: " + rollbackError);
				}
			}
			result.refreshed = [];
			for (const group of started) {
				try {
					const current = api.resolveRef(group.ref);
					if (current) {
						if (api.key(current) !== group.key) {
							restored = false;
							continue;
						}
						api.remove(current);
					}
					const refs = api.create(group.record, false);
					if (!refs) restored = false;
					else
						for (const ref of refs) result.refreshed.push(ref.core);
				} catch (rollbackError) {
					restored = false;
					api.log(
						"source restore failed at " +
							group.ref.core.join(",") +
							": " +
							rollbackError,
					);
				}
			}
			result.status = restored
				? "delete_failed"
				: "delete_rollback_failed";
			return result;
		}
	}
}
