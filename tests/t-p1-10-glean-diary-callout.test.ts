import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

import {
    LV_FOOTPRINT_ATTR,
    LV_FOOTPRINT_DATE_ATTR,
    LV_FOOTPRINT_HASH_ATTR,
    hashFootprintManagedLines,
    materializeLegacyBodyMarkdown,
    parseFootprintCalloutMarkdown,
    renderMergedFootprintCallout,
    sanitizeFootprintText,
    upsertDiaryFootprint,
} from "../src/libs/core/lv-diary-callout.ts";
import { buildFootprintEntriesFromLifeLogRows } from "../src/domain/diary-footprint.ts";

function makeTransport() {
    const docs = new Map<string, Array<{ id: string; markdown: string; attrs: Record<string, string> }>>();
    let seq = 0;
    const find = (id: string) => {
        for (const blocks of docs.values()) {
            const hit = blocks.find((b) => b.id === id);
            if (hit) return hit;
        }
        return null;
    };
    return {
        docs,
        seed(docId: string, blocks: Array<{ id: string; markdown: string }>) {
            docs.set(docId, blocks.map((b) => ({ ...b, attrs: {} })));
        },
        async getChildBlocks(docId: string) {
            return (docs.get(docId) || []).map((b) => ({ id: b.id, type: "b", markdown: b.markdown, ial: "" }));
        },
        async getBlockAttrs(id: string) {
            const b = find(id);
            return b ? { ...b.attrs } : null;
        },
        async setBlockAttrs(id: string, attrs: Record<string, string | null>) {
            const b = find(id);
            if (!b) throw new Error("block not found");
            for (const [k, v] of Object.entries(attrs)) {
                if (v === null) delete b.attrs[k];
                else b.attrs[k] = String(v);
            }
        },
        async getBlockKramdown(id: string) {
            return find(id)?.markdown ?? null;
        },
        async appendBlock(parentID: string, data: string) {
            const doc = docs.get(parentID)!;
            const id = `blk-${++seq}`;
            doc.push({ id, markdown: data, attrs: {} });
            return [{ doOperations: [{ id }] }];
        },
        async updateBlock(id: string, data: string) {
            const b = find(id);
            assert.ok(b);
            b.markdown = data;
            return { ok: true };
        },
    };
}

test("T-P1-10 glean 投影模块：同日阅读足迹聚合 1 个折叠 Callout，模板头零覆写", async () => {
    const t = makeTransport();
    t.seed("doc-diary", [{ id: "tpl-head", markdown: "# 模板日记头" }]);
    const e1 = { eventId: "glean-reading-a", date: "2027-01-02", time: "09:00", source: "siyuan-glean", sourceLabel: "拾遗", icon: "📖", text: "文章 A · 站点", refDocId: "20270102090000-art0001", refTitle: "文章 A" };
    const r1 = await upsertDiaryFootprint(t, { docId: "doc-diary", date: "2027-01-02", entries: [e1] });
    assert.equal(r1.ok, true);
    assert.equal(r1.created, true);
    const doc = t.docs.get("doc-diary")!;
    assert.equal(doc.length, 2);
    assert.equal(doc[0].markdown, "# 模板日记头");
    const callout = doc[1];
    assert.equal(callout.attrs[LV_FOOTPRINT_ATTR], "1");
    assert.equal(callout.attrs[LV_FOOTPRINT_DATE_ATTR], "2027-01-02");
    assert.equal(callout.attrs.fold, "1");
    assert.equal((callout.markdown.match(/\[!info\]/g) || []).length, 1);
    assert.ok(callout.markdown.includes("文章 A") && callout.markdown.includes("09:00"));

    const r2 = await upsertDiaryFootprint(t, {
        docId: "doc-diary",
        date: "2027-01-02",
        entries: [
            e1,
            { eventId: "glean-reading-b", date: "2027-01-02", time: "10:30", source: "siyuan-glean", sourceLabel: "拾遗", icon: "📖", text: "文章 B" },
        ],
    });
    assert.equal(r2.created, false);
    assert.equal(r2.updated, true);
    assert.equal(doc.length, 2, "同日仍仅 1 个 Callout");
    assert.equal(doc[0].markdown, "# 模板日记头");
    const parsed = parseFootprintCalloutMarkdown(callout.markdown);
    assert.equal(parsed.managedLines.length, 2);
    assert.equal(callout.attrs[LV_FOOTPRINT_HASH_ATTR], hashFootprintManagedLines(parsed.managedLines));

    // 手改托管行 fail-closed
    callout.markdown = callout.markdown.replace("文章 A", "文章 A（我改的）");
    const r3 = await upsertDiaryFootprint(t, {
        docId: "doc-diary",
        date: "2027-01-02",
        entries: [{ eventId: "glean-reading-c", date: "2027-01-02", time: "11:00", source: "siyuan-glean", text: "文章 C" }],
    });
    assert.equal(r3.skippedUserEdited, true);
    assert.ok(callout.markdown.includes("文章 A（我改的）"));
    assert.equal(callout.markdown.includes("文章 C"), false);
});

