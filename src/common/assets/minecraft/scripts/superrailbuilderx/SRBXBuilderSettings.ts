const curveTypes = [
	builderSettingsText("6b63 5186"),
	builderSettingsText("7de9 548c 66f2 7dda 28 5165 53e3 29"),
	builderSettingsText("7de9 548c 66f2 7dda 28 51fa 53e3 29"),
];
const railTypes = [
	"1067mm",
	"1372mm",
	builderSettingsText("31 34 33 35 6d 6d 28 5728 6765 7dda 29"),
	builderSettingsText("31 34 33 35 6d 6d 28 65b0 5e79 7dda 29"),
	builderSettingsText("31 30 30 30 6d 6d 28 30e2 30ce 30ec 30fc 30eb 29"),
];
export type BuilderSettings = {
	direction: number; // 0=L, 1=R, 2=straight
	radius: number;
	length: number;
	verticalRadius: number;
	slope: number;
	height: number;
	curveType: number;
	speed: number;
	railType: number;
};
export type BuilderSettingsDraft = {
	direction: number;
	radius: string;
	length: string;
	verticalRadius: string;
	slope: string;
	height: string;
	curveType: number;
	speed: string;
	railType: number;
};
export function settingsDraft(value: BuilderSettings): BuilderSettingsDraft {
	return {
		direction: value.direction,
		radius: String(value.radius),
		length: value.length.toFixed(2),
		verticalRadius: String(value.verticalRadius),
		slope: String(value.slope),
		height: String(value.height),
		curveType: value.curveType,
		speed: String(value.speed),
		railType: value.railType,
	};
}
export function validateBuilderSettings(d: BuilderSettingsDraft): {
	value?: BuilderSettings;
	error?: string;
} {
	const rules: Array<[string, string, number, number, boolean]> = [
		[builderSettingsText("66f2 7dda 534a 5f84"), d.radius, 1, 9999, true],
		[builderSettingsText("7dda 8def 9577"), d.length, 1, 512, false],
		[
			builderSettingsText("7e26 66f2 7dda 534a 5f84"),
			d.verticalRadius,
			1000,
			9000,
			true,
		],
		[builderSettingsText("76ee 6a19 52fe 914d"), d.slope, -100, 100, false],
		[
			builderSettingsText("59cb 70b9 9078 629e 9ad8 3055"),
			d.height,
			-100,
			100,
			false,
		],
		[builderSettingsText("8a2d 8a08 901f 5ea6"), d.speed, 1, 999, true],
	];
	const values: number[] = [];
	for (let i = 0; i < rules.length; i++) {
		const r = rules[i],
			text = r[1].trim(),
			n = Number(text);
		const match = /^[+-]?[0-9]+([.][0-9]+)?/.exec(text);
		if (
			!match ||
			match[0] !== text ||
			!isFinite(n) ||
			n < r[2] ||
			n > r[3] ||
			(r[4] && Math.floor(n) !== n)
		)
			return {
				error:
					r[0] +
					": " +
					r[2] +
					builderSettingsText("ff5e") +
					r[3] +
					(r[4] ? builderSettingsText("306e 6574 6570") : "") +
					builderSettingsText(
						"3092 5165 529b 3057 3066 304f 3060 3055 3044",
					),
			};
		values.push(n);
	}
	if (Math.abs(values[1] * 100 - Math.round(values[1] * 100)) > 0.000001)
		return {
			error: builderSettingsText(
				"7dda 8def 9577 306f 5c0f 6570 7b2c 32 4f4d 307e 3067 5165 529b 3057 3066 304f 3060 3055 3044",
			),
		};
	if (
		[d.direction, d.curveType, d.railType].some(
			(n) => !isFinite(n) || Math.floor(n) !== n,
		) ||
		d.direction < 0 ||
		d.direction > 2 ||
		d.curveType < 0 ||
		d.curveType >= curveTypes.length ||
		d.railType < 0 ||
		d.railType >= railTypes.length
	)
		return {
			error: builderSettingsText(
				"9078 629e 9805 76ee 304c 4e0d 6b63 3067 3059",
			),
		};
	return {
		value: {
			direction: d.direction,
			radius: values[0],
			length: values[1],
			verticalRadius: values[2],
			slope: values[3],
			height: values[4],
			speed: values[5],
			curveType: d.curveType,
			railType: d.railType,
		},
	};
}

export const SRBX_CURVE_TYPES = curveTypes;
export const SRBX_RAIL_TYPES = railTypes;
/** Survive AE's regex replacement of nested includes without Unicode escapes. */
export function builderSettingsText(hex: string): string {
	return String.fromCharCode.apply(
		null,
		hex.split(" ").map((unit) => parseInt(unit, 16)),
	);
}
