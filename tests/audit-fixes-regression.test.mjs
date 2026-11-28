import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { resolve } from "node:path";
import { compile } from "svelte/compiler";

const root = resolve(import.meta.dirname, "..");

const manifest = JSON.parse(readFileSync(resolve(root, "plugin.json"), "utf8"));

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-audit-reg:siyuan", shortCircuit: true };
        if (specifier === "svelte") return { url: "glean-audit-reg:svelte", shortCircuit: true };
        if (specifier.endsWith("plugin.json")) return { url: "glean-audit-reg:manifest", shortCircuit: true };
        if (specifier.endsWith(".svelte")) return { url: "glean-audit-reg:svelte-comp", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-audit-reg:siyuan") {
            return {
                format: "module",
                source: [
                    "export const fetchSyncPost = (...args) => globalThis.__gleanAuditPost(...args);",
                    "export const getFrontend = () => 'desktop';",
                    "export const getAllEditor = () => [];",
                    "export const showMessage = () => {};",
                    "export const openTab = () => {};",
                    "export const openMobileFileById = () => {};",
                    "export class Dialog { constructor(opts) { this.element = { style: {}, addEventListener() {}, removeEventListener() {}, setAttribute() {}, removeAttribute() {}, getAttribute: () => null, hasAttribute: () => false, querySelector: () => null, querySelectorAll: () => [], contains: () => false, focus() {}, ownerDocument: globalThis.document }; globalThis.__gleanAuditDialogs?.push(opts); } destroy() {} }",
                ].join("\n"),
                shortCircuit: true,
            };
        }
        if (url === "glean-audit-reg:svelte") {
            return {
                format: "module",
                source: "export const mount = () => ({}); export const unmount = () => {};",
                shortCircuit: true,
            };
        }
        if (url === "glean-audit-reg:manifest") {
            return {
                format: "module",
                source: `export default ${JSON.stringify(manifest)};`,
                shortCircuit: true,
            };
        }
        if (url === "glean-audit-reg:svelte-comp") {
            return {
                format: "module",
                source: "export default function MockSvelteComponent() {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { executeGhostreader } = await import("../src/services/ghostreader-service.ts");
const { DEFAULT_SETTINGS, normalizeSettings } = await import("../src/services/settings.ts");
const { todayStamp } = await import("../src/domain/resurface.ts");
const { createReaderActions } = await import("../src/coordinators/reader-actions.ts");

function createAiHarness(overrides = {}) {
    const files = new Map();
    const calls = [];
    const settings = normalizeSettings({
        ...DEFAULT_SETTINGS,
        ai: {
            ...DEFAULT_SETTINGS.ai,
            enrichMode: "manual",
            enrichDailyCap: 5,
            ...overrides,
        },
    });
    const plugin = {
        settings,
        async loadData(name) {
            return structuredClone(files.get(name));
        },
        async saveData(name, value) {
            files.set(name, structuredClone(value));
        },
        getSecret(name) {
            return name === "GHOST_KEY" ? "sk-ghost-test-secret" : "";
        },
    };
    globalThis.__gleanAuditPost = async (route, body) => {
        calls.push({ route, body });
        return { code: 0, data: null };
    };
    return { plugin, settings, files, calls };
}

test("Ghostreader 严格遵守 AI 伴读开关 off 与每日额度上限，不绕过计量与自定义通道（与 enrichMode 解耦）", async () => {
    // 1. readerAiEnabled = false 直接阻断；enrichMode = "off" 不锁死伴读
    const offFixture = createAiHarness({ enrichMode: "off", readerAiEnabled: false });
    const offRes = await executeGhostreader(
        "explain",
        "一段待解释的原文",
        undefined,
        "测试文章",
        undefined,
        undefined,
        { plugin: offFixture.plugin, settings: offFixture.settings, docId: "20261124120000-doc0001" }
    );
    assert.equal(offRes.status, "failed");
    assert.equal(offRes.skipped, "off");

    // 2. 今日额度耗尽时直接阻断
    const capFixture = createAiHarness({ enrichMode: "manual", enrichDailyCap: 2 });
    capFixture.files.set("ai-usage.json", { date: todayStamp(), count: 2 });
    const capRes = await executeGhostreader(
        "critique",
        "一段需要批判思考的文本",
        undefined,
        "测试文章",
        undefined,
        undefined,
        { plugin: capFixture.plugin, settings: capFixture.settings, docId: "20261124120000-doc0002" }
    );
    assert.equal(capRes.status, "failed");
    assert.equal(capRes.skipped, "cap");
    assert.equal(capFixture.files.get("ai-usage.json").count, 2);

    // 3. channel = "custom" 时走自定义密钥库通道并在成功后累计用量
    const originalFetch = globalThis.fetch;
    let fetchedAuth = "";
    globalThis.fetch = async (_url, init) => {
        fetchedAuth = init?.headers?.Authorization ?? "";
        return {
            ok: true,
            status: 200,
            json: async () => ({ choices: [{ message: { content: "自定义通道伴读解读" } }] }),
        };
    };
    try {
        const customFixture = createAiHarness({
            enrichMode: "manual",
            enrichDailyCap: 5,
            channel: "custom",
            customBaseUrl: "https://custom.ghost.test/v1",
            customModel: "ghost-model",
            customSecretName: "GHOST_KEY",
        });
        const customRes = await executeGhostreader(
            "explain",
            "自定义通道文本",
            undefined,
            "文章标题",
            undefined,
            undefined,
            { plugin: customFixture.plugin, settings: customFixture.settings, docId: "20261124120000-doc0003" }
        );
        assert.equal(customRes.status, "ready");
        assert.equal(customRes.answer, "自定义通道伴读解读");
        assert.equal(fetchedAuth, "Bearer sk-ghost-test-secret");
        assert.equal(customFixture.files.get("ai-usage.json").count, 1);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test("openRestoreDialog 在弹窗打开期间持续保持防重入锁，直到弹窗关闭回调触发才释放", async () => {
    const dialogs = [];
    globalThis.__gleanAuditDialogs = dialogs;
    globalThis.__gleanAuditPost = async (route, body) => {
        if (route === "/api/attr/getBlockAttrs") {
            return { code: 0, data: { "custom-clip-host-kind": "archive" } };
        }
        if (route === "/api/query/sql") {
            return { code: 0, data: [{ id: "20261124120000-doc0004", path: "/20261124120000-doc0004.sy", hpath: "/【归档】/doc", box: "box-1", title: "doc" }] };
        }
        return { code: 0, data: null };
    };

    const prevDoc = globalThis.document;
    const prevWin = globalThis.window;
    const prevHTMLElement = globalThis.HTMLElement;
    const prevSVGElement = globalThis.SVGElement;
    globalThis.HTMLElement = class {};
    globalThis.SVGElement = class {};
    globalThis.window = {
        innerWidth: 1280,
        innerHeight: 800,
        setTimeout: (...args) => setTimeout(...args),
        clearTimeout: (id) => clearTimeout(id),
        requestAnimationFrame: () => 1,
        cancelAnimationFrame() {},
        addEventListener() {},
        removeEventListener() {},
    };
    globalThis.document = {
        activeElement: null,
        addEventListener() {},
        removeEventListener() {},
        querySelector: () => null,
        createElement: () => ({
            className: "",
            style: {},
            setAttribute() {},
            getAttribute: () => null,
            hasAttribute: () => false,
            appendChild() {},
            addEventListener() {},
            removeEventListener() {},
            querySelector: () => null,
        }),
    };
    try {
        const coordinator = createReaderActions({
            pluginInstance: { app: {}, loaded: true },
            i18n: {},
            settings: DEFAULT_SETTINGS,
            notifyDataChanged() {},
            requireCurrentDoc: () => "",
            openReadingDocument() {},
            openPanel() {},
            addCurrentDocToLibrary: async () => {},
            enrichCurrentDoc: async () => {},
            recentReadingDocuments: () => [],
            lastReadingDocId: "",
            currentDocId: () => "",
        });

        const docId = "20261124120000-doc0004";
        coordinator.openRestoreDialog(docId);
        // 等待异步 docUnderHostKind 完成但弹窗尚未关闭
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(dialogs.length, 1, "首次应打开 1 个恢复弹窗");

        // 弹窗仍在打开状态时再次触发，必须被防重入锁拦截
        coordinator.openRestoreDialog(docId);
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(dialogs.length, 1, "弹窗未关闭前不得叠弹第二个恢复弹窗");

        // 模拟用户关闭弹窗触发 destroyCallback
        dialogs[0].destroyCallback?.();
        coordinator.openRestoreDialog(docId);
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(dialogs.length, 2, "弹窗关闭释放锁后允许再次打开");
    } finally {
        globalThis.document = prevDoc;
        globalThis.window = prevWin;
        globalThis.HTMLElement = prevHTMLElement;
        globalThis.SVGElement = prevSVGElement;
        delete globalThis.__gleanAuditDialogs;
    }
});

test("审核回归静态与 Svelte 编译守门：重试封顶、Onboarding 保留完成态、Settings 销毁监听、无双注册热键与关页刷计时", () => {
    const indexSrc = readFileSync(resolve(root, "src/index.ts"), "utf8");
    const commandsSrc = readFileSync(resolve(root, "src/bootstrap/commands.ts"), "utf8");
    const highlightSrc = readFileSync(resolve(root, "src/ui/HighlightView.svelte"), "utf8");
    const readerSrc = readFileSync(resolve(root, "src/ui/ReaderTab.svelte"), "utf8");
    const onboardingSrc = readFileSync(resolve(root, "src/ui/OnboardingDialog.svelte"), "utf8");
    const settingsSrc = readFileSync(resolve(root, "src/ui/SettingsView.svelte"), "utf8");
    const protyleHostSrc = readFileSync(resolve(root, "src/ui/ProtyleHost.svelte"), "utf8");

    // 1. ⌥⌘G 仅在 commands.ts 注册，addDock 不得重复声明
    const dockBlock = indexSrc.slice(indexSrc.indexOf("this.addDock("), indexSrc.indexOf("registerCommands(this);"));
    assert.equal(dockBlock.includes("⌥⌘G"), false, "addDock 不得再注册冲突热键 ⌥⌘G");
    assert.match(commandsSrc, /langKey:\s*"cmd\.openPanel"[\s\S]*?hotkey:\s*"⌥⌘G"/);

    // 2. HighlightView 与 ReaderTab "已过期" 最多重试 1 次
    assert.match(highlightSrc, /loadHighlights\([^)]*retryAttempt\s*=\s*0/);
    assert.match(highlightSrc, /msg\.includes\("已过期"\)\s*&&\s*retryAttempt\s*<\s*1/);
    assert.match(readerSrc, /loadOutline\([^)]*retryAttempt\s*=\s*0/);
    assert.match(readerSrc, /msg\.includes\("已过期"\)\s*&&\s*retryAttempt\s*<\s*1/);
    assert.match(readerSrc, /outline\.length\s*>\s*0\s*\|\|\s*outlineLoading\s*\|\|\s*outlineError/);

    // 3. OnboardingDialog 正确写入 doneBeforeOpen 并在已引导重开翻页时不重置 onboardingDone
    assert.match(onboardingSrc, /doneBeforeOpen\s*=\s*Boolean\(prefs\.onboardingDone\)/);
    assert.match(onboardingSrc, /if\s*\(!doneBeforeOpen\)\s*\{[\s\S]*?onboardingDone:\s*false/);

    // 4. Ruling 1 (msg#4009): SettingsView 不再重复挂载 createLvUiPrefsSection / mountLvUiPrefsGroup
    assert.doesNotMatch(settingsSrc, /createLvUiPrefsSection|mountLvUiPrefsGroup/);

    // 5. ReaderTab 关闭页签与切文时刷新阅读分钟数，且绑定 Protyle stage
    assert.match(readerSrc, /onMount\(\(\) => \{[\s\S]*?return \(\) => \{[\s\S]*?flushReadingMinutes\(/);
    assert.match(readerSrc, /bind:stage=\{protyleStage\}/);

    // 6. 全部修改的 Svelte 组件可无错编译
    for (const [name, src] of [
        ["HighlightView.svelte", highlightSrc],
        ["ReaderTab.svelte", readerSrc],
        ["OnboardingDialog.svelte", onboardingSrc],
        ["SettingsView.svelte", settingsSrc],
        ["ProtyleHost.svelte", protyleHostSrc],
    ]) {
        const compiled = compile(src, { filename: name, generate: "client" });
        assert.ok(compiled.js.code.length > 0, `${name} 应成功编译`);
    }
});
