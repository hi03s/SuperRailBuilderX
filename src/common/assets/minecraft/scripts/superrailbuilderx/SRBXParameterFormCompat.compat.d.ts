import { GuiButton, GuiTextField } from "net.minecraft.client.gui";
export class SRBXParameterFormCompat {
	static createButton(
		id: number,
		x: number,
		y: number,
		width: number,
		height: number,
	): GuiButton;
	static drawButton(button: GuiButton, mouseX: number, mouseY: number): void;
	static pressButton(
		button: GuiButton,
		mouseX: number,
		mouseY: number,
	): boolean;
	static drawLabel(text: string, x: number, y: number, color: number): void;
	static typeTextField(
		field: GuiTextField,
		character: string,
		code: number,
	): void;
	static createTextField(
		id: number,
		x: number,
		y: number,
		width: number,
		height: number,
	): GuiTextField;
	static clickTextField(
		field: GuiTextField,
		x: number,
		y: number,
		button: number,
	): void;
}
