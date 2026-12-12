const fs = require("fs"),
	path = require("path"),
	vm = require("vm"),
	assert = require("assert");
const { spawnSync } = require("child_process");
const base = "dist/assets/minecraft/scripts/superrailbuilderx/";
const changes = fs.readFileSync(base + "SRBXRailChanges.js", "utf8");
const session = fs
	.readFileSync(base + "SRBXRailProtectionSession.js", "utf8")
	.replace(/^var (NGTLog|System) = Packages[^;]+;/gm, "");
const targetDir =
	"dist/assets/minecraft/__targets__/kaizpatch/scripts/superrailbuilderx/";
const targetPath = fs
	.readdirSync(targetDir)
	.find((n) => /^SRBXApiCompat.*compat.js$/.test(n));
const target = fs.readFileSync(targetDir + targetPath, "utf8");
const mark = /SRBXApiCompat.markCoreDirty = (function[\s\S]*?\n[ \t]*});/.exec(
	target,
);
assert(mark, "compiled Kaiz write hook missing");
// RTMX includes libraries inside loader functions. CommonJS require() would hide
// separate class copies through its module cache, so exercise the emitted JS.
const script = `
function check(value, message) { if (!value) throw new Error(message); }
var clock = 0, logs = [], protectedCores = [];
var System = { nanoTime: function () { return ++clock; } };
var NGTLog = { debug: function (message) { logs.push(message); } };
var SRBXRailProtection = {
 protect: function (core) { if (core.live) protectedCores.push(core); },
 removeDeleted: function (core) { if (!core.live) core.cleaned = true; }
};
${changes}
var globalCollector = SRBXRailChanges;
function loadCompat() {
 ${changes}
 return {
  collector: SRBXRailChanges,
  mark: ${mark[1]},
  remove: function (core) { SRBXRailChanges.remove(core); }
 };
}
var kaiz = loadCompat(), helper = loadCompat();
check(globalCollector !== kaiz.collector, 'fixture must have separate class copies');
${session}
var first = { id:1, live:true, func_70296_d:function(){} };
var second = { id:2, live:true, func_70296_d:function(){} };
var untouched = { id:3, live:true };
check(SRBXRailProtectionSession.run({}, function () {
 kaiz.mark(first); helper.mark(second); kaiz.mark(first); return 'ok';
}, 'builder1') === 'ok', 'operation result changed');
check(protectedCores.length === 2 && protectedCores[0] === first && protectedCores[1] === second,
 'successful generation recorded changed=0 across compat/global scopes');
check(logs[0].indexOf('changed=2') >= 0, 'diagnostic must report generated cores');
check(protectedCores.indexOf(untouched) < 0, 'untouched existing rail protected');
globalCollector.begin();
kaiz.mark(first);
// A later include must not reset an active request stack.
${changes}
helper.mark(second);
var collected = SRBXRailChanges.finish();
check(collected.changed.length === 2, 'duplicate include discarded active records');
globalCollector.begin(); kaiz.mark(first);
helper.collector.begin(); helper.mark(second);
check(globalCollector.finish().changed[0] === second, 'nested request state lost');
check(kaiz.collector.finish().changed[0] === first, 'outer request state lost');
first.live = false;
SRBXRailProtectionSession.run({}, function () { helper.remove(first); }, 'builder1');
check(first.cleaned, 'removed core not forwarded across scopes');
`;
vm.runInNewContext(script);
console.log(
	"Built Kaiz scope regression: generation, multiple loaders, reload, nesting and removal passed",
);
const javaHome = process.env.JAVA8_HOME;
if (javaHome) {
	const dir = path.resolve(".cache/rail-protection-scope");
	fs.mkdirSync(dir, { recursive: true });
	fs.writeFileSync(path.join(dir, "scope.js"), script);
	const exe = (n) =>
		path.join(
			javaHome,
			"bin",
			n + (process.platform === "win32" ? ".exe" : ""),
		);
	for (const [tool, args] of [
		["javac", ["-d", dir, "tests/srbx_patch/RailChangesScopeFixture.java"]],
		[
			"java",
			["-cp", dir, "RailChangesScopeFixture", path.join(dir, "scope.js")],
		],
	]) {
		const result = spawnSync(exe(tool), args, { encoding: "utf8" });
		if (result.error) throw result.error;
		assert.equal(result.status, 0, result.stdout + result.stderr);
		if (result.stdout) process.stdout.write(result.stdout);
	}
} else console.log("Java 8 scope checks skipped: set JAVA8_HOME to run");
