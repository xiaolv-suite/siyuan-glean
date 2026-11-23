import test from "node:test";
import assert from "node:assert/strict";
import { BackupRotationCoordinator } from "../src/coordinators/backup-rotation.ts";
import { DisposerRegistry } from "../src/core/disposer.ts";
import { DEFAULT_SETTINGS } from "../src/services/settings.ts";

test("BackupRotationCoordinator: 两级调度、取消与 Disposer 级联取消", () => {
    let clearedTimer: number | null = null;
    let cancelledIdle: number | null = null;
    let timeoutCallback: (() => void) | null = null;

    const fakeWindow = {
        setTimeout: (cb: () => void, _ms: number) => {
            timeoutCallback = cb;
            return 888;
        },
        clearTimeout: (id: number) => {
            clearedTimer = id;
        },
        requestIdleCallback: (_cb: () => void) => 999,
        cancelIdleCallback: (id: number) => {
            cancelledIdle = id;
        },
    };
    (globalThis as any).window = fakeWindow;

    const disposer = new DisposerRegistry();
    const coordinator = new BackupRotationCoordinator({
        plugin: { name: "test-plugin" } as never,
        getSettings: () => DEFAULT_SETTINGS,
        isLoaded: () => true,
        disposer,
    });

    coordinator.scheduleDeferredBackup(60000);
    assert.equal(coordinator.deferredBackupTimer, 888);

    // 调用 cancelDeferredBackupSchedule
    coordinator.cancelDeferredBackupSchedule();
    assert.equal(clearedTimer, 888);
    assert.equal(coordinator.deferredBackupTimer, null);

    // 重新调度后通过 disposer 释放
    coordinator.scheduleDeferredBackup(60000);
    assert.equal(coordinator.deferredBackupTimer, 888);
    disposer.dispose();
    assert.equal(coordinator.deferredBackupTimer, null);
});

test("BackupRotationCoordinator: in-flight 单飞 Promise 守卫与并发合并", async () => {
    let runCount = 0;
    let finishBackup: (() => void) | null = null;

    const coordinator = new BackupRotationCoordinator({
        plugin: { name: "test-plugin" } as never,
        getSettings: () => DEFAULT_SETTINGS,
        isLoaded: () => true,
    });

    // 模拟内部 task Promise
    coordinator.deferredBackupPromise = new Promise((resolve) => {
        finishBackup = () => {
            runCount++;
            resolve({ ok: true });
        };
    });

    // 并发触发两次
    const p1 = coordinator.triggerDailyAutoBackup();
    const p2 = coordinator.triggerDailyAutoBackup();

    assert.equal(p1, p2, "并发调用必须复用同一 in-flight Promise");

    finishBackup?.();
    await Promise.all([p1, p2]);
    assert.equal(runCount, 1);
});

test("BackupRotationCoordinator: in-flight 备份进行中遭遇 disposer 销毁时安全收尾，不抛错且不执行二次调度", async () => {
    let backupRunCount = 0;
    let resolveBackup: () => void = () => {};

    const disposer = new DisposerRegistry();
    let loaded = true;

    const coordinator = new BackupRotationCoordinator({
        plugin: { name: "test-plugin" } as never,
        getSettings: () => DEFAULT_SETTINGS,
        isLoaded: () => loaded,
        disposer,
    });

    coordinator.deferredBackupPromise = new Promise((resolve) => {
        resolveBackup = () => {
            backupRunCount++;
            resolve({ ok: true, filename: "delayed.json" });
        };
    });

    // 正在 in-flight 时触发 disposer 销毁 / 卸载
    loaded = false;
    disposer.dispose();

    // in-flight promise 迟到完成
    resolveBackup();
    const result = await coordinator.deferredBackupPromise;

    assert.equal(backupRunCount, 1, "迟到任务正常结束但仅执行一次");
    assert.deepEqual(result, { ok: true, filename: "delayed.json" });
    assert.equal(coordinator.deferredBackupTimer, null, "卸载后不得启动任何延迟新调度");
    assert.equal(coordinator.deferredBackupIdleId, null, "卸载后不得保留任何空闲任务句柄");
});

