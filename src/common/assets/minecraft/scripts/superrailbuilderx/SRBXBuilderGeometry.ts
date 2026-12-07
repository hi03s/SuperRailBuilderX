import { SRBXMath, SRBXVec3 } from "./SRBXMath";
import { SRBXBuilderPoint } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXTransitionGeometry } from "./SRBXTransitionGeometry";
import { SRBXTransitionRules } from "./SRBXTransitionRules";

export type SRBXBuilderDesign = {
	length: number;
	radius: number;
	yaw: number;
	slopePermil: number;
	verticalCurveRadius: number;
	groundTargetY?: number;
	curveType?: number;
	designSpeed?: number;
	railType?: number;
};

/** The same plan is used by preview and the server; a design never moves its start. */
export class SRBXBuilderGeometry {
	/** The vertical planner measures the chord, while B's horizontal design uses arc length. */
	static groundDesignLength(
		source: SRBXBuilderPoint,
		targetY: number,
		radius: number,
		verticalCurveRadius: number,
	): number | null {
		if (
			!source ||
			source.kind !== "rail" ||
			!source.position ||
			typeof targetY !== "number" ||
			!isFinite(targetY) ||
			!isFinite(radius) ||
			Math.abs(radius) < 1 ||
			Math.abs(radius) > 10000 ||
			!isFinite(verticalCurveRadius) ||
			verticalCurveRadius < 1000 ||
			verticalCurveRadius > 1000000
		)
			return null;
		const chord = SRBXMath.straightThenCurveHorizontalForHeight(
			source.position[1],
			targetY,
			source.anchorPitch,
			0,
			verticalCurveRadius,
		);
		if (chord === null) return null;
		const absoluteRadius = Math.abs(radius);
		if (absoluteRadius < 10000 && chord >= absoluteRadius * 2) return null;
		const length =
			absoluteRadius >= 10000
				? chord
				: 2 * absoluteRadius * Math.asin(chord / (2 * absoluteRadius));
		return isFinite(length) && length >= 1 && length <= 512 ? length : null;
	}

	static horizontalLength(
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
	): number {
		const a: SRBXVec3 = [start.position[0], 0, start.position[2]];
		const b: SRBXVec3 = [end.position[0], 0, end.position[2]];
		return SRBXMath.cubicBezierLength(
			a,
			SRBXMath.pointAtYawPitchDistance(
				a,
				start.anchorYaw,
				0,
				start.anchorLength,
			),
			SRBXMath.pointAtYawPitchDistance(
				b,
				end.anchorYaw,
				0,
				end.anchorLength,
			),
			b,
		);
	}

	static straightSlope(
		start: SRBXBuilderPoint,
		end: SRBXBuilderPoint,
		permil: number,
	): void {
		const length = this.horizontalLength(start, end);
		const pitch = SRBXMath.pitchFromPermil(permil);
		end.position[1] = start.position[1] + (length * permil) / 1000;
		start.anchorPitch = pitch;
		end.anchorPitch = -pitch;
		const verticalLength =
			(length * Math.sqrt(1 + Math.pow(permil / 1000, 2))) / 3;
		start.anchorLengthVertical = verticalLength;
		end.anchorLengthVertical = verticalLength;
		start.slopeTarget = false;
		end.slopeTarget = false;
	}

