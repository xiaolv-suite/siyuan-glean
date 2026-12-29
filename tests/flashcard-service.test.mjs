import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { compile } from "svelte/compiler";
import { keepNonLegacyWarnings } from "./helpers/svelte-legacy-warnings.mjs";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-flashcard:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-flashcard:siyuan") return { format: "module", source: "export const fetchSyncPost = (...args) => globalThis.__gleanFlashcardPost(...args); export const getFrontend = () => 'desktop';", shortCircuit: true };
        return nextLoad(url, context);
    },
});

const { createFlashcardSession, cancelFlashcardSession, confirmFlashcard, confirmInPlaceFlashcard, draftQuestionCard, questionCardEnabled, ensureFlashcardDeck, loadFlashcardRecovery, resumeFlashcardRecovery, saveFlashcardRecovery, clearFlashcardRecovery } = await import("../src/services/flashcard-service.ts");
const { getRiffDecks, createRiffDeck, addRiffCards, clearFlashcardV2DetectionCache } = await import("../src/api/riff.ts");
const { createFlashcardRecovery } = await import("../src/domain/flashcard-recovery.ts");
const { DEFAULT_SETTINGS } = await import("../src/services/settings.ts");
const { enqueueEnrich, usageToday } = await import("../src/services/enrich-service.ts");
const { readerTranslate } = await import("../src/services/reader-ai.ts");
const { todayStamp } = await import("../src/domain/resurface.ts");
const { getSharedAiRouter } = await import("../src/libs/lv-ai-router.ts");
let currentAiFetch = null;
const origGlobalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
    if (currentAiFetch && (url === "/api/ai/editor/chat" || url === "/api/ai/chat")) return await currentAiFetch(url, init);
    return origGlobalFetch ? origGlobalFetch(url, init) : { ok: false, status: 404, text: async () => "" };
};
const docId = "20261004120000-aaaaaaa";
const blockId = "20261004120000-bbbbbbb";
const hostId = "20261004120000-ccccccc";
const source = { title: "来源文章", quote: "证据来自这段引文。", docId, blockId };

function deferred() {
    let resolve;
    const promise = new Promise((complete) => { resolve = complete; });
    return { promise, resolve };
}

