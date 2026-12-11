import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-encnotebook:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-encnotebook:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanEncPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const enc = await import("../src/services/encrypted-notebook.ts");
const {
    isEncryptedNotebook,
    encryptedNotebookMap,
    checkEncryptedNotebooks,
    checkEncryptedOwners,
    assertNotebookWritable,
    assertOwnersWritable,
    assertAssetPathWritable,
    notebookOfAssetPath,
    clearEncryptedNotebookCache,
    EncryptedNotebookError,
} = enc;
const { confirmFlashcard, confirmInPlaceFlashcard, createFlashcardSession } = await import("../src/services/flashcard-service.ts");
const { captureClip } = await import("../src/services/clip-store.ts");
const { runImport } = await import("../src/services/import-service.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");

const ENC_BOX = "20260101000000-encbox1";
const BOX = "20260101000000-normbox";
const DOC = "20260101000001-doc0001";
const BLOCK = "20260101000002-block01";

function harness(options = {}) {
    const calls = [];
    const attrs = new Map();
    const state = {
        encryptedList: [{ id: BOX, name: "读库" }, { id: ENC_BOX, name: "私密本", encrypted: true }],
        listFailure: false,
        docBox: BOX,
        ...options,
    };
    globalThis.__gleanEncPost = async (route, body) => {
        calls.push({ route, body });
        switch (route) {
            case "/api/notebook/lsNotebooks":
                if (state.listFailure) throw new Error("offline");
                return { code: 0, data: { notebooks: state.encryptedList } };
            case "/api/query/sql": {
                const stmt = String(body?.stmt ?? "");
                if (/FROM blocks WHERE id IN/.test(stmt)) {
                    const ids = [...stmt.matchAll(/'([^']+)'/g)].map((m) => m[1]);
                    return { code: 0, data: ids.map((id) => ({ id, box: state.docBox })) };
                }
                if (/FROM blocks WHERE id='/.test(stmt)) {
                    const id = /id='([^']+)'/.exec(stmt)?.[1] ?? "";
                    const isDoc = id === DOC || id === BLOCK;
                    return { code: 0, data: isDoc ? [{ id, type: id === DOC ? "d" : "i", root_id: DOC }] : [] };
                }
                return { code: 0, data: [] };
            }
            case "/api/attr/getBlockAttrs":
                return { code: 0, data: { ...(attrs.get(body.id) ?? {}) } };
            case "/api/attr/setBlockAttrs":
                attrs.set(body.id, { ...(attrs.get(body.id) ?? {}), ...body.attrs });
                return { code: 0, data: null };
            case "/api/filetree/createDocWithMd":
                return { code: 0, data: DOC };
            case "/api/block/insertBlock":
                return { code: 0, data: [{ doOperations: [{ id: "20260101000003-card001" }] }] };
            case "/api/riff/getRiffDecks":
                return { code: 0, data: [{ id: "deck-1", name: "拾遗卡片" }] };
            case "/api/riff/addRiffCards":
                return { code: 0, data: { id: "deck-1", name: "拾遗卡片" } };
            case "/api/export/exportMdContent":
                return { code: 0, data: { hPath: "/来源", content: "来源文章" } };
            default:
                throw new Error(`未模拟端点：${route}`);
        }
    };
    const plugin = {
        settings: structuredClone(DEFAULT_SETTINGS),
        async loadData() { return undefined; },
        async saveData() { return undefined; },
        async removeData() { return undefined; },
    };
    plugin.settings.anchorNotebooks = [ENC_BOX];
    return { calls, attrs, state, plugin, count: (route) => calls.filter((call) => call.route === route).length };
}

test.beforeEach(() => clearEncryptedNotebookCache());
test.after(() => clearEncryptedNotebookCache());

test("加密本判定覆盖 encrypted/unlocked/state，普通本不误判", () => {
    assert.equal(isEncryptedNotebook({ id: ENC_BOX, name: "A", encrypted: true }), true);
    assert.equal(isEncryptedNotebook({ id: ENC_BOX, name: "A", unlocked: true }), true);
    assert.equal(isEncryptedNotebook({ id: ENC_BOX, name: "A", state: "Unlocked" }), true);
    assert.equal(isEncryptedNotebook({ id: ENC_BOX, name: "A", state: "Closed" }), false);
    assert.equal(isEncryptedNotebook({ id: BOX, name: "B" }), false);
    assert.equal(isEncryptedNotebook(null), false);
});

