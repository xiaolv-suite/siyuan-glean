import test from "node:test";
import assert from "node:assert/strict";
import { DisposerRegistry } from "../src/core/disposer.ts";

test("DisposerRegistry: 基础注册、逆序执行与多次 dispose 100% 幂等", () => {
    const registry = new DisposerRegistry();
    const calls: number[] = [];

    registry.add(() => calls.push(1));
    registry.add(() => calls.push(2));
    registry.add(() => calls.push(3));

    assert.equal(registry.isDisposed, false);
    registry.dispose();
    assert.equal(registry.isDisposed, true);
    // 逆序释放
    assert.deepEqual(calls, [3, 2, 1]);

    // 二次、三次调用必须完全幂等，不重复执行
    registry.dispose();
    registry.dispose();
    assert.deepEqual(calls, [3, 2, 1]);
});

test("DisposerRegistry: 异常隔离保障，单个清理抛错不阻断后续清理", (t) => {
    const registry = new DisposerRegistry();
    const calls: number[] = [];
    t.mock.method(console, "warn", () => {});

    registry.add(() => calls.push(1));
    registry.add(() => {
        calls.push(2);
        throw new Error("simulated cleanup error");
    });
    registry.add(() => calls.push(3));

    assert.doesNotThrow(() => {
        registry.dispose();
    });

    // 即使 2 抛错，3 和 1 依然全部被执行（逆序：3 -> 2(error) -> 1）
    assert.deepEqual(calls, [3, 2, 1]);
    assert.equal(registry.isDisposed, true);
});

test("DisposerRegistry: 树状级联支持，父级释放自动递归释放全部子注册表", () => {
    const parent = new DisposerRegistry();
    const child1 = parent.createChild();
    const child2 = parent.createChild();
    const grandchild = child1.createChild();

    const executed: string[] = [];
    parent.add(() => executed.push("parent"));
    child1.add(() => executed.push("child1"));
    child2.add(() => executed.push("child2"));
    grandchild.add(() => executed.push("grandchild"));

    parent.dispose();

    assert.equal(parent.isDisposed, true);
    assert.equal(child1.isDisposed, true);
    assert.equal(child2.isDisposed, true);
    assert.equal(grandchild.isDisposed, true);

    assert.ok(executed.includes("parent"));
    assert.ok(executed.includes("child1"));
    assert.ok(executed.includes("child2"));
    assert.ok(executed.includes("grandchild"));
});

test("DisposerRegistry: 兼容对象形态 { dispose } 与 { destroy }", () => {
    const registry = new DisposerRegistry();
    let disposedCount = 0;
    let destroyedCount = 0;

    registry.add({ dispose: () => { disposedCount += 1; } });
    registry.add({ destroy: () => { destroyedCount += 1; } });

    registry.dispose();
    assert.equal(disposedCount, 1);
    assert.equal(destroyedCount, 1);
});

test("DisposerRegistry: 定时器句柄与事件监听安全清理", () => {
    const registry = new DisposerRegistry();
    let timerCleared = false;
    let eventRemoved = false;

    const fakeWindow = {
        clearTimeout: (id: number) => {
            if (id === 123) timerCleared = true;
        },
    };
    globalThis.clearTimeout = fakeWindow.clearTimeout as never;

    registry.addTimeout(123);

    const target = new EventTarget();
    const listener = () => {};
    target.removeEventListener = (type: string) => {
        if (type === "test-event") eventRemoved = true;
    };

    registry.addEventListener(target, "test-event", listener);

    registry.dispose();
    assert.equal(timerCleared, true);
    assert.equal(eventRemoved, true);
});

test("DisposerRegistry: 模拟插件环境 onunload 多次调用 100% 幂等且异常隔离", async () => {
    const disposer = new DisposerRegistry();
    let loaded = true;

    // 模拟注册清理
    let cleanerCalled = 0;
    disposer.add(() => {
        cleanerCalled += 1;
    });

    assert.equal(disposer.isDisposed, false);

    // 第一次卸载
    const onunload = async () => {
        loaded = false;
        disposer.dispose();
    };

    await onunload();
    assert.equal(disposer.isDisposed, true);
    assert.equal(cleanerCalled, 1);
    assert.equal(loaded, false);

    // 第二次、第三次连续调用 onunload 绝不报错且完全幂等
    await assert.doesNotReject(async () => {
        await onunload();
        await onunload();
    });

    assert.equal(cleanerCalled, 1);
});
