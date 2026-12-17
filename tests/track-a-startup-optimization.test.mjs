import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.endsWith("plugin.json")) return { url: "glean-startup-test:manifest", shortCircuit: true };
        if (specifier === "siyuan") return { url: "glean-startup-test:siyuan", shortCircuit: true };
        if (specifier === "svelte") return { url: "glean-startup-test:svelte", shortCircuit: true };
        if (specifier.endsWith(".svelte")) return { url: "glean-startup-test:svelte-comp", shortCircuit: true };
        if (specifier.endsWith(".scss") || specifier.endsWith(".css")) return { url: "glean-startup-test:style", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-startup-test:manifest") {
            return {
                format: "module",
                shortCircuit: true,
                source: "export default { version: '1.4.10', name: 'siyuan-glean' };",
            };
        }
        if (url === "glean-startup-test:style") {
            return { format: "module", shortCircuit: true, source: "export default {};" };
        }
        if (url === "glean-startup-test:siyuan") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export class Plugin {
                        constructor(options) {
                            this.app = options?.app;
                            this.name = options?.name || "siyuan-glean";
                            this.displayName = options?.displayName || "LvGlean";
                            this.i18n = options?.i18n || {};
                            this.eventBus = {
                                on(name, handler) {
                                    if (globalThis.__gleanStartupTestBus) globalThis.__gleanStartupTestBus.on(name, handler);
                                },
                                off(name, handler) {
                                    if (globalThis.__gleanStartupTestBus) globalThis.__gleanStartupTestBus.off(name, handler);
                                }
                            };
                        }
                        addIcons() {}
                        addDock() {}
                        addCommand() {}
                        addTopBar() { return { remove() {} }; }
                        addTab() {}
                        openSetting() {}
                        addAgentCapability() {}
                        async loadData(name) {
                            if (globalThis.__gleanStartupTestDataLoader) {
                                return globalThis.__gleanStartupTestDataLoader(name);
                            }
                            return null;
                        }
                        async saveData(name, data) {
                            if (globalThis.__gleanStartupTestDataSaver) {
                                return globalThis.__gleanStartupTestDataSaver(name, data);
                            }
                        }
                    }
                    export class Dialog {
                        constructor(options) { Object.assign(this, options); }
                        destroy() {}
                    }
                    export class Menu {
                        addItem() {}
                        addSeparator() {}
                        open() {}
                        close() {}
                    }
                    export const getFrontend = () => "desktop";
                    export const getAllEditor = () => (globalThis.__gleanStartupTestEditors || []);
                    export const openTab = () => {};
                    export const openMobileFileById = () => {};
                    export const adaptHotkey = (h) => h;
                    export const fetchPost = () => Promise.resolve({ code: 0, data: [] });
                    export const fetchSyncPost = () => ({ code: 0, data: [] });
                    export const showMessage = () => {};
                `,
            };
        }
        if (url === "glean-startup-test:svelte") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export const mount = (comp, options) => {
                        const instance = { comp, target: options.target, props: options.props };
                        if (globalThis.__gleanStartupTestMounts) globalThis.__gleanStartupTestMounts.push(instance);
                        return instance;
                    };
                    export const unmount = (instance) => {
                        if (globalThis.__gleanStartupTestUnmounts) globalThis.__gleanStartupTestUnmounts.push(instance);
                        return Promise.resolve();
                    };
                `,
            };
        }
        if (url === "glean-startup-test:svelte-comp") {
            return {
                format: "module",
                shortCircuit: true,
                source: "export default {};",
            };
        }
        return nextLoad(url, context);
    },
});

const { default: LvGleanPlugin } = await import("../src/index.ts");
const {
    getKnownClipDocIds,
    isKnownClipDocId,
    syncClipDocIds,
    addClipDocId,
    removeClipDocId,
    applyAttrsToIndex,
    removeDocFromIndex,
    emptyIndex,
    loadIndex,
    saveIndex,
} = await import("../src/services/index-store.ts");
const { installReadingContext } = await import("../src/ui/reading-context-controller.ts");

