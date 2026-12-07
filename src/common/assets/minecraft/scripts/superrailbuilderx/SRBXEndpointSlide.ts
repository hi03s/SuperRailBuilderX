import {
	SRBXApiCompat,
	SRBXBuilderPoint,
	RailCorePos,
} from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { RTMApiCompat } from "@target/assets/minecraft/scripts/lib_srbxtoolkit_1_0/lib_RTMApiCompat";
import { RailMap, RailPosition } from "jp.ngt.rtm.rail.util";
import { World } from "net.minecraft.world";
import { SRBXMath } from "./SRBXMath";
import { SRBXSlideGeometry } from "./SRBXSlideGeometry";
import { NGTLog } from "jp.ngt.ngtlib.io";

export type SlideTarget = {
	core: RailCorePos;
	railKey?: string;
	index: number;
	original: RailCorePos;
};
export type SlideRequest = {
	mode: "slide";
	action?: "move";
	targets: SlideTarget[];
	guide: number;
	ratio: number;
	originals: SRBXBuilderPoint[][];
};
export type SlidePlan = {
	target: SlideTarget;
	originalStartPoint: SRBXBuilderPoint;
	originalEndPoint: SRBXBuilderPoint;
	start: SRBXBuilderPoint;
	end: SRBXBuilderPoint;
};
type SlideResult = {
	plans: SlidePlan[];
	originals: SRBXBuilderPoint[][];
	position: RailCorePos;
	error: number;
	maps: RailMap[];
};
export class SRBXEndpointSlide {
	private static errorReported = false;
	private static cachedSignature = "";
	private static cachedResult: SlideResult = null;
	static point(rp: RailPosition): SRBXBuilderPoint {
		return {
			kind: "free",
			position: [rp.posX, rp.posY, rp.posZ],
			direction: rp.direction,
			anchorYaw: SRBXApiCompat.getHorizontalAnchorYaw(rp),
			anchorPitch: SRBXApiCompat.getRailPositionAnchorPitch(rp),
			anchorLength: SRBXApiCompat.getHorizontalAnchorLength(rp),
			anchorLengthVertical: SRBXApiCompat.getVerticalAnchorLength(rp),
			ownerBlock: [rp.blockX, rp.blockY, rp.blockZ],
			markerPosition: [rp.posX, rp.posY, rp.posZ],
			cantEdge: SRBXApiCompat.getRailPositionCantEdge(rp),
			cantCenter: SRBXApiCompat.getRailPositionCantCenter(rp),
			cantRandom: SRBXApiCompat.getRailPositionCantRandom(rp),
		};
	}
	static same(a: SRBXBuilderPoint, b: SRBXBuilderPoint): boolean {
		if (
			!a ||
			!b ||
			!Array.isArray(a.position) ||
			a.position.length !== 3 ||
			!a.position.every((v) => typeof v === "number" && isFinite(v)) ||
			!Array.isArray(a.ownerBlock) ||
			a.ownerBlock.length !== 3 ||
			!b.ownerBlock ||
			SRBXMath.distance(a.position, b.position) > 0.001
		)
			return false;
		for (const key of [
			"anchorYaw",
			"anchorPitch",
			"anchorLength",
			"anchorLengthVertical",
			"cantEdge",
			"cantCenter",
			"cantRandom",
			"direction",
		])
			if (
				typeof a[key] !== "number" ||
				!isFinite(a[key]) ||
				Math.abs(a[key] - b[key]) > 1e-6
			)
				return false;
		return a.ownerBlock.every((v, i) => v === b.ownerBlock[i]);
	}
	static at(map: RailMap, ratio: number): RailCorePos {
		const i = Math.round(ratio * 1000000),
			p = map.getRailPos(1000000, i);
		return [
			p[1],
			SRBXApiCompat.getUncantedRailHeight(map, 1000000, i),
			p[0],
		];
	}
	static samples(map: RailMap, from: number, to: number): RailCorePos[] {
		const n = Math.max(
				8,
				Math.min(
					48,
					Math.ceil(map.getLength() * Math.abs(to - from) * 2),
				),
			),
			points: RailCorePos[] = [];
		for (let i = 0; i <= n; i++)
			points.push(this.at(map, from + ((to - from) * i) / n));
		return points;
	}
	static plan(
		world: World,
		targets: SlideTarget[],
		guide: number,
		ratio: number,
		expected?: SRBXBuilderPoint[][],
	) {
		try {
			return this.calculate(world, targets, guide, ratio, expected);
		} catch (e) {
			if (!this.errorReported) {
				this.errorReported = true;
				NGTLog.debug("[SuperRailBuilderX slide] plan failed: " + e);
			}
			return null;
		}
	}
	private static calculate(
		world: World,
		targets: SlideTarget[],
		guide: number,
		ratio: number,
		expected?: SRBXBuilderPoint[][],
	): SlideResult | null {
		if (
			!targets ||
			targets.length !== 2 ||
			(guide !== 0 && guide !== 1) ||
			typeof ratio !== "number" ||
			!isFinite(ratio) ||
			ratio <= 0 ||
			ratio >= 1
		)
			return null;
		if (targets[0].railKey === targets[1].railKey) return null;
		const originals: SRBXBuilderPoint[][] = [],
			maps: RailMap[] = [];
		for (let i = 0; i < 2; i++) {
			const t = targets[i];
			if (
				!t ||
				!Array.isArray(t.core) ||
				t.core.length !== 3 ||
				!t.core.every(
					(v) =>
						typeof v === "number" &&
						isFinite(v) &&
						Math.floor(v) === v &&
						Math.abs(v) <= 30000000,
				) ||
				!Array.isArray(t.original) ||
				t.original.length !== 3 ||
				!t.original.every(
					(v) => typeof v === "number" && isFinite(v),
				) ||
				(t.index !== 0 && t.index !== 1) ||
				typeof t.railKey !== "string" ||
				!t.railKey
			)
				return null;
			const core = SRBXApiCompat.getRailCoreAt(
				world,
				t.core[0],
				t.core[1],
				t.core[2],
			);
			if (
				!core ||
				!SRBXApiCompat.canMoveRailPosition(core) ||
				SRBXApiCompat.getRailPositionCandidateKey(core) !== t.railKey
			)
				return null;
			const positions = SRBXApiCompat.getEditableRailPositions(core),
				map = SRBXApiCompat.getLogicalRailMap(core);
			if (
				!positions ||
				positions.length !== 2 ||
				!map ||
				!isFinite(map.getLength()) ||
				map.getLength() < 1
			)
				return null;
			const pair = [this.point(positions[0]), this.point(positions[1])];
			if (SRBXMath.distance(pair[t.index].position, t.original) > 0.001)
				return null;
			if (
				expected &&
				(!expected[i] ||
					!this.same(expected[i][0], pair[0]) ||
					!this.same(expected[i][1], pair[1]))
			)
				return null;
			originals.push(pair);
			maps.push(map);
		}
		if (SRBXMath.distance(targets[0].original, targets[1].original) > 0.001)
			return null;
		const signature = expected
			? ""
			: JSON.stringify([
					targets,
					guide,
					ratio,
					originals,
					maps.map((m) => [m.getLength(), this.at(m, 0.5)]),
				]);
		if (
			!expected &&
			this.cachedSignature === signature &&
			this.cachedResult
		)
			return this.cachedResult;
		const gi = targets[guide].index,
			other = 1 - guide,
			oi = targets[other].index;
		const position = this.at(maps[guide], ratio),
			index = Math.round(ratio * 1000000);
		if (
			SRBXMath.distance(position, targets[guide].original) < 0.001 ||
			maps[guide].getLength() * (gi === 0 ? 1 - ratio : ratio) < 1
		)
			return null;
		const yaw =
				RTMApiCompat.getRailYaw(maps[guide], 1000000, index) +
				(gi === 1 ? 180 : 0),
			pitch =
				RTMApiCompat.getRailPitch(maps[guide], 1000000, index) *
				(gi === 1 ? -1 : 1);
		const routes: RailCorePos[][] = [];
		routes[guide] = this.samples(
			maps[guide],
			gi === 0 ? ratio : 0,
			gi === 0 ? 1 : ratio,
		);
		const transfer = this.samples(
			maps[guide],
			oi === 0 ? ratio : gi,
			oi === 0 ? gi : ratio,
		);
		const originalOther = this.samples(maps[other], 0, 1);
		routes[other] =
			oi === 0
				? transfer.concat(originalOther.slice(1))
				: originalOther.concat(transfer.slice(1));
		const plans: SlidePlan[] = [],
			previewMaps: RailMap[] = [];
		let error = 0;
		for (let r = 0; r < 2; r++) {
			const points = originals[r].map((p) => ({
				...p,
				position: p.position.slice() as RailCorePos,
			}));
			const moved = points[targets[r].index];
			moved.position = position.slice() as RailCorePos;
			moved.anchorYaw = SRBXMath.normalizeDegrees(
				yaw + (r === guide ? 0 : 180),
			);
			moved.anchorPitch = pitch * (r === guide ? 1 : -1);
			moved.direction = SRBXMath.directionFromYaw(moved.anchorYaw);
			delete moved.ownerBlock;
			const route = routes[r];
			route[0] = points[0].position;
			route[route.length - 1] = points[1].position;
			const direction = (p: SRBXBuilderPoint): [number, number] => [
				Math.sin((p.anchorYaw * Math.PI) / 180),
				Math.cos((p.anchorYaw * Math.PI) / 180),
			];
			let flat = SRBXSlideGeometry.fit(
				route.map((p) => [p[0], p[2]]),
				direction(points[0]),
				direction(points[1]),
			);
			if (r !== guide) {
				const seed: [number, number] = [
					originals[r][0].anchorLength,
					originals[r][1].anchorLength,
				];
				seed[targets[r].index] = Math.max(
					0.01,
					(maps[guide].getLength() * Math.abs(ratio - gi)) / 3,
				);
				const trial = SRBXSlideGeometry.fit(
					route.map((p) => [p[0], p[2]]),
					direction(points[0]),
					direction(points[1]),
					seed,
				);
				if (trial && (!flat || trial.error < flat.error)) flat = trial;
			}
			if (!flat) return null;
			let horizontal = 0;
			let previous = flat.controls[0];
			for (let i = 1; i <= 128; i++) {
				const q = SRBXSlideGeometry.point(flat.controls, i / 128);
				horizontal += Math.sqrt(
					Math.pow(q[0] - previous[0], 2) +
						Math.pow(q[1] - previous[1], 2),
				);
				previous = q;
			}
			const distances = [0];
			for (let i = 1; i < route.length; i++)
				distances.push(
					distances[i - 1] +
						SRBXMath.horizontalDistance(route[i - 1], route[i]),
				);
			if (distances[distances.length - 1] < 1) return null;
			const profile = route.map((p, i): [number, number] => [
				(distances[i] * horizontal) / distances[distances.length - 1],
				p[1],
			]);
			const p0 = (points[0].anchorPitch * Math.PI) / 180,
				p1 = (points[1].anchorPitch * Math.PI) / 180;
			const vertical = SRBXSlideGeometry.fit(
				profile,
				[Math.cos(p0), Math.sin(p0)],
				[-Math.cos(p1), Math.sin(p1)],
			);
			if (!vertical) return null;
			for (let j = 0; j < 2; j++) {
				points[j].anchorLength = flat.handles[j];
				points[j].anchorLengthVertical = vertical.handles[j];
			}
			const preview = SRBXApiCompat.makeSlidePreviewMap(
				points[0],
				points[1],
			);
			if (!preview) return null;
			const actual = this.samples(preview, 0, 1);
			const deviation = (a: RailCorePos[], b: RailCorePos[]): number => {
				let worst = 0,
					previousStation = -Infinity;
				for (const p of a) {
					let best = Infinity,
						bestStation = 0,
						along = 0;
					for (let i = 1; i < b.length; i++) {
						const v = b[i].map((x, k) => x - b[i - 1][k]),
							w = p.map((x, k) => x - b[i - 1][k]);
						const denominator = v.reduce(
							(sum, x) => sum + x * x,
							0,
						);
						const t =
							denominator > 1e-12
								? Math.max(
										0,
										Math.min(
											1,
											w.reduce(
												(sum, x, k) => sum + x * v[k],
												0,
											) / denominator,
										),
									)
								: 0;
						const distance = SRBXMath.distance(
							p,
							b[i - 1].map((x, k) => x + t * v[k]) as RailCorePos,
						);
						if (distance < best) {
							best = distance;
							bestStation = along + t * Math.sqrt(denominator);
						}
						along += Math.sqrt(denominator);
					}
					if (bestStation < previousStation - 0.01) return Infinity;
					previousStation = bestStation;
					worst = Math.max(worst, best);
				}
				return worst;
			};
			const localError = Math.max(
				flat.error,
				vertical.error,
				deviation(actual, route),
				deviation(route, actual),
			);
			if (localError > Math.max(0.25, Math.min(1, horizontal * 0.01)))
				return null;
			error = Math.max(error, localError);
			previewMaps.push(preview);
			plans.push({
				target: targets[r],
				originalStartPoint: originals[r][0],
				originalEndPoint: originals[r][1],
				start: points[0],
				end: points[1],
			});
		}
		const result = { plans, originals, position, error, maps: previewMaps };
		if (!expected) {
			this.cachedSignature = signature;
			this.cachedResult = result;
		}
		return result;
	}
}