function harness(options = {}) {
    clearFlashcardV2DetectionCache();
    const calls = [];
    const files = new Map();
    const attrs = new Map([[docId, { "custom-clip-status": "later", "custom-clip-author": "手填作者", "custom-clip-url": "https://example.test", "custom-clip-priority": "5", "custom-clip-rating": "4", tags: "用户标签" }], [hostId, { "custom-clip-status": "reading", "custom-clip-author": "用户" }]]);
    const settings = structuredClone(DEFAULT_SETTINGS);
    settings.anchorNotebooks = ["test-box"];
    settings.ai.questionCardEnabled = true;
    const state = {
        hostExists: true, decks: [{ id: "test-deck", name: "拾遗卡片" }], recoveryCardId: "20261004120000-eeeeeee", recoveryCardExists: true,
        sourceExists: true, sourceType: "d", blockExists: true, blockRoot: docId,
        deckFailure: false, insertFailure: false, emptyTransaction: false, riffFailure: false, modelFailure: false,
        answer: '{"front":"这段引文的证据是什么？","back":"证据来自这段引文。"}',
        v2State: null, v2Decks: [{ id: "v2-deck", name: "拾遗卡片" }], v2EmptyCards: false, v2NestedCards: false,
        v2Cards: [], v2Memberships: new Map(), v2CreateLost: false, v2MembershipFailure: false,
        attrWriteFailures: 0, attrReadFailures: 0,
        ...options,
    };
    const hooks = {};
    const plugin = {
        settings,
        async removeData(name) { await hooks.removeData?.(name); files.delete(name); },
        async loadData(name) { await hooks.loadData?.(name); return structuredClone(files.get(name)); },
        async saveData(name, value) { await hooks.saveData?.(name, value); files.set(name, structuredClone(value)); },
    };
    getSharedAiRouter().clearCache();
    currentAiFetch = async (url, init) => {
        const parsed = JSON.parse(init?.body || "{}");
        const prompt = parsed.input || parsed.prompt || "";
        const body = { msg: prompt };
        calls.push({ route: url, body });
        await hooks[url]?.(body);
        await hooks["/api/ai/chatGPT"]?.(body);
        getSharedAiRouter().clearCache();
        const payload = state.modelFailure ? { code: 1, msg: "private model error sk-secret" } : { code: 0, data: state.answer };
        return { ok: true, status: 200, text: async () => JSON.stringify(payload) };
    };
    globalThis.__gleanFlashcardPost = async (route, body) => {
        calls.push({ route, body: structuredClone(body) });
        await hooks[route]?.(body);
        switch (route) {
            case "/api/query/sql": {
                if (/content='拾遗卡片'/.test(body.stmt)) return { code: 0, data: state.hostExists ? [{ id: hostId }] : [] };
                if (/SELECT id, root_id, type FROM blocks WHERE id=/.test(body.stmt)) {
                    if (body.stmt.includes(`id='${blockId}'`)) return { code: 0, data: state.blockExists ? [{ id: blockId, root_id: state.blockRoot, type: "p" }] : [] };
                    return { code: 0, data: state.recoveryCardExists ? [{ id: state.recoveryCardId, root_id: hostId, type: "i" }] : [] };
                }
                if (body.stmt.includes(`id='${blockId}'`)) return { code: 0, data: state.blockExists ? [{ id: blockId, root_id: state.blockRoot }] : [] };
                const id = body.stmt.includes(hostId) ? hostId : docId;
                return { code: 0, data: id === docId && !state.sourceExists ? [] : [{ id, type: id === docId ? state.sourceType : "d", title: "来源文章", content: "来源文章", box: "test-box", hpath: "/来源文章", updated: "20261004120000" }] };
            }
            case "/api/notebook/lsNotebooks": return { code: 0, data: { notebooks: [{ id: "test-box", name: "读库" }] } };
            case "/api/riff/getRiffDecks": return state.deckFailure ? { code: 1, msg: "private deck error" } : { code: 0, data: [...state.decks] };            case "/api/riff/createRiffDeck": {
                const deck = { id: "created-deck", name: body.name };
                state.decks.push(deck);
                return { code: 0, data: deck };
            }
            case "/api/filetree/createDocWithMd": state.hostExists = true; attrs.set(hostId, {}); return { code: 0, data: hostId };
            case "/api/attr/getBlockAttrs":
                if (state.attrReadFailures > 0) {
                    state.attrReadFailures -= 1;
                    throw new Error("private read error sk-secret");
                }
                return { code: 0, data: { ...attrs.get(body.id) } };
            case "/api/attr/setBlockAttrs":
                if (state.attrWriteFailures > 0) {
                    state.attrWriteFailures -= 1;
                    throw new Error("private write error sk-secret");
                }
                attrs.set(body.id, { ...attrs.get(body.id), ...body.attrs });
                return { code: 0, data: null };
            case "/api/block/insertBlock":
                if (state.insertFailure) throw new Error("private transport error sk-secret");
                return { code: 0, data: state.emptyTransaction ? [] : [{ doOperations: [{ id: "20261004120000-ddddddd" }] }] };
            case "/api/riff/addRiffCards": return state.riffFailure ? { code: 1, msg: "private riff error sk-secret" } : { code: 0, data: { id: body.deckID, name: "拾遗卡片" } };
            case "/api/flashcard/getMigrationStatus":
                if (!state.v2State) throw new Error(`未模拟端点：${route}`);
                return { code: 0, data: { state: state.v2State } };
            case "/api/flashcard/listEntities":
                return { code: 0, data: { entities: state.v2Decks.map((deck) => ({ entityID: deck.id, payload: { ...deck } })) } };
            case "/api/flashcard/mutateEntities": {
                const revisions = (body.mutations ?? []).map((mutation) => {
                    state.v2Decks.push({ id: mutation.entityID, name: String(mutation.payload?.name ?? "") });
                    return { entityID: mutation.entityID };
                });
                return { code: 0, data: { revisions } };
            }
            case "/api/flashcard/createQuickSources": {
                if (state.v2EmptyCards) return { code: 0, data: { sourceIDs: [] } };
                if (state.v2NestedCards) return { code: 0, data: { cards: [{ card: { id: "v2-card" } }] } };
                const created = [];
                for (const blockID of body.blockIDs ?? []) {
                    if (state.v2Cards.some((card) => card.blockID === blockID && !card.inactive)) continue;
                    const id = state.v2Cards.length === 0 ? "v2-card" : `v2-card-${state.v2Cards.length + 1}`;
                    state.v2Cards.push({ id, blockID });
                    created.push(id);
                }
                if (state.v2CreateLost) throw new Error("private transport error sk-secret");
                return { code: 0, data: { sourceIDs: created.map((_, index) => `v2-source-${index + 1}`), cardIDs: created } };
            }
            case "/api/flashcard/queryCards": {
                const root = body.query?.root;
                const wanted = root?.comparator === "in" ? (root.value ?? []) : [root?.value];
                const includeInactive = body.options?.includeInactive === true;
                const cards = state.v2Cards.filter((card) => wanted.includes(card.blockID) && (includeInactive || !card.inactive));
                return { code: 0, data: { cards: cards.map((card) => ({ card: { id: card.id }, references: [{ entityID: card.blockID, entityType: "block" }] })) } };
            }
            case "/api/flashcard/setReviewSetMemberships": {
                if (state.v2MembershipFailure) return { code: 1, msg: "private riff error sk-secret" };
                const members = state.v2Memberships.get(body.reviewSetID) ?? new Set();
                for (const cardID of body.cardIDs ?? []) members.add(cardID);
                state.v2Memberships.set(body.reviewSetID, members);
                return { code: 0, data: {} };
            }
            case "/api/ai/chatGPT": return state.modelFailure ? { code: 1, msg: "private model error sk-secret" } : { code: 0, data: state.answer };
            default: throw new Error(`未模拟端点：${route}`);
        }
    };
    return { calls, files, attrs, settings, plugin, state, hooks, count: (route) => calls.filter((call) => call.route === route).length };
}

const inserts = "/api/block/insertBlock";
const registrations = "/api/riff/addRiffCards";
const models = "/api/ai/editor/chat";

