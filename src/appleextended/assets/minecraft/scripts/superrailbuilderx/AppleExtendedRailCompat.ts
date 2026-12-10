import { SRBXRailChanges } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRailChanges";
import { NBTTagCompound } from "net.minecraft.nbt";
import { SRBXFreeEndpointPolicy as SRBXRailBoundary } from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXFreeEndpointPolicy";
import {
	SRBXRoadbedOwnership,
	RoadbedOrphanCandidate,
} from "@common/assets/minecraft/scripts/superrailbuilderx/SRBXRoadbedOwnership";
import { AppleExtendedRoadbedPlacement } from "./AppleExtendedRoadbedPlacement";
import { RTMCore, RTMItem } from "jp.ngt.rtm";
import {
	TileEntityLargeRailBase,
	TileEntityLargeRailCore,
} from "jp.ngt.rtm.rail";
import { ItemRail } from "jp.ngt.rtm.item";
import { ResourceStateRail } from "jp.ngt.rtm.modelpack.state";
import {
	RailMaker,
	RailMap,
	RailMapBasic,
	RailPosition,
} from "jp.ngt.rtm.rail.util";
import { EntityPlayer } from "net.minecraft.entity.player";
import { BlockPos } from "net.minecraft.util.math";
import { World } from "net.minecraft.world";
import { ArrayList } from "java.util";
import { TileEntityLargeRailSectionCore } from "jp.apple.appleextended.rail";
import {
	RailChunkSectioner,
	RailMapSection,
} from "jp.apple.appleextended.rail.util";
import { AppleExtendedSwitchCompat } from "./AppleExtendedSwitchCompat";
import { AppleExtendedRailProtection } from "./AppleExtendedRailProtection";
import {
	AppleExtendedSectionPlacement,
	AppleExtendedSectionPlacementCompat,
} from "./AppleExtendedSectionPlacementCompat";
import { NGTLog } from "jp.ngt.ngtlib.io";
import { BlockUtil } from "jp.ngt.ngtlib.block";
import { RTMRail } from "jp.ngt.rtm";

type RailCorePos = [number, number, number];

export type AppleExtendedBuilderPoint = {
	kind: "free" | "rail";
	position: RailCorePos;
	direction: number;
	anchorYaw: number;
	anchorPitch: number;
	anchorLength: number;
	anchorLengthVertical?: number;
	markerPosition: RailCorePos;
	ownerBlock?: RailCorePos;
	cantEdge?: number;
	zeroCant?: boolean;
	cantCenter?: number;
	cantRandom?: number;
	core?: RailCorePos;
	index?: number;
};

export type AppleExtendedSourceRail = {
	preserveEndpointCant?: boolean;
	core: RailCorePos;
	railKey: string;
	startPosition: RailCorePos;
	endPosition: RailCorePos;
};

/**
 * Temporary SRBX-side implementation for RTM operations missing from AE.
 * Keep AE-specific assumptions here so each method can be removed when AE
 * exposes an equivalent supported API.
 */
export class AppleExtendedRailCompat {
	static normalizeDegrees(angle: number): number {
		let result = angle % 360;
		if (result < 0) result += 360;
		return result;
	}

	static directionFromYaw(yaw: number): number {
		return Math.round(this.normalizeDegrees(yaw) / 45) & 7;
	}

	static coreKey(core: TileEntityLargeRailCore): string {
		if (
			core instanceof TileEntityLargeRailSectionCore &&
			core.isRailSection()
		)
			return `section:${core.getRailGroupId().toString()}`;
		const pos = core.getPos();
		return `core:${pos.getX()},${pos.getY()},${pos.getZ()}`;
	}

	private static validatePoint(point: AppleExtendedBuilderPoint): string {
		if (!point || (point.kind !== "free" && point.kind !== "rail"))
			return "invalid_point";
		const values = [
			point.position && point.position[0],
			point.position && point.position[1],
			point.position && point.position[2],
			point.anchorYaw,
			point.anchorPitch,
			point.anchorLength,
		];
		for (let i = 0; i < values.length; i++)
			if (!isFinite(values[i])) return "invalid_point";
		if (point.anchorLength < 0) return "invalid_point";
		if (
			point.kind === "rail" &&
			(!point.core ||
				point.index === undefined ||
				Math.floor(point.index) !== point.index)
		)
			return "invalid_rail_point";
		return "ok";
	}

	static cloneRailPosition(source: RailPosition): RailPosition {
		const target = new RailPosition(
			source.blockX,
			source.blockY,
			source.blockZ,
			source.direction,
			source.switchType,
		);
		return RailPosition.readFromNBT(source.writeToNBT(), target);
	}

