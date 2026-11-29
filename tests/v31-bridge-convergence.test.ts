import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { sendQuoteToExamDraftSafely } from "../src/services/exam-bridge.ts";

const root = resolve(import.meta.dirname, "..");

test("v3.1 拾遗→考试静默草稿池桥接：正向与负向契约", async () => {
    const origWindow = (globalThis as { window?: unknown }).window;
    try {
        // 1. 负向：未安装小驴考试时优雅返回 unavailable
        (globalThis as { window?: unknown }).window = {};
        const missing = await sendQuoteToExamDraftSafely({ title: "文章", text: "知识点", docId: "doc-1", blockId: "blk-1" });
        assert.deepEqual(missing, { ok: false, mode: "unavailable" });

        // 2. 正向：已安装小驴考试时显式传 silent/draft/openPractice:false，绝不强切 openPractice
        const calls: Array<Record<string, unknown>> = [];
        let openedPractice = false;
        (globalThis as { window?: unknown }).window = {
            LvExam: {
                openPractice: () => { openedPractice = true; },
                quickGenerateQuestion: async (opts: Record<string, unknown>) => {
                    calls.push(opts);
                    return { ok: true, mode: "draft" };
                },
            },
        };
        const okRes = await sendQuoteToExamDraftSafely({
            title: "认知心理学",
            text: "工作记忆容量有限，通常为 4±1 个组块。",
            docId: "20261130000001-doc1",
            blockId: "20261130000001-blk1",
        });
        assert.deepEqual(okRes, { ok: true, mode: "draft" });
        assert.equal(openedPractice, false, "不得强切考试练习页");
        assert.equal(calls.length, 1);
        assert.equal(calls[0].silent, true);
        assert.equal(calls[0].mode, "draft");
        assert.equal(calls[0].draftOnly, true);
        assert.equal(calls[0].openPractice, false);
        assert.equal(calls[0].sourceBlockId, "20261130000001-blk1");

        // 3. 负向：考试桥返回 false / {ok:false} / 抛错 / 空文本
        (globalThis as { window?: unknown }).window = {
            LvExam: { quickGenerateQuestion: async () => false },
        };
        assert.equal((await sendQuoteToExamDraftSafely({ text: "hello" })).mode, "rejected");

        (globalThis as { window?: unknown }).window = {
            LvExam: { quickGenerateQuestion: async () => ({ ok: false, message: "draft-full" }) },
        };
        assert.deepEqual(await sendQuoteToExamDraftSafely({ text: "hello" }), { ok: false, mode: "rejected", message: "draft-full" });

        (globalThis as { window?: unknown }).window = {
            LvExam: { quickGenerateQuestion: async () => { throw new Error("exam-crash"); } },
        };
        assert.deepEqual(await sendQuoteToExamDraftSafely({ text: "hello" }), { ok: false, mode: "error", message: "exam-crash" });

        assert.deepEqual(await sendQuoteToExamDraftSafely({ text: "   " }), { ok: false, mode: "rejected", message: "empty-text" });
    } finally {
        (globalThis as { window?: unknown }).window = origWindow;
    }
});

test("v3.1 HighlightView & ReaderTab 三路制卡收敛与静默出题接线契约", () => {
    const highlightSrc = readFileSync(resolve(root, "src/ui/HighlightView.svelte"), "utf8");
    const readerSrc = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");

    // HighlightView 消除 ActionPopover 双制卡按钮分裂，唯一主路径优先 xiaolvCards，未安装降级原生 riff
    assert.doesNotMatch(highlightSrc, /quoteCard\.pushToCards/);
    assert.doesNotMatch(highlightSrc, /async function pushToCards\(/);
    assert.match(highlightSrc, /async function makeFlashcardFromHighlight[\s\S]*?if \(!hasCardsInstalled\)[\s\S]*?makeQuoteCardPreview\(/);
    assert.match(highlightSrc, /sendQuoteToExamDraftSafely/);
    assert.doesNotMatch(highlightSrc, /examBridge\.quickGenerateQuestion/);

    // ReaderTab 选区浮条消除双按钮分裂，高亮卡尾唯一主按钮，均优先 xiaolvCards、未安装降级原生 riff
    assert.doesNotMatch(readerSrc, /onclick=\{[^}]*incrementalExtractToCards/);
    assert.match(readerSrc, /async function pushHighlightToCards[\s\S]*?if \(!hasCardsInstalled\)[\s\S]*?makeQuoteCardPreview\(/);
    assert.match(readerSrc, /async function makeFlashcardFromExcerpt[\s\S]*?if \(!hasCardsInstalled\)[\s\S]*?makeQuoteCardPreview\(/);
    assert.match(readerSrc, /sendQuoteToExamDraftSafely/);
    assert.doesNotMatch(readerSrc, /examBridge\.quickGenerateQuestion/);
});

test("v3.1 icon.png <= 20KB 与 README 矩阵合规", () => {
    const iconBytes = statSync(resolve(root, "icon.png")).size;
    assert.ok(iconBytes > 0 && iconBytes <= 20 * 1024, `icon.png 必须 <= 20KB，实际 ${iconBytes}B`);
    const readme = readFileSync(resolve(root, "README.md"), "utf8");
    assert.doesNotMatch(readme, /\|\s*\*\*小驴常用\*\*\s*\|\s*代码片段工作室/);
});