test("预览创建与取消完全本地，源信息冻结且取消后不能写入", async () => {
    const fixture = harness();
    const input = { ...source };
    const session = createFlashcardSession(input);
    input.title = "被修改的标题";
    assert.equal(session.source.title, source.title);
    assert.equal(Object.isFrozen(session.source), true);
    cancelFlashcardSession(session);
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "cancelled" });
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "cancelled" });
    assert.equal(fixture.calls.length, 0);
    assert.equal(fixture.files.size, 0);
});

for (const [content, reason] of [
    [{ front: " \n", back: "答案" }, "emptyFront"],
    [{ front: "问题", back: "\t" }, "emptyBack"],
    [{ front: "问".repeat(2001), back: "答案" }, "frontTooLong"],
    [{ front: "问题", back: "答".repeat(12001) }, "backTooLong"],
]) {
    test(`确认校验 ${reason} 在准备牌组前失败且无写入`, async () => {
        const fixture = harness();
        const session = createFlashcardSession(source);
        assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, content), { ok: false, reason });
        assert.equal(fixture.calls.length, 0);
        assert.equal(session.state, "ready");
    });
}

test("明确确认仅保存已编辑卡面，确切列表项 ID 登记，源属性与同名用户文档均不改", async () => {
    const fixture = harness();
    const before = structuredClone([...fixture.attrs]);
    const session = createFlashcardSession(source);
    const result = await confirmFlashcard(fixture.plugin, session, fixture.settings, { front: "编辑问题 <script>", back: '编辑答案 "quoted"\n第二行' });
    assert.equal(result.ok, true);
    assert.equal(session.state, "saved");
    assert.match(result.cardBlockId, /^\d{14}-[a-z0-9]{7}$/);
    const insert = fixture.calls.find((call) => call.route === inserts);
    assert.match(insert.body.data, /编辑问题 &lt;script&gt;/);
    assert.match(insert.body.data, /编辑答案 &quot;quoted&quot;<br\/>第二行/);
    assert.equal(insert.body.parentID, hostId);
    assert.ok(insert.body.data.includes(`data-node-id="${result.cardBlockId}"`));
    assert.deepEqual(fixture.calls.find((call) => call.route === registrations).body, { deckID: "test-deck", blockIDs: [result.cardBlockId] });
    assert.equal(fixture.count(inserts), 1);
    assert.deepEqual([...fixture.attrs], before);
    assert.equal(fixture.count("/api/attr/setBlockAttrs"), 0);
    assert.equal(fixture.calls.some((call) => /ORDER BY sort DESC/.test(call.body.stmt ?? "")), false);
    assert.equal(fixture.files.size, 0);
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), result);
    assert.equal(fixture.count(inserts), 1);
    assert.equal(fixture.count(registrations), 1);
});

test("riff 登记失败后只重试已知 ID，编辑不会再次插入，不泄露私密异常", async () => {
    const fixture = harness();
    fixture.state.riffFailure = true;
    const session = createFlashcardSession(source);
    const result = await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft);
    assert.equal(result.reason, "registerFailed");
    assert.equal(session.state, "inserted");
    assert.equal(result.cardBlockId, session.cardBlockId);
    assert.doesNotMatch(JSON.stringify(result), /private|sk-secret/);
    assert.equal(fixture.count(registrations), 1);
    fixture.state.riffFailure = false;
    const registered = await confirmFlashcard(fixture.plugin, session, fixture.settings, { front: "", back: "" });
    assert.equal(registered.ok, true);
    assert.equal(registered.cardBlockId, result.cardBlockId);
    assert.equal(fixture.count(inserts), 1);
    const attempts = fixture.calls.filter((call) => call.route === registrations);
    assert.deepEqual(attempts[0].body, attempts[1].body);
});

test("跨重载只核对检查点中的确切卡片块并恢复登记", async () => {
    const fixture = harness();
    const recovery = createFlashcardRecovery("test-deck", hostId, fixture.state.recoveryCardId, new Date("2026-10-05T08:00:00.000Z"));
    await saveFlashcardRecovery(fixture.plugin, recovery);
    const result = await resumeFlashcardRecovery(fixture.plugin);
    assert.equal(result.ok, true);
    assert.equal(result.registered, true);
    assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
    assert.deepEqual(fixture.calls.filter((call) => call.route === registrations).map((call) => call.body), [{ deckID: "test-deck", blockIDs: [fixture.state.recoveryCardId] }]);
    assert.equal(fixture.calls.some((call) => call.route === inserts), false);
});

test("跨重载找不到确切卡片时不登记，用户可明确清理检查点", async () => {
    const fixture = harness();
    fixture.state.recoveryCardExists = false;
    const recovery = createFlashcardRecovery("test-deck", hostId, fixture.state.recoveryCardId);
    await saveFlashcardRecovery(fixture.plugin, recovery);
    const result = await resumeFlashcardRecovery(fixture.plugin);
    assert.deepEqual(result.reason, "missing");
    assert.equal(fixture.count(registrations), 0);
    assert.ok(await loadFlashcardRecovery(fixture.plugin));
    await clearFlashcardRecovery(fixture.plugin, true);
    assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
});