	private static createFreePoint(
		point: AppleExtendedBuilderPoint,
		preserveOwner = false,
	): RailPosition {
		const direction = preserveOwner
			? point.direction
			: SRBXRailBoundary.direction(point.position, point.anchorYaw);
		const owner =
			(preserveOwner && point.ownerBlock) ||
			SRBXRailBoundary.owner(point.position, point.anchorYaw);
		const result = new RailPosition(
			Math.floor(owner[0]),
			Math.floor(owner[1]),
			Math.floor(owner[2]),
			direction,
			0,
		);
		result.anchorYaw = this.normalizeDegrees(point.anchorYaw);
		result.anchorPitch = point.anchorPitch;
		result.anchorLengthHorizontal = point.anchorLength;
		result.anchorLengthVertical =
			point.anchorLengthVertical === undefined
				? point.anchorLength
				: point.anchorLengthVertical;
		if (point.cantEdge !== undefined) result.cantEdge = point.cantEdge;
		if (point.cantCenter !== undefined)
			result.cantCenter = point.cantCenter;
		if (point.cantRandom !== undefined)
			result.cantRandom = point.cantRandom;
		result.setPosition(
			point.position[0],
			point.position[1],
			point.position[2],
		);
		return result;
	}

	private static resolveRailPoint(
		world: World,
		point: AppleExtendedBuilderPoint,
		preserveEndpointCant = false,
	): RailPosition | null {
		if (
			preserveEndpointCant &&
			(typeof point.cantEdge !== "number" || !isFinite(point.cantEdge))
		)
			return null;
		for (const value of [point.cantCenter, point.cantRandom])
			if (
				value !== undefined &&
				(typeof value !== "number" || !isFinite(value))
			)
				return null;
		if (!point.core || point.index === undefined) return null;
		const tile = world.getTileEntity(
			new BlockPos(point.core[0], point.core[1], point.core[2]),
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		if (!core) return null;
		const positions = this.getLogicalPositions(core);
		if (!positions || point.index < 0 || point.index >= positions.length)
			return null;
		const source = positions[point.index];
		if (
			Math.abs(source.posX - point.position[0]) > 0.001 ||
			Math.abs(source.posY - point.position[1]) > 0.001 ||
			Math.abs(source.posZ - point.position[2]) > 0.001
		)
			return null;
		if (
			!SRBXRailBoundary.isBoundary(
				[source.posX, source.posY, source.posZ],
				source.anchorYaw,
			)
		)
			return null;
		const result = this.cloneRailPosition(source);
		const owner = SRBXRailBoundary.owner(
			[source.posX, source.posY, source.posZ],
			source.anchorYaw + 180,
		);
		result.blockX = owner[0];
		result.blockY = owner[1];
		result.blockZ = owner[2];
		result.direction = SRBXRailBoundary.direction(
			[source.posX, source.posY, source.posZ],
			source.anchorYaw + 180,
		);
		result.anchorYaw = this.normalizeDegrees(source.anchorYaw + 180);
		result.anchorPitch = -source.anchorPitch;
		// AE cantEdge is measured in the endpoint heading, reversed above.
		result.cantEdge = preserveEndpointCant
			? point.cantEdge!
			: -source.cantEdge;
		// The neighbour controls edge cant; an explicit interior copy profile
		// must survive snapping, including a center value of zero.
		if (point.cantCenter !== undefined)
			result.cantCenter = point.cantCenter;
		if (point.cantRandom !== undefined)
			result.cantRandom = point.cantRandom;
		result.setPosition(source.posX, source.posY, source.posZ);
		return result;
	}

	static areBoundaryPositions(positions: {
		length: number;
		[index: number]: RailPosition;
	}): boolean {
		for (let i = 0; i < positions.length; i++) {
			const rp = positions[i];
			if (
				!SRBXRailBoundary.isBoundary(
					[rp.posX, rp.posY, rp.posZ],
					rp.anchorYaw,
				)
			)
				return false;
		}
		return true;
	}

	static resolveBuilderPoint(
		world: World,
		point: AppleExtendedBuilderPoint,
		preserveOwner = false,
	): RailPosition | null {
		return point.kind === "rail"
			? this.resolveRailPoint(world, point)
			: this.createFreePoint(point, preserveOwner);
	}

	static propertyFromPlayer(player: EntityPlayer): ResourceStateRail | null {
		const held = player.inventory.getCurrentItem();
		if (!held || held.getItem() !== RTMItem.itemLargeRail) return null;
		return (held.getItem() as ItemRail).getModelState(held);
	}

	private static propertyFromPoint(
		world: World,
		point: AppleExtendedBuilderPoint,
	): ResourceStateRail | null {
		if (point.kind !== "rail" || !point.core) return null;
		const tile = world.getTileEntity(
			new BlockPos(point.core[0], point.core[1], point.core[2]),
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		return core ? core.getResourceState() : null;
	}

	static getCore(
		world: World,
		position: RailCorePos,
	): TileEntityLargeRailCore | null {
		const tile = world.getTileEntity(
			new BlockPos(position[0], position[1], position[2]),
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		return tile.getRailCore();
	}

	static isSectionCore(
		core: TileEntityLargeRailCore,
	): core is TileEntityLargeRailSectionCore {
		return (
			core instanceof TileEntityLargeRailSectionCore &&
			core.isRailSection()
		);
	}

	static getLogicalPositions(
		core: TileEntityLargeRailCore,
	): JavaObjectArray<RailPosition> {
		return core ? core.getLogicalRailPositions() : null;
	}

	static getMapVersion(core: TileEntityLargeRailCore): number {
		const map = core.getRailMap(null);
		if (map instanceof RailMapBasic) return map.fixRTMRailMapVersion;
		if (map instanceof RailMapSection)
			return map.getSource().fixRTMRailMapVersion;
		const data = new NBTTagCompound();
		core.writeToNBT(data);
		return data.hasKey("fixRTMRailMapVersion")
			? data.getInteger("fixRTMRailMapVersion")
			: RailMapBasic.fixRTMRailMapVersionCurrent;
	}

	static getLogicalRailMap(
		core: TileEntityLargeRailCore,
	): RailMapBasic | null {
		const positions = this.getLogicalPositions(core);
		if (
			!positions ||
			positions.length !== 2 ||
			!positions[0] ||
			!positions[1]
		)
			return null;
		return new RailMapBasic(
			positions[0],
			positions[1],
			this.getMapVersion(core),
		);
	}

	static planCreation(
		world: World,
		positions: RailPosition[],
		property: ResourceStateRail,
		ignoredKey?: string,
		mapVersion = RailMapBasic.fixRTMRailMapVersionCurrent,
	): {
		ordered: RailPosition[];
		root: RailPosition;
		property: ResourceStateRail;
		sections?: AppleExtendedSectionPlacement;
	} | null {
		if (!positions || positions.length < 2) return null;
		let ordered = positions.slice();
		if (
			ordered.length > 2 &&
			this.corePlacementBlocked(world, ordered[0], ignoredKey)
		) {
			// A connected endpoint can share a foreign core's block. Preserve
			// that rail and the logical junction by moving only our owner.
			const planned = AppleExtendedSwitchCompat.planPositions(
				world,
				ordered,
				property,
				(owner) => this.corePlacementBlocked(world, owner, ignoredKey),
				mapVersion,
			);
			if (!planned) return null;
			ordered = planned;
		}
		if (ordered.length === 2 && ordered[0].posY > ordered[1].posY + 1e-9)
			ordered.reverse();
		// Match AE's actual core owner, including the equal-block-height case.
		// The public API chooses the second endpoint when blockY is equal.
		let root =
			ordered.length === 2
				? ordered[0].blockY >= ordered[1].blockY
					? ordered[1]
					: ordered[0]
				: ordered[0];
		let creationProperty = property;
		if (ordered.length === 2 && property.autoSplit) {
			const end = root === ordered[0] ? ordered[1] : ordered[0];
			const sections = RailChunkSectioner.split(
				new RailMapBasic(root, end, mapVersion),
			);
			if (sections.size() > 1) {
				let collision = false;
				const owners: { [key: string]: boolean } = {};
				for (let i = 0; i < sections.size(); i++) {
					const owner = sections.get(i).getStartRP();
					const key = `${owner.blockX},${owner.blockY},${owner.blockZ}`;
					if (
						owners[key] ||
						this.corePlacementBlocked(world, owner, ignoredKey)
					)
						collision = true;
					owners[key] = true;
				}
				if (collision) {
					const reverse = AppleExtendedSectionPlacementCompat.plan(
						world,
						end,
						root,
						property,
						(owner) =>
							this.corePlacementBlocked(world, owner, ignoredKey),
						mapVersion,
					);
					if (reverse) {
						NGTLog.debug(
							"[SuperRailBuilderX AE] section core conflict resolved by reversed generation",
						);
						return {
							ordered: ordered.slice().reverse(),
							root: reverse.sections[0].start,
							property,
							sections: reverse,
						};
					}
					if (
						new RailMapBasic(root, end, mapVersion).getLength() >
						RTMCore.railGeneratingDistance
					)
						return null;
					creationProperty = ItemRail.getDefaultProperty();
					creationProperty.readFromNBT(property.writeToNBT());
					creationProperty.autoSplit = false;
					NGTLog.debug(
						"[SuperRailBuilderX AE] section owner collision: using normal rail to protect existing logical rails",
					);
				} else {
					// Sectioner may round an offset logical endpoint to a different owner.
					root = sections.get(0).getStartRP();
				}
			}
		}
		if (this.corePlacementBlocked(world, root, ignoredKey)) {
			const other =
				ordered.length === 2 && ordered[0].blockY === ordered[1].blockY
					? root === ordered[0]
						? ordered[1]
						: ordered[0]
					: null;
			if (other && !this.corePlacementBlocked(world, other, ignoredKey)) {
				creationProperty = ItemRail.getDefaultProperty();
				creationProperty.readFromNBT(property.writeToNBT());
				creationProperty.autoSplit = false;
				ordered.reverse();
				root = other;
			} else {
				if (ordered.length === 2) {
					const logicalStart =
						ordered[0].blockY >= ordered[1].blockY
							? ordered[1]
							: ordered[0];
					const logicalEnd =
						logicalStart === ordered[0] ? ordered[1] : ordered[0];
					const sections = AppleExtendedSectionPlacementCompat.plan(
						world,
						logicalStart,
						logicalEnd,
						property,
						(owner) =>
							this.corePlacementBlocked(world, owner, ignoredKey),
						mapVersion,
					);
					if (sections)
						return {
							ordered,
							root: sections.sections[0].start,
							property,
							sections,
						};
				}
				NGTLog.debug(
					`[SuperRailBuilderX AE] creation blocked: protected rail owner at ${root.blockX},${root.blockY},${root.blockZ}`,
				);
				return null;
			}
		}
		if (
			ordered.length === 2 &&
			!creationProperty.autoSplit &&
			new RailMapBasic(
				root,
				root === ordered[0] ? ordered[1] : ordered[0],
				mapVersion,
			).getLength() > RTMCore.railGeneratingDistance
		)
			return null;
		return { ordered, root, property: creationProperty };
	}

	private static nativeCreateRailMethod: java.lang.reflect.Method | null =
		null;

	private static createNativeRail(
		world: World,
		x: number,
		y: number,
		z: number,
		positions: java.util.List<RailPosition>,
		property: ResourceStateRail,
		setRail: boolean,
		creative: boolean,
	): boolean {
		// Nashorn's normal static lookup scans inherited public methods. AE's
		// BlockContainerCustom tooltip signature contains a missing client type
		// on a dedicated server. Resolve only BlockMarker's public declaration;
		// the native implementation and all of its placement checks stay intact.
		if (!this.nativeCreateRailMethod) {
			const loader = (
				world as unknown as { getClass(): java.lang.Class<unknown> }
			)
				.getClass()
				.getClassLoader();
			const type = (name: string) =>
				java.lang.Class.forName(name, false, loader);
			const parameters = java.lang.reflect.Array.newInstance(
				type("java.lang.Class"),
				8,
			) as java.lang.Class<unknown>[];
			parameters[0] = type("net.minecraft.world.World");
			parameters[1] =
				parameters[2] =
				parameters[3] =
					java.lang.Integer.TYPE;
			parameters[4] = type("java.util.List");
			parameters[5] = type(
				"jp.ngt.rtm.modelpack.state.ResourceStateRail",
			);
			parameters[6] = parameters[7] = type("java.lang.Boolean")
				.getField("TYPE")
				.get(null) as java.lang.Class<unknown>;
			this.nativeCreateRailMethod = (
				type("jp.ngt.rtm.rail.BlockMarker") as unknown as {
					getDeclaredMethod(
						name: string,
						parameters: java.lang.Class<unknown>[],
					): java.lang.reflect.Method;
				}
			).getDeclaredMethod("createRail", parameters);
		}
		const args = java.lang.reflect.Array.newInstance(
			java.lang.Class.forName("java.lang.Object"),
			8,
		) as unknown[];
		args[0] = world;
		args[1] = java.lang.Integer.valueOf(x);
		args[2] = java.lang.Integer.valueOf(y);
		args[3] = java.lang.Integer.valueOf(z);
		args[4] = positions;
		args[5] = property;
		args[6] = setRail;
		args[7] = creative;
		return (
			String(this.nativeCreateRailMethod.invoke(null, args)) === "true"
		);
	}

	static createFromPositions(
		world: World,
		player: EntityPlayer,
		positions: RailPosition[],
		property: ResourceStateRail,
		retrySections = false,
		mapVersion = RailMapBasic.fixRTMRailMapVersionCurrent,
	): { core: RailCorePos; key: string } | null {
		const plan = this.planCreation(
			world,
			positions,
			property,
			undefined,
			mapVersion,
		);
		if (!plan) return null;
		const ordered = plan.ordered;
		const root = plan.root;
		const creationProperty = plan.property;
		const list = new ArrayList<RailPosition>();
		for (let i = 0; i < ordered.length; i++) list.add(ordered[i]);
		const before = this.getCore(world, [
			root.blockX,
			root.blockY,
			root.blockZ,
		]);
		// AE v2.5.3 discards the internal result and always returns false.
		let apiResult = false;
		const placementMaps: RailMap[] = [];
		const sectionOwners: RailPosition[] = [];
		let preservingSections:
			| import("./AppleExtendedSectionPlacementCompat").AppleExtendedSectionPlacement
			| undefined;
		if (ordered.length > 2) {
			const maker = new RailMaker(world, list, mapVersion);
			const railSwitch = maker.getSwitch();
			if (!railSwitch) return null;
			const maps = railSwitch.getAllRailMap();
			for (let i = 0; i < maps.length; i++) placementMaps.push(maps[i]);
		}
		if (ordered.length === 2) {
			const start =
				ordered[0].blockY >= ordered[1].blockY
					? ordered[1]
					: ordered[0];
			const end = start === ordered[0] ? ordered[1] : ordered[0];
			const map = new RailMapBasic(start, end, mapVersion);
			placementMaps.push(map);
			if (creationProperty.autoSplit) {
				const sections = RailChunkSectioner.split(map);
				if (sections.size() > 1) {
					preservingSections = { source: map, sections: [] };
					for (let i = 0; i < sections.size(); i++) {
						const s = sections.get(i);
						const start = s.getStartRP(),
							end = s.getEndRP();
						const owner = java.lang.reflect.Array.newInstance(
							java.lang.Integer.TYPE,
							3,
						) as JavaIntArray;
						owner[0] = start.blockX;
						owner[1] = start.blockY;
						owner[2] = start.blockZ;
						preservingSections.sections.push({
							start,
							end,
							from: s.getStartRatio(),
							to: s.getEndRatio(),
							owner,
							map: new RailMapSection(
								map,
								start,
								end,
								s.getStartRatio(),
								s.getEndRatio(),
							),
						});
					}
				}
				if (sections.size() > 1)
					for (let i = 0; i < sections.size(); i++) {
						const section = sections.get(i);
						sectionOwners.push(section.getStartRP());
						placementMaps.push(
							new RailMapSection(
								map,
								section.getStartRP(),
								section.getEndRP(),
								section.getStartRatio(),
								section.getEndRatio(),
							),
						);
					}
			}
		}
		const protectedRoadbeds = AppleExtendedRailProtection.capture(
			world,
			placementMaps,
			creationProperty,
		);
		const preserveExistingNormal =
			ordered.length === 2 &&
			(mapVersion !== RailMapBasic.fixRTMRailMapVersionCurrent ||
				protectedRoadbeds.length > 0 ||
				AppleExtendedRoadbedPlacement.hasExisting(
					world,
					placementMaps,
					creationProperty,
				));
		const nativeSections =
			!!preservingSections &&
			!plan.sections &&
			!retrySections &&
			!preserveExistingNormal &&
			mapVersion === RailMapBasic.fixRTMRailMapVersionCurrent;
		const trackedOwners = [root].concat(
			plan.sections
				? plan.sections.sections.map((section) => section.start)
				: sectionOwners,
		);
		const previousOwners = trackedOwners.map((owner) =>
			owner === root
				? before
				: this.getCore(world, [
						owner.blockX,
						owner.blockY,
						owner.blockZ,
					]),
		);
		const creationPath =
			plan.sections || (retrySections && preservingSections)
				? "section-preserving"
				: ordered.length > 2
					? "switch"
					: preserveExistingNormal
						? "roadbed-preserving"
						: "native";
		try {
			apiResult =
				plan.sections || (retrySections && preservingSections)
					? AppleExtendedSectionPlacementCompat.create(
							world,
							(plan.sections || preservingSections)!,
							creationProperty,
							player.capabilities.isCreativeMode,
						)
					: ordered.length > 2
						? AppleExtendedSwitchCompat.create(
								world,
								player,
								ordered,
								creationProperty,
								mapVersion,
							)
						: preserveExistingNormal
							? preservingSections
								? AppleExtendedSectionPlacementCompat.create(
										world,
										preservingSections,
										creationProperty,
										player.capabilities.isCreativeMode,
									)
								: AppleExtendedRoadbedPlacement.createNormal(
										world,
										placementMaps[0],
										creationProperty,
										player.capabilities.isCreativeMode,
										mapVersion,
									)
							: this.createNativeRail(
									world,
									root.blockX,
									root.blockY,
									root.blockZ,
									list,
									creationProperty,
									true,
									player.capabilities.isCreativeMode,
								);
		} catch (error) {
			let detail = String(error);
			try {
				const javaError = (
					error as { javaException?: { getCause(): unknown } }
				)?.javaException;
				const cause = javaError?.getCause();
				if (cause) detail += `; cause=${cause}`;
			} catch (_diagnosticError) {
				// A diagnostic must not interrupt the existing failure/restore path.
			}
			NGTLog.debug(
				`[SuperRailBuilderX AE] creation exception: ${detail}, path=${creationPath}, side=${world.isRemote ? "client" : "server"}`,
			);
			return null;
		} finally {
			for (let i = 0; i < trackedOwners.length; i++) {
				const owner = trackedOwners[i];
				const current = this.getCore(world, [
					owner.blockX,
					owner.blockY,
					owner.blockZ,
				]);
				if (current && current !== previousOwners[i]) {
					if (previousOwners[i])
						SRBXRailChanges.remove(previousOwners[i]!);
					SRBXRailChanges.touch(current);
				}
			}
			AppleExtendedRailProtection.restore(world, protectedRoadbeds);
		}
		const core = this.getCore(world, [
			root.blockX,
			root.blockY,
			root.blockZ,
		]);
		if (!core || core === before) {
			NGTLog.debug(
				`[SuperRailBuilderX AE] creation not confirmed: apiResult=${apiResult}, positions=${ordered.length}, root=${root.blockX},${root.blockY},${root.blockZ}, existingCore=${before !== null}`,
			);
			if (sectionOwners.length > 1) {
				let partial = false;
				const owners: string[] = [];
				for (let i = 0; i < sectionOwners.length; i++) {
					const owner = sectionOwners[i];
					owners.push(
						`${owner.blockX},${owner.blockY},${owner.blockZ}`,
					);
					if (this.corePlacementBlocked(world, owner)) partial = true;
				}
				NGTLog.debug(
					`[SuperRailBuilderX AE] section creation failed: owners=${owners.join(";")}, partial=${partial}, creative=${player.capabilities.isCreativeMode}`,
				);
				// Retry only when no live section owner remains. Do not replace a partial group.
				if (!partial) {
					if (nativeSections) {
						NGTLog.debug(
							"[SuperRailBuilderX AE] retrying native section failure with preserved logical geometry",
						);
						return this.createFromPositions(
							world,
							player,
							ordered,
							creationProperty,
							true,
							mapVersion,
						);
					}
					const length = placementMaps[0].getLength();
					if (length > RTMCore.railGeneratingDistance) {
						NGTLog.debug(
							`[SuperRailBuilderX AE] section creation failed safely: length=${length}, normalLimit=${RTMCore.railGeneratingDistance}, retrySections=${retrySections}`,
						);
						return null;
					}
					const fallback = ItemRail.getDefaultProperty();
					fallback.readFromNBT(creationProperty.writeToNBT());
					fallback.autoSplit = false;
					NGTLog.debug(
						"[SuperRailBuilderX AE] retrying creation as normal rail",
					);
					return this.createFromPositions(
						world,
						player,
						ordered,
						fallback,
						false,
						mapVersion,
					);
				}
			}
			return null;
		}
		NGTLog.debug(
			`[SuperRailBuilderX AE] creation confirmed: apiResult=${apiResult}, sectioned=${this.isSectionCore(core)}, positions=${ordered.length}`,
		);
		const endpointMaps =
			ordered.length === 2
				? [plan.sections ? plan.sections.source : placementMaps[0]]
				: placementMaps;
		for (let mapIndex = 0; mapIndex < endpointMaps.length; mapIndex++) {
			const endpointTiles = SRBXRoadbedOwnership.endpointTiles(
				endpointMaps[mapIndex],
				endpointMaps[mapIndex].getRailBlockList(creationProperty, true),
			);
			const owners = plan.sections
				? plan.sections.sections.map((s) => s.start)
				: sectionOwners;
			for (let i = 0; i < endpointTiles.length; i++) {
				const p = endpointTiles[i];
				if (!p) {
					NGTLog.debug(
						`[SuperRailBuilderX roadbed] endpoint outside removal footprint: target=appleextended, endpoint=${i}, owner=${root.blockX},${root.blockY},${root.blockZ}`,
					);
					continue;
				}
				const owner = owners.length
					? owners[i === 0 ? 0 : owners.length - 1]
					: root;
				const tilePos = new BlockPos(p[0], p[1], p[2]);
				let tile = world.getTileEntity(tilePos);
				if (!tile && world.isAirBlock(tilePos)) {
					BlockUtil.setBlock(
						world,
						p[0],
						p[1],
						p[2],
						RTMRail.largeRailBase,
						0,
						2,
					);
					tile = world.getTileEntity(tilePos);
					if (tile instanceof TileEntityLargeRailBase) {
						tile.setStartPoint(
							owner.blockX,
							owner.blockY,
							owner.blockZ,
						);
						tile.markDirty();
						const state = world.getBlockState(tilePos);
						world.notifyBlockUpdate(tilePos, state, state, 3);
					}
				}
				if (
					tile instanceof TileEntityLargeRailBase &&
					!(tile instanceof TileEntityLargeRailCore)
				) {
					if (
						SRBXRoadbedOwnership.transfer(
							tile,
							[owner.blockX, owner.blockY, owner.blockZ],
							(c) => this.coreKey(c),
							tile.getTileData(),
						)
					) {
						const pos = new BlockPos(p[0], p[1], p[2]);
						const state = world.getBlockState(pos);
						world.notifyBlockUpdate(pos, state, state, 3);
						NGTLog.debug(
							`[SuperRailBuilderX transition] endpoint roadbed claimed: target=appleextended, tile=${p.join(",")}, owner=${owner.blockX},${owner.blockY},${owner.blockZ}`,
						);
					}
				}
			}
		}
		const pos = core.getPos();
		return {
			core: [pos.getX(), pos.getY(), pos.getZ()],
			key: this.coreKey(core),
		};
	}

	private static corePlacementBlocked(
		world: World,
		owner: RailPosition,
		ignoredKey?: string,
	): boolean {
		const tile = world.getTileEntity(
			new BlockPos(owner.blockX, owner.blockY, owner.blockZ),
		);
		// Replacing even a foreign roadbed calls breakBlock -> breakLogicalRail.
		if (!(tile instanceof TileEntityLargeRailCore)) return false;
		const core = tile.getRailCore();
		return !!core && (!ignoredKey || this.coreKey(core) !== ignoredKey);
	}

	private static propertyFromSource(
		world: World,
		source: AppleExtendedSourceRail,
	): ResourceStateRail | null {
		const tile = world.getTileEntity(
			new BlockPos(source.core[0], source.core[1], source.core[2]),
		);
		if (!(tile instanceof TileEntityLargeRailBase)) return null;
		const core = tile.getRailCore();
		if (!core || this.coreKey(core) !== source.railKey) return null;
		const positions = this.getLogicalPositions(core);
		if (!positions || positions.length !== 2) return null;
		const expected = [source.startPosition, source.endPosition];
		for (let i = 0; i < 2; i++)
			if (
				Math.abs(positions[i].posX - expected[i][0]) > 0.001 ||
				Math.abs(positions[i].posY - expected[i][1]) > 0.001 ||
				Math.abs(positions[i].posZ - expected[i][2]) > 0.001
			)
				return null;
		return core.getResourceState();
	}

	static createNormalRail(
		world: World,
		player: EntityPlayer,
		start: AppleExtendedBuilderPoint,
		end: AppleExtendedBuilderPoint,
		fallbackProperty?: unknown,
		sourceRail?: AppleExtendedSourceRail,
		preferFallbackProperty = false,
		propertySourcePoint?: AppleExtendedBuilderPoint,
		forceNormal = false,
		requireHeldRailItem = false,
	): { status: string; undoCore?: RailCorePos; undoKey?: string } {
		const startStatus = this.validatePoint(start);
		if (startStatus !== "ok") return { status: startStatus };
		const endStatus = this.validatePoint(end);
		if (endStatus !== "ok") return { status: endStatus };
		start = SRBXRailBoundary.normalizePoint(start);
		end = SRBXRailBoundary.normalizePoint(end);
		if (
			!SRBXRailBoundary.isBoundary(start.position, start.anchorYaw) ||
			!SRBXRailBoundary.isBoundary(end.position, end.anchorYaw)
		)
			return { status: "endpoint_not_on_block_boundary" };
		const dx = end.position[0] - start.position[0];
		const dy = end.position[1] - start.position[1];
		const dz = end.position[2] - start.position[2];
		const length = Math.sqrt(dx * dx + dy * dy + dz * dz);
		if (length < 0.01) return { status: "rail_too_short" };
		if (
			start.anchorLength > Math.max(1, length * 4) ||
			end.anchorLength > Math.max(1, length * 4)
		)
			return { status: "invalid_anchor_length" };

		const sourceProperty = sourceRail
			? this.propertyFromSource(world, sourceRail)
			: null;
		if (sourceRail && !sourceProperty)
			return { status: "source_rail_changed" };
		const fallback = fallbackProperty as ResourceStateRail | undefined;
		const heldProperty = this.propertyFromPlayer(player);
		if (requireHeldRailItem && !heldProperty)
			return { status: "hold_rail_item" };
		const property =
			(preferFallbackProperty ? fallback : undefined) ||
			heldProperty ||
			sourceProperty ||
			(propertySourcePoint
				? this.propertyFromPoint(world, propertySourcePoint)
				: null) ||
			this.propertyFromPoint(world, start) ||
			this.propertyFromPoint(world, end) ||
			fallback;
		if (!property)
			return {
				status: sourceRail ? "source_rail_changed" : "hold_rail_item",
			};
		const startRP =
			start.kind === "rail"
				? this.resolveRailPoint(
						world,
						start,
						sourceRail?.preserveEndpointCant === true,
					)
				: this.createFreePoint(start);
		const endRP =
			end.kind === "rail"
				? this.resolveRailPoint(
						world,
						end,
						sourceRail?.preserveEndpointCant === true,
					)
				: this.createFreePoint(end);
		if (!startRP || !endRP) return { status: "rail_endpoint_changed" };
		if (start.zeroCant)
			startRP.cantEdge = startRP.cantCenter = startRP.cantRandom = 0;
		if (end.zeroCant)
			endRP.cantEdge = endRP.cantCenter = endRP.cantRandom = 0;
		if (!this.areBoundaryPositions([startRP, endRP]))
			return { status: "endpoint_not_on_block_boundary" };
		// Revalidate the connected endpoint's position/heading, but use this
		// design's control lengths rather than those of the existing neighbour.
		startRP.anchorLengthHorizontal = start.anchorLength;
		endRP.anchorLengthHorizontal = end.anchorLength;
		startRP.anchorLengthVertical =
			start.anchorLengthVertical === undefined
				? start.anchorLength
				: start.anchorLengthVertical;
		endRP.anchorLengthVertical =
			end.anchorLengthVertical === undefined
				? end.anchorLength
				: end.anchorLengthVertical;
		NGTLog.debug(
			`[SuperRailBuilderX AE] resolved design: start=${startRP.posX},${startRP.posY},${startRP.posZ}, yaw=${startRP.anchorYaw}, pitch=${startRP.anchorPitch}, lengthH=${startRP.anchorLengthHorizontal}, lengthV=${startRP.anchorLengthVertical}; end=${endRP.posX},${endRP.posY},${endRP.posZ}, yaw=${endRP.anchorYaw}, pitch=${endRP.anchorPitch}, lengthH=${endRP.anchorLengthHorizontal}, lengthV=${endRP.anchorLengthVertical}`,
		);

		const createdProperty = ItemRail.getDefaultProperty();
		createdProperty.readFromNBT(property.writeToNBT());
		if (forceNormal) createdProperty.autoSplit = false;
		const created = this.createFromPositions(
			world,
			player,
			[startRP, endRP],
			createdProperty,
		);
		if (!created) return { status: "create_failed" };
		return {
			status: "ok",
			undoCore: created.core,
			undoKey: created.key,
		};
	}

	static undoNormalRail(
		world: World,
		corePos: RailCorePos,
		expectedKey: string,
	): string {
		const validation = this.validateUndoNormalRail(
			world,
			corePos,
			expectedKey,
		);
		if (validation !== "ok") return validation;
		const core = this.getCore(world, corePos);
		this.breakRail(world, core);
		return "ok";
	}

	static breakRail(world: World, core: TileEntityLargeRailCore): void {
		SRBXRailChanges.remove(core);
		if (this.isSectionCore(core)) {
			const group = core.getRailGroupCorePositions();
			for (let i = 0; i < group.size(); i++) {
				const p = group.get(i);
				const member = this.getCore(world, [p[0], p[1], p[2]]);
				if (member && this.coreKey(member) === this.coreKey(core))
					SRBXRailChanges.remove(member);
			}
		}
		const records = SRBXRoadbedOwnership.promotions(
			world.loadedTileEntityList,
			this.coreKey(core),
			(c) => this.coreKey(c),
			(c) => c.getTileData(),
		);
		SRBXRoadbedOwnership.release(
			world.loadedTileEntityList,
			this.coreKey(core),
			(p) => this.getCore(world, p),
			(c) => this.coreKey(c),
			(tile) => tile.getTileData(),
			(tile) => {
				const pos = tile.getPos(),
					state = world.getBlockState(pos);
				world.notifyBlockUpdate(pos, state, state, 3);
			},
		);
		// Older SRBX packs could add endpoint tiles outside native removal's list.
		// Inspect only this rail's endpoints after returning borrowed roadbeds.
		const orphanCandidates: RoadbedOrphanCandidate[] = [];
		const logicalMap = this.getLogicalRailMap(core);
		const maps = logicalMap ? [logicalMap] : core.getAllRailMaps();
		if (maps)
			for (let m = 0; m < maps.length; m++) {
				const endpoints = SRBXRoadbedOwnership.endpointTiles(maps[m]);
				for (let i = 0; i < endpoints.length; i++) {
					const p = endpoints[i];
					if (!p) continue;
					const tile = world.getTileEntity(
						new BlockPos(p[0], p[1], p[2]),
					);
					if (!(tile instanceof TileEntityLargeRailBase)) continue;
					const owner = tile.getRailCore();
					if (!owner || this.coreKey(owner) !== this.coreKey(core))
						continue;
					const candidate =
						SRBXRoadbedOwnership.captureOrphanCandidate(tile, p);
					if (candidate) orphanCandidates.push(candidate);
				}
			}
		core.breakLogicalRail();
		let removed = 0;
		for (let i = 0; i < orphanCandidates.length; i++)
			if (
				SRBXRoadbedOwnership.removeOrphanCandidate(
					orphanCandidates[i],
					(p) => world.getTileEntity(new BlockPos(p[0], p[1], p[2])),
					(p) => {
						const pos = new BlockPos(p[0], p[1], p[2]);
						world.setBlockToAir(pos);
						world.notifyBlockUpdate(
							pos,
							world.getBlockState(pos),
							world.getBlockState(pos),
							3,
						);
					},
				)
			)
				removed++;
		if (removed)
			NGTLog.debug(
				`[SuperRailBuilderX roadbed] stale endpoint roadbeds removed: target=appleextended, removed=${removed}`,
			);
		for (let i = 0; i < records.length; i++)
			AppleExtendedRoadbedPlacement.restorePromotion(world, records[i]);
	}

	static validateUndoNormalRail(
		world: World,
		corePos: RailCorePos,
		expectedKey: string,
	): string {
		const tile = world.getTileEntity(
			new BlockPos(corePos[0], corePos[1], corePos[2]),
		);
		if (!(tile instanceof TileEntityLargeRailBase))
			return "undo_rail_not_found";
		const core = tile.getRailCore();
		if (!core) return "undo_rail_not_found";
		if (this.coreKey(core) !== expectedKey) return "undo_rail_changed";
		if (core.isLogicalRailOccupied()) return "rail_occupied";
		return "ok";
	}
}
