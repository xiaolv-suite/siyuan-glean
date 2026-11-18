import test from "node:test";
import assert from "node:assert/strict";
import {
    buildGhostreaderPrompt,
    formatGhostreaderCalloutMarkdown,
    GHOSTREADER_ACTIONS,
    type GhostreaderResult,
} from "../src/domain/ghostreader.ts";
import {
    buildHighlightOutlineTree,
    renderStructuredOutlineMarkdown,
} from "../src/domain/highlight-outline.ts";
import type { OutlineHeading } from "../src/services/outline.ts";
import type { HighlightItem } from "../src/domain/highlights.ts";

test("Ghostreader 提示词生成：涵盖人话解释、论据剖析、批判性思考与自由追问", () => {
    const text = "在分布式共识协议中，拜占庭将军问题刻画了不可靠网络中的节点恶意篡改行为。";
    const title = "分布式系统导论";

    // 1. explain
    const explain = buildGhostreaderPrompt("explain", text, title);
    assert.ok(explain.systemPrompt.includes("比喻"));
    assert.ok(explain.prompt.includes("人话"));
    assert.ok(explain.prompt.includes(text));
    assert.ok(explain.prompt.includes(title));

    // 2. arguments
    const args = buildGhostreaderPrompt("arguments", text, title);
    assert.ok(args.systemPrompt.includes("核心立论"));
    assert.ok(args.systemPrompt.includes("论据"));
    assert.ok(args.prompt.includes(text));

    // 3. critique
    const critique = buildGhostreaderPrompt("critique", text, title);
    assert.ok(critique.systemPrompt.includes("隐含预设"));
    assert.ok(critique.systemPrompt.includes("反例"));
    assert.ok(critique.prompt.includes(text));

    // 4. custom
    const custom = buildGhostreaderPrompt("custom", text, title, "现实工程中如何权衡 CAP 定理？");
    assert.ok(custom.prompt.includes("现实工程中如何权衡 CAP 定理？"));
});

test("Ghostreader 便签 Callout 格式化：携带原文引用与思源原生双向块锚点", () => {
    const blockId = "20261118120000-abcd123";
    const result: GhostreaderResult = {
        action: "explain",
        actionLabel: "用人话解释",
        sourceText: "在弱网环境下采用指数退避算法规避网络拥塞。",
        sourceBlockId: blockId,
        answer: "就像敲门没人应，第一次等1秒，第二次等2秒，第三次等4秒，避免不停砸门把门砸坏。",
        timestamp: "2026-11-18T10:00:00.000Z",
        status: "ready",
    };

    const callout = formatGhostreaderCalloutMarkdown(result);

    assert.ok(callout.includes("> [!NOTE] 🤖 Ghostreader 伴读 · 用人话解释"));
    assert.ok(callout.includes("> 📌 在弱网环境下采用指数退避算法规避网络拥塞。"));
    assert.ok(callout.includes(`> (( ${blockId} '📍 定位文章原句' ))`));
    assert.ok(callout.includes("敲门没人应"));
    assert.ok(callout.endsWith("\n"));
});