for (const failure of ["insertFailure", "emptyTransaction"]) {
    test(`${failure} 视为未知插入结果，禁止再发或猜最新卡块`, async () => {
        const fixture = harness();
        fixture.state[failure] = true;
        const session = createFlashcardSession(source);
        assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "insertUnknown", hostDocId: hostId });
        assert.equal(session.state, "unknown");
        fixture.state[failure] = false;
        assert.equal((await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft)).reason, "insertUnknown");
        assert.equal(fixture.count(inserts), 1);
        assert.equal(fixture.count(registrations), 0);
        assert.equal(fixture.calls.some((call) => /ORDER BY sort DESC|type='i'/.test(call.body.stmt ?? "")), false);
    });
}

for (const change of ["deletedDoc", "wrongDocType", "deletedBlock", "movedBlock", "invalidId", "orphanBlock"]) {
    test(`来源 ${change} 阻止确认和 AI 请求，不准备牌组、不写源文章`, async () => {
        const fixture = harness();
        const changedSource = { ...source };
        if (change === "deletedDoc") fixture.state.sourceExists = false;
        if (change === "wrongDocType") fixture.state.sourceType = "p";
        if (change === "deletedBlock") fixture.state.blockExists = false;
        if (change === "movedBlock") fixture.state.blockRoot = hostId;
        if (change === "invalidId") changedSource.docId = "bad' OR 1=1";
        if (change === "orphanBlock") delete changedSource.docId;
        const session = createFlashcardSession(changedSource);
        assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "sourceChanged" });
        assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "sourceChanged" });
        assert.equal(fixture.count(inserts), 0);
        assert.equal(fixture.count(models), 0);
        assert.equal(fixture.count("/api/riff/getRiffDecks"), 0);
    });
}

test("准备牌组期间来源块移走，插入前再次核对归属", async () => {
    const fixture = harness();
    fixture.hooks["/api/riff/getRiffDecks"] = () => { fixture.state.blockRoot = hostId; };
    const session = createFlashcardSession(source);
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "sourceChanged" });
    assert.equal(fixture.count(inserts), 0);
});

test("来源读取失败关闭写入，牌组准备失败后保留草稿可人工重试", async () => {
    const fixture = harness();
    fixture.hooks["/api/query/sql"] = () => { throw new Error("private read error sk-secret"); };
    const session = createFlashcardSession(source);
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "readFailed" });
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "readFailed" });
    delete fixture.hooks["/api/query/sql"];
    fixture.state.deckFailure = true;
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "setupFailed" });
    assert.equal(session.state, "ready");
    assert.equal(fixture.count(inserts), 0);
    fixture.state.deckFailure = false;
    assert.equal((await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft)).ok, true);
});

test("新建宿主仅通过 clip-store 标记 internal，同会话并发准备不重复建宿主和牌组", async () => {
    const fixture = harness();
    fixture.state.hostExists = false;
    fixture.state.decks = [];
    const before = structuredClone(fixture.attrs.get(docId));
    const results = await Promise.all([ensureFlashcardDeck(fixture.settings, fixture.plugin), ensureFlashcardDeck(fixture.settings, fixture.plugin)]);
    assert.deepEqual(results[0], results[1]);
    assert.equal(fixture.count("/api/riff/createRiffDeck"), 1);
    assert.equal(fixture.count("/api/filetree/createDocWithMd"), 1);
    assert.equal(fixture.attrs.get(hostId)["custom-clip-internal"], "true");
    assert.deepEqual(fixture.attrs.get(docId), before);
    assert.deepEqual(fixture.calls.find((call) => call.route === "/api/attr/setBlockAttrs").body, { id: hostId, attrs: { "custom-clip-internal": "true" } });
});

test("双击确认返回 busy；已明确确认的插入完成后关闭预览仍完成登记且不回滚", async () => {
    const fixture = harness();
    const gate = deferred();
    const started = deferred();
    fixture.hooks[inserts] = async () => { started.resolve(); await gate.promise; };
    const session = createFlashcardSession(source);
    const pending = confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft);
    await started.promise;
    try {
        assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "busy" });
        cancelFlashcardSession(session);
    } finally {
        gate.resolve();
    }
    assert.equal((await pending).ok, true);
    assert.equal(fixture.count(inserts), 1);
    assert.equal(fixture.count(registrations), 1);
    assert.equal(fixture.calls.some((call) => /deleteBlock/.test(call.route)), false);
});

test("确认还在核对来源时取消，不准备牌组、不创建卡片", async () => {
    const fixture = harness();
    fixture.hooks["/api/query/sql"] = () => cancelFlashcardSession(session);
    const session = createFlashcardSession(source);
    assert.deepEqual(await confirmFlashcard(fixture.plugin, session, fixture.settings, session.draft), { ok: false, reason: "cancelled" });
    assert.equal(fixture.count("/api/riff/getRiffDecks"), 0);
    assert.equal(fixture.count(inserts), 0);
});

