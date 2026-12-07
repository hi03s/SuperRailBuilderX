import { SRBXMath, SRBXVec3 } from "./SRBXMath";

/** One cubic with clothoid endpoint pose and curvature 0 <-> 1/R. */
export class SRBXTransitionGeometry {
	static plan(
		origin: SRBXVec3,
		yaw: number,
		radius: number,
		length: number,
		exit: boolean,
	): {
		position: SRBXVec3;
		endYaw: number;
		startHandle: number;
		endHandle: number;
	} | null {
		if (
			!isFinite(length) ||
			length <= 0 ||
			!isFinite(radius) ||
			Math.abs(radius) < 1
		)
			return null;
		if (Math.abs(radius) >= 10000)
			return {
				position: SRBXMath.pointAtYawPitchDistance(
					origin,
					yaw,
					0,
					length,
				),
				endYaw: yaw,
				startHandle: length / 3,
				endHandle: length / 3,
			};
		const r = Math.abs(radius),
			theta = length / (2 * r);
		if (theta >= Math.PI / 2) return null;
		// Integrate cos(theta*u²), sin(theta*u²) over u=0..1 with
		// rapidly convergent Fresnel series. No frame-dependent sampling.
		let forward = 0,
			lateral = 0,
			cosTerm = 1,
			sinTerm = theta;
		for (let n = 0; n < 14; n++) {
			forward += cosTerm / (4 * n + 1);
			lateral += sinTerm / (4 * n + 3);
			cosTerm *= (-theta * theta) / ((2 * n + 1) * (2 * n + 2));
			sinTerm *= (-theta * theta) / ((2 * n + 2) * (2 * n + 3));
		}
		forward *= length;
		lateral *= length;
		const sin = Math.sin(theta),
			cos = Math.cos(theta);
		// Straight-end curvature fixes the far handle on the initial tangent.
		// Circular-end curvature then fixes the remaining handle.
		const circleHandle = lateral / sin;
		const straightHandle =
			forward -
			(lateral * cos) / sin -
			(1.5 * circleHandle * circleHandle) / (r * sin);
		if (
			!isFinite(straightHandle) ||
			straightHandle <= 0 ||
			!isFinite(circleHandle) ||
			circleHandle <= 0
		)
			return null;
		if (exit) {
			const x = forward * cos + lateral * sin;
			lateral = forward * sin - lateral * cos;
			forward = x;
		}
		const radians = (yaw * Math.PI) / 180,
			sign = radius < 0 ? -1 : 1;
		return {
			position: [
				origin[0] +
					Math.sin(radians) * forward -
					sign * Math.cos(radians) * lateral,
				origin[1],
				origin[2] +
					Math.cos(radians) * forward +
					sign * Math.sin(radians) * lateral,
			],
			endYaw: SRBXMath.normalizeDegrees(
				yaw - (sign * theta * 180) / Math.PI,
			),
			startHandle: exit ? circleHandle : straightHandle,
			endHandle: exit ? straightHandle : circleHandle,
		};
	}
}
