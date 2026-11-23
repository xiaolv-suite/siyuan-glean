import test from "node:test";
import assert from "node:assert/strict";
import { createGleanContext, type IGleanContext } from "../src/core/context.ts";
import { DEFAULT_SETTINGS } from "../src/services/settings.ts";

test("IGleanContext 窄契约接口支持属性只读访问与必要方法委托", () => {
    let readingDocOpened = "";
    let panelOpened = false;

    const context: IGleanContext = createGleanContext({
        app: { fake: true },
        i18n: { pluginName: "小驴拾遗" } as never,
        isMobile: false,
        settings: DEFAULT_SETTINGS,
        hasClipDocId: (docId: string) => docId === "known-doc",
        openReadingDocument: (docId: string) => { readingDocOpened = docId; },
        openPanel: () => { panelOpened = true; },
    });

    assert.equal(context.isMobile, false);
    assert.equal(context.settings.inboxQuota, DEFAULT_SETTINGS.inboxQuota);
    assert.equal(context.hasClipDocId("known-doc"), true);
    assert.equal(context.hasClipDocId("unknown-doc"), false);

    context.openReadingDocument("doc-123");
    assert.equal(readingDocOpened, "doc-123");

    context.openPanel();
    assert.equal(panelOpened, true);
});
