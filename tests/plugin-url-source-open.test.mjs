import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// inbox-sync 依赖 notice/lv-kit 的模块级 DOM 快照；导入前放一个最小 document 哨兵。
if (typeof globalThis.document === "undefined") {
    globalThis.document = {
        createElement: () => ({
            style: {}, dataset: {},
            setAttribute() {}, appendChild() {},
            addEventListener() {}, removeEventListener() {},
            querySelector: () => null, querySelectorAll: () => [],
        }),
        head: { appendChild() {} },
        body: { appendChild() {} },
        getElementById: () => null,
        querySelector: () => null,
        querySelectorAll: () => [],
        addEventListener() {}, removeEventListener() {},
    };
}

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-plugin-url:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-plugin-url:siyuan") {
            return {
                format: "module",
                source: [
                    "export const fetchSyncPost = async () => ({ code: 0, data: {} });",
                    "export const getFrontend = () => 'desktop';",
                    "export const openTab = () => undefined;",
                    "export const showMessage = () => undefined;",
                    "export const getAllEditor = () => [];",
                    "export class Menu { addItem() {} addSeparator() {} open() {} close() {} }",
                    "export class Plugin { constructor(options) { Object.assign(this, options); this.eventBus = { on() {}, off() {} }; } }",
                ].join("\n"),
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { InboxSyncCoordinator } = await import("../src/coordinators/inbox-sync.ts");

function coordinator(opened) {
    const settings = {};
    return new InboxSyncCoordinator({
        pluginInstance: { settings, loadData: async () => null, saveData: async () => {} },
        i18n: {},
        settings,
        currentDocId: () => "",
        openReadingDocument: (docId, focusBlockId) => opened.push([docId, focusBlockId]),
        notifyDataChanged: () => {},
        openPanel: () => {},
        openSettings: () => {},
        cardSelection: () => null,
        makeCardFromSelection: async () => {},
    });
}

const DOC_ID = "20261209120000-abcdefg";
const BLOCK_ID = "20261209120100-hijklmn";

test("插件 URL action=open 支持 block 定位（来源回流）", () => {
    const opened = [];
    const sync = coordinator(opened);
    sync.onPluginUrl({ detail: { url: `siyuan://plugins/siyuan-glean/?action=open&id=${DOC_ID}&block=${BLOCK_ID}` } });
    assert.deepEqual(opened.at(-1), [DOC_ID, BLOCK_ID]);
});

test("插件 URL action=open 缺少/非法 block 时只打开文档", () => {
    const opened = [];
    const sync = coordinator(opened);
    sync.onPluginUrl({ detail: { url: `siyuan://plugins/siyuan-glean/?action=open&id=${DOC_ID}` } });
    assert.deepEqual(opened.at(-1), [DOC_ID, undefined]);
    sync.onPluginUrl({ detail: { url: `siyuan://plugins/siyuan-glean/?action=open&id=${DOC_ID}&block=heading-1` } });
    assert.deepEqual(opened.at(-1), [DOC_ID, undefined]);
});

test("插件 URL action=open 拒绝非法 doc id", () => {
    const opened = [];
    const sync = coordinator(opened);
    sync.onPluginUrl({ detail: { url: "siyuan://plugins/siyuan-glean/?action=open&id=../etc/passwd" } });
    assert.equal(opened.length, 0);
});
