// T-W3-03 尾项：小驴拾遗确定性 package.zip（SOURCE_DATE_EPOCH + CalVer monotonic mtime）与 CI/发布接线守卫。
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
const viteSource = read("vite.config.ts");
const packageJson = JSON.parse(read("package.json"));

function loadResolver() {
    const match = viteSource.match(/function resolveReleaseZipMtime\(\): Date \{[\s\S]*?\n\}/);
    assert.ok(match, "resolveReleaseZipMtime not found");
    const js = match[0].replace(/\): Date \{/, ") {").replace(/: Date(\s|;)/g, "$1");
    const context = {
        Date,
        process: { env: {} },
        pluginManifest: { version: "2026.12.71" },
    };
    vm.createContext(context);
    return { resolver: vm.runInContext(`${js}\nresolveReleaseZipMtime`, context), context };
}

test("T-W3-03 glean: resolver 锁定 CalVer lastDay + (patch-lastDay)*2s 与 SOURCE_DATE_EPOCH 优先", () => {
    const { resolver, context } = loadResolver();
    const at = (version, epoch) => {
        context.pluginManifest.version = version;
        context.process.env.SOURCE_DATE_EPOCH = epoch;
        return resolver().toISOString();
    };
    assert.equal(at("2026.12.31"), "2026-12-31T12:00:00.000Z");
    assert.equal(at("2026.12.32"), "2026-12-31T12:00:02.000Z");
    assert.equal(at("2026.12.60"), "2026-12-31T12:00:58.000Z");
    assert.equal(at("2026.12.61"), "2026-12-31T12:01:00.000Z");
    assert.equal(at("2026.12.100"), "2026-12-31T12:02:18.000Z");
    assert.equal(at("2026.11.61"), "2026-11-30T12:01:02.000Z");
    assert.equal(at("2026.2.100"), "2026-02-28T12:02:24.000Z");
    assert.equal(at("2027.1.1"), "2027-01-01T12:00:00.000Z");
    assert.equal(at("2026.12.61", "1700000000"), "2023-11-14T22:13:20.000Z");
});

test("T-W3-03 glean: deterministicZipPack 固定 RELEASE_ZIP_MTIME、排序条目、level 9、无 Date.now", () => {
    assert.ok(viteSource.includes("const RELEASE_ZIP_MTIME = resolveReleaseZipMtime();"));
    assert.ok(viteSource.includes("function deterministicZipPack("));
    assert.ok(viteSource.includes("date: RELEASE_ZIP_MTIME"));
    assert.ok(viteSource.includes("readdirSync(dir).sort()"));
    assert.ok(viteSource.includes('compression: "DEFLATE"'));
    assert.ok(viteSource.includes("compressionOptions: { level: 9 }"));
    assert.ok(!viteSource.includes("Date.now()"));
});

test("T-W3-03 glean: release zip-from-dist false，preflight 不用 Info-ZIP 覆盖 package.zip", () => {
    const release = read(".github/workflows/release.yml");
    assert.match(release, /zip-from-dist:\s*false/);
    assert.doesNotMatch(release, /zip-from-dist:\s*true/);
    const preflight = read(".github/workflows/linux-zip-preflight.yml");
    assert.doesNotMatch(preflight, /\bzip\s+-r\b/);
    assert.match(preflight, /pnpm run build/);
});

test("T-W3-03 glean: repro:audit 双构建审计脚本已接入 package.json 与 CI post-test", () => {
    assert.equal(packageJson.scripts["repro:audit"], "node scripts/reproducible-build-audit.cjs");
    const script = read("scripts/reproducible-build-audit.cjs");
    assert.match(script, /for \(let round = 1; round <= 2; round \+= 1\)/);
    assert.ok(script.includes("dist/index.js"));
    assert.ok(script.includes("dist/index.css"));
    assert.ok(script.includes("package.zip"));
    assert.match(script, /createHash\(['"]sha256['"]\)/);
    const ci = read(".github/workflows/ci.yml");
    assert.match(ci, /post-test-commands:[\s\S]*pnpm run repro:audit/);
});
