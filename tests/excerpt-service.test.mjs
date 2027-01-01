import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-excerpt:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-excerpt:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanExcerptPost(...args);",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { excerptFromSelection, exportQuotesToDoc, insertQuoteExcerpt, QuoteExportError, selectionBelongsToHost } = await import("../src/services/excerpt-service.ts");

const validBlockId = "20261004120000-aaaaaaa";

function element(parent = null, attributes = {}) {
    const node = {
        nodeType: 1,
        parentElement: parent,
        children: [],
        contains(candidate) {
            return candidate === node || node.children.some((child) => child.contains(candidate));
        },
        closest(selector) {
            if (selector !== "[data-node-id]") return null;
            let current = node;
            while (current) {
                if (Object.hasOwn(current.attributes, "data-node-id")) return current;
                current = current.parentElement;
            }
            return null;
        },
        getAttribute(name) {
            return node.attributes[name] ?? null;
        },
        attributes,
    };
    if (parent) parent.children.push(node);
    return node;
}

function textNode(parent) {
    const node = { nodeType: 3, parentElement: parent, contains(candidate) { return candidate === node; } };
    parent.children.push(node);
    return node;
}

function range(startContainer, endContainer) {
    return { startContainer, endContainer };
}

function selection({ anchorNode, focusNode, ranges, text = "选中的文字", collapsed = false, getRangeAt, stringify } = {}) {
    let textReads = 0;
    return {
        isCollapsed: collapsed,
        anchorNode,
        focusNode,
        rangeCount: ranges?.length ?? 0,
        getRangeAt(index) {
            if (getRangeAt) return getRangeAt(index);
            return ranges[index];
        },
        toString() {
            textReads += 1;
            if (stringify) return stringify();
            return text;
        },
        get textReads() {
            return textReads;
        },
    };
}

function bodyFixture(firstAttributes = { "data-node-id": validBlockId }, secondAttributes = { "data-node-id": "20261004120001-bbbbbbb" }) {
    const host = element();
    const firstBlock = element(host, firstAttributes);
    const secondBlock = element(host, secondAttributes);
    return {
        host,
        firstText: textNode(firstBlock),
        secondText: textNode(secondBlock),
        outside: textNode(element()),
    };
}

test("接受正文内反向跨块选区，并保留 Unicode 与 4000 字上限", () => {
    const fixture = bodyFixture();
    const picked = selection({
        anchorNode: fixture.secondText,
        focusNode: fixture.firstText,
        ranges: [range(fixture.firstText, fixture.secondText)],
        text: `  中文🙂\n 世界  ${"a".repeat(4005)}`,
    });

    const result = excerptFromSelection(fixture.host, picked);

    assert.equal(result.blockId, "20261004120001-bbbbbbb");
    assert.equal(result.text, "中文🙂\n世界 " + "a".repeat(3992));
    assert.equal(picked.textReads, 1);
});

test("selectionchange 宿主门禁只检查 anchor/focus，不读取 range 或文本", () => {
    const fixture = bodyFixture();
    const inside = selection({ anchorNode: fixture.firstText, focusNode: fixture.secondText, ranges: [range(fixture.firstText, fixture.secondText)] });
    const outside = selection({ anchorNode: fixture.outside, focusNode: fixture.firstText, ranges: [range(fixture.outside, fixture.firstText)] });
    assert.equal(selectionBelongsToHost(fixture.host, inside), true);
    assert.equal(selectionBelongsToHost(fixture.host, outside), false);
    assert.equal(selectionBelongsToHost(fixture.host, selection({ anchorNode: fixture.firstText, focusNode: fixture.secondText, ranges: [], collapsed: true })), false);
    assert.equal(selectionBelongsToHost(fixture.host, selection({ anchorNode: null, focusNode: fixture.secondText, ranges: [] })), false);
    assert.equal(inside.textReads, 0);
    assert.equal(outside.textReads, 0);
});

