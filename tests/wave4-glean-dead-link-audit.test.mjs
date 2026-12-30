import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { registerHooks } from "node:module";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-deadlink-test:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$|\.json$/i.test(specifier)) {
            return nextResolve(`${specifier}.ts`, context);
        }
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-deadlink-test:siyuan") {
            return {
                url,
                format: "module",
                source: "export class Plugin {}; export const fetchSyncPost = async () => ({ code: 0, data: [] }); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const {
    classifyDeadLinkTarget,
    extractDeadLinks,
    renderDeadLinkCsv,
    renderDeadLinkJson,
    renderDeadLinkText,
    summarizeDeadLinks,
} = await import("../src/domain/dead-link-audit.ts");
const { deadLinkAuditController, evaluateDeadLinkOccurrences } = await import("../src/services/dead-link-audit-service.ts");

const ROOT = resolve(import.meta.dirname, "..");
const read = (rel) => readFileSync(join(ROOT, rel), "utf8");

function occurrence(overrides = {}) {
    return {
        scope: "current",
        sourceId: "20261230000000-doc0001",
        sourceTitle: "测试文档",
        sourcePath: "/测试文档",
        line: 1,
        text: "link",
        target: "https://example.com/",
        kind: "http",
        ...overrides,
    };
}

test("Wave4 T-W4-06② 纯提取：Markdown/自动链接/块引用/assets，跳过 frontmatter 与代码块与行内代码", () => {
    const md = [
        "---",
        "source: https://ignored.example/frontmatter",
        "---",
        "正文 [外部](https://example.com/a) 与 ![图](assets/pic.png)。",
        "`https://ignored.example/inline` 与 [块](siyuan://blocks/20261230000000-abcdefg)",
        "((20261230000001-abcdefg \"锚点\"))",
        "<https://auto.example/x>",
        "```md",
        "[代码](https://ignored.example/code)",
        "```",
        "[邮件](mailto:a@b.c) 与 [页内](#top) 与 https://bare.example/y",
    ].join("\n");
    const links = extractDeadLinks(md);
    const targets = links.map((l) => `${l.kind}|${l.target}`);
    for (const expected of [
        "http|https://example.com/a",
        "asset|assets/pic.png",
        "siyuan-block|siyuan://blocks/20261230000000-abcdefg",
        "siyuan-block|siyuan://blocks/20261230000001-abcdefg",
        "http|https://auto.example/x",
        "http|https://bare.example/y",
    ]) assert.ok(targets.includes(expected), `缺少提取项 ${expected}: ${targets.join(", ")}`);
    for (const bad of ["ignored.example/frontmatter", "ignored.example/inline", "ignored.example/code", "mailto:", "#top"]) {
        assert.ok(!targets.some((t) => t.includes(bad)), `不应提取 ${bad}`);
    }
    assert.ok(links.every((l) => l.line > 0 && l.text.length <= 120));
});

test("Wave4 T-W4-06② 分类与渲染：http / siyuan-block / asset / 跳过危险 scheme；文本 JSON CSV 可复制导出", () => {
    assert.deepEqual(classifyDeadLinkTarget("./assets/a.png?x=1"), { target: "assets/a.png", kind: "asset" });
    assert.deepEqual(classifyDeadLinkTarget("siyuan://blocks/20261230000000-abcdefg"), { target: "siyuan://blocks/20261230000000-abcdefg", kind: "siyuan-block" });
    assert.equal(classifyDeadLinkTarget("javascript:alert(1)"), null);
    assert.equal(classifyDeadLinkTarget("mailto:a@b.c"), null);
    const items = [
        { ...occurrence({ target: "siyuan://blocks/20261230000000-abcdefg", kind: "siyuan-block", line: 3, text: "块" }), verdict: "dead", reason: "block-missing" },
        { ...occurrence({ target: "https://ok.example/", kind: "http", sourceTitle: "文档,名称", text: '含,逗号"引号' }), verdict: "alive", reason: "http-200" },
        { ...occurrence({ target: "https://maybe.example/", kind: "http", scope: "library" }), verdict: "unverified", reason: "offline" },
    ];
    const report = {
        scope: "current",
        sourceTitle: "文档,名称",
        sourcePath: "/文档",
        checkedAt: "2026-12-30T08:00:00.000Z",
        offline: true,
        items,
        summary: summarizeDeadLinks(items),
    };
    assert.deepEqual(report.summary, { total: 3, dead: 1, alive: 1, unverified: 1 });
    const text = renderDeadLinkText(report);
    assert.match(text, /共 3 条｜死链 1｜存活 1｜未确认 1/);
    assert.match(text, /block-missing/);
    assert.deepEqual(JSON.parse(renderDeadLinkJson(report)), report);
    const csv = renderDeadLinkCsv(report);
    assert.match(csv, /^scope,sourceTitle,sourcePath,line,text,target,kind,verdict,reason,checkedAt/);
    assert.match(csv, /"文档,名称"/);
    assert.match(csv, /"含,逗号""引号"/);
    assert.match(csv, /https:\/\/maybe\.example\/,http,unverified,offline/);
});