test("AI 问句默认严格关闭，且与自动富化 enrichMode 解耦（enrichMode=off 时开启问句仍可用）", async () => {
    assert.equal(questionCardEnabled(DEFAULT_SETTINGS), false);
    const fixture = harness();
    const session = createFlashcardSession(source);
    for (const value of [false, "true", 1, undefined]) {
        fixture.plugin.settings.ai.questionCardEnabled = value;
        assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "off" });
    }
    assert.equal(fixture.calls.length, 0);
    fixture.plugin.settings.ai.questionCardEnabled = true;
    fixture.plugin.settings.ai.enrichMode = "off";
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: true });
});

test("AI 成功只填可编辑草稿并附已知来源，不写正文属性或制卡", async () => {
    const fixture = harness();
    const before = structuredClone([...fixture.attrs]);
    const session = createFlashcardSession(source);
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: true });
    assert.equal(session.state, "ready");
    assert.equal(session.draft.front, "这段引文的证据是什么？");
    assert.match(session.draft.back, /《来源文章》/);
    assert.ok(session.draft.back.includes(`siyuan://blocks/${docId}`));
    assert.equal(await usageToday(fixture.plugin), 1);
    assert.deepEqual([...fixture.attrs], before);
    assert.equal(fixture.count(inserts), 0);
    assert.equal(fixture.count(registrations), 0);
    assert.equal(fixture.count("/api/riff/getRiffDecks"), 0);
    assert.equal(fixture.count("/api/attr/setBlockAttrs"), 0);
});

test("未定位来源保留未知来源，不推断文档、不将模型文本当来源", async () => {
    const fixture = harness();
    const session = createFlashcardSession({ title: "", quote: "证据来自这段引文。" });
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: true });
    assert.equal(session.draft.back, "证据来自这段引文。");
    assert.equal(fixture.count("/api/query/sql"), 0);
});

for (const answer of [undefined, null, {}, "", " \n", '{"front":"问","back":"答","source":"猜来源"}', '```json\n{"front":"问","back":"答"}\n```', '{"front":"问","back":"答"}suffix']) {
    test(`模型成功返回 ${JSON.stringify(answer)} 先计量后校验，保留原草稿`, async () => {
        const fixture = harness();
        fixture.state.answer = answer;
        fixture.settings.ai.enrichDailyCap = 1;
        const session = createFlashcardSession(source);
        const before = structuredClone(session.draft);
        assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "invalid" });
        assert.equal(await usageToday(fixture.plugin), 1);
        assert.deepEqual(session.draft, before);
        assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "cap" });
        assert.equal(fixture.count(models), 1);
    });
}

test("模型失败不扣额度，队列可以继续使用且结果不泄露异常", async () => {
    const fixture = harness();
    const session = createFlashcardSession(source);
    fixture.state.modelFailure = true;
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "error" });
    assert.equal(await usageToday(fixture.plugin), 0);
    fixture.state.modelFailure = false;
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: true });
    assert.equal(await usageToday(fixture.plugin), 1);
});

test("共享队列串行执行，问答先用最后额度时后续阅读动作不调用模型", async () => {
    const fixture = harness();
    fixture.settings.ai.enrichDailyCap = 1;
    const gate = deferred();
    const started = deferred();
    fixture.hooks[models] = async () => { started.resolve(); await gate.promise; };
    const session = createFlashcardSession(source);
    const question = draftQuestionCard(fixture.plugin, session, fixture.settings);
    const translation = readerTranslate(fixture.plugin, docId, "选区", fixture.settings);
    await started.promise;
    assert.equal(fixture.count(models), 1);
    gate.resolve();
    assert.deepEqual(await question, { ok: true });
    assert.deepEqual(await translation, { ok: false, skipped: "cap" });
    assert.equal(fixture.count(models), 1);
    assert.equal(await usageToday(fixture.plugin), 1);
});

for (const phase of ["beforeStart", "queued", "sourceRead", "quotaRead", "modelReturn", "usageSaved"]) {
    for (const setting of ["questionCardEnabled"]) {
        test(`设置对象在 ${phase} 被替换关闭 ${setting}，不返回可采纳草稿`, async () => {
            const fixture = harness();
            const session = createFlashcardSession(source);
            const original = structuredClone(session.draft);
            const replace = () => {
                const next = structuredClone(fixture.plugin.settings);
                next.ai[setting] = setting === "questionCardEnabled" ? false : "off";
                fixture.plugin.settings = next;
            };
            let blocker;
            let gate;
            if (phase === "beforeStart") replace();
            if (phase === "queued") {
                gate = deferred();
                const started = deferred();
                blocker = enqueueEnrich(async () => { started.resolve(); await gate.promise; });
                await started.promise;
            }
            if (phase === "sourceRead") fixture.hooks["/api/query/sql"] = replace;
            if (phase === "quotaRead") fixture.hooks.loadData = (name) => { if (name === "ai-usage.json") replace(); };
            if (phase === "modelReturn") fixture.hooks[models] = replace;
            if (phase === "usageSaved") fixture.hooks.saveData = (name) => { if (name === "ai-usage.json") replace(); };
            const pending = draftQuestionCard(fixture.plugin, session, fixture.settings);
            if (phase === "queued") { replace(); gate.resolve(); await blocker; }
            assert.deepEqual(await pending, { ok: false, reason: "off" });
            assert.deepEqual(session.draft, original);
            const modelWasCalled = phase === "modelReturn" || phase === "usageSaved";
            assert.equal(fixture.count(models), modelWasCalled ? 1 : 0);
            delete fixture.hooks.loadData;
            assert.equal(await usageToday(fixture.plugin), modelWasCalled ? 1 : 0);
            assert.equal(fixture.count(inserts), 0);
        });
    }
}