test("拒绝 anchor/focus 越界、任一 Range 越界、缺失 Range 或读取异常，且不读取文本", () => {
    const fixture = bodyFixture();
    const cases = [
        selection({ anchorNode: fixture.outside, focusNode: fixture.firstText, ranges: [range(fixture.outside, fixture.firstText)] }),
        selection({ anchorNode: fixture.firstText, focusNode: fixture.outside, ranges: [range(fixture.firstText, fixture.outside)] }),
        selection({ anchorNode: fixture.firstText, focusNode: fixture.secondText, ranges: [range(fixture.firstText, fixture.secondText), range(fixture.secondText, fixture.outside)] }),
        selection({ anchorNode: fixture.firstText, focusNode: fixture.secondText, ranges: [undefined] }),
        selection({ anchorNode: fixture.firstText, focusNode: fixture.secondText, ranges: [range(fixture.firstText, fixture.secondText)], getRangeAt() { throw new Error("range read failed"); } }),
    ];

    for (const candidate of cases) {
        assert.equal(excerptFromSelection(fixture.host, candidate), null);
        assert.equal(candidate.textReads, 0);
    }
});

test("Selection.toString 抛错时优雅返回 null", () => {
    const fixture = bodyFixture();
    const picked = selection({
        anchorNode: fixture.firstText,
        focusNode: fixture.secondText,
        ranges: [range(fixture.firstText, fixture.secondText)],
        stringify() { throw new Error("selection read failed"); },
    });

    assert.equal(excerptFromSelection(fixture.host, picked), null);
    assert.equal(picked.textReads, 1);
});

test("空范围、折叠或空文本没有摘录", () => {
    const fixture = bodyFixture();
    const validRange = [range(fixture.firstText, fixture.firstText)];

    assert.equal(excerptFromSelection(fixture.host, selection({ anchorNode: fixture.firstText, focusNode: fixture.firstText, ranges: [] })), null);
    assert.equal(excerptFromSelection(fixture.host, selection({ anchorNode: fixture.firstText, focusNode: fixture.firstText, ranges: validRange, collapsed: true })), null);
    assert.equal(excerptFromSelection(fixture.host, selection({ anchorNode: fixture.firstText, focusNode: fixture.firstText, ranges: validRange, text: " \n\t " })), null);
});

test("缺失或非法块 ID 降级为空定位，但仍返回正文文本", () => {
    for (const attributes of [{}, { "data-node-id": "not-a-block" }]) {
        const fixture = bodyFixture(attributes);
        const picked = selection({ anchorNode: fixture.firstText, focusNode: fixture.firstText, ranges: [range(fixture.firstText, fixture.firstText)] });

        assert.deepEqual(excerptFromSelection(fixture.host, picked), { text: "选中的文字", blockId: "" });
    }
});

test("插入摘录先校验目标块 ID，合法 ID 才调用内核", async () => {
    const calls = [];
    globalThis.__gleanExcerptPost = async (route, body) => {
        calls.push({ route, body });
        return { code: 0, data: [{ doOperations: [{ id: "20261004120002-ccccccc" }] }] };
    };

    await assert.rejects(insertQuoteExcerpt("bad-id", "文字"), /ID 无效/);
    assert.equal(calls.length, 0);
    assert.equal(await insertQuoteExcerpt(validBlockId, "文字"), "20261004120002-ccccccc");
    const inserts = calls.filter((call) => call.route === "/api/block/insertBlock");
    assert.equal(inserts.length, 1);
    assert.equal(inserts[0].body.previousID, validBlockId);
});

test("插入摘录支持附加 memo 个人思考批注", async () => {
    const calls = [];
    globalThis.__gleanExcerptPost = async (route, body) => {
        calls.push({ route, body });
        return { code: 0, data: [{ doOperations: [{ id: "20261004120003-ddddddd" }] }] };
    };

    assert.equal(await insertQuoteExcerpt(validBlockId, "重要观点", "很有启发的论述"), "20261004120003-ddddddd");
    assert.equal(calls.length, 1);
    assert.ok(calls[0].body.data.includes("重要观点"));
    assert.ok(calls[0].body.data.includes("💡 很有启发的论述"));
});