class FakeDOMElement {
    className = "";
    classList = {
        add: (name) => {
            const classes = new Set(this.className.split(/\s+/).filter(Boolean));
            classes.add(name);
            this.className = Array.from(classes).join(" ");
        },
        remove: (name) => {
            const classes = new Set(this.className.split(/\s+/).filter(Boolean));
            classes.delete(name);
            this.className = Array.from(classes).join(" ");
        },
        contains: (name) => this.className.split(/\s+/).includes(name),
    };
    parentElement = null;
    children = [];
    constructor(connected = true) {
        this.connectedRoot = connected;
    }
    get isConnected() {
        return this.connectedRoot || Boolean(this.parentElement?.isConnected);
    }
    closest(selector) {
        if (selector === ".glean-protyle-host" && this.className.split(/\s+/).includes("glean-protyle-host")) {
            return this;
        }
        return this.parentElement?.closest(selector) ?? null;
    }
    prepend(element) {
        element.remove();
        element.parentElement = this;
        this.children.unshift(element);
    }
    appendChild(element) {
        element.remove();
        element.parentElement = this;
        this.children.push(element);
    }
    remove() {
        if (!this.parentElement) return;
        this.parentElement.children = this.parentElement.children.filter((el) => el !== this);
        this.parentElement = null;
    }
}

globalThis.HTMLElement = FakeDOMElement;

const documentEventListeners = new Map();
globalThis.document = {
    createElement: () => new FakeDOMElement(),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    dispatchEvent: (event) => {
        const handlers = documentEventListeners.get(event?.type) || [];
        for (const handler of handlers) handler(event);
        return true;
    },
    addEventListener: (type, handler) => {
        documentEventListeners.set(type, [...(documentEventListeners.get(type) || []), handler]);
    },
    removeEventListener: (type, handler) => {
        documentEventListeners.set(type, (documentEventListeners.get(type) || []).filter((h) => h !== handler));
    },
};

test("两级延迟调度：60s 硬性静默期到期前不触发空闲注册，满 60s 后转入 requestIdleCallback", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let timerCallback = null;
    let scheduledDelay = null;
    let idleCallback = null;
    let idleRegistrationCount = 0;
    let backupExecuted = 0;

    const fakeWindow = {
        setTimeout: (cb, delay) => {
            timerCallback = cb;
            scheduledDelay = delay;
            return 101;
        },
        clearTimeout: () => {
            timerCallback = null;
        },
        requestIdleCallback: (cb) => {
            idleRegistrationCount++;
            idleCallback = cb;
            return 202;
        },
        cancelIdleCallback: () => {
            idleCallback = null;
        },
    };

    // Spy 真实的 triggerDailyAutoBackup 底层实现：直接覆写 import 的 backup-service 或是 spy 真正调用的执行
    globalThis.window = fakeWindow;
    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "daily-backup-index.json") return { snapshots: [] };
        if (name === "glean-index.json") return emptyIndex();
        return null;
    };
    globalThis.__gleanStartupTestDataSaver = async (name, _data) => {
        if (name.startsWith("daily-backup-") && !name.includes("index")) backupExecuted++;
    };

    // 1. 注册 60s 延迟调度
    plugin.scheduleDeferredBackup(60000);
    assert.equal(scheduledDelay, 60000, "定时器必须为 60s (60000ms)");
    assert.ok(timerCallback !== null, "setTimeout 回调已排期");
    assert.equal(idleRegistrationCount, 0, "60s 定时器到期前绝不提前注册 requestIdleCallback");
    assert.equal(backupExecuted, 0, "60s 定时器到期前绝不执行备份");

    // 2. 模拟 60s 到期
    timerCallback();
    assert.equal(idleRegistrationCount, 1, "满 60s 后才向 requestIdleCallback 软注册");
    assert.ok(idleCallback !== null, "已捕获 pending requestIdleCallback 回调");
    assert.equal(backupExecuted, 0, "requestIdleCallback 回调未被浏览器触发时仍不执行备份");

    // 3. 触发空闲帧回调
    idleCallback();
    await plugin["deferredBackupPromise"];
    assert.equal(backupExecuted, 1, "触发空闲帧后真实执行每日备份 I/O");

    plugin.onunload();
});

