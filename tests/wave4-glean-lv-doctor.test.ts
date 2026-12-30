/**
 * Wave 4 · T-W4-08：小驴拾遗 lv-doctor 一键复制脱敏诊断摘要 + 预填 Issue 模板跳转闭环单测。
 * 覆盖：0-Key / 0-正文 / 仅白名单字段负向防泄漏、fail-closed 拦截、bug_report.yml 参数映射、
 * 桌面/移动前端映射与复制降级、设置搜索/i18n/懒分包隔离契约。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-w4-doctor:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-w4-doctor:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = async () => ({ code: 0, data: [] }); export const getFrontend = () => 'desktop'; export class Plugin {}; export class Dialog {};",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    GLEAN_BUG_ISSUE_BASE_URL,
    GLEAN_BUG_ISSUE_TEMPLATE,
    buildGleanBugIssueUrl,
    copyDiagnosticText,
    createGleanDoctorBundle,
    isApprovedGleanIssueUrl,
    mapFrontendToIssueOption,
    openApprovedGleanIssueUrl,
} = await import("../src/services/doctor-issue-service.ts");
const { assertDoctorExportSafe, registerDoctorChecks } = await import("../src/libs/lv-en-wire.ts");
const { collectGleanDoctorBundle } = await import("../src/services/library-export-service.ts");
const { DEFAULT_SETTINGS, normalizeSettings } = await import("../src/services/settings.ts");
const { searchSettings } = await import("../src/domain/settings-search.ts");

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

function clearGlobalDoctorChecks(): void {
    const g = globalThis as Record<string, unknown>;
    delete g.__LV_DOCTOR_CHECKS__;
}

test("T-W4-08 正向：生成脱敏 lv-doctor 摘要并预填 bug_report.yml 全参数（桌面/移动/浏览器）", () => {
    clearGlobalDoctorChecks();
    const bundle = createGleanDoctorBundle({
        pluginVersion: "2026.12.61",
        siyuanVersion: "3.9.2",
        frontend: "desktop",
        generatedAt: Date.UTC(2026, 11, 30, 8, 0, 0),
        index: { fresh: true, clipCount: 42, candidateCount: 7 },
        featureSwitches: { ai: true, aiDedup: false, relatedReading: true, formatting: false, bridgeWrite: true, checkin: false },
        ai: { channel: "siyuan", enrichMode: "manual", hasCustomKey: false },
        notebooks: {
            selectedIDs: ["20260101000000-nb00001"],
            list: [{ id: "20260101000000-nb00001", encrypted: false, unlocked: false }],
        },
        runtimeStats: { avItems: 42, pageSize: 200, boundRows: 42, knownTruncated: false },
        breadcrumbCount: 12,
    });

    assert.equal(bundle.exportPayload.kind, "lv-doctor-export");
    assert.equal(bundle.exportPayload.redaction.keysIncluded, 0);
    assert.equal(bundle.exportPayload.redaction.bodyTextIncluded, 0);
    assert.deepEqual(assertDoctorExportSafe(bundle.json), { ok: true, violations: [] });
    assert.equal(isApprovedGleanIssueUrl(bundle.issueUrl), true);

    const parsed = new URL(bundle.issueUrl);
    assert.equal(`${parsed.origin}${parsed.pathname}`, GLEAN_BUG_ISSUE_BASE_URL);
    assert.equal(parsed.searchParams.get("template"), GLEAN_BUG_ISSUE_TEMPLATE);
    assert.equal(parsed.searchParams.get("plugin-version"), "2026.12.61");
    assert.equal(parsed.searchParams.get("siyuan-version"), "3.9.2");
    assert.equal(parsed.searchParams.get("frontend"), "桌面端");
    const evidence = parsed.searchParams.get("evidence") ?? "";
    assert.ok(evidence.includes("lv-doctor-export"));
    assert.ok(evidence.includes("glean-library-status"));

    // 桌面 / Android / iOS / 浏览器端精确映射至 bug_report.yml dropdown 枚举
    assert.equal(mapFrontendToIssueOption("desktop"), "桌面端");
    assert.equal(mapFrontendToIssueOption("desktop-window"), "桌面端");
    assert.equal(mapFrontendToIssueOption("mobile", "Mozilla/5.0 (Linux; Android 15; Pixel 9)"), "Android");
    assert.equal(mapFrontendToIssueOption("mobile", "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)"), "iOS");
    assert.equal(mapFrontendToIssueOption("browser-desktop"), "浏览器端");
    assert.equal(mapFrontendToIssueOption("browser-mobile"), "浏览器端");
});

test("T-W4-08 负向 0-泄漏：注入 API Key / Bearer / 长正文 / 异常探针 / 私有笔记字段均 0 泄漏", () => {
    clearGlobalDoctorChecks();
    try {
        registerDoctorChecks([
            {
                id: "adversarial-throwing-probe",
                title: "异常探针",
                run: () => {
                    throw new TypeError("Failed with sk-proj-THROWLEAK999999 and Bearer tok_secret_88888888; 私密正文，绝不能泄出！");
                },
            },
            {
                id: "adversarial-unsafe-probe",
                title: "未标记正文探针",
                run: () => ({
                    id: "adversarial-unsafe-probe",
                    title: "未标记正文探针",
                    status: "warn",
                    summary: "这是一段真实用户笔记正文，包含很多句子。不能进入诊断摘要！sk-body-LEAK12345678",
                    details: ["https://private.internal/doc?api_key=SECRET999"],
                    safeForExport: false,
                }),
            },
        ]);

        const bundle = createGleanDoctorBundle({
            pluginVersion: "2026.12.61 sk-ver-LEAK12345678",
            siyuanVersion: "3.9.2 Bearer header_secret_123456",
            frontend: "mobile",
            userAgent: "iPhone",
            index: { fresh: false, clipCount: -5, candidateCount: Number.NaN, failurePhase: "token=PHASE_SECRET_999" },
            featureSwitches: { ai: true, aiDedup: true, relatedReading: false, formatting: false, bridgeWrite: false, checkin: false },
            ai: { channel: "custom", enrichMode: "auto", hasCustomKey: true },
            notebooks: {
                selectedIDs: ["sk-nb-LEAK1234567890", "我的私密笔记本，绝不外泄。"],
                list: [{ id: "sk-nb-LEAK1234567890", encrypted: true, unlocked: false, state: "api_key=STATE_SECRET" }],
            },
        });

        assert.deepEqual(assertDoctorExportSafe(bundle.json), { ok: true, violations: [] });
        const decodedUrl = decodeURIComponent(bundle.issueUrl);
        for (const forbidden of [
            "sk-proj-THROWLEAK999999",
            "tok_secret_88888888",
            "sk-body-LEAK12345678",
            "sk-ver-LEAK12345678",
            "header_secret_123456",
            "PHASE_SECRET_999",
            "STATE_SECRET",
            "sk-nb-LEAK1234567890",
            "私密正文",
            "真实用户笔记正文",
            "我的私密笔记本",
            "private.internal",
            "TypeError:",
        ]) {
            assert.equal(bundle.json.includes(forbidden), false, `clipboard JSON leaked: ${forbidden}`);
            assert.equal(decodedUrl.includes(forbidden), false, `issue URL leaked: ${forbidden}`);
        }
        const unsafeEntry = bundle.exportPayload.checks.find((c) => c.id === "adversarial-unsafe-probe");
        assert.equal(unsafeEntry?.textSafe, false);
        assert.equal(unsafeEntry?.summary, "状态：warn（自由文本已省略）");
        assert.deepEqual(unsafeEntry?.details, []);
    } finally {
        clearGlobalDoctorChecks();
    }
});

test("T-W4-08 服务层闭环：collectGleanDoctorBundle 不泄露 customBaseUrl / 模型 / 密钥槽名 / 剪藏标题正文", async () => {
    clearGlobalDoctorChecks();
    const settings = normalizeSettings({
        ...DEFAULT_SETTINGS,
        anchorNotebooks: ["20260101000000-nb00001"],
        ai: {
            ...DEFAULT_SETTINGS.ai,
            enrichMode: "manual",
            channel: "custom",
            customBaseUrl: "https://corp-secret-llm.internal/v1?api_key=CORPSECRET999",
            customModel: "internal-confidential-model-70b",
            customSecretName: "my_super_secret_vault_key_name",
        },
    });
    const fakePlugin = {
        manifest: { version: "2026.12.61" },
        loadData: async () => ({
            version: 1,
            updatedAt: "2026-12-30T08:00:00.000Z",
            clips: {
                "20261230080000-clip001": {
                    id: "20261230080000-clip001",
                    title: "绝密财务报表分析",
                    hpath: "/私密目录/绝密财务报表分析",
                    box: "20260101000000-nb00001",
                    status: "inbox",
                    url: "https://intranet.secret.corp/finance/q4",
                    site: "intranet.secret.corp",
                    tags: ["机密"],
                    summary: "本季度机密利润数据如下，禁止对外泄露。",
                },
            },
            candidates: {},
        }),
        saveData: async () => undefined,
        getSecret: () => "sk-live-SUPERSECRETVALUE1234567890",
    };

    const bundle = await collectGleanDoctorBundle(fakePlugin as never, settings, "mobile", {
        siyuanVersion: "3.9.2",
        userAgent: "Android 15",
        notebooks: [{ id: "20260101000000-nb00001", encrypted: false }],
        breadcrumbCount: 5,
    });

    assert.deepEqual(assertDoctorExportSafe(bundle.json), { ok: true, violations: [] });
    const combined = `${bundle.json}\n${decodeURIComponent(bundle.issueUrl)}`;
    for (const secret of [
        "corp-secret-llm.internal",
        "CORPSECRET999",
        "internal-confidential-model-70b",
        "my_super_secret_vault_key_name",
        "sk-live-SUPERSECRETVALUE1234567890",
        "绝密财务报表分析",
        "私密目录",
        "intranet.secret.corp",
        "机密利润数据",
    ]) {
        assert.equal(combined.includes(secret), false, `service doctor bundle leaked: ${secret}`);
    }
    assert.equal(new URL(bundle.issueUrl).searchParams.get("frontend"), "Android");
});

test("T-W4-08 fail-closed 拦截、URL 控长、白名单源校验与桌面/移动复制降级", async () => {
    clearGlobalDoctorChecks();
    const base = createGleanDoctorBundle({
        pluginVersion: "2026.12.61",
        siyuanVersion: "3.9.2",
        frontend: "desktop",
        index: { fresh: true, clipCount: 10, candidateCount: 2 },
        featureSwitches: { ai: false, aiDedup: false, relatedReading: false, formatting: false, bridgeWrite: false, checkin: false },
        ai: { channel: "siyuan", enrichMode: "off", hasCustomKey: false },
    });

    // 1. 篡改 payload 塞入密钥时必须 fail-closed 拒出
    const poisoned = structuredClone(base.exportPayload);
    poisoned.checks[0].summary = "leaked sk-poisoned-1234567890";
    assert.throws(
        () => buildGleanBugIssueUrl(poisoned, { frontend: "desktop" }),
        /Doctor export rejected/,
    );

    // 2. URL 超长预算时自动瘦身，且内嵌 JSON 仍通过 assertDoctorExportSafe
    const slimmed = buildGleanBugIssueUrl(base.exportPayload, { frontend: "desktop", maxUrlLength: 1400 });
    assert.equal(slimmed.truncated, true);
    const ev = new URL(slimmed.url).searchParams.get("evidence") ?? "";
    const jsonMatch = ev.match(/```json\n([\s\S]+?)\n```/);
    assert.ok(jsonMatch?.[1], "slimmed issue evidence should contain valid fenced JSON");
    assert.deepEqual(assertDoctorExportSafe(jsonMatch[1]), { ok: true, violations: [] });

    // 3. 严格 origin/path/template 白名单校验
    assert.equal(isApprovedGleanIssueUrl(base.issueUrl), true);
    assert.equal(isApprovedGleanIssueUrl("javascript:alert(1)"), false);
    assert.equal(isApprovedGleanIssueUrl("http://github.com/xiaolv-suite/siyuan-glean/issues/new?template=bug_report.yml"), false);
    assert.equal(isApprovedGleanIssueUrl("https://evil.example/xiaolv-suite/siyuan-glean/issues/new?template=bug_report.yml"), false);
    assert.equal(isApprovedGleanIssueUrl("https://github.com/xiaolv-suite/siyuan-glean/issues/new?template=other.yml"), false);

    // 4. openApprovedGleanIssueUrl 仅放行白名单并显式 noopener,noreferrer
    const prevWin = globalThis.window;
    const openedCalls: Array<[string, string, string]> = [];
    (globalThis as Record<string, unknown>).window = {
        open(url: string, target: string, features: string) {
            openedCalls.push([url, target, features]);
            return null;
        },
    };
    try {
        assert.equal(openApprovedGleanIssueUrl("https://evil.example/phish"), false);
        assert.equal(openedCalls.length, 0);
        assert.equal(openApprovedGleanIssueUrl(base.issueUrl), true);
        assert.equal(openedCalls.length, 1);
        assert.equal(openedCalls[0][1], "_blank");
        assert.equal(openedCalls[0][2], "noopener,noreferrer");
    } finally {
        if (prevWin === undefined) delete (globalThis as Record<string, unknown>).window;
        else (globalThis as Record<string, unknown>).window = prevWin;
    }

    // 5. copyDiagnosticText 桌面剪贴板 API + 移动 WebView 降级
    const prevNav = Object.getOwnPropertyDescriptor(globalThis, "navigator");
    let copiedText = "";
    Object.defineProperty(globalThis, "navigator", {
        configurable: true,
        value: {
            clipboard: {
                async writeText(val: string) {
                    copiedText = val;
                },
            },
        },
    });
    try {
        assert.equal(await copyDiagnosticText(base.json), true);
        assert.equal(copiedText, base.json);
    } finally {
        if (prevNav) Object.defineProperty(globalThis, "navigator", prevNav);
        else delete (globalThis as Record<string, unknown>).navigator;
    }
});

test("T-W4-08 UI/搜索/i18n/懒分包契约：设置页双按钮自适应折行、不进主入口、双语词条完整", () => {
    const doctorIssueSrc = read("src/services/doctor-issue-service.ts");
    const indexSrc = read("src/index.ts");
    const settingsSrc = read("src/ui/SettingsView.svelte");
    const zh = JSON.parse(read("public/i18n/zh_CN.json")) as Record<string, string>;
    const en = JSON.parse(read("public/i18n/en_US.json")) as Record<string, string>;

    // 仅经 lv-en-wire 访问 lv-doctor，不直连 ./core/lv-doctor，且主入口不引入 doctor-issue-service
    assert.match(doctorIssueSrc, /from "\.\.\/libs\/lv-en-wire"/);
    assert.doesNotMatch(doctorIssueSrc, /core\/lv-doctor/);
    assert.doesNotMatch(indexSrc, /doctor-issue/);

    // 设置页在 exportDiagnostic 行接入双按钮并复用 flex-wrap 自适应容器（适配桌面与 390x844 移动）
    assert.match(settingsSrc, /data-settings-search-id="exportDiagnostic"[\s\S]*?class="glean-set-row__actions"[\s\S]*?flex-wrap:\s*wrap/);
    assert.match(settingsSrc, /exportData\("doctorCopy"\)/);
    assert.match(settingsSrc, /exportData\("doctorIssue"\)/);
    assert.match(settingsSrc, /settings\.copyDoctorSummary/);
    assert.match(settingsSrc, /settings\.openBugIssue/);

    for (const key of [
        "settings.copyDoctorSummary",
        "settings.openBugIssue",
        "settings.doctorCopied",
        "settings.doctorIssueOpened",
        "settings.doctorIssueOpenedNoCopy",
    ]) {
        assert.ok(typeof zh[key] === "string" && zh[key].length > 0, `zh_CN missing ${key}`);
        assert.ok(typeof en[key] === "string" && en[key].length > 0, `en_US missing ${key}`);
    }

    // 设置搜索可通过 doctor / issue / bug / 反馈 精准命中诊断行
    const zhLookup = (k: string) => zh[k] ?? k;
    const enLookup = (k: string) => en[k] ?? k;
    assert.equal(searchSettings(enLookup, "doctor")[0]?.entry.id, "exportDiagnostic");
    assert.equal(searchSettings(enLookup, "bug issue")[0]?.entry.id, "exportDiagnostic");
    assert.equal(searchSettings(zhLookup, "脱敏诊断摘要")[0]?.entry.id, "exportDiagnostic");
    assert.equal(searchSettings(zhLookup, "反馈问题")[0]?.entry.id, "exportDiagnostic");
});
