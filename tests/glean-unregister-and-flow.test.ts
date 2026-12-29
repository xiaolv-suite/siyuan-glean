import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";
import { compile } from "svelte/compiler";

const apiStub = `
export const getBlockAttrs = (...args) => globalThis.__gleanUnregisterApi.getBlockAttrs(...args);
export const batchGetBlockAttrs = (...args) => globalThis.__gleanUnregisterApi.batchGetBlockAttrs(...args);
export const setBlockAttrs = (...args) => globalThis.__gleanUnregisterApi.setBlockAttrs(...args);
export const querySql = (...args) => globalThis.__gleanUnregisterApi.querySql(...args);
export const exportMdContent = (...args) => globalThis.__gleanUnregisterApi.exportMdContent(...args);
export const createDocWithMd = (...args) => globalThis.__gleanUnregisterApi.createDocWithMd(...args);
export const moveDocs = (...args) => globalThis.__gleanUnregisterApi.moveDocs(...args);
export const removeDoc = (...args) => globalThis.__gleanUnregisterApi.removeDoc(...args);
export const listHighlightBlocks = (...args) => globalThis.__gleanUnregisterApi.listHighlightBlocks(...args);
export const listHighlightDocuments = (...args) => globalThis.__gleanUnregisterApi.listHighlightDocuments(...args);
export const listCrossDocSiyuanComments = (...args) => globalThis.__gleanUnregisterApi.listCrossDocSiyuanComments(...args);
export const getHighlightBlocks = (...args) => globalThis.__gleanUnregisterApi.getHighlightBlocks(...args);
export const deleteBlock = (...args) => globalThis.__gleanUnregisterApi.deleteBlock(...args);
export const updateBlock = (...args) => globalThis.__gleanUnregisterApi.updateBlock(...args);
export const getBlockKramdown = (...args) => globalThis.__gleanUnregisterApi.getBlockKramdown(...args);
export const findBlockIdByTextInDoc = (...args) => globalThis.__gleanUnregisterApi.findBlockIdByTextInDoc(...args);
export const newNodeId = () => "20261127000000-newid01";
export const isKernelRequestError = (error) => Boolean(error && typeof error.kind === "string" && typeof error.route === "string" && typeof error.retryable === "boolean");
export const kernelErrorKind = (error) => {
    const kind = error && error.kind;
    return ["permission", "network", "timeout", "protocol", "kernel", "aborted", "superseded"].includes(kind) ? kind : "kernel";
};
`;

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-unregister-test:siyuan", shortCircuit: true };
        const parent = context.parentURL ?? "";
        if (specifier === "../api/client" && (parent.endsWith("/clip-store.ts") || parent.endsWith("/lifecycle-service.ts") || parent.endsWith("/highlights.ts"))) {
            return { url: `data:text/javascript,${encodeURIComponent(apiStub)}`, shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-unregister-test:siyuan") {
            return {
                format: "module",
                source: "export const showMessage = (msg) => msg; export const getFrontend = () => 'desktop'; export const openTab = () => {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { ATTR, parseClipAttrs, serializePatch } = await import("../src/domain/schema.ts");
const { inspectCandidate } = await import("../src/domain/candidate-policy.ts");
const { openTargetForCarrier } = await import("../src/domain/carrier.ts");
const { buildHighlightFlashcardPayload } = await import("../src/domain/highlight-pipeline.ts");
const { isKnownClipDocId, loadIndex } = await import("../src/services/index-store.ts");
const {
    buildUnregisterClipInfo,
    captureClip,
    captureDocument,
    listUnregisteredDocs,
    markHighlightCarded,
    reconcileIndex,
    unregisterClip,
} = await import("../src/services/clip-store.ts");
const { archiveMoveDoc, docHostContext, purgeDoc, recycleDoc } = await import("../src/services/lifecycle-service.ts");
const { listDocHighlights } = await import("../src/services/highlights.ts");
const { dispatchHighlightToFlashcard } = await import("../src/services/highlight-pipeline-service.ts");
const { initGleanBridgeCallerProof, clearGleanBridgeCallerProof } = await import("../src/services/bridge-caller-proof.ts");

const root = resolve(import.meta.dirname, "..");

function createHarness() {
    const docs = new Map<string, { id: string; content: string; hpath: string; box: string; path: string; updated: string; tag?: string }>();
    const attrs = new Map<string, Record<string, string>>();
    const markdowns = new Map<string, string>();
    const blocks = new Map<string, Array<{ id: string; root_id: string; box: string; type: string; content: string; markdown: string; ial: string }>>();
    const saved = new Map<string, unknown>();
    let removedCount = 0;
    let movedCount = 0;
    let createdCounter = 10;

    const plugin = {
        loaded: true,
        async loadData(name: string) {
            return structuredClone(saved.get(name) ?? null);
        },
        async saveData(name: string, value: unknown) {
            saved.set(name, structuredClone(value));
        },
    };

    const serializeIal = (map: Record<string, string>): string => {
        const entries = Object.entries(map).map(([k, v]) => `${k}="${String(v).replace(/"/g, "&quot;")}"`);
        return `{: ${entries.join(" ")}}`;
    };

    (globalThis as Record<string, unknown>).__gleanUnregisterApi = {
        async getBlockAttrs(id: string) {
            return { ...(attrs.get(id) ?? {}) };
        },
        async batchGetBlockAttrs(ids: string[]) {
            return ids
                .filter((id) => docs.has(id) || attrs.has(id))
                .map((id) => ({ id, attrs: { ...(attrs.get(id) ?? {}) } }));
        },
        async setBlockAttrs(id: string, patch: Record<string, string | null>) {
            const next = { ...(attrs.get(id) ?? {}) };
            for (const [k, v] of Object.entries(patch)) {
                if (v === null) delete next[k];
                else next[k] = v;
            }
            attrs.set(id, next);
            // Update block IAL if this is a child block
            for (const list of blocks.values()) {
                const hit = list.find((b) => b.id === id);
                if (hit) hit.ial = serializeIal(next);
            }
        },
        async exportMdContent(id: string) {
            return { hPath: docs.get(id)?.hpath ?? "", content: markdowns.get(id) ?? "" };
        },
        async createDocWithMd(box: string, hpath: string, markdown: string) {
            createdCounter += 1;
            const id = `202611270000${String(createdCounter).padStart(2, "0")}-host001`;
            docs.set(id, { id, content: hpath.split("/").at(-1) || "", hpath, box, path: `${hpath}.sy`, updated: "20261127000000" });
            attrs.set(id, {});
            markdowns.set(id, markdown);
            return id;
        },
        async moveDocs(fromPaths: string[], _box: string, toPath: string) {
            movedCount += 1;
            const targetFolder = toPath === "/" ? "" : toPath.replace(/\.sy$/, "");
            for (const doc of docs.values()) {
                if (fromPaths.includes(doc.path)) {
                    const name = doc.hpath.split("/").at(-1) || doc.content;
                    doc.hpath = targetFolder ? `${targetFolder}/${name}` : `/${name}`;
                    doc.path = `${doc.hpath}.sy`;
                }
            }
        },
        async removeDoc(_box: string, path: string) {
            removedCount += 1;
            for (const [id, doc] of docs.entries()) {
                if (doc.path === path) {
                    docs.delete(id);
                    attrs.delete(id);
                }
            }
        },
        async querySql(stmt: string) {
            if (stmt.includes("WHERE type = 'd' AND id =") || stmt.includes("WHERE id =")) {
                const id = /id = '([^']+)'/.exec(stmt)?.[1];
                const doc = id ? docs.get(id) : undefined;
                return doc ? [structuredClone(doc)] : [];
            }
            if (stmt.includes("WHERE type = 'd' AND box =") && stmt.includes("AND hpath =")) {
                const box = /box = '([^']+)'/.exec(stmt)?.[1];
                const hpath = /hpath = '([^']+)'/.exec(stmt)?.[1];
                return [...docs.values()].filter((d) => d.box === box && d.hpath === hpath).map((d) => structuredClone(d));
            }
            if (stmt.includes("id IN (")) {
                const ids = [...stmt.matchAll(/'([^']+)'/g)].map((m) => m[1]);
                return ids.filter((id) => docs.has(id)).map((id) => structuredClone(docs.get(id)!));
            }
            if (/join\s+attributes\s+a/i.test(stmt) && stmt.includes(ATTR.url)) {
                return [...docs.values()]
                    .filter((d) => Boolean(attrs.get(d.id)?.[ATTR.url]))
                    .map((d) => {
                        const ial = attrs.get(d.id) ?? {};
                        return {
                            ...structuredClone(d),
                            url: ial[ATTR.url] ?? "",
                            status: ial[ATTR.status] ?? "",
                            unregistered: ial[ATTR.unregistered] ?? "",
                        };
                    });
            }
            if (stmt.includes(ATTR.unregistered)) {
                return [...docs.values()]
                    .filter((d) => Boolean(attrs.get(d.id)?.[ATTR.unregistered]))
                    .map((d) => structuredClone(d));
            }
            if (stmt.includes("custom-clip-status")) {
                return [...docs.values()]
                    .filter((d) => {
                        const ial = attrs.get(d.id) ?? {};
                        return Boolean(ial[ATTR.status] || (stmt.includes(ATTR.url) && ial[ATTR.url]));
                    })
                    .map((d) => structuredClone(d));
            }
            if (stmt.includes("box IN (")) {
                const boxes = [...(stmt.match(/box IN \(([^)]+)\)/)?.[1].matchAll(/'([^']+)'/g) ?? [])].map((m) => m[1]);
                return [...docs.values()].filter((d) => boxes.includes(d.box)).map((d) => structuredClone(d));
            }
            if (stmt.includes("tag LIKE")) {
                return [...docs.values()].filter((d) => (d.tag ?? "").includes("剪藏")).map((d) => structuredClone(d));
            }
            return [];
        },
        async listHighlightDocuments(ids: string[]) {
            return ids.filter((id) => docs.has(id)).map((id) => structuredClone(docs.get(id)!));
        },
        async listHighlightBlocks(ids: string[]) {
            const out: Array<{ id: string; root_id: string; box: string; type: string; content: string; markdown: string; ial: string }> = [];
            for (const id of ids) {
                for (const b of blocks.get(id) ?? []) out.push(structuredClone(b));
            }
            return out;
        },
        async listCrossDocSiyuanComments() { return []; },
        async getHighlightBlocks() { return []; },
        async deleteBlock() {},
        async updateBlock() {},
        async getBlockKramdown() { return ""; },
        async findBlockIdByTextInDoc() { return ""; },
    };

    function addDoc(
        id: string,
        ial: Record<string, string>,
        opts: { title?: string; hpath?: string; box?: string; markdown?: string; tag?: string } = {},
    ) {
        const title = opts.title ?? "测试文章";
        const hpath = opts.hpath ?? `/${title}`;
        const box = opts.box ?? "box-main";
        docs.set(id, { id, content: title, hpath, box, path: `${hpath}.sy`, updated: "20261127000000", tag: opts.tag ?? "" });
        attrs.set(id, { ...ial });
        markdowns.set(id, opts.markdown ?? "# 正文\n\n完整正文内容");
    }

    function addHighlight(docId: string, blockId: string, text: string, blockAttrs: Record<string, string> = {}) {
        const mergedAttrs = { "custom-clip-highlight": "true", "custom-clip-hl-color": "yellow", ...blockAttrs };
        attrs.set(blockId, mergedAttrs);
        const list = blocks.get(docId) ?? [];
        list.push({
            id: blockId,
            root_id: docId,
            box: docs.get(docId)?.box ?? "box-main",
            type: "b",
            content: text,
            markdown: `> ${text}`,
            ial: serializeIal(mergedAttrs),
        });
        blocks.set(docId, list);
    }

    return {
        plugin,
        docs,
        attrs,
        markdowns,
        blocks,
        saved,
        addDoc,
        addHighlight,
        removedCount: () => removedCount,
        movedCount: () => movedCount,
    };
}

