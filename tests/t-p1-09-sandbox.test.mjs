/**
 * T-P1-09：小驴拾遗「30 秒可逆体验沙盒模式」
 * 覆盖：默认关闭、空库一键进入（幂等）、使用后一键清空零残留且真实数据不动、
 * 标记被改动不误删、空库 no-op、UI/门面/顶栏/双语接线。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, registerHooks } from "node:module";
import { resolve } from "node:path";

const require = createRequire(import.meta.url);
require("../public/lv-kit-compass.js");
if (typeof globalThis.window === "undefined") {
    globalThis.window = { __LV_KIT_CHUNKS__: globalThis.__LV_KIT_CHUNKS__ || {} };
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-sandbox-test:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-sandbox-test:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanSandboxPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    SANDBOX_STATE_FILE,
    clearSandbox,
    enterSandbox,
    isSandboxActive,
    loadSandboxState,
} = await import("../src/services/sandbox-service.ts");

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(resolve(ROOT, rel), "utf8");
const REAL_DOC_ID = "20261229210000-real001";

function makePlugin() {
    const files = new Map();
    return {
        files,
        async loadData(name) { return files.has(name) ? structuredClone(files.get(name)) : null; },
        async saveData(name, value) { files.set(name, structuredClone(value)); },
    };
}

function makeKernel() {
    const docs = new Map();
    const blockAttrs = new Map();
    let seq = 0;
    const realDoc = {
        id: REAL_DOC_ID,
        box: "nb-1",
        hpath: "/真实文章",
        title: "真实文章",
        updated: "2027-01-01 00:00:00",
        attrs: { "custom-clip-status": "reading", "custom-clip-url": "https://example.com/real" },
    };
    docs.set(REAL_DOC_ID, realDoc);

    globalThis.__gleanSandboxPost = async (route, body = {}) => {
        switch (route) {
            case "/api/query/sql": {
                const stmt = String(body.stmt ?? "");
                if (stmt.includes("id IN (")) {
                    const ids = [...stmt.matchAll(/'(\d{14}-[0-9a-z]{7})'/g)].map((match) => match[1]);
                    return { code: 0, data: [...docs.values()].filter((doc) => ids.includes(doc.id)).map((doc) => ({ id: doc.id })) };
                }
                if (/WHERE id = '[^']+' AND type = 'd'/.test(stmt)) {
                    const id = /WHERE id = '([^']+)'/.exec(stmt)?.[1];
                    const doc = docs.get(id);
                    return {
                        code: 0,
                        data: doc ? [{ id: doc.id, content: doc.title, hpath: doc.hpath, box: doc.box, updated: doc.updated }] : [],
                    };
                }
                if (stmt.includes("hpath = '") && stmt.includes("box = '")) {
                    const box = /box = '([^']+)'/.exec(stmt)?.[1];
                    const hpath = /hpath = '([^']+)'/.exec(stmt)?.[1];
                    const rows = [...docs.values()].filter((doc) => doc.box === box && doc.hpath === hpath).map((doc) => ({ id: doc.id, box: doc.box, hpath: doc.hpath }));
                    return { code: 0, data: rows };
                }
                return { code: 0, data: [] };
            }
            case "/api/filetree/getIDsByHPath":
                return {
                    code: 0,
                    data: [...docs.values()].filter((doc) => doc.box === body.notebook && doc.hpath === body.path).map((doc) => doc.id),
                };
            case "/api/filetree/createDocWithMd": {
                const id = `20270102000000-${String(++seq).padStart(7, "0")}`;
                const hpath = String(body.path || "");
                const title = hpath.split("/").filter(Boolean).pop() || "untitled";
                docs.set(id, { id, box: body.notebook, hpath, title, updated: "2027-01-02 00:00:00", attrs: {} });
                return { code: 0, data: id };
            }
            case "/api/attr/setBlockAttrs": {
                const doc = docs.get(body.id);
                if (doc) {
                    for (const [key, value] of Object.entries(body.attrs || {})) {
                        if (value === null) delete doc.attrs[key];
                        else doc.attrs[key] = value;
                    }
                } else {
                    const current = { ...(blockAttrs.get(body.id) || {}) };
                    for (const [key, value] of Object.entries(body.attrs || {})) {
                        if (value === null) delete current[key];
                        else current[key] = value;
                    }
                    blockAttrs.set(body.id, current);
                }
                return { code: 0, data: null };
            }
            case "/api/attr/getBlockAttrs": {
                const doc = docs.get(body.id);
                return { code: 0, data: doc ? { ...doc.attrs } : { ...(blockAttrs.get(body.id) || {}) } };
            }
            case "/api/attr/batchGetBlockAttrs": {
                const out = {};
                for (const id of body.ids || []) {
                    const doc = docs.get(id);
                    if (doc) out[id] = { ...doc.attrs };
                }
                return { code: 0, data: out };
            }
            case "/api/filetree/removeDocByID":
            case "/api/block/deleteBlock": {
                docs.delete(body.id);
                blockAttrs.delete(body.id);
                return { code: 0, data: null };
            }
            case "/api/block/getChildBlocks":
                return { code: 0, data: [] };
            case "/api/notebook/lsNotebooks":
                return { code: 0, data: { notebooks: [{ id: "nb-1", name: "沙盒本", closed: false }] } };
            case "/api/notebook/getNotebookConf":
                return { code: 0, data: { box: body.notebook || "nb-1", name: "沙盒本", conf: {} } };
            case "/api/filetree/getDoc": {
                const doc = docs.get(body.id);
                return { code: 0, data: doc ? { id: doc.id, title: doc.title, hPath: doc.hpath, box: doc.box } : null };
            }
            default:
                return { code: 0, data: null };
        }
    };
    return { docs, blockAttrs, realDoc };
}

function readIndex(plugin) {
    return plugin.files.get("glean-index.json");
}

test("默认关闭：未进入沙盒时零示例数据，isSandboxActive 为 false，清空为安全 no-op", async () => {
    const plugin = makePlugin();
    const kernel = makeKernel();
    try {
        assert.equal(await loadSandboxState(plugin), null);
        assert.equal(await isSandboxActive(plugin), false);
        const noNotebook = await enterSandbox(plugin, "");
        assert.equal(noNotebook.ok, false);
        assert.equal(noNotebook.needNotebook, true);
        assert.equal(kernel.docs.size, 1, "默认不应创建任何示例文档");
        const cleared = await clearSandbox(plugin);
        assert.equal(cleared.ok, true);
        assert.equal(cleared.removedDocs, 0);
        assert.ok(kernel.docs.has(REAL_DOC_ID), "真实文档不受影响");
    } finally {
        delete globalThis.__gleanSandboxPost;
    }
});

test("一键进入：创建 2 篇带读库属性的示范文章并登记沙盒状态，重复进入幂等", async () => {
    const plugin = makePlugin();
    const kernel = makeKernel();
    await plugin.saveData("glean-index.json", {
        version: 1,
        updatedAt: "2027-01-01T00:00:00.000Z",
        clips: {
            [REAL_DOC_ID]: {
                id: REAL_DOC_ID,
                title: "真实文章",
                hpath: "/真实文章",
                box: "nb-1",
                status: "reading",
                url: "https://example.com/real",
            },
        },
        candidates: {},
    });
    try {
        const first = await enterSandbox(plugin, "nb-1");
        assert.equal(first.ok, true);
        assert.equal(first.createdCount, 2);
        assert.equal(first.docIds.length, 2);
        assert.equal(kernel.docs.size, 3);
        for (const id of first.docIds) {
            const doc = kernel.docs.get(id);
            assert.ok(doc, `示范文章应存在：${id}`);
            assert.ok(doc.attrs["custom-clip-status"], "示范文章应带读库状态");
        }
        assert.equal(await isSandboxActive(plugin), true);
        assert.equal((await loadSandboxState(plugin))?.docIds.length, 2);

        const second = await enterSandbox(plugin, "nb-1");
        assert.equal(second.ok, true);
        assert.equal(second.createdCount, 0);
        assert.equal(second.skipped, true);
        assert.deepEqual([...second.docIds].sort(), [...first.docIds].sort());
        assert.equal(kernel.docs.size, 3, "重复进入不得重复建文");

        const index = readIndex(plugin);
        const clipIds = Object.keys(index.clips || {});
        assert.ok(clipIds.includes(REAL_DOC_ID), "真实读库索引不受影响");
        assert.ok(first.docIds.every((id) => clipIds.includes(id)), "示范文章进入派生索引供体验");
    } finally {
        delete globalThis.__gleanSandboxPost;
    }
});

test("一键清空零残留：删除示范文档、清理索引、清空本地状态，真实数据毫发无损", async () => {
    const plugin = makePlugin();
    const kernel = makeKernel();
    await plugin.saveData("glean-index.json", {
        version: 1,
        updatedAt: "2027-01-01T00:00:00.000Z",
        clips: {
            [REAL_DOC_ID]: {
                id: REAL_DOC_ID,
                title: "真实文章",
                hpath: "/真实文章",
                box: "nb-1",
                status: "reading",
                url: "https://example.com/real",
            },
        },
        candidates: {},
    });
    try {
        const entered = await enterSandbox(plugin, "nb-1");
        assert.equal(entered.ok, true);
        const cleared = await clearSandbox(plugin);
        assert.equal(cleared.ok, true);
        assert.equal(cleared.removedDocs, 2);
        assert.equal(cleared.residual, 0);
        assert.deepEqual(cleared.warnings, []);
        assert.deepEqual([...kernel.docs.keys()], [REAL_DOC_ID], "只应剩真实文档");
        assert.equal(kernel.realDoc.attrs["custom-clip-status"], "reading");
        assert.equal(plugin.files.get(SANDBOX_STATE_FILE) ?? null, null, "清空后本地状态必须归零");
        assert.equal(await isSandboxActive(plugin), false);

        const index = readIndex(plugin);
        const clipIds = Object.keys(index.clips || {});
        assert.deepEqual(clipIds, [REAL_DOC_ID], "派生索引中的沙盒条目必须一并清掉");
        assert.equal(index.clips[REAL_DOC_ID].status, "reading");

        const again = await clearSandbox(plugin);
        assert.equal(again.ok, true);
        assert.equal(again.removedDocs, 0);
    } finally {
        delete globalThis.__gleanSandboxPost;
    }
});

test("安全边界：状态文件被篡改指向真实文档时绝不误删，只清其余沙盒文档并给出提示", async () => {
    const plugin = makePlugin();
    const kernel = makeKernel();
    try {
        const entered = await enterSandbox(plugin, "nb-1");
        assert.equal(entered.ok, true);
        const state = await loadSandboxState(plugin);
        // 模拟状态文件被篡改：把一篇真实文档混进登记列表；真实文档不在示范标题白名单内。
        await plugin.saveData(SANDBOX_STATE_FILE, {
            ...state,
            docIds: [...state.docIds, REAL_DOC_ID],
        });

        const cleared = await clearSandbox(plugin);
        assert.equal(cleared.removedDocs, 2);
        assert.equal(cleared.residual, 0);
        assert.ok(cleared.warnings.some((warning) => warning.includes("非沙盒示范文档")));
        assert.equal(kernel.docs.has(REAL_DOC_ID), true, "状态被篡改也绝不删除真实文档");
        assert.equal(kernel.docs.size, 1, "两篇沙盒示范文档应已删除");
        assert.equal(await isSandboxActive(plugin), false);
    } finally {
        delete globalThis.__gleanSandboxPost;
    }
});

test("UI、门面、顶栏与双语接线：空库一键进入、顶栏常驻一键清空、词条对齐且英文无中文", () => {
    const dock = read("src/ui/DockPanel.svelte");
    assert.match(dock, /data-testid="sandbox-enter"/);
    assert.match(dock, /data-testid="sandbox-enter-mobile"/);
    assert.match(dock, /data-testid="sandbox-active-banner"/);
    assert.match(dock, /data-testid="sandbox-clear"/);
    assert.match(dock, /facade\.enterExperienceSandbox/);
    assert.match(dock, /facade\.clearExperienceSandbox/);
    assert.match(dock, /facade\.isSandboxActive/);
    assert.match(dock, /handleClearSandbox/);


    const index = read("src/index.ts");
    assert.match(index, /syncSandboxTopbar/);
    assert.match(index, /clearSandboxFromTopbar/);
    assert.match(index, /data-glean-sandbox-clear/);
    assert.match(index, /addTopBar\([\s\S]{0,260}iconGleanTrash/);

    const types = read("src/types.ts");
    assert.match(types, /isSandboxActive\?/);
    assert.match(types, /enterExperienceSandbox\?/);
    assert.match(types, /clearExperienceSandbox\?/);

    const sandboxService = read("src/services/sandbox-service.ts");
    assert.match(sandboxService, /SANDBOX_STATE_FILE = "glean-sandbox\.json"/);
    assert.match(sandboxService, /SANDBOX_DOC_TITLES = new Set/);
    assert.equal(read("src/services/starter-service.ts").includes("sandbox"), false, "不改动共享 starter 服务，避免分包体积增长");
    assert.equal(read("src/domain/schema.ts").includes("sandbox"), false, "不改动共享 schema，避免分包体积增长");

    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
    for (const key of [
        "sandbox.enter",
        "sandbox.enterTitle",
        "sandbox.enterDesc",
        "sandbox.activeBanner",
        "sandbox.clear",
        "sandbox.clearing",
        "sandbox.entered",
        "sandbox.cleared",
        "sandbox.failed",
        "sandbox.clearFailed",
        "sandbox.topbarClear",
    ]) {
        assert.ok(typeof zh[key] === "string" && zh[key].trim().length > 0, `zh 缺 ${key}`);
        assert.ok(typeof en[key] === "string" && en[key].trim().length > 0, `en 缺 ${key}`);
        assert.equal(/[\u3400-\u9fff]/.test(en[key]), false, `en.${key} 含中文`);
    }
});
