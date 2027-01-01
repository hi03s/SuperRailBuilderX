const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");
const { spawnSync } = require("child_process");

const root = "dist/assets/minecraft/__targets__/kaizpatch/scripts/srbx_patch";
const file = fs
	.readdirSync(root)
	.find((name) => /^platform\..*\.js$/.test(name));
assert(file, "build the Kaiz compat before running the bootstrap regression");
const source = fs.readFileSync(path.join(root, file), "utf8");

function fixture({
	joinedAfter = Infinity,
	loadUntil = 60000,
	denyReflection = false,
} = {}) {
	let now = 0;
	let reflected = 0;
	let scheduled = 0;
	let visibleListReads = 0;
	const messages = [];
	const engine = {};
	const localSets = [
		{
			model: { renderer: { getScript: () => engine } },
			getConfig: () => ({
				getName: () => "scripted",
				model: { rendererPath: "rail.js" },
			}),
		},
		{
			model: { renderer: { getScript: () => null } },
			getConfig: () => ({ getName: () => "native", model: {} }),
		},
	];
	const iterator = (items) => {
		let index = 0;
		return {
			hasNext: () => index < items.length,
			next: () => items[index++],
		};
	};
	const registry = {
		get(type) {
			assert.strictEqual(type, "ModelRail");
			return { values: () => ({ iterator: () => iterator(localSets) }) };
		},
	};
	const manager = {
		getModelList() {
			visibleListReads++;
			const items = now >= joinedAfter ? localSets.slice(0, 1) : [];
			return {
				isEmpty: () => !items.length,
				size: () => items.length,
				get: (i) => items[i],
			};
		},
	};
	function Thread(task, name) {
		this.task = task;
		this.name = name;
	}
	Thread.prototype.setDaemon = function (daemon) {
		assert.strictEqual(daemon, true);
	};
	Thread.prototype.start = function () {
		this.task();
	};
	Thread.sleep = (ms) => {
		now += ms;
	};
	Thread.getAllStackTraces = () => ({
		keySet: () => ({
			iterator: () =>
				iterator([
					{
						isAlive: () => now < loadUntil,
						getName: () => "RTM ModelPack Load",
					},
				]),
		}),
	});
	const context = {
		RTMX_COMPAT_TARGETS: {},
		Packages: {
			java: { lang: { Thread } },
			jp: {
				ngt: {
					ngtlib: {
						io: {
							NGTLog: {
								debug: (message) => messages.push(message),
							},
						},
					},
					rtm: {
						modelpack: {
							ModelPackManager: {
								INSTANCE: manager,
								class: {
									getDeclaredField(name) {
										reflected++;
										assert.strictEqual(
											name,
											"allModelSetMap",
										);
										if (denyReflection)
											throw new Error(
												"reflection denied",
											);
										return {
											setAccessible: (value) =>
												assert.strictEqual(value, true),
											get: (owner) => {
												assert.strictEqual(
													owner,
													manager,
												);
												return registry;
											},
										};
									},
								},
							},
						},
					},
				},
			},
			net: {
				minecraft: {
					client: {
						Minecraft: {
							func_71410_x: () => ({
								func_152344_a(task) {
									scheduled++;
									task();
								},
							}),
						},
					},
				},
			},
		},
	};
	vm.runInNewContext(source, context);
	const platform = Object.values(context.RTMX_COMPAT_TARGETS.kaizpatch).find(
		(value) => value.SRBXPatchPlatform,
	).SRBXPatchPlatform;
	return {
		platform,
		engine,
		localSets,
		messages,
		setTime: (value) => {
			now = value;
		},
		now: () => now,
		reflected: () => reflected,
		scheduled: () => scheduled,
		visibleListReads: () => visibleListReads,
	};
}

for (const joinedAfter of [0, 780000, Infinity]) {
	const env = fixture({ joinedAfter });
	let applied = 0;
	let failure = null;
	env.platform.scheduleWhenReady(
		() => {
			applied++;
		},
		(error) => {
			failure = error;
		},
	);
	assert.strictEqual(failure, null);
	assert.strictEqual(
		applied,
		1,
		"local scripts must be patched before any late server connection",
	);
	assert.strictEqual(
		env.now(),
		60000,
		"wait for local construction, not the server allowlist",
	);
	assert.strictEqual(env.scheduled(), 1, "apply on the client thread");
	const targets = env.platform.getRailPatchTargets();
	assert.strictEqual(targets.length, 2);
	assert.strictEqual(targets[0].engine, env.engine);
	assert.strictEqual(targets[1].engine, null);
	env.setTime(1800000);
	assert.strictEqual(
		env.platform.getRailPatchTargets()[0].engine,
		env.engine,
		"connecting later must retain the patched local engine",
	);
	assert.strictEqual(
		env.visibleListReads(),
		0,
		"never use the SMP-filtered list for renderer discovery",
	);
	assert.strictEqual(
		env.reflected(),
		1,
		"cache the field, not a stale snapshot of its models",
	);
	assert(
		env.messages.some((message) =>
			message.includes("local rail registry: models=2"),
		),
	);
}

