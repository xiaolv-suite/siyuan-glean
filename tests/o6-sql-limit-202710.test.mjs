/**
 * 2027.1.0 O6：拾遗仓 SQL 无 LIMIT 清零回归（findDocsByTitle 分页 / 死链体检批读 ≤64+LIMIT）。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-o6-202710:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-o6-202710:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__o6GleanPost(...args); export const getFrontend = () => 'desktop'; export class Plugin {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { findDocsByTitle } = await import("../src/api/av.ts");
const { evaluateDeadLinkOccurrences } = await import("../src/services/dead-link-audit-service.ts");

const docId = (i) => `20261004120000-${String(i + 1).padStart(7, "0")}`;
const blockId = (i) => `20261004130000-${String(i + 1).padStart(7, "0")}`;

test("O6 2027.1.0 findDocsByTitle 同名文档全集按 ≤64 分页（LIMIT 50 OFFSET）", async () => {
    const notebook = "20261004100000-box0001";
    const title = "同名文档";
    const docs = Array.from({ length: 120 }, (_, i) => ({
        id: docId(i),
        content: title,
        hpath: `/${title}-${i}`,
        box: notebook,
        updated: "20261004120000",
    }));
    const sqls = [];
    globalThis.__o6GleanPost = async (route, body) => {
        assert.equal(route, "/api/query/sql");
        const stmt = String(body?.stmt ?? "");
        sqls.push(stmt);
        assert.match(stmt, /ORDER BY id ASC LIMIT 50 OFFSET \d+$/);
        const offset = Number(stmt.match(/OFFSET (\d+)$/)?.[1] ?? 0);
        return { code: 0, data: docs.slice(offset, offset + 50) };
    };

    const rows = await findDocsByTitle(notebook, title);
    assert.equal(rows.length, 120);
    assert.deepEqual(rows.map((row) => row.id), docs.map((doc) => doc.id));
    assert.equal(sqls.length, 3);
    assert.deepEqual(sqls.map((stmt) => Number(stmt.match(/OFFSET (\d+)$/)[1])), [0, 50, 100]);
});

test("O6 2027.1.0 死链体检 defaultQueryBlocks 按 ≤64 分片 + LIMIT 校验超 64 块引用不误判 dead", async () => {
    const ids = Array.from({ length: 120 }, (_, i) => blockId(i));
    const sqls = [];
    globalThis.__o6GleanPost = async (route, body) => {
        assert.equal(route, "/api/query/sql");
        const stmt = String(body?.stmt ?? "");
        sqls.push(stmt);
        const inMatch = stmt.match(/id IN \(([^)]+)\)/);
        const inIds = inMatch ? [...inMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]) : [];
        const limit = Number(stmt.match(/LIMIT (\d+)$/)?.[1] ?? 64);
        assert.equal(limit, inIds.length);
        assert.ok(limit <= 64);
        return { code: 0, data: inIds.slice(0, limit).map((id) => ({ id })) };
    };
    const occurrences = ids.map((id, i) => ({
        scope: "current",
        sourceId: "20261230000000-doc0001",
        sourceTitle: "测试文档",
        sourcePath: "/测试文档",
        line: i + 1,
        text: "block ref",
        target: `siyuan://blocks/${id}`,
        kind: "siyuan-block",
    }));

    const results = await evaluateDeadLinkOccurrences(occurrences, { now: "2027-01-01T00:00:00.000Z" });
    assert.equal(results.length, 120);
    assert.ok(results.every((item) => item.verdict === "alive" && item.reason === "block-found"));
    assert.equal(sqls.length, 3);
    const counts = sqls.map((stmt) => [...stmt.matchAll(/'([^']+)'/g)].length);
    assert.deepEqual(counts, [50, 50, 20]);
});
