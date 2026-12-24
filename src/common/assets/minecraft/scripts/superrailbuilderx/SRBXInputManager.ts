import { Keyboard } from "org.lwjgl.input";
import { InputManager } from "../lib_srbxtoolkit_1_0/lib_InputManager";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { System } from "java.lang";
import { SRBX_KEY_BINDINGS, SRBXToolKeyBindings } from "./SRBXKeyBindings";

/** Tool-local bindings; never registers vanilla keys or modifies the toolkit. */
export class SRBXInputManager extends InputManager {
	private config: SRBXToolKeyBindings;
	private optionResolved = false;
	private descriptions: { [name: string]: string } = {};
	private actions: {
		[name: string]: { current: boolean; previous: boolean; at: number };
	} = {};
	private static warnings: { [key: string]: boolean } = {};
	private static models: { [model: string]: SRBXInputManager } = {};
	static forModel(model: string): SRBXInputManager {
		const names: { [model: string]: string } = {
			SuperRailBuilderX_builder1: "builder1",
			SuperRailBuilderX_builder2: "builder2",
			SuperRailBuilderX_CrossoverBuilder: "crossover",
			SuperRailBuilderX_RailSplitter: "splitter",
			SuperRailBuilderX_RailMover: "mover",
			SuperRailBuilderX_DoubleTrackCopy: "copy",
			SuperRailBuilderX_CantFormatter: "cant",
			SuperRailBuilderX_BranchBuilder: "branch",
			SuperRailBuilderX_PlatformBuilder: "platform",
			SuperRailBuilderX_RailDelete: "delete",
			SuperRailBuilderX_RailLocking: "locking",
		};
		const tool = names[model] || "builder1";
		return (
			this.models[tool] ||
			(this.models[tool] = new SRBXInputManager(tool))
		);
	}
	constructor(private tool?: string) {
		super();
		if (tool) {
			this.config = SRBX_KEY_BINDINGS[tool];
		}
	}
	getOptionKeyCode(): number {
		if (this.tool && !this.optionResolved) {
			this.setOptionKey(this.resolve(this.config && this.config.option));
			this.optionResolved = true;
		}
		return super.getOptionKeyCode();
	}
	private resolve(name: string): number {
		const code = typeof name === "string" ? Keyboard.getKeyIndex(name) : 0;
		if (!code && name !== "NONE") {
			const warning = String(this.tool) + ":" + String(name);
			if (!SRBXInputManager.warnings[warning]) {
				SRBXInputManager.warnings[warning] = true;
				NGTLog.debug(
					"[SuperRailBuilderX keys] invalid or missing key disabled: " +
						warning,
				);
			}
		}
		return code;
	}
	keyCode(name: string): number {
		const binding =
			this.config && this.config.keys && this.config.keys[name];
		return this.resolve(binding && binding.key);
	}
	physicalDown(name: string): boolean {
		const code = this.keyCode(name);
		return code > 0 && Keyboard.isKeyDown(code);
	}
	isHeld(name: string): boolean {
		return this.acceptsModifier(name) && this.physicalDown(name);
	}
	private acceptsModifier(name: string): boolean {
		const binding =
			this.config && this.config.keys && this.config.keys[name];
		return (
			!!binding &&
			(binding.option === undefined ||
				this.downOptionKey() === binding.option)
		);
	}
	matchesKey(name: string, code: number): boolean {
		return (
			code > 0 &&
			code === this.keyCode(name) &&
			this.acceptsModifier(name)
		);
	}
	registerAction(name: string, description: string): void {
		this.descriptions[name] = description;
		this.actions[name] = { current: false, previous: false, at: 0 };
	}
	update(): void {
		if (!this.tool) {
			super.update();
			return;
		}
		for (const name in this.actions) {
			const state = this.actions[name];
			state.previous = state.current;
			state.current = this.isHeld(name);
			if (!state.previous && state.current)
				state.at = System.currentTimeMillis();
			if (!state.current) state.at = 0;
		}
	}
	down(name: string): boolean {
		return this.tool
			? !!this.actions[name] && this.actions[name].current
			: super.down(name);
	}
	pressed(name: string): boolean {
		const s = this.actions[name];
		return this.tool
			? !!s && s.current && !s.previous
			: super.pressed(name);
	}
	released(name: string): boolean {
		const s = this.actions[name];
		return this.tool
			? !!s && !s.current && s.previous
			: super.released(name);
	}
	held(name: string, milliseconds: number): boolean {
		const s = this.actions[name];
		return this.tool
			? !!s &&
					s.current &&
					System.currentTimeMillis() - s.at >= milliseconds
			: super.held(name, milliseconds);
	}
	optionLabel(): string {
		return this.getOptionKeyCode() > 0
			? Keyboard.getKeyName(this.getOptionKeyCode())
			: "NONE";
	}
	label(name: string): string {
		const binding =
			this.config && this.config.keys && this.config.keys[name];
		const code = this.keyCode(name);
		return (
			"[" +
			(binding && binding.option ? this.optionLabel() + "+" : "") +
			(code > 0 ? Keyboard.getKeyName(code) : "NONE") +
			"]"
		);
	}
	getDescription(name: string): string {
		if (!this.tool) return super.getDescription(name);
		return this.label(name) + " " + (this.descriptions[name] || "");
	}
	downOptionKey(): boolean {
		if (this.tool) {
			const code = this.getOptionKeyCode();
			return (
				code > 0 &&
				(Keyboard.isKeyDown(code) ||
					(code === Keyboard.KEY_LCONTROL &&
						Keyboard.isKeyDown(Keyboard.KEY_RCONTROL)) ||
					(code === Keyboard.KEY_RCONTROL &&
						Keyboard.isKeyDown(Keyboard.KEY_LCONTROL)))
			);
		}
		return (
			super.downOptionKey() ||
			(this.getOptionKeyCode() === Keyboard.KEY_LCONTROL &&
				Keyboard.isKeyDown(Keyboard.KEY_RCONTROL)) ||
			(this.getOptionKeyCode() === Keyboard.KEY_RCONTROL &&
				Keyboard.isKeyDown(Keyboard.KEY_LCONTROL))
		);
	}
}
