export const NOTEBOOK_ID = "20261004110000-box0001";
export const HOST_ID = "20261004120000-host001";
export const AV_ID = "20261004100000-av00001";
export const DB_BLOCK_ID = "20261004100000-db00001";
export const BLOCK_KEY = "20261004100000-key0001";
export const STATUS_KEY = "20261004100000-key0002";
export const LIBRARY_TITLE = "读库数据库";

export const docId = (index) => `20261004120000-${String(index + 1).padStart(7, "0")}`;
export const itemId = (index) => `20261005120000-${String(index + 1).padStart(7, "0")}`;

export function buildDataset(count = 5001) {
    const docs = [];
    const attrs = new Map();
    const rows = [];
    for (let index = 0; index < count; index += 1) {
        const id = docId(index);
        const updated = `202610${String((index % 28) + 1).padStart(2, "0")}120000`;
        const status = index % 3 === 0 ? "reading" : index % 3 === 1 ? "later" : "done";
        docs.push({
            id,
            content: `文章 ${index + 1}`,
            hpath: `/剪藏/文章 ${index + 1}`,
            box: NOTEBOOK_ID,
            updated,
            tag: "剪藏",
        });
        attrs.set(id, {
            "custom-clip-status": status,
            "custom-clip-url": `https://example.test/${index + 1}`,
            "custom-clip-site": `site-${index % 5}.example.test`,
            "custom-clip-src": "manual",
            "custom-clip-time": updated,
            "custom-clip-words": "1200",
            "custom-clip-minutes": "5",
            "custom-clip-priority": String((index % 5) + 1),
            "custom-clip-rating": String(index % 6),
            "custom-clip-favorite": index % 7 === 0 ? "true" : "false",
            tags: `剪藏,标签${index % 4}`,
            "custom-clip-ai-tags": "ai-a,ai-b",
        });
        rows.push({
            id: itemId(index),
            cells: [
                { value: { keyID: BLOCK_KEY, type: "block", block: { id, content: `文章 ${index + 1}` } } },
                { value: { keyID: STATUS_KEY, type: "select", mSelect: [{ content: status }] } },
            ],
        });
    }
    return { count, docs, attrs, rows };
}

export function buildIndex(dataset) {
    const clips = {};
    for (const doc of dataset.docs) {
        const a = dataset.attrs.get(doc.id);
        clips[doc.id] = {
            id: doc.id,
            title: doc.content,
            hpath: doc.hpath,
            box: doc.box,
            status: a["custom-clip-status"],
            url: a["custom-clip-url"],
            site: a["custom-clip-site"],
            author: "",
            tags: ["剪藏", `标签${Number(doc.id.slice(-7)) % 4}`],
            src: "manual",
            time: a["custom-clip-time"],
            doneTime: "",
            words: 1200,
            minutes: 5,
            priority: Number(a["custom-clip-priority"]),
            rating: Number(a["custom-clip-rating"]),
            favorite: a["custom-clip-favorite"] === "true",
            surfaced: "",
            summary: "",
            snapshot: "",
            aiTags: ["ai-a", "ai-b"],
            contentType: "link",
            timeSource: "manual",
            updated: doc.updated,
        };
    }
    return { version: 1, updatedAt: "2026-12-14T00:00:00.000Z", clips, candidates: {} };
}

/** 安装内存内核 mock：SQL/属性/AV 每次请求都带固定往返延迟（默认 12ms）。 */
export function installMock({ latencyMs = 12, dataset }) {
    const calls = { sql: 0, attrs: 0, av: 0, other: 0, avAt: [] };
    const sleep = () => latencyMs > 0 ? new Promise((resolve) => setTimeout(resolve, latencyMs)) : Promise.resolve();
    const hostDoc = {
        id: HOST_ID,
        content: LIBRARY_TITLE,
        hpath: `/04-小驴拾遗/${LIBRARY_TITLE}`,
        box: NOTEBOOK_ID,
        updated: "20261004130000",
        tag: "",
    };
    globalThis.__SY4_UI_CALLS__ = calls;
    globalThis.__SY4_UI_POST__ = async (route, body) => {
        if (route === "/api/query/sql") {
            calls.sql += 1;
            await sleep();
            const stmt = String(body?.stmt ?? "");
            if (stmt.includes("FROM blocks WHERE parent_id") || stmt.includes("type='av'")) {
                return { code: 0, data: [{ id: DB_BLOCK_ID, parent_id: HOST_ID, markdown: `<div data-av-id="${AV_ID}" data-av-type="table"></div>` }] };
            }
            if (stmt.includes(`content = '${LIBRARY_TITLE}'`)) {
                return { code: 0, data: [{ ...hostDoc }] };
            }
            if (stmt.includes("id IN (")) {
                const ids = new Set([...stmt.matchAll(/'(20261004120000-[0-9a-z]{7})'/g)].map((m) => m[1]));
                return { code: 0, data: dataset.docs.filter((doc) => ids.has(doc.id)) };
            }
            const limit = Number(stmt.match(/LIMIT (\d+)/)?.[1] ?? 0);
            const offset = Number(stmt.match(/OFFSET (\d+)/)?.[1] ?? 0);
            if (limit > 0) {
                if (stmt.includes("tag LIKE") && !stmt.includes("ial LIKE '%custom-clip-status%'")) return { code: 0, data: [] };
                if (stmt.includes("box IN (") && !stmt.includes(NOTEBOOK_ID)) return { code: 0, data: [] };
                return { code: 0, data: dataset.docs.slice(offset, offset + limit) };
            }
            return { code: 0, data: [] };
        }
        if (route === "/api/attr/batchGetBlockAttrs") {
            calls.attrs += 1;
            await sleep();
            const out = {};
            for (const id of body?.ids ?? []) {
                if (id === HOST_ID) out[id] = { "custom-clip-internal": "true" };
                else if (dataset.attrs.has(id)) out[id] = dataset.attrs.get(id);
            }
            return { code: 0, data: out };
        }
        if (route === "/api/av/renderAttributeView") {
            calls.av += 1;
            await sleep();
            calls.avAt.push(performance.now());
            const page = Number(body.page ?? 1);
            const size = Number(body.pageSize ?? 200);
            return { code: 0, data: { view: { columns: [{ id: BLOCK_KEY, name: "文档", type: "block" }, { id: STATUS_KEY, name: "状态", type: "select" }], rows: dataset.rows.slice((page - 1) * size, page * size), rowCount: dataset.rows.length } } };
        }
        calls.other += 1;
        await sleep();
        if (route === "/api/notebook/lsNotebooks") return { code: 0, data: { notebooks: [{ id: NOTEBOOK_ID, name: "基准本" }] } };
        if (route === "/api/export/exportMdContent") return { code: 0, data: { hPath: "/剪藏", content: "正文" } };
        if (route === "/api/attr/getBlockAttrs") return { code: 0, data: {} };
        if (route === "/api/setting/getCloudURL") return { code: 0, data: { url: "" } };
        if (route === "/api/notebook/getNotebookConf") return { code: 0, data: {} };
        return { code: 0, data: {} };
    };
}