test("笔记本/文档/块/资源路径准入：命中加密本返回名称，普通本放行", async () => {
    const fx = harness();
    assert.deepEqual(await checkEncryptedNotebooks([ENC_BOX]), { notebookIDs: [ENC_BOX], names: ["私密本"] });
    assert.deepEqual(await checkEncryptedNotebooks([BOX]), { notebookIDs: [], names: [] });
    fx.state.docBox = ENC_BOX;
    assert.deepEqual(await checkEncryptedOwners([DOC]), { notebookIDs: [ENC_BOX], names: ["私密本"] });
    assert.equal(notebookOfAssetPath(`/${ENC_BOX}/assets/glean-x.html`), ENC_BOX);
    assert.equal(notebookOfAssetPath("/assets/glean-x.html"), "");

    await assert.rejects(() => assertNotebookWritable(ENC_BOX), (error) => {
        assert.ok(error instanceof EncryptedNotebookError);
        assert.equal(error.notebookName, "私密本");
        assert.match(error.message, /加密笔记本/);
        return true;
    });
    await assertNotebookWritable(BOX);
    await assert.rejects(() => assertOwnersWritable([DOC]), EncryptedNotebookError);
    await assert.rejects(() => assertAssetPathWritable(`/${ENC_BOX}/assets/s.html`), EncryptedNotebookError);
    await assertAssetPathWritable(`/${BOX}/assets/s.html`);
    assert.ok(fx.count("/api/notebook/lsNotebooks") >= 1);
});

test("判断失败放行：清单读取失败时不拦截，且不缓存坏结果", async () => {
    const fx = harness({ listFailure: true });
    await assertNotebookWritable(ENC_BOX);
    assert.equal(fx.count("/api/query/sql"), 0);
    fx.state.listFailure = false;
    await assert.rejects(() => assertNotebookWritable(ENC_BOX), EncryptedNotebookError);
});

test("缓存 TTL 之后重新判定（解锁/切换后可恢复写入）", async () => {
    const fx = harness();
    assert.equal((await encryptedNotebookMap()).size, 1);
    fx.state.encryptedList = [{ id: BOX, name: "读库" }];
    const gate = await import("../src/services/encrypted-notebook.ts");
    gate.clearEncryptedNotebookCache();
    assert.equal((await encryptedNotebookMap()).size, 0);
    await assertNotebookWritable(ENC_BOX);
});

test("制卡：读库锚点是加密本时给出 encryptedNotebook，不写文档/不登记牌组", async () => {
    const fx = harness();
    const session = createFlashcardSession({ title: "来源", quote: "证据", docId: DOC, blockId: BLOCK });
    const outcome = await confirmFlashcard(fx.plugin, session, fx.plugin.settings, { front: "问题", back: "答案" });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.reason, "encryptedNotebook");
    assert.equal(outcome.notebookName, "私密本");
    assert.equal(fx.count("/api/filetree/createDocWithMd"), 0);
    assert.equal(fx.count("/api/riff/addRiffCards"), 0);
});

test("原位制卡：来源块在加密本内时拒绝，不写块属性也不登记", async () => {
    const fx = harness();
    fx.state.docBox = ENC_BOX;
    const session = createFlashcardSession({ title: "来源", quote: "证据", docId: DOC, blockId: BLOCK });
    const outcome = await confirmInPlaceFlashcard(fx.plugin, session, fx.plugin.settings, { front: "问题", deckId: "deck-1" });
    assert.equal(outcome.ok, false);
    assert.equal(outcome.reason, "encryptedNotebook");
    assert.equal(fx.count("/api/attr/setBlockAttrs"), 0);
    assert.equal(fx.count("/api/riff/addRiffCards"), 0);
});

test("剪藏/标签写回：文档在加密本内时抛出可读错误，不写任何属性", async () => {
    const fx = harness();
    fx.state.docBox = ENC_BOX;
    await assert.rejects(() => captureClip(fx.plugin, DOC, { status: "later" }), (error) => {
        assert.ok(error instanceof EncryptedNotebookError);
        assert.match(error.message, /私密本/);
        return true;
    });
    assert.equal(fx.count("/api/attr/setBlockAttrs"), 0);
});

test("剪藏写回：普通笔记本照常写入（不误伤）", async () => {
    const fx = harness();
    const result = await captureClip(fx.plugin, DOC, { status: "later" });
    assert.equal(result.captured, true);
    assert.equal(fx.count("/api/attr/setBlockAttrs"), 1);
});

test("批量导入：目标笔记本是加密本时以 encrypted 原因立即停止", async () => {
    const fx = harness();
    await assert.rejects(
        () => runImport(fx.plugin, [{ title: "一篇", url: "https://example.test/a", site: "example.test", time: "", tags: [], status: "later" }], {
            notebookId: ENC_BOX,
            folder: "/",
            format: "urls",
            fingerprint: "a".repeat(64),
        }),
        (error) => {
            assert.equal(error.reason, "encrypted");
            return true;
        },
    );
    assert.equal(fx.count("/api/filetree/createDocWithMd"), 0);
});

test("普通笔记本导入不被阻断（放行内核继续）", async () => {
    const fx = harness();
    const error = await runImport(fx.plugin, [{ title: "一篇", url: "https://example.test/a", site: "example.test", time: "", tags: [], status: "later" }], {
        notebookId: BOX,
        folder: "/",
        format: "urls",
        fingerprint: "a".repeat(64),
    }).then(() => null, (err) => err);
    assert.equal(error?.reason === "encrypted", false);
});