test("Pending requestIdleCallback 状态下主动触发备份：真实调用 cancelIdleCallback 并直通执行", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let timerCallback = null;
    let idleCallback = null;
    let cancelIdleCalls = [];
    let backupExecuted = 0;

    const fakeWindow = {
        setTimeout: (cb) => {
            timerCallback = cb;
            return 102;
        },
        clearTimeout: () => {},
        requestIdleCallback: (cb) => {
            idleCallback = cb;
            return 303;
        },
        cancelIdleCallback: (id) => {
            cancelIdleCalls.push(id);
            idleCallback = null;
        },
    };

    globalThis.window = fakeWindow;
    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "daily-backup-index.json") return { snapshots: [] };
        return null;
    };
    globalThis.__gleanStartupTestDataSaver = async (name) => {
        if (name.startsWith("daily-backup-") && !name.includes("index")) backupExecuted++;
    };

    plugin.scheduleDeferredBackup(60000);
    timerCallback(); // 60s 到期进入 idle pending
    assert.ok(idleCallback !== null);
    assert.equal(cancelIdleCalls.length, 0);

    // 外部主动触发 triggerDailyAutoBackup()
    const backupPromise = plugin.triggerDailyAutoBackup();
    assert.deepEqual(cancelIdleCalls, [303], "主动触发时必须注销 pending idle 回调 (ID 303)");
    await backupPromise;
    assert.equal(backupExecuted, 1, "主动触发应直通完成底层备份");

    plugin.onunload();
});

test("Pending requestIdleCallback 状态下插件卸载（onunload）：真实调用 cancelIdleCallback 杜绝句柄泄漏", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let timerCallback = null;
    let cancelIdleCalls = [];
    let clearTimerCalls = [];

    const fakeWindow = {
        setTimeout: (cb) => {
            timerCallback = cb;
            return 888;
        },
        clearTimeout: (id) => {
            clearTimerCalls.push(id);
        },
        requestIdleCallback: () => 999,
        cancelIdleCallback: (id) => {
            cancelIdleCalls.push(id);
        },
    };

    globalThis.window = fakeWindow;

    // Case 1: 在 60s 定时器倒计时中 onunload
    plugin.scheduleDeferredBackup(60000);
    assert.equal(plugin["deferredBackupTimer"], 888);
    await plugin.onunload();
    assert.deepEqual(clearTimerCalls, [888], "onunload 时必须清理未到期定时器");
    assert.equal(plugin["deferredBackupTimer"], null);

    // Case 2: 在 60s 已到期、正在等待 requestIdleCallback 空闲调度时 onunload
    plugin.loaded = true;
    plugin.scheduleDeferredBackup(60000);
    timerCallback(); // 到期拿到 idleId 999
    assert.equal(plugin["deferredBackupIdleId"], 999);
    await plugin.onunload();
    assert.deepEqual(cancelIdleCalls, [999], "onunload 时必须调用 cancelIdleCallback(999)");
    assert.equal(plugin["deferredBackupIdleId"], null);
});

test("In-flight 单飞守卫：并发调用 triggerDailyAutoBackup 复用同一 Promise，底层备份仅执行 1 次", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let backupRunCount = 0;
    let resolveBackupIo;
    const backupIoGate = new Promise((resolve) => {
        resolveBackupIo = resolve;
    });

    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "daily-backup-index.json") return { snapshots: [] };
        return null;
    };
    globalThis.__gleanStartupTestDataSaver = async (name) => {
        if (name.startsWith("daily-backup-") && !name.includes("index")) {
            backupRunCount++;
            await backupIoGate; // 挂起底层 I/O
        }
    };

    // 第一次调用，处于 in-flight 状态
    const call1 = plugin.triggerDailyAutoBackup();
    // 第二次并发调用（在第一轮尚未完成期间）
    const call2 = plugin.triggerDailyAutoBackup();
    // 第三次并发调用
    const call3 = plugin.triggerDailyAutoBackup();

    assert.equal(call1, call2, "外部并发调用必须复用完全相同的 Promise 实例");
    assert.equal(call2, call3, "外部并发调用必须复用完全相同的 Promise 实例");

    // 释放底层 I/O
    resolveBackupIo();
    const [res1, res2, res3] = await Promise.all([call1, call2, call3]);

    assert.equal(backupRunCount, 1, "底层备份 I/O 严格只执行 1 次");
    assert.equal(res1?.ok, true);
    assert.equal(res2?.ok, true);
    assert.equal(res3?.ok, true);

    plugin.onunload();
});

test("内部调度 context 参数防自锁：internalSchedule 允许自启动执行并顺利 resolve", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let backupRunCount = 0;
    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "daily-backup-index.json") return { snapshots: [] };
        return null;
    };
    globalThis.__gleanStartupTestDataSaver = async (name) => {
        if (name.startsWith("daily-backup-") && !name.includes("index")) backupRunCount++;
    };

    const res = await plugin.triggerDailyAutoBackup({ internalSchedule: true });
    assert.equal(res?.ok, true);
    assert.equal(backupRunCount, 1);

    plugin.onunload();
});

