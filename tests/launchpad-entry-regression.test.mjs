import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.endsWith("plugin.json")) return { url: "glean-launchpad-test:manifest", shortCircuit: true };
        if (specifier === "siyuan") return { url: "glean-launchpad-test:siyuan", shortCircuit: true };
        if (specifier === "svelte") return { url: "glean-launchpad-test:svelte", shortCircuit: true };
        if (specifier.endsWith(".svelte")) return { url: "glean-launchpad-test:svelte-comp", shortCircuit: true };
        if (specifier.endsWith(".scss") || specifier.endsWith(".css")) return { url: "glean-launchpad-test:style", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-launchpad-test:manifest") {
            return {
                format: "module",
                shortCircuit: true,
                source: "export default { version: '1.4.11', name: 'siyuan-glean' };",
            };
        }
        if (url === "glean-launchpad-test:style") {
            return { format: "module", shortCircuit: true, source: "export default {};" };
        }
        if (url === "glean-launchpad-test:siyuan") {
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
                            this.commands = [];
                            this.topBars = [];
                            this.eventBus = {
                                on(name, handler) {
                                    if (globalThis.__gleanLaunchpadBus) globalThis.__gleanLaunchpadBus.on(name, handler);
                                },
                                off(name, handler) {
                                    if (globalThis.__gleanLaunchpadBus) globalThis.__gleanLaunchpadBus.off(name, handler);
                                }
                            };
                        }
                        addIcons() {}
                        addDock() {}
                        addCommand(cmd) {
                            this.commands.push(cmd);
                            if (globalThis.__gleanLaunchpadCommands) globalThis.__gleanLaunchpadCommands.push(cmd);
                        }
                        addTopBar(options) {
                            const bar = { options, remove() {} };
                            this.topBars.push(bar);
                            if (globalThis.__gleanLaunchpadTopBars) globalThis.__gleanLaunchpadTopBars.push(bar);
                            return bar;
                        }
                        addTab(tab) {
                            if (globalThis.__gleanLaunchpadTabs) globalThis.__gleanLaunchpadTabs.push(tab);
                        }
                        openSetting() {}
                        addAgentCapability() {}
                        async loadData(name) {
                            if (globalThis.__gleanLaunchpadDataLoader) {
                                return globalThis.__gleanLaunchpadDataLoader(name);
                            }
                            return null;
                        }
                        async saveData(name, data) {
                            if (globalThis.__gleanLaunchpadDataSaver) {
                                return globalThis.__gleanLaunchpadDataSaver(name, data);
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
                    export const getFrontend = () => globalThis.__gleanTestFrontend || "desktop";
                    export const getAllEditor = () => [];
                    export const openTab = (options) => {
                        if (globalThis.__gleanOpenTabCalls) globalThis.__gleanOpenTabCalls.push(options);
                        return Promise.resolve({ id: "tab-test-id", ...options });
                    };
                    export const openMobileFileById = (...args) => {
                        if (globalThis.__gleanOpenMobileFileCalls) globalThis.__gleanOpenMobileFileCalls.push(args);
                    };
                    export const adaptHotkey = (h) => h;
                    export const fetchPost = () => Promise.resolve({ code: 0, data: [] });
                    export const fetchSyncPost = () => ({ code: 0, data: [] });
                    export const showMessage = (msg) => {
                        if (globalThis.__gleanMessages) globalThis.__gleanMessages.push(msg);
                    };
                `,
            };
        }
        if (url === "glean-launchpad-test:svelte") {
            return {
                format: "module",
                shortCircuit: true,
                source: `
                    export const mount = (comp, options) => {
                        const instance = { comp, target: options.target, props: options.props };
                        if (globalThis.__gleanTestMounts) globalThis.__gleanTestMounts.push(instance);
                        return instance;
                    };
                    export const unmount = (instance) => {
                        if (globalThis.__gleanTestUnmounts) globalThis.__gleanTestUnmounts.push(instance);
                        return Promise.resolve();
                    };
                `,
            };
        }
        if (url === "glean-launchpad-test:svelte-comp") {
            return {
                format: "module",
                shortCircuit: true,
                source: "export default {};",
            };
        }
        return nextLoad(url, context);
    },
});

// Mock DOM
class FakeDOMElement {
    className = "";
    dataset = {};
    style = {};
    dispatchedEvents = [];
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
    appendChild(element) {
        element.parentElement = this;
        this.children.push(element);
    }
    querySelector(sel) {
        return new FakeDOMElement();
    }
    querySelectorAll(sel) {
        return [];
    }
    addEventListener(type, handler) {}
    removeEventListener(type, handler) {}
    dispatchEvent(event) {
        this.dispatchedEvents.push(event);
        return true;
    }
    click() {
        this.dispatchedEvents.push({ type: "click" });
    }
}

globalThis.HTMLElement = FakeDOMElement;
globalThis.SVGElement = FakeDOMElement;
globalThis.MouseEvent = class FakeMouseEvent {
    constructor(type, init = {}) {
        this.type = type;
        this.bubbles = Boolean(init.bubbles);
    }
};
globalThis.CustomEvent = class FakeCustomEvent {
    constructor(type, init = {}) {
        this.type = type;
        this.detail = init.detail;
    }
};

const domElements = new Map();
const documentEventListeners = new Map();
globalThis.document = {
    createElement: () => new FakeDOMElement(),
    getElementById: (id) => domElements.get(id) || null,
    querySelector: (selector) => domElements.get(selector) || null,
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

const mockLocalStorage = new Map();
globalThis.localStorage = {
    getItem: (k) => mockLocalStorage.get(k) ?? null,
    setItem: (k, v) => mockLocalStorage.set(k, String(v)),
    removeItem: (k) => mockLocalStorage.delete(k),
};

globalThis.window = {
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: (event) => globalThis.document.dispatchEvent(event),
    setTimeout: (cb, ms) => {
        const id = setTimeout(cb, ms);
        id?.unref?.();
        return id;
    },
    clearTimeout: (id) => clearTimeout(id),
    setInterval: (cb, ms) => {
        const id = setInterval(cb, ms);
        id?.unref?.();
        return id;
    },
    clearInterval: (id) => clearInterval(id),
};

const { default: LvGleanPlugin } = await import("../src/index.ts");
const { lvLaunchpad } = await import("../src/libs/notice.ts");

test("全链路生产接线排障测试：LvGleanPlugin 在思源生产接线下小驴罗盘进入、快捷行动直达与顶栏/命令入口回归验证", async () => {
    // 重置全局调用追踪
    globalThis.__gleanTestFrontend = "desktop";
    globalThis.__gleanOpenTabCalls = [];
    globalThis.__gleanLaunchpadCommands = [];
    globalThis.__gleanLaunchpadTopBars = [];
    domElements.clear();

    const i18nMock = {
        pluginName: "小驴拾遗",
        "dock.title": "小驴拾遗",
        "workbench.title": "小驴拾遗 · 知识读库",
        "workbench.popupTitle": "小驴拾遗 · 知识读库 (弹出)",
        "action.close": "关闭",
    };

    const plugin = new LvGleanPlugin({
        app: {},
        name: "siyuan-glean",
        displayName: "LvGlean",
        i18n: i18nMock,
    });

    // 1. 执行真实 onload() 生产初始化生命周期
    await plugin.onload();
    assert.equal(plugin.loaded, true, "onload 必须将 loaded 标记为 true");
    plugin.settings.anchorNotebooks = ["nb-test-anchor"];

    // 2. 模拟思源桌面端生产环境：addDock 会在 DOM 中生成 dockItem (.dock__item[data-type="siyuan-gleanglean-dock"])
    const fakeDockItem = new FakeDOMElement(true);
    domElements.set('.dock__item[data-type="siyuan-gleanglean-dock"]', fakeDockItem);

    // 3. 执行真实 onLayoutReady()
    plugin.onLayoutReady();

    // 4. 验证小驴罗盘注册状态
    const items = lvLaunchpad.getItems();
    const gleanItem = items.find((it) => it.id === "siyuan-glean");
    assert.ok(gleanItem, "小驴罗盘必须成功注册 siyuan-glean 条目");
    assert.equal(gleanItem.name, "拾遗");
    assert.equal(gleanItem.fullName, "小驴拾遗");
    assert.equal(gleanItem.svgIcon, "icon-lv-glean");
    assert.equal(typeof gleanItem.onClick, "function", "小驴罗盘条目必须提供 onClick 回调");
    assert.equal(typeof gleanItem.onAction, "function", "小驴罗盘条目必须提供 onAction 回调");

    // 5. 【核心复现与验证 1】：模拟用户点击小驴罗盘卡片进入工作台
    // 预期：必须通过 openTab 打开小驴拾遗工作台主页签（custom.id: siyuan-gleanglean-library）
    // 缺陷根因：HEAD 34e62c3 中 openPanel 误命中 dockItem 并 return，openTab 根本未被调用！
    const openTabCallsBeforeClick = globalThis.__gleanOpenTabCalls.length;
    gleanItem.onClick();

    // 等待微任务
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeClick,
        `点击小驴罗盘卡片必须成功调用 openTab 打开工作台页签，当前调用次数为 ${globalThis.__gleanOpenTabCalls.length - openTabCallsBeforeClick}`
    );
    const lastOpenTabCall = globalThis.__gleanOpenTabCalls[globalThis.__gleanOpenTabCalls.length - 1];
    assert.equal(
        lastOpenTabCall?.custom?.id,
        "siyuan-gleanglean-library",
        "打开的页签必须是小驴拾遗读库工作台 (siyuan-gleanglean-library)"
    );

    // 6. 【核心复现与验证 2】：模拟点击二级快捷动作“稍后读收件箱”
    const switchedViews = [];
    const onSwitchView = (e) => {
        if (e.detail?.view) switchedViews.push(e.detail.view);
    };
    globalThis.document.addEventListener("glean:switch-view", onSwitchView);

    const openTabCallsBeforeAction1 = globalThis.__gleanOpenTabCalls.length;
    gleanItem.onAction("稍后读收件箱");
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeAction1,
        "二级行动「稍后读收件箱」必须成功调用 openTab 打开工作台"
    );
    assert.ok(
        switchedViews.includes("library"),
        "二级行动「稍后读收件箱」必须广播切换至 library 视图"
    );

    // 7. 【核心复现与验证 3】：模拟点击二级快捷动作“今日阅读池”
    const openTabCallsBeforeAction2 = globalThis.__gleanOpenTabCalls.length;
    gleanItem.onAction("今日阅读池");
    await new Promise((resolve) => setTimeout(resolve, 50));

    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeAction2,
        "二级行动「今日阅读池」必须成功调用 openTab 打开工作台"
    );
    assert.ok(
        switchedViews.includes("resurface"),
        "二级行动「今日阅读池」必须广播切换至 resurface 视图"
    );

    // 8. 【同源入口验证 4】：验证顶栏图标点击
    assert.ok(globalThis.__gleanLaunchpadTopBars.length > 0, "桌面端必须添加顶栏图标");
    const topBar = globalThis.__gleanLaunchpadTopBars[0];
    const openTabCallsBeforeTopBar = globalThis.__gleanOpenTabCalls.length;
    topBar.options.callback();
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeTopBar,
        "点击顶栏图标必须调用 openTab 打开工作台"
    );

    // 9. 【同源入口验证 5】：验证快捷键命令 cmd.openPanel
    const openPanelCmd = globalThis.__gleanLaunchpadCommands.find((c) => c.langKey === "cmd.openPanel");
    assert.ok(openPanelCmd, "必须注册 cmd.openPanel 命令");
    const openTabCallsBeforeCmd = globalThis.__gleanOpenTabCalls.length;
    openPanelCmd.callback();
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeCmd,
        "执行 cmd.openPanel 快捷键命令必须调用 openTab 打开工作台"
    );

    // 10. 【门面方法别名验证 6】：验证 plugin.openWorkbench 存在且可用
    assert.equal(typeof plugin.openWorkbench, "function", "plugin 必须提供 openWorkbench 门面方法");
    const openTabCallsBeforeWorkbench = globalThis.__gleanOpenTabCalls.length;
    plugin.openWorkbench("highlights");
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(
        globalThis.__gleanOpenTabCalls.length > openTabCallsBeforeWorkbench,
        "调用 plugin.openWorkbench 必须打开工作台页签"
    );
    assert.ok(
        switchedViews.includes("highlights"),
        "调用 plugin.openWorkbench('highlights') 必须切换至 highlights 视图"
    );

    // 11. 【生命周期清理验证 7】：执行真实 onunload()
    await plugin.onunload();
    assert.equal(plugin.loaded, false, "onunload 必须将 loaded 标记为 false");
    const itemsAfterUnload = lvLaunchpad.getItems();
    assert.equal(
        itemsAfterUnload.some((it) => it.id === "siyuan-glean"),
        false,
        "onunload 后小驴罗盘中必须彻底移除 siyuan-glean"
    );

    globalThis.document.removeEventListener("glean:switch-view", onSwitchView);
});
