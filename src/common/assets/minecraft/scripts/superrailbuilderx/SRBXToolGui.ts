import { NGTLog } from "jp.ngt.ngtlib.io";
import { NGTUtilClient } from "jp.ngt.ngtlib.util";
import { Minecraft } from "net.minecraft.client";
import { ICommandSender } from "net.minecraft.command";
import { Gui } from "net.minecraft.client.gui";
import { ResourceLocation } from "net.minecraft.util";
import { GL11, GL13, GL14 } from "org.lwjgl.opengl";
import { BufferUtils } from "org.lwjgl";
import { SRBXApiCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXApiCompat";
import { SRBX_TOOLS, wheelLayout } from "./SRBXTools";
import { SRBXInputManager } from "./SRBXInputManager";

export type SRBXGuiRow = {
	iconX: number;
	iconY: number;
	enabled?: boolean;
	label?: string;
	color?: number;
};

const GUI_TILE_SIZE = 16;
const GUI_TOOL_FRAME_SIZE = GUI_TILE_SIZE * 2;
const GUI_TEXTURE_SIZE = 512;
const GUI_DRAW_TEXTURE_SIZE = 256;
const GUI_BASE_TEXTURE = new ResourceLocation(
	"minecraft",
	"textures/superrailbuilderx/gui_base.png",
);
const toolGui = new Gui();
let guiFogDiagnosticReported = false;
let guiRenderingDisabled = false;
let guiRestoreDiagnosticReported = false;
const guiProjectionMatrix = BufferUtils.createFloatBuffer(16);
const guiModelViewMatrix = BufferUtils.createFloatBuffer(16);
const guiTextureMatrix = BufferUtils.createFloatBuffer(16);
const guiTileTextureMatrix = BufferUtils.createFloatBuffer(16);
const guiIconTextureMatrix = BufferUtils.createFloatBuffer(16);
const guiColorBuffer = BufferUtils.createFloatBuffer(16);
const guiColorMaskBuffer = BufferUtils.createByteBuffer(16);

function drawGuiRect(
	left: number,
	top: number,
	right: number,
	bottom: number,
	color: number,
): void {
	// Gui.drawRect changes the GlStateManager cache and leaves blending disabled.
	// Use the already isolated GUI attributes and restore white textured drawing.
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL11.glEnable(GL11.GL_BLEND);
	GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
	GL11.glColor4f(
		((color >> 16) & 255) / 255,
		((color >> 8) & 255) / 255,
		(color & 255) / 255,
		((color >>> 24) & 255) / 255,
	);
	GL11.glBegin(GL11.GL_QUADS);
	try {
		GL11.glVertex3f(left, bottom, 0);
		GL11.glVertex3f(right, bottom, 0);
		GL11.glVertex3f(right, top, 0);
		GL11.glVertex3f(left, top, 0);
	} finally {
		GL11.glEnd();
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glColor4f(1, 1, 1, 1);
	}
}

function drawWheelSector(
	cx: number,
	cy: number,
	inner: number,
	outer: number,
	start: number,
	end: number,
	color: number,
): void {
	const steps = Math.max(1, Math.ceil((end - start) / (Math.PI / 36)));
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL11.glEnable(GL11.GL_BLEND);
	GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
	GL11.glColor4f(
		((color >> 16) & 255) / 255,
		((color >> 8) & 255) / 255,
		(color & 255) / 255,
		((color >>> 24) & 255) / 255,
	);
	GL11.glBegin(GL11.GL_QUADS);
	try {
		for (let i = 0; i < steps; i++) {
			const a = start + ((end - start) * i) / steps;
			const b = start + ((end - start) * (i + 1)) / steps;
			GL11.glVertex3f(
				cx + Math.sin(a) * inner,
				cy - Math.cos(a) * inner,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(a) * outer,
				cy - Math.cos(a) * outer,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(b) * outer,
				cy - Math.cos(b) * outer,
				0,
			);
			GL11.glVertex3f(
				cx + Math.sin(b) * inner,
				cy - Math.cos(b) * inner,
				0,
			);
		}
	} finally {
		GL11.glEnd();
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glColor4f(1, 1, 1, 1);
	}
}

function saveGuiMatrix(matrix: number, buffer: java.nio.FloatBuffer): void {
	buffer.clear();
	GL11.glGetFloat(matrix, buffer);
	buffer.rewind();
}

let guiToolName = "";
let guiSizeDiagnosticKey = "";

function getScaledGuiSize(mc: Minecraft): [number, number] {
	let scale = 1;
	let requestedScale = mc.gameSettings.guiScale;
	if (requestedScale === 0) requestedScale = 1000;
	while (
		scale < requestedScale &&
		mc.displayWidth / (scale + 1) >= 320 &&
		mc.displayHeight / (scale + 1) >= 240
	)
		scale++;
	if (mc.fontRenderer.getUnicodeFlag() && scale % 2 !== 0 && scale !== 1)
		scale--;
	// GuiScreen mouse coordinates and vanilla controls already use these
	// dimensions, including Unicode scaling and any mod-adjusted GUI scale.
	// Recomputing them from the font renderer can choose a different scale.
	const screen = mc.currentScreen;
	if (screen && screen.width > 0 && screen.height > 0) {
		const legacyWidth = Math.ceil(mc.displayWidth / scale);
		const legacyHeight = Math.ceil(mc.displayHeight / scale);
		if (screen.width !== legacyWidth || screen.height !== legacyHeight) {
			const key = `${mc.displayWidth}x${mc.displayHeight}:${screen.width}x${screen.height}:${scale}`;
			if (key !== guiSizeDiagnosticKey) {
				guiSizeDiagnosticKey = key;
				NGTLog.debug(
					`[SuperRailBuilderX GUI] using screen coordinates: display=${mc.displayWidth}x${mc.displayHeight}, screen=${screen.width}x${screen.height}, computed=${legacyWidth}x${legacyHeight}, guiScale=${mc.gameSettings.guiScale}, fontUnicode=${mc.fontRenderer.getUnicodeFlag()}`,
				);
			}
		}
		return [screen.width, screen.height];
	}
	return [
		Math.ceil(mc.displayWidth / scale),
		Math.ceil(mc.displayHeight / scale),
	];
}

function drawGuiTile(
	x: number,
	y: number,
	tileX: number,
	tileY: number,
	width: number = GUI_TILE_SIZE,
	height: number = GUI_TILE_SIZE,
): void {
	toolGui.drawTexturedModalRect(
		x,
		y,
		tileX * GUI_TILE_SIZE,
		tileY * GUI_TILE_SIZE,
		width,
		height,
	);
}

function drawGuiTextFrame(x: number, tileCount: number = 4): void {
	drawGuiTile(x, 0, 0, 2);
	for (let index = 1; index < tileCount - 1; index++)
		drawGuiTile(x + GUI_TILE_SIZE * index, 0, 1, 2);
	drawGuiTile(x + GUI_TILE_SIZE * (tileCount - 1), 0, 2, 2);
}

function localClockLabel(): string {
	const now = new Date();
	const hours = now.getHours();
	const minutes = now.getMinutes();
	return `${hours < 10 ? "0" : ""}${hours}:${minutes < 10 ? "0" : ""}${minutes}`;
}

function drawToolGuiBase(
	width: number,
	height: number,
	rows: SRBXGuiRow[],
): void {
	NGTUtilClient.bindTexture(GUI_BASE_TEXTURE);
	GL13.glActiveTexture(GL13.GL_TEXTURE0);
	saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiTileTextureMatrix);
	GL11.glMatrixMode(GL11.GL_TEXTURE);
	try {
		GL11.glLoadIdentity();
		GL11.glScalef(
			GUI_DRAW_TEXTURE_SIZE / GUI_TEXTURE_SIZE,
			GUI_DRAW_TEXTURE_SIZE / GUI_TEXTURE_SIZE,
			1,
		);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
		for (let x = 0; x < width; x += GUI_TILE_SIZE)
			drawGuiTile(x, 0, 0, 0, Math.min(GUI_TILE_SIZE, width - x));
		drawGuiTextFrame(0, 3);
		drawGuiTextFrame(Math.floor((width - GUI_TILE_SIZE * 4) / 2));
		const rightX = Math.max(0, width - GUI_TILE_SIZE);
		for (let y = 0; y < height; y += GUI_TILE_SIZE)
			drawGuiTile(
				rightX,
				y,
				0,
				1,
				Math.min(GUI_TILE_SIZE, width),
				Math.min(GUI_TILE_SIZE, height - y),
			);
		const frameX = Math.max(0, width - GUI_TOOL_FRAME_SIZE);
		drawGuiTile(frameX, 0, 1, 0);
		drawGuiTile(frameX + GUI_TILE_SIZE, 0, 2, 0);
		drawGuiTile(frameX, GUI_TILE_SIZE, 1, 1);
		drawGuiTile(frameX + GUI_TILE_SIZE, GUI_TILE_SIZE, 2, 1);
		const statusX = Math.max(0, width - GUI_TILE_SIZE);
		for (let row = 0; row < rows.length; row++) {
			const y = GUI_TOOL_FRAME_SIZE + row * GUI_TILE_SIZE;
			const background =
				rows[row].enabled === undefined ? 2 : rows[row].enabled ? 1 : 0;
			drawGuiTile(statusX, y, 3, background);
			drawGuiTile(statusX, y, rows[row].iconX, rows[row].iconY);
		}
	} finally {
		GL13.glActiveTexture(GL13.GL_TEXTURE0);
		GL11.glMatrixMode(GL11.GL_TEXTURE);
		GL11.glLoadMatrix(guiTileTextureMatrix);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
	}
}

