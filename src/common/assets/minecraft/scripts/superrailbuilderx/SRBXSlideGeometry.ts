type XY = [number, number];
/** Least-squares cubic with fixed endpoint tangents and iterative reparameterization. */
export class SRBXSlideGeometry {
	static point(p: XY[], t: number): XY {
		const u = 1 - t;
		return [0, 1].map(
			(k) =>
				u * u * u * p[0][k] +
				3 * u * u * t * p[1][k] +
				3 * u * t * t * p[2][k] +
				t * t * t * p[3][k],
		) as XY;
	}
	static fit(
		samples: XY[],
		d0: XY,
		d1: XY,
		seed?: XY,
	): { handles: XY; controls: XY[]; error: number } | null {
		const n = samples.length,
			start = samples[0],
			end = samples[n - 1];
		let length = 0;
		const params = [0];
		for (let i = 1; i < n; i++) {
			length += Math.sqrt(
				Math.pow(samples[i][0] - samples[i - 1][0], 2) +
					Math.pow(samples[i][1] - samples[i - 1][1], 2),
			);
			params.push(length);
		}
		if (!isFinite(length) || length < 0.01) return null;
		for (let i = 0; i < n; i++) params[i] /= length;
		let best: { handles: XY; controls: XY[]; error: number } = null,
			bestSum = Infinity;
		for (let iteration = seed ? -1 : 0; iteration < 10; iteration++) {
			let aa = 0,
				ab = 0,
				bb = 0,
				ar = 0,
				br = 0;
			for (let i = 1; i < n - 1; i++) {
				const t = params[i],
					u = 1 - t,
					a = 3 * u * u * t,
					b = 3 * u * t * t;
				const residual: XY = [0, 1].map(
					(k) =>
						samples[i][k] -
						(u * u * u + a) * start[k] -
						(b + t * t * t) * end[k],
				) as XY;
				aa += a * a;
				bb += b * b;
				ab += a * b * (d0[0] * d1[0] + d0[1] * d1[1]);
				ar += a * (d0[0] * residual[0] + d0[1] * residual[1]);
				br += b * (d1[0] * residual[0] + d1[1] * residual[1]);
			}
			const determinant = aa * bb - ab * ab;
			if (Math.abs(determinant) < 1e-12) return null;
			let h0 = (ar * bb - br * ab) / determinant,
				h1 = (br * aa - ar * ab) / determinant;
			if (iteration === -1) {
				h0 = seed[0];
				h1 = seed[1];
			}
			if (h0 <= 0) {
				h0 = 0.0001;
				h1 = (br - ab * h0) / bb;
			}
			if (h1 <= 0) {
				h1 = 0.0001;
				h0 = (ar - ab * h1) / aa;
			}
			if (
				!isFinite(h0 + h1) ||
				h0 <= 0 ||
				h1 <= 0 ||
				Math.max(h0, h1) > length * 4
			)
				return null;
			const controls: XY[] = [
				start,
				[start[0] + h0 * d0[0], start[1] + h0 * d0[1]],
				[end[0] + h1 * d1[0], end[1] + h1 * d1[1]],
				end,
			];
			let sum = 0,
				error = 0;
			const coefficients = [0, 1].map((k) => [
				-controls[0][k] +
					3 * controls[1][k] -
					3 * controls[2][k] +
					controls[3][k],
				3 * controls[0][k] - 6 * controls[1][k] + 3 * controls[2][k],
				3 * (controls[1][k] - controls[0][k]),
				controls[0][k],
			]);
			for (let i = 1; i < n - 1; i++) {
				const distance = (t: number): number => {
					const x = coefficients[0],
						y = coefficients[1];
					const dx =
							((x[0] * t + x[1]) * t + x[2]) * t +
							x[3] -
							samples[i][0],
						dy =
							((y[0] * t + y[1]) * t + y[2]) * t +
							y[3] -
							samples[i][1];
					return dx * dx + dy * dy;
				};
				let closest = 0,
					bestDistance = Infinity;
				for (let j = 0; j <= 16; j++) {
					const d = distance(j / 16);
					if (d < bestDistance) {
						bestDistance = d;
						closest = j;
					}
				}
				let low = Math.max(0, (closest - 1) / 16),
					high = Math.min(1, (closest + 1) / 16);
				for (let step = 0; step < 22; step++) {
					const a = low + (high - low) / 3,
						b = high - (high - low) / 3;
					if (distance(a) < distance(b)) high = b;
					else low = a;
				}
				const t = (low + high) / 2;
				params[i] = Math.max(
					params[i - 1] + 1e-8,
					Math.min(1 - (n - 1 - i) * 1e-8, t),
				);
				const q = this.point(controls, params[i]),
					e =
						Math.pow(q[0] - samples[i][0], 2) +
						Math.pow(q[1] - samples[i][1], 2);
				sum += e;
				error = Math.max(error, Math.sqrt(e));
			}
			if (sum < bestSum) {
				bestSum = sum;
				best = { handles: [h0, h1], controls, error };
			}
		}
		return best;
	}
}