test("排队期间更换通道，执行时读取最新思源通道而非旧 custom 配置", async () => {
    const fixture = harness();
    fixture.settings.ai.channel = "custom";
    fixture.settings.ai.customBaseUrl = "https://private.invalid/v1";
    const session = createFlashcardSession(source);
    const gate = deferred();
    const started = deferred();
    const blocker = enqueueEnrich(async () => { started.resolve(); await gate.promise; });
    await started.promise;
    const pending = draftQuestionCard(fixture.plugin, session, fixture.settings);
    fixture.plugin.settings = structuredClone(fixture.settings);
    fixture.plugin.settings.ai.channel = "siyuan";
    gate.resolve();
    await blocker;
    assert.deepEqual(await pending, { ok: true });
    assert.equal(fixture.count(models), 1);
});

test("模型执行期间来源归属变化，成功调用仍计量但不替换草稿", async () => {
    const fixture = harness();
    fixture.hooks[models] = () => { fixture.state.blockRoot = hostId; };
    const session = createFlashcardSession(source);
    const original = structuredClone(session.draft);
    assert.deepEqual(await draftQuestionCard(fixture.plugin, session, fixture.settings), { ok: false, reason: "sourceChanged" });
    assert.equal(await usageToday(fixture.plugin), 1);
    assert.deepEqual(session.draft, original);
});

for (const phase of ["queued", "modelReturn"]) {
    test(`AI 在 ${phase} 取消，丢弃结果且不会制卡`, async () => {
        const fixture = harness();
        const session = createFlashcardSession(source);
        const original = structuredClone(session.draft);
        const gate = deferred();
        const started = deferred();
        let blocker;
        if (phase === "queued") {
            blocker = enqueueEnrich(async () => { started.resolve(); await gate.promise; });
            await started.promise;
        } else {
            fixture.hooks[models] = async () => { started.resolve(); await gate.promise; };
        }
        const pending = draftQuestionCard(fixture.plugin, session, fixture.settings);
        if (phase === "modelReturn") await started.promise;
        cancelFlashcardSession(session);
        gate.resolve();
        if (blocker) await blocker;
        assert.deepEqual(await pending, { ok: false, reason: "cancelled" });
        assert.deepEqual(session.draft, original);
        assert.equal(await usageToday(fixture.plugin), phase === "queued" ? 0 : 1);
        assert.equal(fixture.count(inserts), 0);
    });
}

test("预览组件无编译警告，所有 UI 制卡入口统一进入预览，复用现有模态焦点", () => {
    const dialog = readFileSync(new URL("../src/ui/FlashcardDialog.svelte", import.meta.url), "utf8");
    assert.deepEqual(compile(dialog, { filename: "FlashcardDialog.svelte", generate: "client", warningFilter: keepNonLegacyWarnings }).warnings, []);
    assert.match(dialog, /bind:value=\{front\}/);
    assert.match(dialog, /bind:value=\{back\}/);
    assert.doesNotMatch(dialog, /\{@html/);
    const opener = readFileSync(new URL("../src/ui/flashcard-dialog.ts", import.meta.url), "utf8");
    assert.match(opener, /svelteDialog/);
    for (const path of ["../src/ui/ReaderTab.svelte", "../src/ui/HighlightView.svelte", "../src/index.ts"]) {
        const entry = readFileSync(new URL(path, import.meta.url), "utf8");
        assert.match(entry, /makeQuoteCardPreview\(/);
        assert.doesNotMatch(entry, /import \{ makeQuoteCard \}.*flashcard-service/);
    }
});

test("3.9 闪卡 V2 Active：牌组与入组直连 flashcard 实体 API，不再写旧 riff（正向）", async () => {
    const fixture = harness({ v2State: "Active" });

    const decks = await getRiffDecks();
    assert.deepEqual(decks.map((deck) => deck.id), ["v2-deck"]);
    assert.equal(fixture.count("/api/flashcard/listEntities"), 1);
    assert.equal(fixture.count("/api/riff/getRiffDecks"), 0);

    const created = await createRiffDeck("新卡组");
    assert.match(created.id, /^\d{14}-[0-9a-z]{7}$/);
    const mutation = fixture.calls.find((call) => call.route === "/api/flashcard/mutateEntities").body;
    assert.equal(mutation.mutations[0].entityType, "reviewSet");
    assert.equal(mutation.mutations[0].payload.name, "新卡组");
    assert.equal(fixture.count("/api/riff/createRiffDeck"), 0);

    await addRiffCards("v2-deck", [blockId]);
    const quick = fixture.calls.find((call) => call.route === "/api/flashcard/createQuickSources").body;
    assert.equal(typeof quick.createdAt, "number");
    assert.deepEqual(quick.blockIDs, [blockId]);
    const membership = fixture.calls.find((call) => call.route === "/api/flashcard/setReviewSetMemberships").body;
    assert.equal(membership.reviewSetID, "v2-deck");
    assert.deepEqual(membership.cardIDs, ["v2-card"]);
    assert.equal(membership.mode, "include");
    assert.equal(fixture.count("/api/riff/addRiffCards"), 0);
});

test("3.9 闪卡 V2 createQuickSources 返回嵌套 cards 时仍能提取卡片并入组（正向）", async () => {
    const fixture = harness({ v2State: "Active", v2NestedCards: true });
    await addRiffCards("v2-deck", [blockId]);
    const membership = fixture.calls.find((call) => call.route === "/api/flashcard/setReviewSetMemberships").body;
    assert.deepEqual(membership.cardIDs, ["v2-card"]);
});

test("3.9 闪卡非 Active：Legacy/Preparing/LegacyDiverged 只走旧 riff，零 V2 写入（负向）", async () => {    for (const state of ["Legacy", "Preparing", "LegacyDiverged"]) {
        const fixture = harness({ v2State: state });
        const decks = await getRiffDecks();
        assert.equal(decks[0].id, "test-deck");
        await addRiffCards("test-deck", [blockId]);
        assert.equal(fixture.count("/api/riff/getRiffDecks"), 1);
        assert.equal(fixture.count("/api/riff/addRiffCards"), 1);
        assert.equal(fixture.count("/api/flashcard/listEntities"), 0);
        assert.equal(fixture.count("/api/flashcard/createQuickSources"), 0);
        assert.equal(fixture.count("/api/flashcard/setReviewSetMemberships"), 0);
    }
});

test("3.8 无 /api/flashcard 路由：探测失败不阻断旧牌组链路（负向）", async () => {
    const fixture = harness();
    const decks = await getRiffDecks();
    assert.equal(decks[0].id, "test-deck");
    assert.equal(fixture.count("/api/riff/getRiffDecks"), 1);
    assert.equal(fixture.count("/api/flashcard/listEntities"), 0);
    await addRiffCards("test-deck", [blockId]);
    assert.equal(fixture.count("/api/riff/addRiffCards"), 1);
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), 0);
});

