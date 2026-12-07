import { GuiTextField } from "net.minecraft.client.gui";
export class SRBXParameterFormCompat {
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
