import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-ns-test:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-ns-test:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = async () => ({ code: 0, data: [] }); export const getFrontend = () => 'desktop'; export class Plugin {}; export class Dialog {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    GLEAN_CHUNK_REGISTRY_PREFIX,
    gleanChunkDomId,
    gleanChunkRegistryKey,
    invalidateGleanChunk,
    loadGleanChunk,
} = await import("../src/libs/chunk-loader.ts");

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

test("Wave4: glean chunk-loader 专属 __lvChunks 前缀 + 既有 lv-glean-chunk DOM id 收口", () => {
    assert.equal(GLEAN_CHUNK_REGISTRY_PREFIX, "siyuan-glean:");
    assert.equal(gleanChunkRegistryKey("settings"), "siyuan-glean:settings");
    assert.equal(gleanChunkDomId("js", "settings"), "lv-glean-chunk-js-settings");
    assert.equal(gleanChunkDomId("css", "settings"), "lv-glean-chunk-css-settings");
    const loader = read("src/libs/chunk-loader.ts");
    assert.ok(!loader.includes("lv-chunk-js-${name}"), "拾遗 DOM id 不得回退裸 lv-chunk-js-* 命名");
    assert.ok(!loader.includes("lv-chunk-css-${name}"), "拾遗 DOM id 不得回退裸 lv-chunk-css-* 命名");
    assert.ok(loader.includes('gleanChunkDomId("js", name)'), "loader 应以专属 DOM id helper 构造 js 节点 id");
    assert.ok(loader.includes('gleanChunkDomId("css", name)'), "loader 应以专属 DOM id helper 构造 css 节点 id");
    const chunkDir = join(ROOT, "src", "chunks");
    const files = readdirSync(chunkDir).filter((f) => f.endsWith(".ts"));
    for (const file of files) {
        const key = file.replace(/\.ts$/, "");
        const source = readFileSync(join(chunkDir, file), "utf8");
        assert.ok(source.includes(`["siyuan-glean:${key}"]`), `${file} 必须以 siyuan-glean:${key} 注册`);
        assert.ok(!source.includes(`["${key}"] =`), `${file} 不得再写裸键 ${key}`);
    }
});

test("Wave4 跨插件：glean 加载/失效只操作 siyuan-glean: 键，不覆盖或误删闪卡/考试/人脉裸键", async () => {
    const prevWin = globalThis.window;
    const foreignLibs = { shared: ["cards-only"] };
    const foreignHub = { marker: "cards-hub" };
    const foreignSettings = { marker: "foreign-settings" };
    globalThis.window = {
        location: { protocol: "http:", pathname: "/stage/build/app/" },
        __lvChunks: { libs: foreignLibs, hub: foreignHub, settings: foreignSettings },
    };
    try {
        const fakeMount = { mount: () => ({ destroy() {} }) };
        let sawPrefillBeforeScript = "unset";
        const mod = await loadGleanChunk("settings", {
            baseCandidates: ["/plugins/siyuan-glean/"],
            scriptInjector: async (name) => {
                // loader 在脚本执行前只清理自己前缀的未验证预置；裸键保持他人所有。
                sawPrefillBeforeScript = Object.prototype.hasOwnProperty.call(globalThis.window.__lvChunks, "siyuan-glean:settings");
                assert.equal(globalThis.window.__lvChunks.settings, foreignSettings);
                globalThis.window.__lvChunks["siyuan-glean:" + name] = fakeMount;
            },
            cssInjector: () => {},
        });
        assert.equal(sawPrefillBeforeScript, false);
        assert.equal(mod, fakeMount);
        assert.equal(globalThis.window.__lvChunks["siyuan-glean:settings"], fakeMount);
        assert.equal(globalThis.window.__lvChunks.settings, foreignSettings);
        assert.equal(globalThis.window.__lvChunks.libs, foreignLibs);
        assert.equal(globalThis.window.__lvChunks.hub, foreignHub);

        invalidateGleanChunk("settings");
        assert.equal(globalThis.window.__lvChunks["siyuan-glean:settings"], undefined);
        assert.equal(globalThis.window.__lvChunks.settings, foreignSettings);
        assert.equal(globalThis.window.__lvChunks.libs, foreignLibs);
        assert.equal(globalThis.window.__lvChunks.hub, foreignHub);
    } finally {
        if (prevWin === undefined) delete globalThis.window;
        else globalThis.window = prevWin;
    }
});
