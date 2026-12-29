import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(resolve(root, rel), "utf8");

const BRIDGE_GLOBALS = [
    "__lvGleanSvelte",
    "__lvGleanSvelteInternalClient",
    "__lvGleanSvelteInitOperations",
    "__lvGleanSvelteReactivity",
];

test("懒分包共享 Svelte 运行时桥：构建外置、宿主全局暴露、加载器与预览 fixture 同步", () => {
    const vite = read("vite.config.ts");
    const index = read("src/index.ts");
    const loader = read("src/libs/chunk-loader.ts");
    const fixture = read("scripts/visual/fixtures/main.mjs");

    for (const moduleId of ["svelte", "svelte/internal/client", "svelte/internal/init-operations", "svelte/reactivity"]) {
        assert.ok(vite.includes(`"${moduleId}"`), `vite.config.ts 缺失 Svelte 外置模块 ${moduleId}`);
    }
    for (const externalId of ["lv-glean-svelte", "lv-glean-svelte-internal-client", "lv-glean-svelte-init-operations", "lv-glean-svelte-reactivity"]) {
        assert.ok(vite.includes(`"${externalId}"`), `vite.config.ts 缺失 Svelte 外置全局映射 ${externalId}`);
    }
    for (const key of BRIDGE_GLOBALS) {
        assert.ok(index.includes(key), `src/index.ts 缺失 Svelte 运行时全局 ${key}`);
        assert.ok(loader.includes(key), `src/libs/chunk-loader.ts 缺失 Svelte 运行时全局声明 ${key}`);
        assert.ok(fixture.includes(key), `scripts/visual/fixtures/main.mjs 缺失 Svelte 运行时全局 ${key}`);
    }
});

test("dist/chunks 中的懒分包不再内嵌 Svelte 运行时，改为读取宿主全局桥", () => {
    const distDir = resolve(root, "dist");
    if (!existsSync(distDir)) {
        if (process.env.GLEAN_REQUIRE_DIST === "1") {
            assert.fail("dist/ 缺失，无法校验 Svelte 运行时桥（请先执行 pnpm build）");
        }
        return;
    }
    const chunks = readdirSync(resolve(distDir, "chunks")).filter((name) => name.endsWith(".js")).sort();
    assert.ok(chunks.length >= 15, `dist/chunks 懒分包数量异常：${chunks.length}`);
    for (const file of chunks) {
        const js = readFileSync(resolve(distDir, "chunks", file), "utf8");
        assert.ok(js.includes("__lvGleanSvelte"), `${file} 必须读取宿主 __lvGleanSvelte 桥`);
        assert.ok(js.includes("__lvGleanSvelteInternalClient"), `${file} 必须读取宿主 __lvGleanSvelteInternalClient 桥`);
        assert.ok(!/invalid_bundler_config|firstChild_getter/.test(js), `${file} 不应内嵌 Svelte 客户端运行时`);
    }
    const index = readFileSync(resolve(distDir, "index.js"), "utf8");
    for (const key of BRIDGE_GLOBALS) {
        assert.ok(index.includes(key), `dist/index.js 缺少 Svelte 运行时全局 ${key}`);
    }
});