test("schema 与 candidate-policy 支持 custom-clip-unregistered 并阻止候选自动复活", () => {
    assert.equal(ATTR.unregistered, "custom-clip-unregistered");
    assert.equal(ATTR.gleanCarded, "custom-lv-glean-carded");

    const parsed = parseClipAttrs({ [ATTR.unregistered]: "true", [ATTR.url]: "https://example.com/a" });
    assert.equal(parsed.unregistered, true);
    assert.deepEqual(serializePatch({ unregistered: true }), { [ATTR.unregistered]: "true" });
    assert.deepEqual(serializePatch({ unregistered: null }), { [ATTR.unregistered]: null });
    assert.deepEqual(serializePatch({ unregistered: false }), { [ATTR.unregistered]: null });

    const suppressed = inspectCandidate({
        ial: { [ATTR.url]: "https://example.com/a", [ATTR.unregistered]: "true" },
        markdown: "- [https://example.com/a](https://example.com/a)",
    });
    assert.equal(suppressed.unregistered, true);
    assert.equal(suppressed.eligible, false);

    const allowed = inspectCandidate({
        ial: { [ATTR.url]: "https://example.com/a" },
    });
    assert.equal(allowed.unregistered, false);
    assert.equal(allowed.eligible, true);
});

test("unregisterClip 仅清除 status 与索引，绝不伤正文/进度/高亮/快照，且默认抑制候选复活", async () => {
    const h = createHarness();
    const docId = "20261127000001-clip001";
    const hlId = "20261127000002-hl00001";
    const body = "# 深度阅读\n\n原文内容一字不改。\n\n> 重要摘录";
    const readingPos = JSON.stringify({ version: 1, blockId: hlId, offset: 120, at: "2026-11-26T10:00:00.000Z" });
    h.addDoc(docId, {
        [ATTR.status]: "reading",
        [ATTR.url]: "https://example.com/article",
        [ATTR.site]: "example.com",
        [ATTR.author]: "作者甲",
        [ATTR.readingPosition]: readingPos,
        [ATTR.readPoint]: hlId,
        [ATTR.readMinutes]: "14",
        [ATTR.snapshot]: "assets/snapshot-20261127.html",
        [ATTR.words]: "1200",
        [ATTR.minutes]: "3",
        [ATTR.priority]: "5",
        [ATTR.rating]: "4",
        [ATTR.favorite]: "true",
    }, { title: "深度阅读", hpath: "/阅读/深度阅读", markdown: body });
    h.addHighlight(docId, hlId, "重要摘录");

    await reconcileIndex(h.plugin as never, { anchorNotebooks: ["box-main"] } as never);
    assert.equal(isKnownClipDocId(docId), true);

    const preInfo = await buildUnregisterClipInfo(docId);
    assert.equal(preInfo?.title, "深度阅读");
    assert.equal(preInfo?.hasReadingProgress, true);
    assert.equal(preInfo?.readMinutes, 14);

    const res = await unregisterClip(h.plugin as never, docId);
    assert.equal(res.unregistered, true);
    assert.equal(res.attrs.status, undefined);
    assert.equal(res.attrs.unregistered, true);

    // 1) 文档与正文、阅读进度、断点、时长、快照、高亮块完全保留
    assert.equal(h.removedCount(), 0);
    assert.equal(h.movedCount(), 0);
    assert.equal(h.docs.has(docId), true);
    assert.equal(h.markdowns.get(docId), body);
    const raw = h.attrs.get(docId)!;
    assert.equal(raw[ATTR.status], undefined);
    assert.equal(raw[ATTR.unregistered], "true");
    assert.equal(raw[ATTR.url], "https://example.com/article");
    assert.equal(raw[ATTR.readingPosition], readingPos);
    assert.equal(raw[ATTR.readPoint], hlId);
    assert.equal(raw[ATTR.readMinutes], "14");
    assert.equal(raw[ATTR.snapshot], "assets/snapshot-20261127.html");
    assert.equal((await listDocHighlights(docId)).length, 1);

    // 2) clips 索引与 knownClipDocIds 已清理，且不复活为 candidate
    assert.equal(isKnownClipDocId(docId), false);
    const indexAfter = await loadIndex(h.plugin as never);
    assert.equal(indexAfter.clips[docId], undefined);
    assert.equal(indexAfter.candidates[docId], undefined);

    // 3) 即使全量对账也不会复活回候选列表，但可在「已移出文档」列表查到
    const reconciled = await reconcileIndex(h.plugin as never, { anchorNotebooks: ["box-main"] } as never);
    assert.equal(reconciled.clips[docId], undefined);
    assert.equal(reconciled.candidates[docId], undefined);
    const unregisteredList = await listUnregisteredDocs();
    assert.equal(unregisteredList.length, 1);
    assert.equal(unregisteredList[0].id, docId);
    assert.equal(unregisteredList[0].hasReadingProgress, true);
});

