import test from "node:test";
import assert from "node:assert/strict";
import {
    INBOX_RECOVERY_BROADCAST_CHANNEL,
    publishInboxRecoverySync,
    subscribeInboxRecoverySync,
} from "../src/services/inbox-recovery.ts";

test("window-bus：BroadcastChannel 不可用时降级 localStorage+storage 事件，dispose 真解绑", () => {
    const g = globalThis as Record<string, unknown>;
    const prevBC = g.BroadcastChannel;
    const prevStorage = g.localStorage;
    const prevWindow = g.window;
    const store = new Map<string, string>();
    const listeners = new Map<string, Set<(event: unknown) => void>>();
    const storage = {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => { store.set(key, String(value)); },
        removeItem: (key: string) => { store.delete(key); },
    };
    const fakeWindow = {
        addEventListener(type: string, fn: (event: unknown) => void) {
            if (!listeners.has(type)) listeners.set(type, new Set());
            listeners.get(type)!.add(fn);
        },
        removeEventListener(type: string, fn: (event: unknown) => void) {
            listeners.get(type)?.delete(fn);
        },
        dispatch(type: string, event: unknown) {
            for (const fn of [...(listeners.get(type) ?? [])]) fn(event);
        },
    };
    g.BroadcastChannel = undefined;
    g.localStorage = storage;
    g.window = fakeWindow;
    try {
        const received: Array<{ type: string; shorthandId: string; senderId: string }> = [];
        const unsubscribe = subscribeInboxRecoverySync((message) => received.push(message), { senderId: "win-B" });
        const key = `lv_bus_${INBOX_RECOVERY_BROADCAST_CHANNEL}`;
        assert.ok(listeners.has("storage"), "storage 通道应注册 storage 事件监听");

        publishInboxRecoverySync(
            { type: "saved", shorthandId: "inbox-sync-1", map: {} },
            { senderId: "win-A" },
        );
        const raw = store.get(key);
        assert.ok(raw, "降级模式必须写入 localStorage 失效信封");
        const envelope = JSON.parse(raw!) as { type: string; channel: string; reason: string };
        assert.equal(envelope.type, "invalidate");
        assert.equal(envelope.channel, INBOX_RECOVERY_BROADCAST_CHANNEL);

        fakeWindow.dispatch("storage", { key, newValue: raw });
        assert.equal(received.length, 1, "跨窗口 storage 事件必须还原为原 saved 同步消息");
        assert.equal(received[0].type, "saved");
        assert.equal(received[0].shorthandId, "inbox-sync-1");
        assert.equal(received[0].senderId, "win-A");

        // 同窗口自身 senderId 广播仍被忽略
        publishInboxRecoverySync(
            { type: "cleared", shorthandId: "inbox-sync-1", map: {}, removedFromCloud: true },
            { senderId: "win-B" },
        );
        fakeWindow.dispatch("storage", { key, newValue: store.get(key) });
        assert.equal(received.length, 1, "senderId 与自身一致时必须忽略回环");

        // 非本协议载荷安全忽略
        fakeWindow.dispatch("storage", { key, newValue: JSON.stringify({ type: "invalidate", reason: "not-json" }) });
        assert.equal(received.length, 1);

        unsubscribe();
        assert.equal(listeners.get("storage")?.size ?? 0, 0, "dispose 必须真实移除 storage 监听");
        fakeWindow.dispatch("storage", { key, newValue: store.get(key) });
        assert.equal(received.length, 1, "dispose 后不得再收到失效事件");
    } finally {
        if (prevBC === undefined) delete g.BroadcastChannel; else g.BroadcastChannel = prevBC;
        if (prevStorage === undefined) delete g.localStorage; else g.localStorage = prevStorage;
        if (prevWindow === undefined) delete g.window; else g.window = prevWindow;
    }
});

test("window-bus：BroadcastChannel 可用时走广播通道，dispose 关闭通道并解绑 onmessage", () => {
    const g = globalThis as Record<string, unknown>;
    const prevBC = g.BroadcastChannel;
    interface FakeChannel {
        name: string;
        onmessage: ((event: { data?: unknown }) => void) | null;
        closed: boolean;
        postMessage: (message: unknown) => void;
    }
    const instances: FakeChannel[] = [];
    class FakeBroadcastChannel implements FakeChannel {
        name: string;
        onmessage: ((event: { data?: unknown }) => void) | null = null;
        closed = false;
        constructor(name: string) {
            this.name = name;
            instances.push(this);
        }
        postMessage() { /* 同窗口由测试手动派发 */ }
        close() { this.closed = true; }
    }
    g.BroadcastChannel = FakeBroadcastChannel;
    try {
        const received: Array<{ type: string; shorthandId: string }> = [];
        const unsubscribe = subscribeInboxRecoverySync((message) => received.push(message), { senderId: "win-A" });
        const subscriber = instances.at(-1)!;
        assert.equal(subscriber.name, INBOX_RECOVERY_BROADCAST_CHANNEL);
        assert.equal(typeof subscriber.onmessage, "function");

        const envelope = {
            type: "invalidate",
            channel: INBOX_RECOVERY_BROADCAST_CHANNEL,
            origin: "win-B-origin",
            reason: JSON.stringify({
                type: "saved",
                shorthandId: "inbox-sync-2",
                map: {},
                senderId: "win-B",
                updatedAt: "2027-01-02T00:00:00.000Z",
            }),
            at: Date.now(),
        };
        subscriber.onmessage!({ data: envelope });
        assert.equal(received.length, 1);
        assert.equal(received[0].shorthandId, "inbox-sync-2");

        unsubscribe();
        assert.equal(subscriber.closed, true, "dispose 必须关闭 BroadcastChannel");
        assert.equal(subscriber.onmessage, null, "dispose 必须清空 onmessage 解绑");

        // publish 使用的临时通道也必须被关闭
        const beforePublish = instances.length;
        publishInboxRecoverySync({ type: "saved", shorthandId: "inbox-sync-3", map: {} }, { senderId: "win-A" });
        assert.equal(instances.length, beforePublish + 1);
        assert.equal(instances.at(-1)!.closed, true, "publish 后必须释放临时广播通道");
    } finally {
        if (prevBC === undefined) delete g.BroadcastChannel; else g.BroadcastChannel = prevBC;
    }
});