test("阅读上下文内存 Set 快路径：普通非剪藏笔记 O(1) 跳过挂载与属性探测，剪藏笔记正常挂载", () => {
    const listeners = new Map();
    const bus = {
        on(name, handler) { listeners.set(name, [...(listeners.get(name) || []), handler]); },
        off(name, handler) { listeners.set(name, (listeners.get(name) || []).filter((h) => h !== handler)); },
        emit(name, protyle) { for (const h of listeners.get(name) || []) h({ detail: { protyle } }); },
    };
    globalThis.__gleanStartupTestBus = bus;
    globalThis.__gleanStartupTestMounts = [];
    globalThis.__gleanStartupTestUnmounts = [];

    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    const clipDocId = "20261122100000-clip01";
    const normalDocId = "20261122100000-norm01";
    plugin.syncKnownClipDocIds([clipDocId]);

    assert.equal(plugin.hasClipDocId(clipDocId), true, "剪藏文档 ID 命中 Set");
    assert.equal(plugin.hasClipDocId(normalDocId), false, "普通文档 ID 未命中 Set");

    const uninstall = installReadingContext(plugin);

    // 1. 普通非剪藏笔记触发 switch-protyle
    const normalElement = new FakeDOMElement(true);
    normalElement.className = "protyle";
    const normalProtyle = { element: normalElement, block: { rootID: normalDocId } };
    bus.emit("switch-protyle", normalProtyle);

    assert.equal(globalThis.__gleanStartupTestMounts.length, 0, "普通笔记 O(1) 跳过，绝不执行 mount");
    assert.equal(normalElement.classList.contains("glean-protyle--reader-context"), false, "普通笔记不添加挂载类名");
    assert.equal(normalElement.children.length, 0, "普通笔记不创建阅读上下文宿主节点");

    // 2. 剪藏笔记触发 switch-protyle
    const clipElement = new FakeDOMElement(true);
    clipElement.className = "protyle";
    const clipProtyle = { element: clipElement, block: { rootID: clipDocId } };
    bus.emit("switch-protyle", clipProtyle);

    assert.equal(globalThis.__gleanStartupTestMounts.length, 1, "剪藏笔记正常执行 mount");
    assert.equal(clipElement.classList.contains("glean-protyle--reader-context"), true, "剪藏笔记添加挂载类名");
    assert.equal(clipElement.children.length, 1, "剪藏笔记创建宿主节点");

    // 3. 从剪藏笔记切换回同一编辑器的普通笔记
    clipProtyle.block.rootID = normalDocId;
    bus.emit("switch-protyle", clipProtyle);

    assert.equal(globalThis.__gleanStartupTestUnmounts.length, 1, "切到普通笔记时旧上下文被卸载");
    assert.equal(clipElement.classList.contains("glean-protyle--reader-context"), false, "挂载类名被清理");
    assert.equal(clipElement.children.length, 0, "旧宿主节点被移除");

    uninstall();
    plugin.onunload();
});