test("unregisterClip allowCandidate=true 时允许重新进入候选；对称重新入库无损恢复", async () => {
    const h = createHarness();
    const docId = "20261127000010-clip002";
    const hlId = "20261127000011-hl00002";
    const readingPos = JSON.stringify({ version: 1, blockId: hlId, offset: 80, at: "2026-11-26T11:00:00.000Z" });
    h.addDoc(docId, {
        [ATTR.status]: "later",
        [ATTR.url]: "https://example.com/allow-candidate",
        [ATTR.readingPosition]: readingPos,
        [ATTR.readPoint]: hlId,
        [ATTR.readMinutes]: "9",
        [ATTR.snapshot]: "assets/keep.html",
    }, { title: "可重入候选文章", hpath: "/阅读/可重入候选文章" });
    h.addHighlight(docId, hlId, "保留摘录");

    // allowCandidate=true：清除 status 并删除 custom-clip-unregistered，允许再次作为候选出现
    const res = await unregisterClip(h.plugin as never, docId, { allowCandidate: true });
    assert.equal(res.unregistered, true);
    assert.equal(h.attrs.get(docId)?.[ATTR.status], undefined);
    assert.equal(h.attrs.get(docId)?.[ATTR.unregistered], undefined);
    const idxCandidate = await loadIndex(h.plugin as never);
    assert.equal(idxCandidate.clips[docId], undefined);
    assert.ok(idxCandidate.candidates[docId]);

    // 再测默认移出 -> 对称重新入库
    await captureClip(h.plugin as never, docId);
    assert.equal(h.attrs.get(docId)?.[ATTR.status], "inbox");
    await unregisterClip(h.plugin as never, docId, { allowCandidate: false });
    assert.equal(h.attrs.get(docId)?.[ATTR.unregistered], "true");

    const restored = await captureDocument(h.plugin as never, docId, { allowDuplicate: true });
    assert.equal(restored.captured, true);
    assert.equal(restored.attrs.status, "inbox");
    assert.equal(restored.attrs.unregistered, undefined);
    assert.equal(h.attrs.get(docId)?.[ATTR.unregistered], undefined);
    assert.equal(h.attrs.get(docId)?.[ATTR.readingPosition], readingPos);
    assert.equal(h.attrs.get(docId)?.[ATTR.readPoint], hlId);
    assert.equal(h.attrs.get(docId)?.[ATTR.readMinutes], "9");
    assert.equal(h.attrs.get(docId)?.[ATTR.snapshot], "assets/keep.html");
    assert.equal(isKnownClipDocId(docId), true);
    assert.equal((await listUnregisteredDocs()).length, 0);
});