function drawToolGuiIcon(
	width: number,
	icon: ResourceLocation,
	x?: number,
	y?: number,
): void {
	NGTUtilClient.bindTexture(icon);
	// FontRenderer leaves its text color active; icons must use their own colors.
	GL11.glColor4f(1, 1, 1, 1);
	GL13.glActiveTexture(GL13.GL_TEXTURE0);
	saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiIconTextureMatrix);
	GL11.glMatrixMode(GL11.GL_TEXTURE);
	try {
		GL11.glLoadIdentity();
		GL11.glScalef(
			GUI_DRAW_TEXTURE_SIZE / GUI_TILE_SIZE,
			GUI_DRAW_TEXTURE_SIZE / GUI_TILE_SIZE,
			1,
		);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
		toolGui.drawTexturedModalRect(
			x === undefined
				? Math.max(0, width - GUI_TOOL_FRAME_SIZE) + GUI_TILE_SIZE / 2
				: x,
			y === undefined ? GUI_TILE_SIZE / 2 : y,
			0,
			0,
			GUI_TILE_SIZE,
			GUI_TILE_SIZE,
		);
	} finally {
		GL13.glActiveTexture(GL13.GL_TEXTURE0);
		GL11.glMatrixMode(GL11.GL_TEXTURE);
		GL11.glLoadMatrix(guiIconTextureMatrix);
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
	}
}

