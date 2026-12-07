import { GuiButton, GuiScreen, GuiTextField } from "net.minecraft.client.gui";
import { EntityVehicle } from "jp.ngt.rtm.entity.vehicle";
import { NGTUtilClient, MCWrapperClient } from "jp.ngt.ngtlib.util";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { Keyboard, Mouse } from "org.lwjgl.input";
import { GL11 } from "org.lwjgl.opengl";
import { SRBXParameterFormCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXParameterFormCompat";
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBXToolGui } from "./SRBXToolGui";
import { SRBXTransitionRules } from "./SRBXTransitionRules";
import {
	BuilderSettings,
	BuilderSettingsDraft,
	settingsDraft,
	validateBuilderSettings,
	SRBX_CURVE_TYPES,
	SRBX_RAIL_TYPES,
	builderSettingsText,
} from "./SRBXBuilderSettings";

declare const Java: {
	extend(type: unknown, overrides: unknown): new () => GuiScreen;
};
type TextKey =
	"radius" | "length" | "verticalRadius" | "slope" | "height" | "speed";
type Control = {
	cell: number;
	label: string;
	key?: TextKey;
	field?: GuiTextField;
	nativeButton?: GuiButton;
	button?: () => string;
	action?: () => void;
};
export class SRBXBuilderSettingsGui {
	private static active = false;
	private static released = false;
	static blocked(): boolean {
		if (this.active) return true;
		if (!this.released) return false;
		for (let key = 1; key < 256; key++)
			if (Keyboard.isKeyDown(key)) return true;
		if (Mouse.isButtonDown(0) || Mouse.isButtonDown(1)) return true;
		this.released = false;
		return false;
	}
	static open(
		entity: EntityVehicle,
		current: BuilderSettings,
		apply: (value: BuilderSettings) => void,
	): void {
		const mc = NGTUtilClient.getMinecraft();
		if (this.active || mc.currentScreen !== null) return;
		const draft = settingsDraft(current);
		let screen: GuiScreen = null,
			done = false,
			error = "";
		let panelX = 0,
			panelY = 0,
			cellWidth = 0,
			controlWidth = 0;
		let rowHeight = 49,
			panelHeight = 263;
		const repeat = Keyboard.areRepeatEventsEnabled();
		const read = (): void => {
			for (let i = 0; i < controls.length; i++) {
				const c = controls[i];
				if (
					c.field &&
					c.key &&
					!(c.key === "radius" && draft.direction === 2)
				)
					draft[c.key] = String(c.field.getText());
			}
		};
		const cleanup = (): void => {
			if (done) return;
			done = true;
			this.active = false;
			this.released = true;
			Keyboard.enableRepeatEvents(repeat);
		};
		const finish = (save: boolean): void => {
			if (done) return;
			if (save) {
				read();
				const result = validateBuilderSettings(draft);
				if (!result.value) {
					error = result.error;
					return;
				}
				apply(result.value);
			}
			cleanup();
			mc.displayGuiScreen(null as GuiScreen);
			mc.setIngameFocus();
		};
		const direction = (): void => {
			read();
			if (
				draft.direction !== 2 &&
				!validateBuilderSettings({
					...draft,
					length: "1",
					verticalRadius: "1000",
					slope: "0",
					height: "0",
					speed: "100",
				}).value
			) {
				error = builderSettingsText(
					"66f2 7dda 534a 5f84 306f 31 ff5e 39 39 39 39 306e 6574 6570 3092 5165 529b 3057 3066 304f 3060 3055 3044",
				);
				return;
			}
			draft.direction = (draft.direction + 1) % 3;
			const field = controls[1].field;
			field.setText(
				draft.direction === 2
					? builderSettingsText("221e")
					: draft.radius,
			);
			field.setEnabled(draft.direction !== 2);
			field.setFocused(false);
			error = "";
		};
		const controls: Control[] = [
			{
				cell: 0,
				label: builderSettingsText("66f2 7dda 65b9 5411"),
				button: () =>
					["L", "R", builderSettingsText("76f4 7dda")][
						draft.direction
					],
				action: direction,
			},
			{
				cell: 1,
				label: builderSettingsText("66f2 7dda 534a 5f84"),
				key: "radius",
			},
			{
				cell: 2,
				label: builderSettingsText("7dda 8def 9577"),
				key: "length",
			},
			{
				cell: 3,
				label: builderSettingsText("7e26 66f2 7dda 534a 5f84"),
				key: "verticalRadius",
			},
			{
				cell: 4,
				label: builderSettingsText("76ee 6a19 52fe 914d 28 2030 29"),
				key: "slope",
			},
			{
				cell: 5,
				label: builderSettingsText(
					"59cb 70b9 9078 629e 9ad8 3055 28 6d 29",
				),
				key: "height",
			},
			{
				cell: 6,
				label: builderSettingsText("66f2 7dda 306e 7a2e 985e"),
				button: () => SRBX_CURVE_TYPES[draft.curveType],
				action: () => {
					draft.curveType = (draft.curveType + 1) % 3;
				},
			},
			{
				cell: 7,
				label: builderSettingsText(
					"8a2d 8a08 901f 5ea6 28 6b 6d 2f 68 29",
				),
				key: "speed",
			},
			{
				cell: 8,
				label: builderSettingsText("30ec 30fc 30eb"),
				button: () => SRBX_RAIL_TYPES[draft.railType],
				action: () => {
					draft.railType =
						(draft.railType + 1) % SRBX_RAIL_TYPES.length;
				},
			},
			{
				cell: 9,
				label: builderSettingsText("7de9 548c 66f2 7dda 9577"),
				button: () => builderSettingsText("9577 3055 3092 8abf 6574"),
				action: () => {
					read();
					if (draft.direction === 2) return;
					const result = validateBuilderSettings({
						...draft,
						length: "1",
						verticalRadius: "1000",
						slope: "0",
						height: "0",
					});
					if (!result.value) {
						error = result.error;
						return;
					}
					const length = SRBXTransitionRules.minimumLength(
						result.value.radius,
						result.value.speed,
						result.value.railType,
					);
					if (length > 512) {
						error = builderSettingsText(
							"6700 77ed 7de9 548c 66f2 7dda 9577 304c 35 31 32 6d 3092 8d85 3048 3066 3044 307e 3059",
						);
						return;
					}
					draft.length = length.toFixed(2);
					controls[2].field.setText(draft.length);
					error = "";
				},
			},
			{
				cell: 12,
				label: "",
				button: () => builderSettingsText("30ad 30e3 30f3 30bb 30eb"),
				action: () => finish(false),
			},
			{
				cell: 14,
				label: "",
				button: () => builderSettingsText("9069 7528"),
				action: () => finish(true),
			},
		];
		const position = (c: Control): [number, number] => [
			panelX + (c.cell % 3) * cellWidth + 6,
			panelY + 22 + Math.floor(c.cell / 3) * rowHeight,
		];
		const buttonWidth = (c: Control): number =>
			c.cell >= 12 ? Math.floor((controlWidth * 2) / 3) : controlWidth;
		const init = (): void => {
			read();
			rowHeight = Math.min(
				49,
				Math.max(39, Math.floor((screen.height - 22) / 5)),
			);
			panelHeight = rowHeight * 5 + 18;
			const previousCellWidth = Math.floor(
				Math.min(510, screen.width - 12) / 3,
			);
			// Keep the existing control size, removing the excess cell gutters.
			controlWidth = Math.floor(((previousCellWidth - 12) * 2) / 3);
			cellWidth = controlWidth + 12;
			panelX = Math.floor((screen.width - cellWidth * 3) / 2);
			panelY = Math.max(2, Math.floor((screen.height - panelHeight) / 2));
			for (let i = 0; i < controls.length; i++) {
				const c = controls[i];
				const p = position(c);
				const width = c.key ? controlWidth : buttonWidth(c);
				const x = p[0] + Math.floor((cellWidth - 12 - width) / 2);
				if (!c.key) {
					c.nativeButton = SRBXParameterFormCompat.createButton(
						i,
						x,
						p[1] + (c.cell < 12 ? 15 : 2),
						width,
						20,
					);
					continue;
				}
				c.field = SRBXParameterFormCompat.createTextField(
					i,
					x,
					p[1] + 15,
					controlWidth,
					20,
				);
				c.field.setMaxStringLength(16);
				c.field.setCanLoseFocus(true);
				c.field.setText(
					c.key === "radius" && draft.direction === 2
						? builderSettingsText("221e")
						: draft[c.key],
				);
				c.field.setEnabled(
					!(c.key === "radius" && draft.direction === 2),
				);
			}
			Keyboard.enableRepeatEvents(true);
		};
		const centered = (
			text: string,
			x: number,
			y: number,
			width: number,
			color: number,
			shadow: boolean = false,
		): void => {
			const fontWidth = mc.fontRenderer.getStringWidth(text);
			const scale = Math.min(1, (width - 4) / Math.max(1, fontWidth));
			GL11.glPushMatrix();
			try {
				GL11.glTranslatef(x + (width - fontWidth * scale) / 2, y, 0);
				GL11.glScalef(scale, scale, 1);
				if (shadow)
					SRBXApiCompat.drawGuiTextWithShadow(text, 0, 0, color);
				else SRBXParameterFormCompat.drawLabel(text, 0, 0, color);
			} finally {
				GL11.glPopMatrix();
			}
		};
		const draw = (mouseX: number, mouseY: number): void => {
			try {
				const visible = SRBXToolGui.renderPanel((width, height) => {
					SRBXToolGui.panelRect(0, 0, width, height, -2013265920);
					SRBXToolGui.panelBackground(
						panelX,
						panelY,
						cellWidth * 3,
						panelHeight,
					);
					centered(
						builderSettingsText(
							"30ec 30fc 30eb 751f 6210 42 20 8a2d 5b9a",
						),
						panelX,
						panelY + 5,
						cellWidth * 3,
						0x404040,
					);
					for (let i = 0; i < controls.length; i++) {
						const c = controls[i],
							p = position(c);
						if (c.label)
							centered(
								c.label,
								p[0],
								p[1],
								cellWidth - 12,
								0x404040,
							);
						if (c.field) c.field.drawTextBox();
						else {
							const y = p[1] + (c.cell < 12 ? 15 : 2),
								w = buttonWidth(c),
								x = p[0] + Math.floor((cellWidth - 12 - w) / 2);
							const hover =
								mouseX >= x &&
								mouseX < x + w &&
								mouseY >= y &&
								mouseY < y + 20;
							SRBXParameterFormCompat.drawButton(
								c.nativeButton,
								mouseX,
								mouseY,
							);
							centered(
								c.button(),
								x,
								y + 6,
								w,
								hover ? 0xffffa0 : 0xe0e0e0,
								true,
							);
						}
					}
					centered(
						error,
						panelX,
						panelY + panelHeight - 12,
						cellWidth * 3,
						error ? 0xb00020 : 0x806000,
					);
				});
				if (!visible) finish(false);
			} catch (e) {
				NGTLog.debug(`[SuperRailBuilderX settings] draw failed: ${e}`);
				finish(false);
			}
		};
		const click = (x: number, y: number, button: number): void => {
			if (done) return;
			for (let i = 0; i < controls.length; i++) {
				const c = controls[i];
				if (c.field)
					SRBXParameterFormCompat.clickTextField(
						c.field,
						x,
						y,
						button,
					);
			}
			if (button !== 0) return;
			for (let i = 0; i < controls.length; i++) {
				const c = controls[i];
				if (
					c.action &&
					c.nativeButton &&
					SRBXParameterFormCompat.pressButton(c.nativeButton, x, y)
				) {
					c.action();
					break;
				}
			}
		};
		const key = (character: string, code: number): void => {
			if (done) return;
			if (code === Keyboard.KEY_ESCAPE) {
				finish(false);
				return;
			}
			if (
				code === Keyboard.KEY_RETURN ||
				code === Keyboard.KEY_NUMPADENTER
			) {
				finish(true);
				return;
			}
			const fields = controls.filter(
				(c) =>
					c.field && !(c.key === "radius" && draft.direction === 2),
			);
			if (code === Keyboard.KEY_TAB) {
				let index = -1;
				for (let i = 0; i < fields.length; i++)
					if (fields[i].field.isFocused()) index = i;
				const step =
					Keyboard.isKeyDown(Keyboard.KEY_LSHIFT) ||
					Keyboard.isKeyDown(Keyboard.KEY_RSHIFT)
						? -1
						: 1;
				const next =
					index < 0
						? step > 0
							? 0
							: fields.length - 1
						: (index + step + fields.length) % fields.length;
				for (let i = 0; i < fields.length; i++)
					fields[i].field.setFocused(i === next);
				return;
			}
			for (let i = 0; i < fields.length; i++)
				SRBXParameterFormCompat.typeTextField(
					fields[i].field,
					character,
					code,
				);
		};
		const tick = (): void => {
			const player = MCWrapperClient.getPlayer();
			if (
				!player ||
				entity.isDead ||
				SRBXApiCompat.getToolModel(entity) !==
					"SuperRailBuilderX_builder2" ||
				entity
					.getResourceState()
					.getDataMap()
					.getString("hostPlayerEntityId") !==
					String(player.getEntityId())
			) {
				finish(false);
				return;
			}
			for (let i = 0; i < controls.length; i++)
				if (controls[i].field) controls[i].field.updateCursorCounter();
		};
		try {
			const Screen = Java.extend(GuiScreen, {
				initGui: init,
				func_73866_w_: init,
				drawScreen: draw,
				func_73863_a: draw,
				mouseClicked: click,
				func_73864_a: click,
				keyTyped: key,
				func_73869_a: key,
				updateScreen: tick,
				func_73876_c: tick,
				onGuiClosed: cleanup,
				func_146281_b: cleanup,
				doesGuiPauseGame: () => false,
				func_73868_f: () => false,
			});
			this.active = true;
			screen = new Screen();
			mc.displayGuiScreen(screen);
		} catch (e) {
			cleanup();
			if (screen && mc.currentScreen === screen) {
				mc.displayGuiScreen(null as GuiScreen);
				mc.setIngameFocus();
			}
			NGTLog.debug(`[SuperRailBuilderX settings] open failed: ${e}`);
		}
	}
}
