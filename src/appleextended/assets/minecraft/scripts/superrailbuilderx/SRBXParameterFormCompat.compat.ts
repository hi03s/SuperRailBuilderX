import { GuiButton, GuiTextField } from "net.minecraft.client.gui";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
export class SRBXParameterFormCompat {
	static createButton(
		id: number,
		x: number,
		y: number,
		width: number,
		height: number,
	): GuiButton {
		return new GuiButton(id, x, y, width, height, "");
	}
	static drawButton(button: GuiButton, mouseX: number, mouseY: number): void {
		button.drawButton(NGTUtilClient.getMinecraft(), mouseX, mouseY, 0);
	}
	static pressButton(
		button: GuiButton,
		mouseX: number,
		mouseY: number,
	): boolean {
		const mc = NGTUtilClient.getMinecraft();
		if (!button.mousePressed(mc, mouseX, mouseY)) return false;
		button.playPressSound(mc.getSoundHandler());
		return true;
	}
	static drawLabel(text: string, x: number, y: number, color: number): void {
		NGTUtilClient.getMinecraft().fontRenderer.drawString(text, x, y, color);
	}
	static typeTextField(
		field: GuiTextField,
		character: string,
		code: number,
	): void {
		// The char overload is not remapped by the generated API. Resolve its
		// SRG name explicitly, retaining development-name support for dev clients.
		const input = field as unknown as {
			func_146201_a?: (text: string, key: number) => boolean;
			textboxKeyTyped: (text: string, key: number) => boolean;
		};
		if (typeof input.func_146201_a === "function")
			input.func_146201_a(character, code);
		else input.textboxKeyTyped(character, code);
	}
	static createTextField(
		id: number,
		x: number,
		y: number,
		width: number,
		height: number,
	): GuiTextField {
		return new GuiTextField(
			id,
			NGTUtilClient.getMinecraft().fontRenderer,
			x,
			y,
			width,
			height,
		);
	}
	static clickTextField(
		field: GuiTextField,
		x: number,
		y: number,
		button: number,
	): void {
		field.mouseClicked(x, y, button);
	}
}