test("归档、移入回收与彻底删除生命周期完全不受取消入库改动影响", async () => {
    const h = createHarness();
    const docArchive = "20261127000020-arch001";
    const docRecycle = "20261127000021-recy001";
    h.addDoc(docArchive, { [ATTR.status]: "done", [ATTR.url]: "https://example.com/1" }, { title: "归档文", hpath: "/专题/归档文" });
    h.addDoc(docRecycle, { [ATTR.status]: "inbox", [ATTR.url]: "https://example.com/2" }, { title: "回收文", hpath: "/专题/回收文" });

    const archRes = await archiveMoveDoc(h.plugin as never, docArchive);
    assert.equal(archRes.moved, true);
    assert.equal(h.attrs.get(docArchive)?.[ATTR.status], "archived");
    assert.equal((await docHostContext(docArchive))?.hostKind, "archive");

    const recyRes = await recycleDoc(h.plugin as never, docRecycle);
    assert.equal(recyRes.moved, true);
    assert.equal(h.attrs.get(docRecycle)?.[ATTR.status], "archived");
    assert.equal((await docHostContext(docRecycle))?.hostKind, "recycle");

    const purged = await purgeDoc(h.plugin as never, docRecycle);
    assert.equal(purged.removed, true);
    assert.equal(h.docs.has(docRecycle), false);
});

