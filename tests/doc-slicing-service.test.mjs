import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-doc-slicing:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-doc-slicing:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanDocSlicingPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

globalThis.__gleanDocSlicingPost = (endpoint, payload) => {
    if (endpoint === "/api/filetree/createDocWithMd") {
        return { code: 0, data: "20261027120000-slice01" };
    }
    if (endpoint === "/api/attr/setBlockAttrs" || endpoint === "/api/attr/getBlockAttrs") {
        return { code: 0, data: null };
    }
    return { code: 0, data: null };
};

const { createSliceSubDocuments, clearSliceDocCheckpointsForTest } = await import("../src/services/doc-slicing-service.ts");

test("createSliceSubDocuments 在缺失笔记本或存储路径时安全拒止", async () => {
    const context = {
        id: "20261027120000-root001",
        title: "万字长文",
        status: "reading",
        contentType: "fulltext",
        url: "https://example.com/long-article",
        location: { box: "", hpath: "" },
        readMinutesRaw: null,
    };

    const plan = {
        totalSlices: 2,
        targetMinutes: 8,
        slices: [
            {
                index: 1,
                title: "第 1 片：引言",
                startBlockId: "20261027120000-blk0001",
                sectionIds: ["20261027120000-blk0001"],
                sectionTitles: ["引言"],
                estimatedWords: 1200,
                estimatedMinutes: 3,
            },
        ],
    };

    const result = await createSliceSubDocuments({}, context, plan);
    assert.equal(result.ok, false);
    assert.equal(result.createdCount, 0);
    assert.equal(result.failedCount, 1);
    assert.ok(result.errors[0].includes("无法获取"));
});

test("createSliceSubDocuments 建文后写属性失败仍记录已建 docId，重试复用不再重复建文", async () => {
    clearSliceDocCheckpointsForTest();
    let createCount = 0;
    let failWriteAttrs = true;
    const savedAttrs = new Map();
    globalThis.__gleanDocSlicingPost = (endpoint, payload) => {
        if (endpoint === "/api/filetree/createDocWithMd") {
            createCount += 1;
            return { code: 0, data: "20261125120000-slice99" };
        }
        if (endpoint === "/api/attr/setBlockAttrs") {
            if (failWriteAttrs) return { code: 1, msg: "temporary attr write error" };
            savedAttrs.set(payload.id, payload.attrs);
            return { code: 0, data: null };
        }
        if (endpoint === "/api/attr/getBlockAttrs") {
            return { code: 0, data: savedAttrs.get(payload.id) ?? {} };
        }
        if (endpoint === "/api/query/sql") {
            return { code: 0, data: [{ id: "20261125120000-slice99", content: "第 1 片：引言", hpath: "/长文/第 1 片：引言", box: "nb-slice", updated: "20261125120000" }] };
        }
        return { code: 0, data: null };
    };

    const plugin = {
        async loadData() { return undefined; },
        async saveData() {},
    };
    const context = {
        id: "20261125120000-root002",
        title: "万字长文",
        status: "reading",
        contentType: "fulltext",
        url: "https://example.com/long-article-2",
        location: { box: "nb-slice", hpath: "/长文" },
        readMinutesRaw: null,
    };
    const plan = {
        totalSlices: 1,
        targetMinutes: 8,
        slices: [
            {
                index: 1,
                title: "第 1 片：引言",
                startBlockId: "20261125120000-blk0002",
                sectionIds: ["20261125120000-blk0002"],
                sectionTitles: ["引言"],
                estimatedWords: 1200,
                estimatedMinutes: 3,
            },
        ],
    };

    const first = await createSliceSubDocuments(plugin, context, plan);
    assert.equal(createCount, 1);
    assert.equal(first.createdCount, 1);
    assert.deepEqual(first.createdDocIds, ["20261125120000-slice99"]);
    assert.equal(first.failedCount, 1);

    failWriteAttrs = false;
    const retry = await createSliceSubDocuments(plugin, context, plan);
    assert.equal(createCount, 1, "重试不得再次调用 createDocWithMd 制造重复切片");
    assert.equal(retry.createdCount, 1);
    assert.equal(retry.failedCount, 0);
    assert.deepEqual(retry.createdDocIds, ["20261125120000-slice99"]);
});