const exportEntry = {
    id: "20261014115900-aaaaaaa",
    rootId: "20261014115800-bbbbbbb",
    text: "选中的引用内容",
    title: "来源文章",
    site: "example.test",
    tags: [],
    aiTags: [],
    color: "",
};
const exportKey = "20261014120000-ccccccc";

test("摘录导出同一操作键的并发提交只创建一次", async () => {
    const entered = Promise.withResolvers();
    const release = Promise.withResolvers();
    let creates = 0;
    const calls = [];
    globalThis.__gleanExcerptPost = async (route, body) => {
        calls.push({ route, body });
        if (route === "/api/filetree/createDocWithMd") {
            creates += 1;
            entered.resolve();
            await release.promise;
            return { code: 0, data: "20261014120001-ddddddd" };
        }
        if (route === "/api/query/sql") return { code: 0, data: [] };
        assert.fail(`Unexpected route ${route}`);
    };

    const first = exportQuotesToDoc([exportEntry], "box-export-concurrent", exportKey);
    await entered.promise;
    const second = exportQuotesToDoc([exportEntry], "box-export-concurrent", exportKey);
    release.resolve();

    assert.deepEqual(await Promise.all([first, second]), ["20261014120001-ddddddd", "20261014120001-ddddddd"]);
    assert.equal(creates, 1);
    assert.match(calls.find((call) => call.route === "/api/filetree/createDocWithMd").body.path, /-ccccccc$/);
});

test("创建响应丢失时按确切目标路径对账，找到唯一文档则恢复成功", async () => {
    let targetPath = "";
    const calls = [];
    globalThis.__gleanExcerptPost = async (route, body) => {
        calls.push({ route, body });
        if (route === "/api/filetree/createDocWithMd") {
            targetPath = body.path;
            throw new Error("connection lost after create");
        }
        if (route === "/api/query/sql") {
            assert.ok(body.stmt.includes(`hpath = '${targetPath}'`));
            assert.match(body.stmt, /LIMIT 2$/);
            return { code: 0, data: [{ id: "20261014120002-eeeeeee", box: "box-export-reconcile", hpath: targetPath }] };
        }
        assert.fail(`Unexpected route ${route}`);
    };

    assert.equal(await exportQuotesToDoc([exportEntry], "box-export-reconcile", exportKey), "20261014120002-eeeeeee");
    assert.equal(calls.filter((call) => call.route === "/api/filetree/createDocWithMd").length, 1);
});

test("未知创建结果重试只查原目标，不会再次 createDocWithMd", async () => {
    let creates = 0;
    globalThis.__gleanExcerptPost = async (route) => {
        if (route === "/api/filetree/createDocWithMd") {
            creates += 1;
            throw new Error("connection lost and no row has appeared");
        }
        if (route === "/api/query/sql") return { code: 0, data: [] };
        assert.fail(`Unexpected route ${route}`);
    };

    await assert.rejects(exportQuotesToDoc([exportEntry], "box-export-unknown", exportKey), (error) => {
        assert.ok(error instanceof QuoteExportError);
        assert.equal(error.reason, "unknown");
        assert.equal(error.operationKey, exportKey);
        return true;
    });
    await assert.rejects(exportQuotesToDoc([exportEntry], "box-export-unknown"), (error) => {
        assert.ok(error instanceof QuoteExportError);
        assert.equal(error.reason, "unknown");
        assert.equal(error.operationKey, exportKey);
        return true;
    });
    assert.equal(creates, 1);
});