test("制卡持久化：仅生态桥真实创建成功时写 custom-lv-glean-carded，降级复制不写；读取高亮自动回填", async () => {
    const h = createHarness();
    const docId = "20261127000030-card001";
    const hlAuto = "20261127000031-hlauto1";
    const hlFallback = "20261127000032-hlclip1";
    h.addDoc(docId, { [ATTR.status]: "reading" }, { title: "制卡测试文章" });
    h.addHighlight(docId, hlAuto, "真实制卡高亮");
    h.addHighlight(docId, hlFallback, "降级复制高亮");

    const originalWindow = (globalThis as { window?: unknown }).window;
    const originalNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");

    // 1) 闪卡未安装（unavailable）：复制 Markdown 兜底，不写入 custom-lv-glean-carded
    const fallbackPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
    (globalThis as { window?: unknown }).window = {
        siyuan: { ws: { app: { plugins: [fallbackPlugin] } } },
        addEventListener() {},
        removeEventListener() {},
    };
    initGleanBridgeCallerProof(fallbackPlugin);
    Object.defineProperty(globalThis, "navigator", {
        value: { clipboard: { writeText: async () => {} } },
        configurable: true,
        writable: true,
    });
    try {
        const fallbackResult = await dispatchHighlightToFlashcard(
            { i18n: { "pipeline.cardCopiedFallback": "copied" } } as never,
            buildHighlightFlashcardPayload({ highlightText: "降级复制高亮", contextText: "降级复制高亮", sourceBlockId: hlFallback, sourceTitle: "制卡测试文章", docTags: [] }),
        );
        assert.equal(fallbackResult.success, true);
        assert.equal(fallbackResult.mode, "clipboard");
        assert.equal(h.attrs.get(hlFallback)?.[ATTR.gleanCarded], undefined);

        // 2) 真实创建闪卡成功：写入 custom-lv-glean-carded="true"
        const testGleanPlugin = { name: "siyuan-glean", loadData: async () => null, saveData: async () => {} };
        (globalThis as { window?: unknown }).window = {
            siyuan: { ws: { app: { plugins: [testGleanPlugin] } } },
            addEventListener() {},
            removeEventListener() {},
            xiaolvCards: {
                protocol: 1,
                capabilities: ["createCard"],
                whenReady: async () => true,
                hasCapability: () => true,
                createCard: async () => ({ ok: true, data: { createdBlockID: "20261127000099-cardnew", kind: "atomic", enrolled: true } }),
            },
        };
        initGleanBridgeCallerProof(testGleanPlugin);
        const autoResult = await dispatchHighlightToFlashcard(
            { i18n: { "pipeline.cardCreatedSuccess": "ok" } } as never,
            buildHighlightFlashcardPayload({ highlightText: "真实制卡高亮", contextText: "真实制卡高亮", sourceBlockId: hlAuto, sourceTitle: "制卡测试文章", docTags: [] }),
        );
        assert.equal(autoResult.success, true);
        assert.equal(autoResult.mode, "automated");
        assert.equal(h.attrs.get(hlAuto)?.[ATTR.gleanCarded], "true");

        // 额外验证 markHighlightCarded 幂等写回
        await markHighlightCarded(hlAuto);
        assert.equal(h.attrs.get(hlAuto)?.[ATTR.gleanCarded], "true");

        // 3) 读取高亮列表自动还原 carded 状态
        const highlights = await listDocHighlights(docId);
        const byId = new Map(highlights.map((item) => [item.id, item]));
        assert.equal(byId.get(hlAuto)?.carded, true);
        assert.equal(byId.get(hlFallback)?.carded, undefined);
    } finally {
        clearGleanBridgeCallerProof({ name: "siyuan-glean" });
        (globalThis as { window?: unknown }).window = originalWindow;
        if (originalNav) Object.defineProperty(globalThis, "navigator", originalNav);
        else delete (globalThis as { navigator?: unknown }).navigator;
    }
});