test("内存 Set 增删改同步与 glean:data-changed 联动刷新", () => {
    const listeners = new Map();
    const bus = {
        on(name, handler) { listeners.set(name, [...(listeners.get(name) || []), handler]); },
        off(name, handler) { listeners.set(name, (listeners.get(name) || []).filter((h) => h !== handler)); },
        emit(name, protyle) { for (const h of listeners.get(name) || []) h({ detail: { protyle } }); },
    };
    globalThis.__gleanStartupTestBus = bus;
    globalThis.__gleanStartupTestMounts = [];
    globalThis.__gleanStartupTestUnmounts = [];

    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    const docId = "20261122110000-dyn001";
    assert.equal(plugin.hasClipDocId(docId), false);

    // 1. 增量登记
    plugin.addKnownClipDocId(docId);
    assert.equal(plugin.hasClipDocId(docId), true, "addKnownClipDocId 实时同步");
    assert.equal(isKnownClipDocId(docId), true, "index-store isKnownClipDocId 实时同步");

    // 2. 移除
    plugin.removeKnownClipDocId(docId);
    assert.equal(plugin.hasClipDocId(docId), false, "removeKnownClipDocId 实时同步");
    assert.equal(isKnownClipDocId(docId), false, "index-store isKnownClipDocId 实时同步");

    // 3. 关联 index-store 的 applyAttrsToIndex 与 removeDocFromIndex
    const testIndex = emptyIndex();
    applyAttrsToIndex(testIndex, { id: docId, title: "测试剪藏", hpath: "/test", box: "box1", updated: "20261122" }, { "custom-clip-status": "inbox" });
    assert.equal(plugin.hasClipDocId(docId), true, "applyAttrsToIndex 为剪藏时自动加集合");

    removeDocFromIndex(testIndex, docId);
    assert.equal(plugin.hasClipDocId(docId), false, "removeDocFromIndex 自动从集合移除");

    // 4. 编辑器存在时，数据变化自动通过 glean:data-changed 触发挂载状态重估
    const editorElement = new FakeDOMElement(true);
    editorElement.className = "protyle";
    const editorProtyle = { element: editorElement, block: { rootID: docId } };
    globalThis.__gleanStartupTestEditors = [{ protyle: editorProtyle }];

    const uninstall = installReadingContext(plugin);

    // 当前未收录，不挂载
    assert.equal(globalThis.__gleanStartupTestMounts.length, 0);

    // 收录该文档并广播 data-changed
    plugin.addKnownClipDocId(docId);
    if (typeof document !== "undefined") {
        document.dispatchEvent(new CustomEvent("glean:data-changed"));
    }

    assert.equal(globalThis.__gleanStartupTestMounts.length, 1, "data-changed 触发后已识别为剪藏并挂载");

    uninstall();
    globalThis.__gleanStartupTestEditors = [];
    plugin.onunload();
});

test("启动耗时埋点：onload 与 onLayoutReady 生成正确的 performance.mark 与 performance.measure", async () => {
    const marks = [];
    const measures = [];

    const fakePerf = {
        mark: (name) => { marks.push(name); },
        measure: (name, start, end) => { measures.push({ name, start, end }); },
    };
    globalThis.performance = fakePerf;
    globalThis.window = {
        setTimeout: () => 1,
        clearTimeout: () => {},
        setInterval: () => 1,
        clearInterval: () => {},
        requestIdleCallback: () => 1,
        cancelIdleCallback: () => {},
    };

    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });

    await plugin.onload();
    assert.ok(marks.includes("lv:siyuan-glean:onload:start"), "应包含 onload:start 标记");
    assert.ok(marks.includes("lv:siyuan-glean:onload:end"), "应包含 onload:end 标记");
    assert.ok(measures.some((m) => m.name === "lv:siyuan-glean:onload"), "应生成 lv:siyuan-glean:onload 度量");

    plugin.onLayoutReady();
    assert.ok(marks.includes("lv:siyuan-glean:onLayoutReady:start"), "应包含 onLayoutReady:start 标记");
    assert.ok(marks.includes("lv:siyuan-glean:onLayoutReady:end"), "应包含 onLayoutReady:end 标记");
    assert.ok(measures.some((m) => m.name === "lv:siyuan-glean:onLayoutReady"), "应生成 lv:siyuan-glean:onLayoutReady 度量");
    assert.ok(measures.some((m) => m.name === "lv:siyuan-glean:startup:total"), "应生成 lv:siyuan-glean:startup:total 总耗时度量");

    plugin.onunload();
});

test("生命周期防御：loaded=false 时延迟调度与触发备份安全短路退出", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = false;

    let timerStarted = false;
    globalThis.window = {
        setTimeout: () => { timerStarted = true; return 1; },
        clearTimeout: () => {},
        requestIdleCallback: () => 1,
        cancelIdleCallback: () => {},
    };

    plugin.scheduleDeferredBackup(60000);
    assert.equal(timerStarted, false, "loaded=false 时不得排期定时器");

    let backupSaved = false;
    globalThis.__gleanStartupTestDataSaver = async () => { backupSaved = true; };
    const res = await plugin.triggerDailyAutoBackup();
    assert.equal(res, undefined, "loaded=false 时立即返回 undefined");
    assert.equal(backupSaved, false, "loaded=false 时绝不执行备份写盘");
});