test("Wave4 T-W4-06② 判定：块引用/assets 本地判定；外链默认离线 unverified，未知不判死", async () => {
    const occ = [
        occurrence({ target: "siyuan://blocks/20261230000000-abcdefg", kind: "siyuan-block" }),
        occurrence({ target: "siyuan://blocks/20261230000009-abcdefg", kind: "siyuan-block" }),
        occurrence({ target: "assets/ok.png", kind: "asset" }),
        occurrence({ target: "assets/missing.png", kind: "asset" }),
        occurrence({ target: "assets/unknown.png", kind: "asset" }),
        occurrence({ target: "https://off.example/", kind: "http" }),
    ];
    let probeCalls = 0;
    const offline = await evaluateDeadLinkOccurrences(occ, {
        queryBlocks: async () => new Set(["20261230000000-abcdefg"]),
        assetExists: async (p) => (p.endsWith("ok.png") ? true : p.endsWith("missing.png") ? false : null),
        probe: async () => { probeCalls += 1; return { verdict: "alive", reason: "unexpected" }; },
        now: "2026-12-30T08:00:00.000Z",
    });
    assert.equal(probeCalls, 0, "离线模式不得发外链探测");
    assert.deepEqual(offline.map((i) => `${i.verdict}:${i.reason}`), [
        "alive:block-found",
        "dead:block-missing",
        "alive:asset-found",
        "dead:asset-missing",
        "unverified:asset-unverified",
        "unverified:offline",
    ]);

    const unknownBlocks = await evaluateDeadLinkOccurrences([occurrence({ target: "siyuan://blocks/20261230000000-abcdefg", kind: "siyuan-block" })], {
        queryBlocks: async () => null,
    });
    assert.deepEqual([unknownBlocks[0].verdict, unknownBlocks[0].reason], ["unverified", "block-unverified"]);
});

test("Wave4 T-W4-06② 联网探测：HEAD 结果 alive/dead/未确认，并发≤4，异常/超时/CORS 不判死", async () => {
    const urls = Array.from({ length: 8 }, (_, i) => `https://site${i}.example/`);
    const occ = urls.map((target) => occurrence({ target }));
    let active = 0;
    let maxActive = 0;
    const online = await evaluateDeadLinkOccurrences(occ, {
        online: true,
        probe: async (url) => {
            active += 1;
            maxActive = Math.max(maxActive, active);
            await new Promise((r) => setTimeout(r, 15));
            active -= 1;
            const i = urls.indexOf(url);
            if (i === 0) return { verdict: "dead", reason: "http-404" };
            if (i === 1) return { verdict: "alive", reason: "http-200" };
            if (i === 2) throw new Error("AbortError");
            if (i === 3) return { verdict: "unverified", reason: "http-403" };
            return { verdict: "unverified", reason: "http-500" };
        },
    });
    assert.ok(maxActive <= 4, `并发不得超过 4，实际 ${maxActive}`);
    assert.deepEqual(online.map((i) => `${i.verdict}:${i.reason}`).slice(0, 5), [
        "dead:http-404",
        "alive:http-200",
        "unverified:probe-failed",
        "unverified:http-403",
        "unverified:http-500",
    ]);
    assert.ok(online.slice(5).every((i) => i.verdict === "unverified" && i.reason === "http-500"));
    assert.equal(deadLinkAuditController().scanLibrary instanceof Function, true);
    assert.equal(globalThis.__gleanDeadLinkAuditControllerV1, deadLinkAuditController());
});

test("Wave4 T-W4-06② 只读守卫与 UI/i18n 契约：新代码不引写 API，设置维护区入口存在且中英文键对齐", () => {
    const service = read("src/services/dead-link-audit-service.ts");
    const domain = read("src/domain/dead-link-audit.ts");
    const banned = ["setBlockAttrs", "batchSetBlockAttrs", "updateBlock", "appendBlock", "prependBlock", "deleteBlock", "createDocWithMd", "putFile", "removeFile", "writeClip", "saveIndex", "saveData"];
    for (const api of banned) assert.ok(!service.includes(api), `服务层不得调用写 API: ${api}`);
    assert.ok(!/from\s+["']siyuan["']/.test(domain), "纯函数层不得 import siyuan");
    assert.ok(!domain.includes("fetch("), "纯函数层不得发网络请求");
    assert.ok(service.includes("exportMdContent") && service.includes("fetchDocMeta") && service.includes("batchReadClipAttrs"));

    const settings = read("src/ui/SettingsView.svelte");
    assert.ok(settings.includes("settings.deadLinkAudit") && settings.includes("scanDeadLinks"));
    assert.ok(settings.includes("scanCurrentDocument") && settings.includes("scanLibrary"));
    assert.ok(settings.includes("bind:checked={deadLinkOnline}"));
    assert.ok(settings.includes("copyDeadLinkReport") && settings.includes("downloadDeadLinkReport"));
    assert.ok(settings.includes("deadLinkVerdictLabel"));
    assert.ok(read("src/index.ts").includes("deadLinkAuditController();"), "主包应注册只读体检控制器");

    const zh = JSON.parse(read("public/i18n/zh_CN.json"));
    const en = JSON.parse(read("public/i18n/en_US.json"));
    const keys = Object.keys(zh).filter((k) => k.startsWith("settings.deadLink"));
    assert.ok(keys.length >= 16, `中文字典应包含 deadLink 键组，实际 ${keys.length}`);
    for (const key of keys) {
        assert.equal(typeof en[key], "string", `英文缺少 ${key}`);
        assert.ok(zh[key].trim().length > 0 && en[key].trim().length > 0, `${key} 不得为空`);
    }
});