test("3.9 闪卡 V2 Active 但 createQuickSources 无卡片 ID：失败关闭，绝不回退旧写入（负向）", async () => {
    const fixture = harness({ v2State: "Active", v2EmptyCards: true });
    await assert.rejects(() => addRiffCards("v2-deck", [blockId]), /未返回卡片 ID/);
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), 1);
    assert.equal(fixture.count("/api/flashcard/setReviewSetMemberships"), 0);
    assert.equal(fixture.count("/api/riff/addRiffCards"), 0);
});

const inPlaceSource = { title: "来源文章", quote: "证据来自这段引文。", docId, blockId };
const inPlaceInput = { front: "这段引文说明了什么？", deckId: "v2-deck" };

function inPlaceV2(options = {}) {
    return harness({ v2State: "Active", ...options });
}

for (const [name, interrupt] of [
    ["写属性", (fixture) => { fixture.state.attrWriteFailures = 1; }],
    ["入组", (fixture) => { fixture.state.v2MembershipFailure = true; }],
    ["回读", (fixture) => { fixture.state.v2CreateLost = true; }],
]) {
    test(`SY3 ${name}中断后重启重试：V2 按原记录续做且同源同组只有一张卡（正向）`, async () => {
        const fixture = inPlaceV2();
        interrupt(fixture);
        const interrupted = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
        assert.equal(interrupted.ok, false);
        assert.equal(fixture.state.v2Cards.length, 1);
        assert.notEqual(await loadFlashcardRecovery(fixture.plugin), null);

        fixture.state.attrWriteFailures = 0;
        fixture.state.attrReadFailures = 0;
        fixture.state.v2MembershipFailure = false;
        fixture.state.v2CreateLost = false;
        clearFlashcardV2DetectionCache();
        const retried = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
        assert.equal(retried.ok, true);
        assert.equal(retried.cardBlockId, blockId);
        assert.equal(fixture.state.v2Cards.length, 1);
        assert.equal(fixture.count("/api/flashcard/createQuickSources"), 1);
        assert.deepEqual([...fixture.state.v2Memberships.get("v2-deck")], ["v2-card"]);
        assert.equal(fixture.attrs.get(blockId)["custom-riff-title"], inPlaceInput.front);
        assert.equal(fixture.attrs.get(blockId)["custom-lv-source"], "siyuan-glean");
        assert.equal(fixture.attrs.get(blockId)["custom-lv-carded"], "true");
        assert.equal(fixture.calls.some((call) => /updateBlock|insertBlock|createDocWithMd/.test(call.route)), false);
        assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
    });
}

test("SY3 属性回读中断后重启重试：属性已落盘但未确认，重试不重复建卡（正向）", async () => {
    const fixture = inPlaceV2();
    fixture.state.attrReadFailures = 99;
    const interrupted = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(interrupted.ok, false);
    assert.equal(interrupted.reason, "readbackFailed");
    assert.equal(fixture.state.v2Cards.length, 1);
    assert.equal(fixture.attrs.get(blockId)["custom-riff-title"], inPlaceInput.front);
    assert.notEqual(await loadFlashcardRecovery(fixture.plugin), null);

    fixture.state.attrReadFailures = 0;
    clearFlashcardV2DetectionCache();
    const retried = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(retried.ok, true);
    assert.equal(fixture.state.v2Cards.length, 1);
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), 1);
    assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
});

