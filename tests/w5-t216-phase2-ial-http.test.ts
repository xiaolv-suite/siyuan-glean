import test from "node:test";
import assert from "node:assert/strict";
import {
    DAILY_NOTE_SLOT_KEY,
    formatDailyNoteReadingMarkdown,
} from "../src/domain/daily-note.ts";
import { buildOutlineMindmapMarkdown } from "../src/domain/doc-slicing.ts";
import {
    buildMetaCalloutMarkdown,
    META_CALLOUT_SLOT_KEY,
    META_CALLOUT_SLOT_VALUE,
} from "../src/domain/meta-callout.ts";
import {
    decodeIalEntities,
    hasConsecutiveIalLines,
    parseIalAttrMap,
    parseIalLine,
} from "../src/libs/core/lv-ial.ts";

const ialLines = (md: string) => md.split(/\r?\n/).filter((line) => line.trim().startsWith("{:"));

test("T-W2-16 glean: 每日笔记 IAL docId 转义往返且不注入第二行 IAL", () => {
    const evilDocId = '20261028120000-doc"&<>1\n{: injected="1" }';
    const md = formatDailyNoteReadingMarkdown({
        docId: evilDocId,
        title: "标题",
        status: "done",
    });
    assert.equal(hasConsecutiveIalLines(md), false);
    const lines = ialLines(md);
    assert.equal(lines.length, 1, "值内换行必须折叠，不得出现第二行 IAL");
    assert.deepEqual(parseIalLine(lines[0]), {
        [DAILY_NOTE_SLOT_KEY]: evilDocId.replace(/\n/g, " "),
    });
    const attrs = parseIalAttrMap(lines[0]);
    assert.equal(Object.hasOwn(attrs, "injected"), false, "值内伪属性不得逃逸成真实属性");
    assert.ok(lines[0].includes("&quot;"));
    assert.ok(lines[0].includes("&amp;"));
    assert.ok(lines[0].includes("&lt;"));
    assert.ok(lines[0].includes("&gt;"));
    assert.equal(
        decodeIalEntities(parseIalLine(lines[0])[DAILY_NOTE_SLOT_KEY]),
        evilDocId.replace(/\n/g, " "),
    );

    const normal = formatDailyNoteReadingMarkdown({
        docId: "20261028120000-doc0001",
        title: "正常文章",
        status: "reading",
    });
    assert.ok(normal.includes(`{: ${DAILY_NOTE_SLOT_KEY}="20261028120000-doc0001" }`));
    assert.equal(hasConsecutiveIalLines(normal), false);
});

test("T-W2-16 glean: 思维导图 IAL 走 formatIalLine 且无连续 IAL", () => {
    const md = buildOutlineMindmapMarkdown("大模型架构思考", "20261027120000-doc0001", [
        { id: "blk-h1", title: "核心论点", level: 1 },
        { id: "blk-h2-1", title: "实践方法A", level: 2 },
    ]);
    assert.equal(hasConsecutiveIalLines(md), false);
    const lines = ialLines(md);
    assert.deepEqual(lines, ['{: custom-sy-list-mindmap="true" }']);
    assert.deepEqual(parseIalLine(lines[0]), { "custom-sy-list-mindmap": "true" });
});

test("T-W2-16 glean: 导读卡 IAL 走 formatIalLine 保持幂等锚点且无连续 IAL", () => {
    const md = buildMetaCalloutMarkdown({ id: "20261028120000-doc0001", title: "文章" });
    assert.equal(hasConsecutiveIalLines(md), false);
    const lines = ialLines(md);
    assert.deepEqual(lines, [`{: ${META_CALLOUT_SLOT_KEY}="${META_CALLOUT_SLOT_VALUE}" }`]);
    assert.deepEqual(parseIalLine(lines[0]), { [META_CALLOUT_SLOT_KEY]: META_CALLOUT_SLOT_VALUE });
});
