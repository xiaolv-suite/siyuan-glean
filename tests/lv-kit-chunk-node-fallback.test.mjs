/**
 * msg#10921 / 12.9 E2E：LvKitChunk 在 Node 无 window/DOM 时不得 reject。
 * 浏览器侧仍走 <script> 注入；Node 侧优先从 public/<chunk>.js 安全加载，
 * 加载不到时返回 null，由调用方安全降级。
 */
import test from "node:test";
import assert from "node:assert/strict";

// Node 测试进程本就没有 window/document；显式清掉，避免同进程其他测试留下的 mock。
delete globalThis.window;
delete globalThis.document;

test("Node 无 window/document：loadLvKitChunk 不 reject", async () => {
    const { loadLvKitChunk } = await import("../src/libs/lv-notice-kit.ts");
    await assert.doesNotReject(() => loadLvKitChunk("lv-kit-compass"));
    const result = await loadLvKitChunk("lv-kit-compass");
    assert.ok(
        result === null || typeof result.resolveDailyNotebookId === "function",
        "无 DOM 时应返回可用的本地 chunk 或 null",
    );
});

test("Node 无 window/document：多次加载仍不 reject 且结果稳定", async () => {
    const { loadLvKitChunk } = await import("../src/libs/lv-notice-kit.ts");
    const results = await Promise.all([
        loadLvKitChunk("lv-kit-compass"),
        loadLvKitChunk("lv-kit-compass-dock"),
        loadLvKitChunk("lv-kit-ai-hub"),
    ]);
    for (const result of results) {
        assert.ok(
            result === null || typeof result === "object",
            "无 DOM 时每个 chunk 应安全返回对象或 null",
        );
    }
});
