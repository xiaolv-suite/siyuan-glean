import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { auditTaskLedger, parseCurrentBoard, renderLedger } from "../scripts/task-ledger.mjs";

const root = path.resolve(import.meta.dirname, "..");

test("current execution board has unique IDs and all four task states", () => {
    const todoPath = path.join(root, "TODO.md");
    const handoffPath = path.join(root, "docs", "HANDOFF.md");
    if (!fs.existsSync(todoPath) || !fs.existsSync(handoffPath)) return;
    const todo = fs.readFileSync(todoPath, "utf8");
    const handoff = fs.readFileSync(handoffPath, "utf8");
    const audit = auditTaskLedger(todo, handoff);
    assert.equal(audit.ok, true);
    assert.match(audit.tasks[0].id, /^T-\d+$/, "首任务必须是合法 T-ID（不绑死具体编号，新增任务不破坏账本门禁）");
    assert.ok([" ", "x", "◐", "?"].includes(audit.tasks[0].boardStatus), `unexpected board status for ${audit.tasks[0].id}: ${audit.tasks[0].boardStatus}`);
    assert.ok(audit.tasks.length >= 150, "expected current execution board tasks to be populated");
    for (const task of audit.tasks) {
        assert.match(task.id, /^T-\d+$/);
        assert.ok([" ", "x", "◐", "⏸"].includes(task.boardStatus), `unexpected board status for ${task.id}: ${task.boardStatus}`);
    }
    assert.deepEqual(audit.currentDuplicates, []);
    assert.deepEqual(audit.missingFields, []);
    assert.equal(audit.staleNextTaskMentions.length, 0);
    assert.match(renderLedger(audit), /T-3265/);
});

test("task ledger rejects duplicate current tasks and missing state fields", () => {
    const board = [
        "## 当前执行板",
        "- [◐] **T-1** 示例。代码状态：完成；隔离验证：完成；真实验收：待 B；延后原因：外部条件。",
        "- [◐] **T-1** 重复。代码状态：完成；隔离验证：完成；真实验收：待 B；延后原因：外部条件。",
        "### 先闭环",
    ].join("\n");
    const tasks = parseCurrentBoard(board);
    assert.equal(tasks.length, 2);
    const audit = auditTaskLedger(board, "# 当前有效交接\n");
    assert.deepEqual(audit.currentDuplicates, ["T-1"]);
    assert.equal(audit.ok, false);
    const missing = auditTaskLedger(
        "## 当前执行板\n- [◐] **T-2** 缺状态。代码状态：完成；隔离验证：完成；真实验收：待 B。\n### 先闭环\n",
        "# 当前有效交接\n",
    );
    assert.deepEqual(missing.missingFields, ["T-2"]);
    assert.equal(missing.ok, false);
});