test("SY3 重启后设置页按原记录续做原位卡：复用同一卡并清理记录（正向）", async () => {
    const fixture = inPlaceV2();
    fixture.state.attrReadFailures = 99;
    const interrupted = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(interrupted.reason, "readbackFailed");
    assert.equal(fixture.attrs.get(blockId)["custom-riff-title"], inPlaceInput.front);

    fixture.state.attrReadFailures = 0;
    clearFlashcardV2DetectionCache();
    const resumed = await resumeFlashcardRecovery(fixture.plugin);
    assert.equal(resumed.ok, true);
    assert.equal(resumed.registered, true);
    assert.equal(fixture.state.v2Cards.length, 1);
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), 1);
    assert.deepEqual([...fixture.state.v2Memberships.get("v2-deck")], ["v2-card"]);
    assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
});

test("SY3 仅存在 inactive V2 旧卡时仍新建活跃卡并只入组新卡（负向）", async () => {
    const fixture = inPlaceV2();
    fixture.state.v2Cards.push({ id: "v2-card-old", blockID: blockId, inactive: true });
    const outcome = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(outcome.ok, true);
    const query = fixture.calls.find((call) => call.route === "/api/flashcard/queryCards");
    assert.equal(query.body.options.includeInactive, false);
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), 1);
    const active = fixture.state.v2Cards.filter((card) => card.blockID === blockId && !card.inactive);
    assert.equal(active.length, 1);
    assert.notEqual(active[0].id, "v2-card-old");
    assert.deepEqual([...fixture.state.v2Memberships.get("v2-deck")], [active[0].id]);
});

test("SY3 准备牌组后取消/来源变更在检查点前停止：零写入且不留悬空记录", async () => {
    for (const reason of ["cancelled", "sourceChanged"]) {
        const fixture = inPlaceV2();
        const session = createFlashcardSession(inPlaceSource);
        fixture.hooks["/api/flashcard/listEntities"] = () => {
            if (reason === "cancelled") cancelFlashcardSession(session);
            else fixture.state.blockRoot = hostId;
        };
        const outcome = await confirmInPlaceFlashcard(fixture.plugin, session, fixture.settings, { front: "这段引文说明了什么？" });
        assert.equal(outcome.ok, false);
        assert.equal(outcome.reason, reason);
        assert.equal(fixture.count("/api/flashcard/createQuickSources"), 0);
        assert.equal(fixture.count("/api/attr/setBlockAttrs"), 0);
        assert.equal(await loadFlashcardRecovery(fixture.plugin), null);
    }
});

test("SY3 原位记录缺提问文本时返回 needsConfirm，设置页仍可放弃记录（负向恢复路径）", async () => {
    const fixture = inPlaceV2();
    fixture.state.v2MembershipFailure = true;
    const first = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(first.reason, "registerFailed");
    const creates = fixture.count("/api/flashcard/createQuickSources");

    const resumed = await resumeFlashcardRecovery(fixture.plugin);
    assert.equal(resumed.ok, false);
    assert.equal(resumed.reason, "needsConfirm");
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), creates);
    assert.equal(fixture.count("/api/attr/setBlockAttrs"), 0);
    assert.notEqual(await loadFlashcardRecovery(fixture.plugin), null);
    await clearFlashcardRecovery(fixture.plugin, true);
    assert.equal(await loadFlashcardRecovery(fixture.plugin), null);

    const panel = readFileSync(new URL("../src/ui/FlashcardRecoveryPanel.svelte", import.meta.url), "utf8");
    assert.match(panel, /panelState === "needsConfirm"/);
    assert.match(panel, /panelState === "missing" \|\| panelState === "sourceChanged" \|\| panelState === "needsConfirm"/);
});

test("SY3 恢复记录存在但源块移走/删除：停止并提示，不写属性、不认领其他卡（负向）", async () => {
    const fixture = inPlaceV2();
    fixture.state.v2MembershipFailure = true;
    const first = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(first.reason, "registerFailed");
    const recovery = await loadFlashcardRecovery(fixture.plugin);
    assert.equal(recovery?.mode, "in-place");
    const creates = fixture.count("/api/flashcard/createQuickSources");

    fixture.state.v2MembershipFailure = false;
    fixture.state.blockRoot = hostId;
    const beforeAttrs = structuredClone(fixture.attrs.get(blockId));
    const retried = await confirmInPlaceFlashcard(fixture.plugin, createFlashcardSession(inPlaceSource), fixture.settings, inPlaceInput);
    assert.equal(retried.ok, false);
    assert.equal(retried.reason, "sourceChanged");
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), creates);
    assert.deepEqual(fixture.attrs.get(blockId), beforeAttrs);

    const resumed = await resumeFlashcardRecovery(fixture.plugin);
    assert.equal(resumed.ok, false);
    assert.equal(resumed.reason, "sourceChanged");
    assert.equal(fixture.count("/api/flashcard/createQuickSources"), creates);
    assert.notEqual(await loadFlashcardRecovery(fixture.plugin), null);
});