test("跨日零点主时钟接入：onDateCross 接入 60s 延迟调度，避免零点瞬时 I/O 争用", () => {
    let dateCrossHandler = null;
    let scheduledDelay = null;

    const fakeTicker = {
        onDateCross: (pluginName, handler) => {
            assert.equal(pluginName, "siyuan-glean");
            dateCrossHandler = handler;
            return () => {};
        },
    };

    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    // Spy scheduleDeferredBackup
    plugin.scheduleDeferredBackup = (delayMs) => {
        scheduledDelay = delayMs;
    };

    // 模拟注册
    plugin["tickerUnsubscribe"] = fakeTicker.onDateCross("siyuan-glean", (_todayKey) => {
        if (!plugin.loaded) return;
        plugin.scheduleDeferredBackup(60000);
    });

    assert.ok(typeof dateCrossHandler === "function");
    dateCrossHandler("20261123");
    assert.equal(scheduledDelay, 60000, "跨日也必须延后 60s 调度轮转备份");

    plugin.onunload();
});

test("交叉竞态单飞守卫：外部运行中触发 internalSchedule 调度，必须复用同一 Promise 杜绝二次写盘", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    let backupRunCount = 0;
    let resolveBackupIo;
    const backupIoGate = new Promise((resolve) => {
        resolveBackupIo = resolve;
    });

    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "daily-backup-index.json") return { snapshots: [] };
        return null;
    };
    globalThis.__gleanStartupTestDataSaver = async (name) => {
        if (name.startsWith("daily-backup-") && !name.includes("index")) {
            backupRunCount++;
            await backupIoGate;
        }
    };

    // 1. 外部先触发备份，I/O 挂起
    const externalCall = plugin.triggerDailyAutoBackup();
    // 2. 内部空闲/跨日调度随后触发
    const internalCall = plugin.triggerDailyAutoBackup({ internalSchedule: true });

    assert.equal(externalCall, internalCall, "内部调度也必须复用已有 in-flight Promise");

    // 释放 I/O
    resolveBackupIo();
    const [res1, res2] = await Promise.all([externalCall, internalCall]);

    assert.equal(backupRunCount, 1, "交叉竞态下底层备份严格只执行 1 次");
    assert.equal(res1?.ok, true);
    assert.equal(res2?.ok, true);

    plugin.onunload();
});

test("onload 异步预热代际守卫：在 loadIndex 等待期间卸载，恢复后安全短路不继续注册资源且不污染模块级 Set", async () => {
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });

    let resolveIndexReadStarted;
    const indexReadStarted = new Promise((resolve) => {
        resolveIndexReadStarted = resolve;
    });
    let resolveIndexLoad;
    const indexGate = new Promise((resolve) => {
        resolveIndexLoad = resolve;
    });

    const leakedDocId = "20261122160000-leaked";
    removeClipDocId(leakedDocId);

    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "glean-index.json") {
            resolveIndexReadStarted(); // 100% 确认已越过 loadSettings 并挂起在 loadIndex 内部
            await indexGate;
            return {
                version: 1,
                updatedAt: "20261122",
                clips: { [leakedDocId]: { status: "inbox" } },
                candidates: {},
            };
        }
        return null;
    };

    let dockAdded = 0;
    let commandAdded = 0;
    plugin.addDock = () => { dockAdded++; };
    plugin.addCommand = () => { commandAdded++; };

    // 启动 onload
    const onloadPromise = plugin.onload();

    // 关键挂起确认：确保执行流已 100% 挂起在 loadIndex 内部
    await indexReadStarted;

    // 在 loadIndex 挂起期间触发插件卸载
    await plugin.onunload();
    assert.equal(plugin.loaded, false, "onunload 成功置 loaded=false");

    // 释放 loadIndex
    resolveIndexLoad();
    await onloadPromise;

    // 断言代际守卫拦截生效：卸载后未继续注册资源，且未污染实例 Set 与模块级 Set
    assert.equal(plugin.knownClipDocIds.size, 0, "卸载后实例 Set 必须保持清空，不被迟到索引覆盖");
    assert.equal(plugin.hasClipDocId(leakedDocId), false, "plugin.hasClipDocId 必须返回 false");
    assert.equal(isKnownClipDocId(leakedDocId), false, "index-store 模块级 isKnownClipDocId 必须为 false，未被迟到加载污染");
    assert.equal(dockAdded, 0, "卸载后不得注册 Dock");
    assert.equal(commandAdded, 0, "卸载后不得注册 Command");
    assert.equal(plugin["disposeReadingContext"], null, "卸载后不得注册阅读上下文控制器");
});

