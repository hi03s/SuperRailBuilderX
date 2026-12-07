const transitionProfiles = [
	{ gauge: 1067, maxCant: 105 },
	{ gauge: 1372, maxCant: 150 },
	{ gauge: 1435, maxCant: 150 },
	{ gauge: 1435, maxCant: 200 },
	{ gauge: 1000, maxCant: 110 },
];
/** SRBX planning assumptions, not cant actually assigned to generated rails. */
export class SRBXTransitionRules {
	static valid(speed: number, type: number): boolean {
		return (
			typeof speed === "number" &&
			isFinite(speed) &&
			speed >= 1 &&
			speed <= 999 &&
			Math.floor(speed) === speed &&
			typeof type === "number" &&
			isFinite(type) &&
			Math.floor(type) === type &&
			type >= 0 &&
			type < transitionProfiles.length
		);
	}
	static speedLimit(
		radius: number,
		type: number,
		deficiency: number = 90,
	): number {
		if (
			!this.valid(1, type) ||
			typeof radius !== "number" ||
			!isFinite(radius) ||
			Math.abs(radius) < 1
		)
			return NaN;
		if (Math.abs(radius) >= 10000) return Infinity;
		const p = transitionProfiles[type];
		return Math.sqrt(
			(127 * Math.abs(radius) * (p.maxCant + deficiency)) / p.gauge,
		);
	}
	static simpleSpeed(radius: number, type: number): number {
		return Math.max(
			1,
			Math.min(130, Math.floor(this.speedLimit(radius, type, 0) + 1e-10)),
		);
	}
	static railTypeFromName(name: string, current: number): number {
		const tokens = ["1067", "1372", "1435", "1000"],
			types = [0, 1, 2, 4];
		for (let i = 0; i < tokens.length; i++)
			if (name.indexOf(tokens[i]) >= 0) return types[i];
		return current;
	}
	static minimumLength(radius: number, speed: number, type: number): number {
		if (
			!this.valid(speed, type) ||
			typeof radius !== "number" ||
			!isFinite(radius) ||
			Math.abs(radius) < 1
		)
			return Infinity;
		if (Math.abs(radius) >= 10000) return 0;
		const p = transitionProfiles[type];
		const equilibrium =
			(p.gauge * speed * speed) / (127 * Math.abs(radius));
		const cant = Math.min(p.maxCant, equilibrium),
			deficit = Math.max(0, equilibrium - cant);
		// JR conventional-line reference coefficients, deliberately used as one
		// SRBX game-planning rule for all presets. Cant values here are in mm.
		return Math.max(
			1,
			Math.ceil(
				Math.max(
					0.6 * cant,
					0.01 * cant * speed,
					0.01 * deficit * speed,
				) *
					100 -
					1e-9,
			) / 100,
		);
	}
}
