import { TileEntityLargeRailCore } from "jp.ngt.rtm.rail";
import { NBTTagCompound } from "net.minecraft.nbt";
import { World } from "net.minecraft.world";
import { SRBXRailProtectionCompat } from "@target/assets/minecraft/scripts/superrailbuilderx/SRBXRailProtectionCompat";

/** Player-click protection only; SRBX edits deliberately have no owner check. */
export class SRBXRailProtection {
	static readonly ID = "SuperRailBuilderX";
	private static readonly MARKER = "SRBXProtection";
	private static readonly DIMENSIONS = "SRBXDimensions";

	private static owned(data: NBTTagCompound | null): boolean {
		return !!(
			data &&
			data.getBoolean(this.MARKER) &&
			String(data.getString("ID")) === this.ID
		);
	}

	private static dimensions(data: NBTTagCompound): string[] {
		const value = String(data.getString(this.DIMENSIONS));
		return value === "" ? [] : value.split(",");
	}

	static protect(core: TileEntityLargeRailCore): void {
		const context = SRBXRailProtectionCompat.context(core, false);
		if (!context) return;
		const previous = SRBXRailProtectionCompat.read(context.name);
		// Respect pre-existing protection without introducing a player ownership gate.
		if (previous && !this.owned(previous)) return;
		const data = previous
			? (previous.copy() as NBTTagCompound)
			: new NBTTagCompound();
		const dimensions = this.dimensions(data);
		const dimension = String(context.dimension);
		if (
			previous &&
			dimensions.indexOf(dimension) >= 0 &&
			data.getBoolean("Unbreakable") &&
			!data.getBoolean("Uneditable")
		)
			return;
		if (dimensions.indexOf(dimension) < 0) dimensions.push(dimension);
		data.setString("ID", this.ID);
		data.setBoolean("Unbreakable", true);
		data.setBoolean("Uneditable", false);
		data.setBoolean(this.MARKER, true);
		data.setString(this.DIMENSIONS, dimensions.join(","));
		SRBXRailProtectionCompat.write(context.name, data);
	}

	/** Remove only SRBX-created protection. May run immediately after removal. */
	static remove(core: TileEntityLargeRailCore): void {
		const context = SRBXRailProtectionCompat.context(core, true);
		if (!context) return;
		const previous = SRBXRailProtectionCompat.read(context.name);
		if (!this.owned(previous)) return;
		const dimensions = this.dimensions(previous!);
		const index = dimensions.indexOf(String(context.dimension));
		if (index < 0) return;
		dimensions.splice(index, 1);
		if (dimensions.length === 0) {
			SRBXRailProtectionCompat.write(context.name, null);
		} else {
			const data = previous!.copy() as NBTTagCompound;
			data.setString(this.DIMENSIONS, dimensions.join(","));
			SRBXRailProtectionCompat.write(context.name, data);
		}
	}

	static removeDeleted(core: TileEntityLargeRailCore): void {
		if (SRBXRailProtectionCompat.context(core, false)) return;
		this.remove(core);
	}

	static getWorldCores(world: World): TileEntityLargeRailCore[] {
		return SRBXRailProtectionCompat.getWorldCores(world);
	}

	static getLoadedChunkKeys(world: World): string[] {
		return SRBXRailProtectionCompat.getLoadedChunkKeys(world);
	}

	static getCoreChunkKey(core: TileEntityLargeRailCore): string {
		return SRBXRailProtectionCompat.getCoreChunkKey(core);
	}

	static serialize(core: TileEntityLargeRailCore): string {
		return SRBXRailProtectionCompat.serialize(core);
	}

	static capture(core: TileEntityLargeRailCore): NBTTagCompound | null {
		const context = SRBXRailProtectionCompat.context(core, false);
		if (!context) return null;
		const data = SRBXRailProtectionCompat.read(context.name);
		return data ? (data.copy() as NBTTagCompound) : null;
	}

	static isLocked(core: TileEntityLargeRailCore): boolean {
		const context = SRBXRailProtectionCompat.clientContext(core, false);
		if (!context) return false;
		const data = SRBXRailProtectionCompat.read(context.name);
		return !!(data && data.getBoolean("Unbreakable"));
	}

	static isExternallyLocked(core: TileEntityLargeRailCore): boolean {
		const context = SRBXRailProtectionCompat.context(core, false);
		if (!context) return false;
		const data = SRBXRailProtectionCompat.read(context.name);
		return !!(data && data.getBoolean("Unbreakable") && !this.owned(data));
	}

	static toggle(
		core: TileEntityLargeRailCore,
	): "locked" | "unlocked" | "external" {
		const context = SRBXRailProtectionCompat.context(core, false);
		if (!context) return "external";
		const previous = SRBXRailProtectionCompat.read(context.name);
		if (previous && previous.getBoolean("Unbreakable")) {
			if (!this.owned(previous)) return "external";
			this.remove(core);
			return "unlocked";
		}
		this.protect(core);
		return "locked";
	}

	/** Restore transaction state after the original core has been restored. */
	static restore(
		core: TileEntityLargeRailCore,
		snapshot: NBTTagCompound | null,
	): void {
		const context = SRBXRailProtectionCompat.context(core, false);
		if (!context) return;
		SRBXRailProtectionCompat.write(
			context.name,
			snapshot ? (snapshot.copy() as NBTTagCompound) : null,
		);
	}
}