function guiGLState(): string {
	return `mode=${GL11.glGetInteger(GL11.GL_MATRIX_MODE)}, activeTexture=${GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE)}, modelViewDepth=${GL11.glGetInteger(GL11.GL_MODELVIEW_STACK_DEPTH)}, projectionDepth=${GL11.glGetInteger(GL11.GL_PROJECTION_STACK_DEPTH)}, textureDepth=${GL11.glGetInteger(GL11.GL_TEXTURE_STACK_DEPTH)}, attribDepth=${GL11.glGetInteger(GL11.GL_ATTRIB_STACK_DEPTH)}`;
}

const GUI_GL_CAPABILITIES = [
	GL11.GL_LIGHTING,
	GL11.GL_FOG,
	GL11.GL_CULL_FACE,
	GL11.GL_ALPHA_TEST,
	GL11.GL_DEPTH_TEST,
	GL11.GL_BLEND,
];

function saveGuiAttributes(activeTexture: number) {
	saveGuiMatrix(GL11.GL_CURRENT_COLOR, guiColorBuffer);
	guiColorMaskBuffer.clear();
	GL11.glGetBoolean(GL11.GL_COLOR_WRITEMASK, guiColorMaskBuffer);
	const state = {
		activeTexture,
		enabled: GUI_GL_CAPABILITIES.map((cap) => GL11.glIsEnabled(cap)),
		alphaFunc: GL11.glGetInteger(GL11.GL_ALPHA_TEST_FUNC),
		alphaRef: GL11.glGetFloat(GL11.GL_ALPHA_TEST_REF),
		depthFunc: GL11.glGetInteger(GL11.GL_DEPTH_FUNC),
		depthWrite: GL11.glGetBoolean(GL11.GL_DEPTH_WRITEMASK),
		blend: [
			GL14.GL_BLEND_SRC_RGB,
			GL14.GL_BLEND_DST_RGB,
			GL14.GL_BLEND_SRC_ALPHA,
			GL14.GL_BLEND_DST_ALPHA,
		].map((p) => GL11.glGetInteger(p)),
		color: [0, 1, 2, 3].map((i) => guiColorBuffer.get(i)),
		colorWrite: [0, 1, 2, 3].map((i) => guiColorMaskBuffer.get(i) !== 0),
		textureUnits: [GL13.GL_TEXTURE0, GL13.GL_TEXTURE1],
		textureEnabled: [] as boolean[],
		textureBinding: [] as number[],
		textureEnv: [] as number[],
		textureCoords: [] as number[][],
	};
	try {
		for (let unit = 0; unit < 2; unit++) {
			GL13.glActiveTexture(state.textureUnits[unit]);
			state.textureEnabled.push(GL11.glIsEnabled(GL11.GL_TEXTURE_2D));
			state.textureBinding.push(
				GL11.glGetInteger(GL11.GL_TEXTURE_BINDING_2D),
			);
			state.textureEnv.push(
				GL11.glGetTexEnvi(
					GL11.GL_TEXTURE_ENV,
					GL11.GL_TEXTURE_ENV_MODE,
				),
			);
			saveGuiMatrix(GL11.GL_CURRENT_TEXTURE_COORDS, guiColorBuffer);
			state.textureCoords.push(
				[0, 1, 2, 3].map((i) => guiColorBuffer.get(i)),
			);
		}
	} finally {
		GL13.glActiveTexture(activeTexture);
	}
	return state;
}