test("T-P1-10 glean 追评物化正文：custom-clip-hl-replies 幂等落正文、无裸 HTML", () => {
    const attrs = {
        "custom-clip-hl-replies": JSON.stringify([
            { id: "r1", time: "2027-01-02 09:00", md: "追评一 <script>x</script>" },
            { id: "r2", md: "追评二" },
        ]),
    };
    const first = materializeLegacyBodyMarkdown("# 摘录\n\n> 原文", attrs);
    assert.equal(first.hadLegacyContent, true);
    assert.deepEqual(first.appendedFields, ["custom-clip-hl-replies"]);
    assert.ok(first.markdown.includes("**💬 追评 / 回复**"));
    assert.ok(first.markdown.includes("追评一") && first.markdown.includes("追评二"));
    assert.equal(first.markdown.includes("<"), false);
    const second = materializeLegacyBodyMarkdown(first.markdown, attrs);
    assert.deepEqual(second.appendedFields, []);
    assert.equal(second.markdown, first.markdown);
    assert.equal(sanitizeFootprintText("<b>x</b>").includes("<"), false);
});

test("T-P1-10 glean 业务接线：启动聚合今日全生态 LifeLog 进唯一足迹 Callout（主包路径）", () => {
    const rows = [
        {
            id: "blk-1",
            content: "09:10 🏠 水电费 ¥200",
            markdown: "09:10 🏠 水电费 ¥200",
            ial: '{: custom-lv-lifelog="1" custom-lv-source="siyuan-home" custom-lv-event-id="home-1" }',
        },
        {
            id: "blk-2",
            content: "08:30 🏃 晨跑 3km",
            markdown: "08:30 🏃 晨跑 3km",
            ial: '{: custom-lv-lifelog="1" custom-lv-source="siyuan-checkin" custom-lv-event-id="checkin-1" }',
        },
    ];
    const entries = buildFootprintEntriesFromLifeLogRows(rows, "2027-01-02");
    assert.equal(entries.length, 2);
    assert.equal(entries[0].sourceLabel, "管家");
    assert.equal(entries[0].time, "09:10");
    assert.equal(entries[0].text.includes("09:10"), false, "时间不重复拼接");
    assert.equal(entries[1].sourceLabel, "打卡");

    const root = process.cwd();
    const service = fs.readFileSync(path.join(root, "src/services/diary-footprint-service.ts"), "utf8");
    assert.ok(service.includes('from "../libs/core/lv-diary-callout.ts"'));
    assert.ok(service.includes("createLvDiaryCalloutPostTransport(postKernelEnvelope)"));
    assert.ok(service.includes("upsertDiaryFootprint(transport"));
    assert.ok(service.includes("buildFootprintEntriesFromLifeLogRows(rows || [], date)"));
    const index = fs.readFileSync(path.join(root, "src/index.ts"), "utf8");
    assert.ok(index.includes('from "./services/diary-footprint-service.ts"'));
    assert.ok(index.includes("void aggregateTodayDiaryFootprint();"));
    const merged = renderMergedFootprintCallout({
        existingMarkdown: "",
        entries: [{ date: "2027-01-02", time: "", source: "siyuan-glean", text: "文章" }],
        date: "2027-01-02",
    });
    assert.equal(merged.changed, true);
});
