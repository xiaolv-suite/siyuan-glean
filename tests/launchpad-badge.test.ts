import test from "node:test";
import assert from "node:assert/strict";
import { LaunchpadBadgeCoordinator } from "../src/coordinators/launchpad-badge.ts";
import { DisposerRegistry } from "../src/core/disposer.ts";
import { DEFAULT_SETTINGS } from "../src/services/settings.ts";

test("LaunchpadBadgeCoordinator: 基础计数、罗盘注册与防重复注册治理", () => {
    let cleanerCalls = 0;
    const fakeCleaner = () => {
        cleanerCalls++;
    };

    const disposer = new DisposerRegistry();
    const coordinator = new LaunchpadBadgeCoordinator({
        plugin: { name: "test-plugin" } as never,
        getI18n: () => ({}) as never,
        getSettings: () => DEFAULT_SETTINGS,
        isLoaded: () => true,
        getTopBarElement: () => undefined,
        openPanel: () => {},
        openInbox: () => {},
        openReadingDocument: () => {},
        currentDocId: () => "",
        addCurrentDocToLibrary: async () => {},
        notifyDataChanged: () => {},
        syncKnownClipDocIds: () => {},
        getRecentReadings: () => [],
        getLastReadingDocId: () => "",
        disposer,
    });

    coordinator.setUnreadCount(5);
    assert.equal(coordinator.getUnreadCount(), 5);

    // 模拟既有 cleaner
    coordinator.launchpadCleaner = fakeCleaner;

    // 模拟重新注册：必须主动调用旧 cleaner 防止泄露
    coordinator.registerLaunchpad();
    assert.equal(cleanerCalls, 1, "重新注册前必须清理旧 cleaner 避免重复注册");

    // 模拟设置新 cleaner
    coordinator.launchpadCleaner = fakeCleaner;
    disposer.dispose();
    assert.equal(cleanerCalls, 2, "disposer 释放时必须调用 cleaner");
    assert.equal(coordinator.launchpadCleaner, undefined);
});