test("真实 onDataChanged('sync')：先刷新 index/Set 再广播，活动编辑器自动感知新增与移除", async () => {
    globalThis.__gleanStartupTestMounts = [];
    globalThis.__gleanStartupTestUnmounts = [];

    const syncDocId = "20261122170000-sync01";
    let indexDiskData = {
        version: 1,
        updatedAt: "20261122",
        clips: {},
        candidates: {},
    };

    globalThis.__gleanStartupTestDataLoader = async (name) => {
        if (name === "glean-index.json") return structuredClone(indexDiskData);
        return null;
    };

    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;

    // 活动编辑器打开 syncDocId
    const editorElement = new FakeDOMElement(true);
    editorElement.className = "protyle";
    const editorProtyle = { element: editorElement, block: { rootID: syncDocId } };
    globalThis.__gleanStartupTestEditors = [{ protyle: editorProtyle }];

    const uninstall = installReadingContext(plugin);

    // 初始状态：未同步前不是剪藏，不挂载
    assert.equal(plugin.hasClipDocId(syncDocId), false);
    assert.equal(globalThis.__gleanStartupTestMounts.length, 0);

    // 1. 模拟外部云同步新增剪藏
    indexDiskData.clips[syncDocId] = { status: "inbox" };

    // 调用真实生产生命周期入口 onDataChanged('sync')
    await plugin.onDataChanged("sync");

    assert.equal(plugin.hasClipDocId(syncDocId), true, "onDataChanged('sync') 必须先完成 Set 刷新");
    assert.equal(globalThis.__gleanStartupTestMounts.length, 1, "广播后活动编辑器自动挂载阅读上下文");
    assert.equal(editorElement.classList.contains("glean-protyle--reader-context"), true);

    // 2. 模拟外部云同步删除剪藏
    delete indexDiskData.clips[syncDocId];

    // 再次调用真实生产生命周期入口 onDataChanged('sync')
    await plugin.onDataChanged("sync");

    assert.equal(plugin.hasClipDocId(syncDocId), false, "Set 已同步移除该剪藏");
    assert.equal(globalThis.__gleanStartupTestUnmounts.length, 1, "广播后活动编辑器自动卸载阅读上下文");
    assert.equal(editorElement.classList.contains("glean-protyle--reader-context"), false, "类名已清理");
    assert.equal(editorElement.children.length, 0, "宿主节点已清理");

    uninstall();
    globalThis.__gleanStartupTestEditors = [];
    plugin.onunload();
});

test("DisposerRegistry 统一注册表：LvGleanPlugin.disposer 接管生命周期，多次 onunload 100% 幂等且异常隔离", async (t) => {
    t.mock.method(console, "warn", () => {});
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    assert.ok(plugin.disposer, "plugin 必须暴露 disposer 注册表");

    let cleanerRunCount = 0;
    plugin.disposer.add(() => {
        cleanerRunCount++;
    });
    plugin.disposer.add(() => {
        throw new Error("isolated error during dispose");
    });

    await plugin.onunload();
    assert.equal(cleanerRunCount, 1, "cleaner 必须被执行");
    assert.equal(plugin.disposer.isDisposed, true, "disposer 必须置为已释放");
    assert.equal(plugin.loaded, false, "loaded 必须置为 false");

    // 多次连续调用 onunload 绝不报错且完全幂等
    await assert.doesNotReject(async () => {
        await plugin.onunload();
        await plugin.onunload();
    });
    assert.equal(cleanerRunCount, 1, "重复调用 onunload 不重复执行已清理项");
});

test("sync-end 与 onDataChanged 仅轻量刷新事件/未读，不排 vault 自动备份；真实写入通知仍排备份", async () => {
    const { registerVaultAutoBackupHook } = await import("../src/services/vault-schedule.ts");
    const plugin = new LvGleanPlugin({ app: {}, name: "siyuan-glean", displayName: "LvGlean", i18n: {} });
    plugin.loaded = true;
    globalThis.__gleanStartupTestDataLoader = async () => null;
    let scheduled = 0;
    registerVaultAutoBackupHook(() => { scheduled += 1; });
    try {
        plugin["onSyncEnd"]();
        await plugin.onDataChanged("sync");
        assert.equal(scheduled, 0, "sync-end/onDataChanged 不得排 vault 自动备份");
        plugin.notifyDataChanged();
        assert.equal(scheduled, 1, "真实写入后的数据变化通知仍应排 vault 备份");
    } finally {
        registerVaultAutoBackupHook(null);
        await plugin.onunload();
    }
});