function setGuiCapability(capability: number, enabled: boolean): void {
	if (enabled) GL11.glEnable(capability);
	else GL11.glDisable(capability);
}

function restoreGuiTextureCoordinates(unit: number, coords: number[]): void {
	if (unit === GL13.GL_TEXTURE0) {
		// glTexCoord4f targets the base texture, and Angelica redirects it.
		GL11.glTexCoord4f(coords[0], coords[1], coords[2], coords[3]);
	} else if (coords[2] === 0 && coords[3] === 1) {
		// Minecraft's 2D lightmap needs only S/T. Angelica 2.2.34 redirects
		// this entry point, but not the legacy glMultiTexCoord4f function.
		GL13.glMultiTexCoord2f(unit, coords[0], coords[1]);
	} else {
		// Preserve nonstandard R/Q values on compatibility-profile contexts.
		GL13.glMultiTexCoord4f(
			unit,
			coords[0],
			coords[1],
			coords[2],
			coords[3],
		);
	}
}

function restoreGuiAttributes(
	state: ReturnType<typeof saveGuiAttributes>,
): void {
	for (let i = 0; i < GUI_GL_CAPABILITIES.length; i++)
		setGuiCapability(GUI_GL_CAPABILITIES[i], state.enabled[i]);
	GL11.glAlphaFunc(state.alphaFunc, state.alphaRef);
	GL11.glDepthFunc(state.depthFunc);
	GL11.glDepthMask(state.depthWrite);
	GL11.glColorMask(
		state.colorWrite[0],
		state.colorWrite[1],
		state.colorWrite[2],
		state.colorWrite[3],
	);
	GL14.glBlendFuncSeparate(
		state.blend[0],
		state.blend[1],
		state.blend[2],
		state.blend[3],
	);
	GL11.glColor4f(
		state.color[0],
		state.color[1],
		state.color[2],
		state.color[3],
	);
	for (let unit = 0; unit < 2; unit++) {
		GL13.glActiveTexture(state.textureUnits[unit]);
		setGuiCapability(GL11.GL_TEXTURE_2D, state.textureEnabled[unit]);
		GL11.glBindTexture(GL11.GL_TEXTURE_2D, state.textureBinding[unit]);
		GL11.glTexEnvi(
			GL11.GL_TEXTURE_ENV,
			GL11.GL_TEXTURE_ENV_MODE,
			state.textureEnv[unit],
		);
		restoreGuiTextureCoordinates(
			state.textureUnits[unit],
			state.textureCoords[unit],
		);
	}
	GL13.glActiveTexture(state.activeTexture);
	// 1.12.2 also caches these states; restoring only the driver would leave
	// its texture/lighting cache inconsistent with subsequent rail rendering.
	SRBXApiCompat.syncGuiGLState(state);
}