const failed = fixture({ loadUntil: Infinity });
let failure = null;
failed.platform.scheduleWhenReady(
	() => assert.fail("unfinished models must not be patched"),
	(error) => {
		failure = error;
	},
);
assert.match(String(failure), /model construction timed out/);
assert.strictEqual(
	failed.now(),
	600000,
	"keep the bound for genuine model-construction failure",
);
assert.strictEqual(failed.scheduled(), 0);

const inaccessible = fixture({ loadUntil: 0, denyReflection: true });
failure = null;
inaccessible.platform.scheduleWhenReady(
	() => assert.fail("unavailable registry must not be accepted"),
	(error) => {
		failure = error;
	},
);
assert.match(String(failure), /reflection denied/);
assert.strictEqual(inaccessible.scheduled(), 0);
assert.strictEqual(
	inaccessible.visibleListReads(),
	0,
	"do not silently reintroduce the broken SMP fallback",
);

// Optional real Java 8/Nashorn check for Class.getDeclaredField and Java Map
// iteration. Test build products stay in .cache rather than the distribution.
const javaHome = process.argv[2];
if (javaHome) {
	const directory = path.resolve(".cache/kaiz-bootstrap-interop");
	fs.mkdirSync(directory, { recursive: true });
	const java = `import java.nio.file.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import javax.script.*;
public class RegistryInterop {
  private final Map<String, Map<String, RailSet>> allModelSetMap = new HashMap<>();
  public static final RegistryInterop INSTANCE = new RegistryInterop();
  public RegistryInterop() {
    Map<String, RailSet> rails = new HashMap<>();
    rails.put("scripted", new RailSet());
    allModelSetMap.put("ModelRail", rails);
  }
  public Object getModelList(String type) { throw new AssertionError("SMP list is empty before joining"); }
  public static class RailSet {
    public final Model model = new Model();
    public Config getConfig() { return new Config(); }
  }
  public static class Model { public final Renderer renderer = new Renderer(); }
  public static class Renderer { public ScriptEngine getScript() { return null; } }
  public static class Config {
    public final ModelSource model = new ModelSource();
    public String getName() { return "scripted"; }
  }
  public static class ModelSource { public final String rendererPath = "rail.js"; }
  public static void main(String[] args) throws Exception {
    ScriptEngine engine = new ScriptEngineManager().getEngineByName("nashorn");
    engine.eval("var Fixture = Java.type('RegistryInterop'); var NativeThread = Java.type('java.lang.Thread');"
      + "var Packages = {java:{lang:{Thread:NativeThread}},jp:{ngt:{rtm:{modelpack:{ModelPackManager:{INSTANCE:Fixture.INSTANCE,class:Fixture.class}}},ngtlib:{io:{NGTLog:{debug:function(){}}}}}}}; var RTMX_COMPAT_TARGETS = {};");
    engine.eval(new String(Files.readAllBytes(Paths.get(args[0])), StandardCharsets.UTF_8));
    Object result = engine.eval("var entry = RTMX_COMPAT_TARGETS.kaizpatch; var p = entry[Object.keys(entry)[0]].SRBXPatchPlatform; p.isReady() && p.getRailPatchTargets().length === 1 && p.getRailPatchTargets()[0].modelName === 'scripted'");
    if (!Boolean.TRUE.equals(result)) throw new AssertionError("Nashorn local registry interop failed");
    System.out.println("Kaiz bootstrap Java 8/Nashorn interop passed");
  }
}`;
	const javaFile = path.join(directory, "RegistryInterop.java");
	fs.writeFileSync(javaFile, java);
	const executable = (name) =>
		path.join(
			javaHome,
			"bin",
			name + (process.platform === "win32" ? ".exe" : ""),
		);
	for (const [command, args] of [
		[executable("javac"), ["-d", directory, javaFile]],
		[
			executable("java"),
			["-cp", directory, "RegistryInterop", path.resolve(root, file)],
		],
	]) {
		const result = spawnSync(command, args, { encoding: "utf8" });
		assert.strictEqual(
			result.status,
			0,
			result.error?.message || result.stderr || result.stdout,
		);
		if (result.stdout) process.stdout.write(result.stdout);
	}
}
console.log("Kaiz bootstrap connection-independent regression passed");