test("文案语义、UI 入口接线、Zero-Touch 红线与 Svelte 5 编译检查", () => {
    const zh = JSON.parse(readFileSync(resolve(root, "public/i18n/zh_CN.json"), "utf8")) as Record<string, string>;
    const en = JSON.parse(readFileSync(resolve(root, "public/i18n/en_US.json"), "utf8")) as Record<string, string>;

    assert.equal(zh["action.addToInbox"], "加入拾遗库");
    assert.equal(zh["action.addToLibrary"], "加入拾遗库");
    assert.equal(zh["candidate.exclude"], "忽略候选");
    assert.equal(zh["clip.reclip"], "打开原网页");
    assert.equal(zh["action.openSourceLink"], "打开原文链接");
    assert.equal(zh["action.markDone"], "标记已读");
    assert.equal(zh["reader.doneNext"], "已读并下一篇");
    assert.equal(zh["action.unregister"], "移出拾遗库");
    assert.match(zh["unregister.promise"], /绝不删除思源原文档/);
    assert.ok(en["action.unregister"]);
    assert.ok(en["action.openSourceLink"]);

    // 链接型文档打开目标与文案分流
    assert.equal(openTargetForCarrier("link", "https://example.com/a"), "source");
    assert.equal(openTargetForCarrier("fulltext", "https://example.com/a"), "document");

    const dockSrc = readFileSync(resolve(root, "src/ui/DockPanel.svelte"), "utf8");
    const readerSrc = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");
    const highlightSrc = readFileSync(resolve(root, "src/ui/HighlightView.svelte"), "utf8");
    const statusActionsSrc = readFileSync(resolve(root, "src/ui/ClipStatusActions.svelte"), "utf8");
    const unregisterDlgSrc = readFileSync(resolve(root, "src/ui/UnregisterDialog.svelte"), "utf8");
    const unregisteredListSrc = readFileSync(resolve(root, "src/ui/UnregisteredDocsDialog.svelte"), "utf8");
    const pipelineSrc = readFileSync(resolve(root, "src/services/highlight-pipeline-service.ts"), "utf8");

    // 严禁使用 window.confirm
    for (const src of [dockSrc, readerSrc, unregisterDlgSrc, unregisteredListSrc]) {
        assert.doesNotMatch(src, /window\.confirm/);
    }

    // Zero-Touch：不操作前台 .protyle-wysiwyg DOM 写入制卡属性
    assert.doesNotMatch(pipelineSrc, /\.protyle-wysiwyg|document\.querySelector/);

    // UI 入口与回填接线存在
    assert.match(dockSrc, /primaryActionLabel/);
    assert.match(dockSrc, /openUnregisterDialog/);
    assert.match(dockSrc, /openUnregisteredDocsDialog/);
    assert.match(readerSrc, /openUnregisterDialog/);
    assert.match(readerSrc, /action\.markDone/);
    assert.match(readerSrc, /reader\.doneNext/);
    assert.match(readerSrc, /if \(hl\.carded\)/);
    assert.match(highlightSrc, /if \(entry\.carded\) enrolledFlashcardIds\.add\(entry\.id\)/);
    assert.match(statusActionsSrc, /onUnregister/);
    assert.match(unregisterDlgSrc, /allowCandidate/);
    assert.match(unregisteredListSrc, /captureDocument/);

    for (const [name, src] of [
        ["UnregisterDialog.svelte", unregisterDlgSrc],
        ["UnregisteredDocsDialog.svelte", unregisteredListSrc],
        ["ClipStatusActions.svelte", statusActionsSrc],
        ["DockPanel.svelte", dockSrc],
        ["ReaderTab.svelte", readerSrc],
        ["HighlightView.svelte", highlightSrc],
    ] as const) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} should compile cleanly`);
    }
});