function stopGuiOnGLError(stage: string): boolean {
	const error = GL11.glGetError();
	if (error === GL11.GL_NO_ERROR) return false;
	guiRenderingDisabled = true;
	NGTLog.debug(
		`[SuperRailBuilderX GUI] tool=${guiToolName} build=gui-gl-state-v3 disabled: stage=${stage}, error=${error}, ${guiGLState()}`,
	);
	// Drain only this error batch; diagnostics retain the codes rather than
	// repeatedly flooding Minecraft's Post render check every frame.
	for (let i = 0; i < 7; i++) {
		const next = GL11.glGetError();
		if (next === GL11.GL_NO_ERROR) break;
		NGTLog.debug(
			`[SuperRailBuilderX GUI] tool=${guiToolName} stage=${stage}, error=${next}`,
		);
	}
	return true;
}

function renderSharedGui(
	toolName: string,
	icon: ResourceLocation,
	rows: SRBXGuiRow[],
	overlay?: (width: number, height: number) => void,
	deferred = false,
): void {
	if (
		!deferred &&
		toolName !== "builder-settings" &&
		NGTUtilClient.getMinecraft().currentScreen === null &&
		typeof SRBXApiCompat.deferToolHud === "function" &&
		SRBXApiCompat.deferToolHud(() =>
			renderSharedGui(toolName, icon, rows, overlay, true),
		)
	)
		return;
	if (guiRenderingDisabled) return;
	guiToolName = toolName;
	// An entry error belongs to earlier world/preview rendering, not this GUI.
	if (stopGuiOnGLError("entry-before-gui")) return;
	const mc = NGTUtilClient.getMinecraft();
	const size = getScaledGuiSize(mc);
	const width = size[0];
	const height = size[1];
	const worldFog = GL11.glIsEnabled(GL11.GL_FOG);
	const previousActiveTexture = GL11.glGetInteger(GL13.GL_ACTIVE_TEXTURE);
	const previousMatrixMode = GL11.glGetInteger(GL11.GL_MATRIX_MODE);
	const entryGLState = !guiRestoreDiagnosticReported ? guiGLState() : "";
	// Projection/texture stacks can already be full inside RTM's renderer.
	// Snapshot matrices without pushing onto (or popping) its stacks.
	saveGuiMatrix(GL11.GL_PROJECTION_MATRIX, guiProjectionMatrix);
	saveGuiMatrix(GL11.GL_MODELVIEW_MATRIX, guiModelViewMatrix);
	const attributes = saveGuiAttributes(previousActiveTexture);
	if (stopGuiOnGLError("save-attributes")) return;
	GL13.glActiveTexture(GL13.GL_TEXTURE1);
	GL11.glDisable(GL11.GL_TEXTURE_2D);
	GL13.glActiveTexture(GL13.GL_TEXTURE0);
	saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiTextureMatrix);
	GL11.glMatrixMode(GL11.GL_PROJECTION);
	GL11.glLoadIdentity();
	GL11.glOrtho(0, width, height, 0, 1000, 3000);
	GL11.glMatrixMode(GL11.GL_MODELVIEW);
	GL11.glLoadIdentity();
	GL11.glTranslatef(0, 0, -1001);
	GL11.glMatrixMode(GL11.GL_TEXTURE);
	GL11.glLoadIdentity();
	GL11.glMatrixMode(GL11.GL_MODELVIEW);
	try {
		if (stopGuiOnGLError("setup-matrices")) return;
		GL11.glDisable(GL11.GL_LIGHTING);
		// This screen projection uses eye-space z=-1001. World fog would
		// replace GUI RGB with the sky color while still writing its depth.
		// The world's fog state is restored explicitly after drawing.
		GL11.glDisable(GL11.GL_FOG);
		if (!guiFogDiagnosticReported) {
			guiFogDiagnosticReported = true;
			NGTLog.debug(
				`[SuperRailBuilderX GUI] tool=${guiToolName} build=gui-gl-state-v3 fog isolated: worldFog=${worldFog}, guiFog=${GL11.glIsEnabled(GL11.GL_FOG)}, size=${width}x${height}, ${guiGLState()}`,
			);
		}
		GL11.glDisable(GL11.GL_CULL_FACE);
		GL11.glEnable(GL11.GL_ALPHA_TEST);
		GL11.glAlphaFunc(GL11.GL_GREATER, 0.01);
		GL11.glEnable(GL11.GL_DEPTH_TEST);
		GL11.glDepthFunc(GL11.GL_ALWAYS);
		GL11.glDepthMask(true);
		GL11.glColorMask(true, true, true, true);
		GL11.glEnable(GL11.GL_TEXTURE_2D);
		GL11.glTexEnvi(
			GL11.GL_TEXTURE_ENV,
			GL11.GL_TEXTURE_ENV_MODE,
			GL11.GL_MODULATE,
		);
		GL11.glEnable(GL11.GL_BLEND);
		GL11.glBlendFunc(GL11.GL_SRC_ALPHA, GL11.GL_ONE_MINUS_SRC_ALPHA);
		GL11.glColor4f(1, 1, 1, 1);
		if (stopGuiOnGLError("setup-attributes")) return;
		if (overlay) {
			overlay(width, height);
			stopGuiOnGLError("wheel");
			return;
		}
		drawToolGuiBase(width, height, rows);
		if (stopGuiOnGLError("base-and-status-icons")) return;
		drawToolGuiIcon(width, icon);
		if (stopGuiOnGLError("tool-icon")) return;
		const font = mc.fontRenderer;
		const textX = Math.floor((width - font.getStringWidth(toolName)) / 2);
		SRBXApiCompat.drawGuiTextWithShadow(toolName, textX, 4, 0xffffff);
		if (stopGuiOnGLError("tool-title")) return;
		const clock = localClockLabel();
		SRBXApiCompat.drawGuiTextWithShadow(
			clock,
			Math.floor((GUI_TILE_SIZE * 3 - font.getStringWidth(clock)) / 2),
			4,
			0xffffff,
		);
		if (stopGuiOnGLError("tool-clock")) return;

		for (let row = 0; row < rows.length; row++) {
			// Java 8u51 Nashorn runs the enclosing finally on loop continue.
			// Keep optional rows in the loop without taking that exit path.
			const label = rows[row].label || "";
			if (label) {
				SRBXApiCompat.drawGuiTextWithShadow(
					label,
					width - GUI_TILE_SIZE - 4 - font.getStringWidth(label),
					GUI_TOOL_FRAME_SIZE + row * GUI_TILE_SIZE + 4,
					rows[row].color === undefined ? 0xffffff : rows[row].color,
				);
				if (stopGuiOnGLError(`status-text-${row}`)) return;
			}
		}
	} finally {
		GL11.glMatrixMode(GL11.GL_MODELVIEW);
		GL11.glLoadMatrix(guiModelViewMatrix);
		GL11.glMatrixMode(GL11.GL_PROJECTION);
		GL11.glLoadMatrix(guiProjectionMatrix);
		GL13.glActiveTexture(GL13.GL_TEXTURE0);
		GL11.glMatrixMode(GL11.GL_TEXTURE);
		GL11.glLoadMatrix(guiTextureMatrix);
		stopGuiOnGLError("restore-matrices");
		restoreGuiAttributes(attributes);
		GL13.glActiveTexture(previousActiveTexture);
		GL11.glMatrixMode(previousMatrixMode);
		stopGuiOnGLError("restore-attributes");
		if (!guiRestoreDiagnosticReported) {
			guiRestoreDiagnosticReported = true;
			NGTLog.debug(
				`[SuperRailBuilderX GUI] tool=${guiToolName} build=gui-gl-state-v3 restored: entry={${entryGLState}}, exit={${guiGLState()}}`,
			);
		}
	}
}

