/** W3 原语接入回归：宿主只读收口 + 有界日志裁剪（ai-log / 诊断环 / 备份轮转 / inbox recovery 槽位）。 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";

const apiStub = `
export const getBlockAttrs = (...args) => globalThis.__w3GetBlockAttrs(...args);
export const batchGetBlockAttrs = () => [];
export const exportMdContent = async () => ({ content: "" });
export const querySql = async () => [];
export const setBlockAttrs = async () => {};
export const kernelErrorKind = (error) => (error && error.kind) || "kernel";
export const listAllNotebookAccess = async () => [];
export const registerDocWriteGuard = () => {};
`;
const apiUrl = `data:text/javascript,${encodeURIComponent(apiStub)}`;

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-w3-test:siyuan", shortCircuit: true };
        if (specifier === "../api/client" && (context.parentURL ?? "").endsWith("/services/clip-store.ts")) {
            return { url: apiUrl, shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-w3-test:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => new Promise((resolve) => globalThis.__w3FetchPost?.(...args, resolve)); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { isDocumentReadonly } = await import("../src/services/clip-store.ts");
const { loadAiLog, logAiEvent } = await import("../src/services/enrich-service.ts");
const { appendDiagnosticEntry, createDiagnosticRing, normalizeDiagnosticRing } = await import("../src/domain/diagnostic-ring.ts");
const { saveInboxRecovery } = await import("../src/services/inbox-recovery.ts");
const { createInboxRecovery } = await import("../src/domain/inbox-recovery.ts");

const readSrc = (rel: string) => readFileSync(new URL(`../src/${rel}`, import.meta.url), "utf8");

test("宿主只读检查收口到 isHostReadOnly(window)，保留文档 IAL 只读语义", async () => {
    const prevWindow = (globalThis as Record<string, unknown>).window;
    const cases: unknown[] = [
        { siyuan: { isReadOnly: true } },
        { siyuan: { isPublish: true } },
        { siyuan: { config: { readonly: true } } },
        { siyuan: { config: { isAdmin: false } } },
        { isAdmin: false },
        { isReadOnly: true },
    ];
    try {
        for (const win of cases) {
            (globalThis as Record<string, unknown>).window = win;
            (globalThis as Record<string, unknown>).__w3GetBlockAttrs = async () => ({});
            assert.equal(await isDocumentReadonly("20261007150000-aaaaaaa"), true, JSON.stringify(win));
        }
        (globalThis as Record<string, unknown>).window = { siyuan: { config: {} } };
        (globalThis as Record<string, unknown>).__w3GetBlockAttrs = async () => ({ "custom-sy-readonly": "true" });
        assert.equal(await isDocumentReadonly("20261007150000-aaaaaaa"), true);
        (globalThis as Record<string, unknown>).__w3GetBlockAttrs = async () => ({});
        assert.equal(await isDocumentReadonly("20261007150000-aaaaaaa"), false);
        assert.equal(await isDocumentReadonly("bad-id"), false);
    } finally {
        if (prevWindow === undefined) delete (globalThis as Record<string, unknown>).window;
        else (globalThis as Record<string, unknown>).window = prevWindow;
        delete (globalThis as Record<string, unknown>).__w3GetBlockAttrs;
    }

    const readerTab = readSrc("ui/ReaderTab.svelte");
    const clipStore = readSrc("services/clip-store.ts");
    assert.match(readerTab, /import \{ isHostReadOnly \} from "\.\.\/libs\/core\/lv-host-readonly";/);
    assert.match(readerTab, /isHostReadOnly\(window\)/);
    assert.doesNotMatch(readerTab, /sy\?\.isReadOnly === true/);
    assert.match(clipStore, /import \{ isHostReadOnly \} from "\.\.\/libs\/core\/lv-host-readonly";/);
    assert.match(clipStore, /isHostReadOnly\(window\)/);
    assert.doesNotMatch(clipStore, /sy\?\.isReadOnly === true/);
});

test("ai-log 经有界日志原语按时间排序保留最新 50 条", async () => {
    const files = new Map<string, unknown>();
    const plugin = {
        async loadData(name: string) { return structuredClone(files.get(name)); },
        async saveData(name: string, value: unknown) { files.set(name, structuredClone(value)); },
    };
    const seeded = Array.from({ length: 55 }, (_, index) => ({
        at: new Date(Date.UTC(2026, 0, 1, 0, 0, index)).toISOString(),
        docId: `seed-${index}`,
        stage: "seed",
        message: `m-${index}`,
    }));
    files.set("ai-log.json", [...seeded].reverse());
    await logAiEvent(plugin as never, "doc-new", "llm", "x".repeat(300));

    const saved = files.get("ai-log.json") as Array<{ at: string; docId: string; message: string }>;
    assert.equal(saved.length, 50);
    assert.deepEqual(saved.map((entry) => entry.docId), [...seeded.slice(6).map((entry) => entry.docId), "doc-new"]);
    assert.equal(saved.at(-1)?.message.length, 200);
    for (let index = 1; index < saved.length; index += 1) {
        assert.ok(Date.parse(saved[index - 1].at) <= Date.parse(saved[index].at), "应保持旧→新时间顺序");
    }
    const recent = await loadAiLog(plugin as never);
    assert.equal(recent.length, 20);
    assert.equal(recent[0].docId, "doc-new");
});

test("诊断环 append/normalize 经有界裁剪后按时间保留最新并维持 capacity 1..200", () => {
    let ring = createDiagnosticRing(3);
    ring = appendDiagnosticEntry(ring, { at: "2026-12-25T00:00:05.000Z", action: "late" });
    ring = appendDiagnosticEntry(ring, { at: "2026-12-25T00:00:01.000Z", action: "early" });
    ring = appendDiagnosticEntry(ring, { at: "2026-12-25T00:00:03.000Z", action: "mid" });
    assert.deepEqual(ring.entries.map((entry) => entry.action), ["early", "mid", "late"]);
    ring = appendDiagnosticEntry(ring, { at: "2026-12-25T00:00:09.000Z", action: "latest" });
    assert.deepEqual(ring.entries.map((entry) => entry.action), ["mid", "late", "latest"]);

    const normalized = normalizeDiagnosticRing({
        schema: 1,
        capacity: 999,
        updatedAt: "2026-12-25T00:00:00.000Z",
        entries: [
            { at: "2026-12-25T00:00:03.000Z", action: "newer" },
            { at: "2026-12-25T00:00:01.000Z", action: "older" },
            null,
        ],
    });
    assert.equal(normalized.capacity, 200);
    assert.deepEqual(normalized.entries.map((entry) => entry.action), ["older", "newer"]);
    assert.equal(normalized.updatedAt, "2026-12-25T00:00:03.000Z");

    const capped = normalizeDiagnosticRing({
        schema: 1,
        capacity: 2,
        updatedAt: "2026-12-25T00:00:00.000Z",
        entries: [
            { at: "2026-12-25T00:00:03.000Z", action: "c" },
            { at: "2026-12-25T00:00:01.000Z", action: "a" },
            { at: "2026-12-25T00:00:02.000Z", action: "b" },
        ],
    });
    assert.deepEqual(capped.entries.map((entry) => entry.action), ["b", "c"]);
    assert.equal(createDiagnosticRing(0).capacity, 1);
});

test("inbox recovery 50 槽裁剪淘汰最旧项，并保护当前保存项", async () => {
    const prevBC = (globalThis as Record<string, unknown>).BroadcastChannel;
    (globalThis as Record<string, unknown>).BroadcastChannel = undefined;
    try {
        const base = Date.UTC(2026, 9, 7, 12, 0, 0);
        const makeRecovery = (id: string, offsetSeconds: number) => createInboxRecovery(
            id,
            "nb-1",
            "收集箱",
            false,
            new Date(base + offsetSeconds * 1000),
        );
        const makePlugin = (files: Map<string, unknown>) => ({
            async loadData(name: string) { return structuredClone(files.get(name) ?? null); },
            async saveData(name: string, value: unknown) { files.set(name, structuredClone(value)); },
            async removeData(name: string) { files.delete(name); },
        });

        const seeded = Array.from({ length: 50 }, (_, index) => makeRecovery(`cl-${index}`, 100 + index));
        const files = new Map<string, unknown>([
            ["inbox-recovery-store.json", Object.fromEntries(seeded.map((entry) => [entry.shorthandId, entry]))],
        ]);
        const plugin = makePlugin(files);
        const fresh = makeRecovery("cl-new", 500);
        await saveInboxRecovery(plugin as never, fresh);
        const savedMap = files.get("inbox-recovery-store.json") as Record<string, unknown>;
        assert.equal(Object.keys(savedMap).length, 50);
        assert.equal(savedMap["cl-0"], undefined);
        assert.ok(savedMap["cl-1"]);
        assert.ok(savedMap["cl-new"]);
        assert.equal((files.get("inbox-recovery.json") as { shorthandId: string }).shorthandId, "cl-new");

        const seedNewer = Array.from({ length: 50 }, (_, index) => makeRecovery(`cl-${index}`, 100 + index));
        const filesOlder = new Map<string, unknown>([
            ["inbox-recovery-store.json", Object.fromEntries(seedNewer.map((entry) => [entry.shorthandId, entry]))],
        ]);
        const pluginOlder = makePlugin(filesOlder);
        const oldCurrent = makeRecovery("cl-old", 0);
        await saveInboxRecovery(pluginOlder as never, oldCurrent);
        const savedOlderMap = filesOlder.get("inbox-recovery-store.json") as Record<string, unknown>;
        assert.equal(Object.keys(savedOlderMap).length, 50);
        assert.ok(savedOlderMap["cl-old"], "当前保存项即使最旧也必须保留");
        assert.equal(savedOlderMap["cl-0"], undefined, "应挤掉最旧的非当前项");
        assert.ok(savedOlderMap["cl-49"]);
        assert.equal((filesOlder.get("inbox-recovery.json") as { shorthandId: string }).shorthandId, "cl-49");
    } finally {
        (globalThis as Record<string, unknown>).BroadcastChannel = prevBC;
    }
});