	static plan(
		source: SRBXBuilderPoint,
		design: SRBXBuilderDesign,
	): [SRBXBuilderPoint, SRBXBuilderPoint] | null {
		if (
			!source ||
			!source.position ||
			source.position.length !== 3 ||
			source.position.some((value) => !isFinite(value)) ||
			(source.kind !== "free" && source.kind !== "rail") ||
			!isFinite(source.anchorYaw) ||
			!isFinite(source.anchorPitch) ||
			!design ||
			!isFinite(design.length) ||
			design.length < 1 ||
			design.length > 512 ||
			!isFinite(design.radius) ||
			Math.abs(design.radius) < 1 ||
			Math.abs(design.radius) > 10000 ||
			!isFinite(design.yaw) ||
			!isFinite(design.slopePermil) ||
			Math.abs(design.slopePermil) > 1000 ||
			!isFinite(design.verticalCurveRadius) ||
			design.verticalCurveRadius < 1000 ||
			design.verticalCurveRadius > 1000000
		)
			return null;
		const type = design.curveType === undefined ? 0 : design.curveType;
		if (
			typeof type !== "number" ||
			!isFinite(type) ||
			Math.floor(type) !== type ||
			type < 0 ||
			type > 2
		)
			return null;
		if (
			type !== 0 &&
			(!SRBXTransitionRules.valid(design.designSpeed, design.railType) ||
				design.length + 1e-8 <
					SRBXTransitionRules.minimumLength(
						design.radius,
						design.designSpeed,
						design.railType,
					))
		)
			return null;
		if (design.groundTargetY !== undefined) {
			if (type !== 0) return null;
			if (design.slopePermil !== 0) return null;
			const requiredLength = this.groundDesignLength(
				source,
				design.groundTargetY,
				design.radius,
				design.verticalCurveRadius,
			);
			if (
				requiredLength === null ||
				Math.abs(requiredLength - design.length) > 0.0001
			)
				return null;
		}
		const start = {} as SRBXBuilderPoint;
		for (const key in source) (start as any)[key] = (source as any)[key];
		start.position = source.position.slice() as SRBXVec3;
		const yaw =
			start.kind === "rail"
				? start.anchorYaw
				: SRBXMath.normalizeDegrees(design.yaw);
		const horizontal =
			design.length /
			Math.sqrt(1 + Math.pow(design.slopePermil / 1000, 2));
		// A single cubic arc cannot represent a loop or a full turn reliably.
		if (
			Math.abs(design.radius) < 10000 &&
			horizontal / Math.abs(design.radius) >= Math.PI
		)
			return null;
		const curve = SRBXMath.continueCircularCurve(
			start.position,
			yaw,
			design.radius,
			horizontal,
		);
		const transition =
			type !== 0
				? SRBXTransitionGeometry.plan(
						start.position,
						yaw,
						design.radius,
						horizontal,
						type === 2,
					)
				: null;
		if (type !== 0 && !transition) return null;
		if (transition) {
			curve.position = transition.position;
			curve.endYaw = transition.endYaw;
		}
		const anchor =
			curve.angle === 0
				? horizontal / 3
				: SRBXMath.circularAnchorLength(design.radius, curve.angle);
		const end: SRBXBuilderPoint = {
			kind: "free",
			position: curve.position,
			direction: SRBXMath.directionFromYaw(curve.endYaw + 180),
			anchorYaw: SRBXMath.normalizeDegrees(curve.endYaw + 180),
			anchorPitch: 0,
			anchorLength: transition ? transition.endHandle : anchor,
			markerPosition: curve.position.slice() as SRBXVec3,
		};
		start.anchorYaw = yaw;
		start.direction = SRBXMath.directionFromYaw(yaw);
		start.anchorLength = transition ? transition.startHandle : anchor;
		start.curveRadius =
			transition || Math.abs(design.radius) >= 10000
				? undefined
				: design.radius;
		end.curveRadius = undefined;
		// These are new rails. Preserve source rails, but do not inherit cant.
		start.zeroCant = end.zeroCant = true;
		start.cantEdge = start.cantCenter = start.cantRandom = 0;
		end.cantEdge = end.cantCenter = end.cantRandom = 0;
		this.straightSlope(start, end, design.slopePermil);
		if (start.kind === "rail") {
			start.anchorPitch = source.anchorPitch;
			end.slopeTarget = true;
			end.verticalCurveRadius = design.verticalCurveRadius;
			if (design.groundTargetY !== undefined) {
				end.position[1] = design.groundTargetY;
				end.verticalProfile = "straight_circular";
			}
			start.anchorLengthVertical = undefined;
			end.anchorLengthVertical = undefined;
		}
		for (const point of [start, end]) {
			if (point.kind !== "free") continue;
			point.markerPosition = SRBXMath.markerBlockDisplayPosition(
				point.position,
				point.direction,
				1 / 16,
			);
			point.ownerBlock = [
				Math.floor(point.markerPosition[0]),
				Math.floor(point.position[1] - 1 / 16 + 0.000001),
				Math.floor(point.markerPosition[2]),
			];
		}
		return [start, end];
	}
}