test("P0-GLEAN-1：阅读态 preview 禁止返回文档根节点 docId，优先取段落 [id] 或空串交由文本反查", () => {
    const docId = "20261125101959-rootdoc";
    const paraId = "20261125101959-para001";
    const host = element();
    const docRoot = element(host, { "data-node-id": docId, "data-type": "NodeDocument" });
    const previewWrap = element(docRoot, { class: "protyle-preview", "data-node-id": docId });
    const typography = element(previewWrap, { class: "b3-typography" });
    const para = element(typography, { id: paraId });
    const paraText = textNode(para);
    const unIdedSpan = element(typography, {});
    const unIdedText = textNode(unIdedSpan);

    // 1. 段落带 id 时必须返回段落块 ID，绝不返回外层 docId
    const pickedPara = selection({
        anchorNode: paraText,
        focusNode: paraText,
        ranges: [range(paraText, paraText)],
        text: "阅读态选中的段落文字",
    });
    assert.deepEqual(excerptFromSelection(host, pickedPara, docId), {
        text: "阅读态选中的段落文字",
        blockId: paraId,
    });

    // 2. 即使节点本身无 id，也不得越级返回 NodeDocument / docId，必须返回空串交由 resolveExcerptBlockId 反查
    const pickedUnIded = selection({
        anchorNode: unIdedText,
        focusNode: unIdedText,
        ranges: [range(unIdedText, unIdedText)],
        text: "无块 ID 的文本",
    });
    assert.deepEqual(excerptFromSelection(host, pickedUnIded, docId), {
        text: "无块 ID 的文本",
        blockId: "",
    });
});

test("同一导出恢复键不能被另一份内容复用", async () => {
    globalThis.__gleanExcerptPost = async (route) => {
        if (route === "/api/filetree/createDocWithMd") throw new Error("connection lost");
        if (route === "/api/query/sql") return { code: 0, data: [] };
        assert.fail(`Unexpected route ${route}`);
    };
    await assert.rejects(exportQuotesToDoc([exportEntry], "box-export-changed", exportKey), { reason: "unknown" });
    await assert.rejects(exportQuotesToDoc([{ ...exportEntry, text: "修改后的引用" }], "box-export-changed", exportKey), { reason: "operationChanged" });
});

test("P1-R9-GLEAN-2: 紧列表 <li> 跳过 NodeListItem 并向外部 NodeList 或叶子段落锚定，避免误插引述块", async () => {
    const docId = "20261125110000-docroot";
    const listId = "20261125110001-list001";
    const liId = "20261125110002-item001";

    // 1. 阅读态紧列表：<li> 带 id，外层 <ul> 带 listId
    const host = element();
    const preview = element(host, { class: "protyle-preview" });
    const typo = element(preview, { class: "b3-typography" });
    const ul = element(typo, { id: listId });
    const li = element(ul, { id: liId });
    li.tagName = "LI";
    const liText = textNode(li);

    const picked = selection({
        anchorNode: liText,
        focusNode: liText,
        ranges: [range(liText, liText)],
        text: "紧列表条目内容",
    });
    const res = excerptFromSelection(host, picked, docId);
    assert.deepEqual(res, { text: "紧列表条目内容", blockId: listId }, "跳过 <li> 节点本身，落点到外层列表而非 NodeListItem");

    // 2. insertQuoteExcerpt 在 normalizeListAnchor: true 时将 NodeListItem ('i') 解析为外层 NodeList ('l')
    const insertCalls = [];
    globalThis.__gleanExcerptPost = async (route, body) => {
        if (route === "/api/query/sql") {
            if (body.stmt.includes(liId)) {
                return { code: 0, data: [{ id: liId, type: "i", parent_id: listId }] };
            }
            if (body.stmt.includes(listId)) {
                return { code: 0, data: [{ id: listId, type: "l", parent_id: docId }] };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/block/insertBlock") {
            insertCalls.push(body);
            return { code: 0, data: [{ doOperations: [{ id: "20261125110003-quote01" }] }] };
        }
        return { code: 0, data: [] };
    };

    const quoteId = await insertQuoteExcerpt(liId, "紧列表条目内容", undefined, { normalizeListAnchor: true });
    assert.equal(quoteId, "20261125110003-quote01");
    assert.equal(insertCalls.length, 1);
    assert.equal(insertCalls[0].previousID, listId);
});