export class SRBXToolGui {
	/** Retry only from the wheel's release/cooldown boundary, after a clean GL check. */
	static retryRendering(): boolean {
		if (!guiRenderingDisabled) return true;
		if (GL11.glGetError() !== GL11.GL_NO_ERROR) return false;
		guiRenderingDisabled = false;
		NGTLog.debug(
			"[SuperRailBuilderX GUI] rendering resumed after clean release boundary",
		);
		return true;
	}
	// AE removes backslashes while expanding includes, including Unicode escapes.
	private static text(hex: string): string {
		return String.fromCharCode.apply(
			null,
			hex.split(" ").map((unit) => parseInt(unit, 16)),
		);
	}
	private static wheelText(hex: string): string {
		const keys = new SRBXInputManager("wheel");
		return this.text(hex)
			.split("TAB")
			.join(keys.label("open").slice(1, -1))
			.split(String.fromCharCode(0x2190, 0x2192))
			.join(
				keys.label("previous").slice(1, -1) +
					"/" +
					keys.label("next").slice(1, -1),
			);
	}
	static renderPanel(draw: (width: number, height: number) => void): boolean {
		renderSharedGui("builder-settings", GUI_BASE_TEXTURE, [], draw);
		return !guiRenderingDisabled;
	}
	static panelRect(
		left: number,
		top: number,
		right: number,
		bottom: number,
		color: number,
	): void {
		drawGuiRect(left, top, right, bottom, color);
	}
	/** Nine-slice panel at atlas cells (7,0)..(9,2); corners retain 16px. */
	static panelBackground(
		left: number,
		top: number,
		width: number,
		height: number,
	): void {
		if (width < 32 || height < 32) return;
		GL13.glActiveTexture(GL13.GL_TEXTURE0);
		NGTUtilClient.bindTexture(GUI_BASE_TEXTURE);
		GL11.glColor4f(1, 1, 1, 1);
		saveGuiMatrix(GL11.GL_TEXTURE_MATRIX, guiTileTextureMatrix);
		GL11.glMatrixMode(GL11.GL_TEXTURE);
		try {
			GL11.glLoadIdentity();
			GL11.glScalef(
				GUI_DRAW_TEXTURE_SIZE / GUI_TEXTURE_SIZE,
				GUI_DRAW_TEXTURE_SIZE / GUI_TEXTURE_SIZE,
				1,
			);
			GL11.glMatrixMode(GL11.GL_MODELVIEW);
			const right = left + width - 16,
				bottom = top + height - 16;
			drawGuiTile(left, top, 7, 0);
			drawGuiTile(right, top, 9, 0);
			drawGuiTile(left, bottom, 7, 2);
			drawGuiTile(right, bottom, 9, 2);
			for (let x = left + 16; x < right; x += 16) {
				const w = Math.min(16, right - x);
				drawGuiTile(x, top, 8, 0, w);
				drawGuiTile(x, bottom, 8, 2, w);
				for (let y = top + 16; y < bottom; y += 16)
					drawGuiTile(x, y, 8, 1, w, Math.min(16, bottom - y));
			}
			for (let y = top + 16; y < bottom; y += 16) {
				const h = Math.min(16, bottom - y);
				drawGuiTile(left, y, 7, 1, 16, h);
				drawGuiTile(right, y, 9, 1, 16, h);
			}
		} finally {
			GL11.glMatrixMode(GL11.GL_TEXTURE);
			GL11.glLoadMatrix(guiTileTextureMatrix);
			GL11.glMatrixMode(GL11.GL_MODELVIEW);
		}
	}
	static renderWheel(
		selected: number,
		choose: (width: number, height: number) => number,
	): boolean {
		renderSharedGui(
			SRBXToolGui.text("30c4 30fc 30eb 5207 308a 66ff 3048"), // ツール切り替え
			GUI_BASE_TEXTURE,
			[],
			(width, height) => {
				selected = choose(width, height);
				drawGuiRect(0, 0, width, height, -2013265920);
				const layout = wheelLayout(width, height);
				const cx = width / 2,
					cy = height / 2;
				const sectorAngle = (Math.PI * 2) / SRBX_TOOLS.length;
				for (let i = 0; i < SRBX_TOOLS.length; i++) {
					const start = (i - 0.5) * sectorAngle;
					drawWheelSector(
						cx,
						cy,
						layout.inner,
						layout.outer,
						start,
						start + sectorAngle,
						i === selected ? -1440088065 : -1728053248,
					);
				}
				// Inner/outer circular outlines and radial dividers.
				drawWheelSector(
					cx,
					cy,
					layout.inner,
					layout.inner + 1,
					0,
					Math.PI * 2,
					0x66ffffff,
				);
				drawWheelSector(
					cx,
					cy,
					layout.outer - 1,
					layout.outer,
					0,
					Math.PI * 2,
					0x66ffffff,
				);
				for (let i = 0; i < SRBX_TOOLS.length; i++) {
					const angle = (i - 0.5) * sectorAngle;
					drawWheelSector(
						cx,
						cy,
						layout.inner,
						layout.outer,
						angle - 0.006,
						angle + 0.006,
						0x66ffffff,
					);
				}
				const font = NGTUtilClient.getMinecraft().fontRenderer;
				for (let i = 0; i < SRBX_TOOLS.length; i++) {
					const angle = i * sectorAngle;
					const x = Math.round(cx + Math.sin(angle) * layout.label);
					const y = Math.round(cy - Math.cos(angle) * layout.label);
					const item = SRBX_TOOLS[i];
					const textWidth = font.getStringWidth(item.name);
					drawToolGuiIcon(
						width,
						new ResourceLocation(
							"minecraft",
							"textures/superrailbuilderx/" + item.icon,
						),
						x - 8,
						y - 11,
					);
					SRBXApiCompat.drawGuiTextWithShadow(
						item.name,
						Math.round(x - textWidth / 2),
						y + 10,
						i === selected ? 0xffff55 : 0xffffff,
					);
				}
				const centerLabel = SRBXToolGui.text("5909 66f4 306a 3057"); // 変更なし
				SRBXApiCompat.drawGuiTextWithShadow(
					centerLabel,
					Math.round(cx - font.getStringWidth(centerLabel) / 2),
					Math.round(cy - 4),
					0xffffff,
				);
				// 左クリック・TAB解除で決定 / マウス・←→で選択
				const hint = SRBXToolGui.wheelText(
					"5de6 30af 30ea 30c3 30af 30fb 54 41 42 89e3 9664 3067 6c7a 5b9a 20 2f 20 30de 30a6 30b9 30fb 2190 2192 3067 9078 629e",
				);
				SRBXApiCompat.drawGuiTextWithShadow(
					hint,
					Math.round((width - font.getStringWidth(hint)) / 2),
					height - 17,
					0xffffff,
				);
			},
		);
		return !guiRenderingDisabled;
	}
	static helpFooter(sender: ICommandSender): void {
		// [TAB長押し] ツール切り替え（マウス・←→で選択、左クリック/離して決定）
		NGTLog.sendChatMessage(
			sender,
			SRBXToolGui.wheelText(
				"5b 54 41 42 9577 62bc 3057 5d 20 30c4 30fc 30eb 5207 308a 66ff 3048 ff08 30de 30a6 30b9 30fb 2190 2192 3067 9078 629e 3001 5de6 30af 30ea 30c3 30af 2f 96e2 3057 3066 6c7a 5b9a ff09",
			),
		);
		// チャット欄を開いてスクロールすると、説明文の全文を確認できます。
		NGTLog.sendChatMessage(
			sender,
			SRBXToolGui.text(
				"30c1 30e3 30c3 30c8 6b04 3092 958b 3044 3066 30b9 30af 30ed 30fc 30eb 3059 308b 3068 3001 8aac 660e 6587 306e 5168 6587 3092 78ba 8a8d 3067 304d 307e 3059 3002",
			),
		);
	}
	static render(
		toolName: string,
		icon: ResourceLocation,
		rows: SRBXGuiRow[],
	): void {
		renderSharedGui(toolName, icon, rows);
	}
	static formatLength(value: number | null): string {
		return value !== null && isFinite(value) ? value.toFixed(2) + " m" : "";
	}
	static formatRadius(value: number | null): string {
		return value === null
			? ""
			: isFinite(value)
				? Math.round(Math.abs(value)) + " m"
				: SRBXToolGui.text("76f4 7dda"); // 直線
	}
}