test("buildHighlightOutlineTree 划线结构化大纲生成：按块拓扑归类到最近前序标题", () => {
    const docId = "20261118100000-root001";
    const headings: OutlineHeading[] = [
        { id: "20261118100001-head001", text: "第一章：什么是心流", level: 1 },
        { id: "20261118100003-head002", text: "第二章：如何进入心流", level: 1 },
    ];

    const highlights: HighlightItem[] = [
        {
            id: "20261118100000-hl0001",
            rootId: docId,
            text: "前言划线：注意力是稀缺资源",
            markdown: "前言划线：注意力是稀缺资源",
            sourceBlockId: "20261118100000-blk0001",
            color: "yellow",
            title: "心流理论",
            box: "box-1",
            hpath: "/reading/flow",
            site: "medium.com",
            tags: [],
            aiTags: [],
            url: "https://example.com",
            source: { content: "", markdown: "", type: "", highlight: "" },
        },
        {
            id: "20261118100002-hl0002",
            rootId: docId,
            text: "心流的第一特征是知行合一",
            markdown: "心流的第一特征是知行合一",
            sourceBlockId: "20261118100002-blk0002",
            color: "red",
            memo: "非常深刻的定义",
            title: "心流理论",
            box: "box-1",
            hpath: "/reading/flow",
            site: "medium.com",
            tags: [],
            aiTags: [],
            url: "https://example.com",
            source: { content: "", markdown: "", type: "", highlight: "" },
        },
        {
            id: "20261118100004-hl0003",
            rootId: docId,
            text: "挑战与技能的黄金平衡区间",
            markdown: "挑战与技能的黄金平衡区间",
            sourceBlockId: "20261118100004-blk0003",
            color: "green",
            title: "心流理论",
            box: "box-1",
            hpath: "/reading/flow",
            site: "medium.com",
            tags: [],
            aiTags: [],
            url: "https://example.com",
            source: { content: "", markdown: "", type: "", highlight: "" },
        },
    ];

    const orderedBlocks = [
        "20261118100000-blk0001", // 前言块
        "20261118100001-head001", // 第一章标题
        "20261118100002-blk0002", // 第一章内容块
        "20261118100003-head002", // 第二章标题
        "20261118100004-blk0003", // 第二章内容块
    ];

    const tree = buildHighlightOutlineTree(
        docId,
        "心流理论",
        headings,
        highlights,
        orderedBlocks,
        { site: "medium.com" }
    );

    assert.equal(tree.totalHighlights, 3);
    assert.equal(tree.sections.length, 3);

    // 第一节：前言
    assert.equal(tree.sections[0].heading, undefined);
    assert.equal(tree.sections[0].highlights[0].text, "前言划线：注意力是稀缺资源");

    // 第二节：第一章
    assert.equal(tree.sections[1].heading?.text, "第一章：什么是心流");
    assert.equal(tree.sections[1].highlights[0].text, "心流的第一特征是知行合一");
    assert.equal(tree.sections[1].highlights[0].memo, "非常深刻的定义");

    // 第三节：第二章
    assert.equal(tree.sections[2].heading?.text, "第二章：如何进入心流");
    assert.equal(tree.sections[2].highlights[0].text, "挑战与技能的黄金平衡区间");
});

test("renderStructuredOutlineMarkdown 读书笔记 Markdown 渲染：规范格式与反链", () => {
    const docId = "20261118100000-root001";
    const headings: OutlineHeading[] = [
        { id: "20261118100001-head001", text: "核心论点", level: 2 },
    ];
    const highlights: HighlightItem[] = [
        {
            id: "20261118100002-hl0001",
            rootId: docId,
            text: "终结剪藏即遗忘的根本在于行内消化。",
            markdown: "终结剪藏即遗忘的根本在于行内消化。",
            sourceBlockId: "20261118100002-blk0001",
            color: "yellow",
            memo: "与我的自律系统高度契合",
            title: "深度阅读法",
            box: "box-1",
            hpath: "/read/deep",
            site: "siyuan-note.com",
            tags: [],
            aiTags: [],
            url: "https://example.com/deep",
            source: { content: "", markdown: "", type: "", highlight: "" },
        },
    ];

    const tree = buildHighlightOutlineTree(
        docId,
        "深度阅读法",
        headings,
        highlights,
        ["20261118100001-head001", "20261118100002-blk0001"],
        { site: "siyuan-note.com", url: "https://example.com/deep" }
    );

    const md = renderStructuredOutlineMarkdown(tree);

    assert.ok(md.startsWith("# 📖 《深度阅读法》· 结构化划线大纲"));
    assert.ok(md.includes("### 核心论点"));
    assert.ok(md.includes("🟡 **划线重点**："));
    assert.ok(md.includes("> 终结剪藏即遗忘的根本在于行内消化。"));
    assert.ok(md.includes("> 💭 *思考批注：与我的自律系统高度契合*"));
    assert.ok(md.includes("(( 20261118100002-blk0001 '📍 原文锚点' ))"));
    assert.ok(md.includes(`(( ${docId} '📍 点击直接跳转回原文全文' ))`));
});
