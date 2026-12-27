// MCP 隔离 E2E：小驴拾遗 lv_glean 只读内核能力 → 官方 /mcp
// - 自起隔离空工作区（共享 hermetic-sandbox：--home-dir + 环境重定向 + --fixed-port=false）
// - 只安装本仓 dist（含 kernel.js）；不连接 D:\SIYUAN / 6806 主区
// - 验证：4 个只读 actions、锚点/关闭/加密隔离、无 token 401、2026-07-28 无状态、2025-11-25/2025-03-26 回退、
//   只读模式拒绝 POST /mcp、exposurePolicy.default=deny 隐藏插件工具、
//   禁用插件（petals.json enabled=false）后工具消失、宿主配置不变、结束强杀并清理临时目录
// 用法：node scripts/mcp-glean-e2e.mjs
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { randomBytes } from "node:crypto";
import path from "node:path";

// 本机隔离真核默认路径（helper 不内置机器绝对路径；若调用方/CI 未注入 env，则尝试公司机固定安装路径）。
if (!process.env.XIAOLV_E2E_KERNEL_PATH) {
    const defaultKernel = "D:/RJ/SiYuan/resources/kernel/SiYuan-Kernel.exe";
    if (existsSync(defaultKernel)) {
        process.env.XIAOLV_E2E_KERNEL_PATH = defaultKernel;
        if (!process.env.XIAOLV_E2E_KERNEL_APP_DIR) process.env.XIAOLV_E2E_KERNEL_APP_DIR = path.dirname(defaultKernel);
    }
}
const { loadSharedSandbox, pickAvailableSandboxPort } = await import("./lib/hermetic-sandbox-runner.mjs");

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST_DIR = path.join(ROOT, "dist");
const REPORT_DIR = path.join(ROOT, "output", "mcp-glean-e2e");
const RUNS_ROOT = process.env.MCP_E2E_RUNS_ROOT || path.resolve(ROOT, "..", "mcp-glean-e2e", "runs");
const PLUGIN_NAME = "siyuan-glean";
// 内核 pluginCapabilityModelName 用 SanitizeName 把插件名里的 - 转为 _（实测 v3.9.1: plugin__siyuan_glean__lv_glean__<hash>）
const CAPABILITY_PREFIX = "plugin__siyuan_glean__lv_glean__";
const isPluginToolName = (name) => String(name || "").startsWith(CAPABILITY_PREFIX);

if (!existsSync(path.join(DIST_DIR, "index.js")) || !existsSync(path.join(DIST_DIR, "kernel.js")) || !existsSync(path.join(DIST_DIR, "plugin.json"))) {
    throw new Error("dist/ 缺少 index.js / kernel.js / plugin.json，请先 pnpm build");
}

const checks = [];
const report = {
    startedAt: new Date().toISOString(),
    node: process.version,
    plugin: PLUGIN_NAME,
    runsRoot: RUNS_ROOT,
    checks,
    evidence: {},
};

function record(name, ok, detail = "") {
    checks.push({ name, ok: Boolean(ok), detail });
    console.log(`${ok ? "✓" : "✗ FAIL"} ${name}${detail ? " — " + detail : ""}`);
    return Boolean(ok);
}

function must(name, ok, detail = "") {
    if (!record(name, ok, detail)) throw new Error(`${name}${detail ? ": " + detail : ""}`);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function snippet(value, max = 160) {
    const s = typeof value === "string" ? value : JSON.stringify(value ?? "");
    return s.length > max ? s.slice(0, max) + "…" : s;
}

const manifest = JSON.parse(readFileSync(path.join(ROOT, "plugin.json"), "utf8"));
const shared = await loadSharedSandbox();
const hostBefore = shared.captureHostConfigHashes();
const port = await pickAvailableSandboxPort(shared);
const runId = `mcp-glean-e2e-${Date.now()}-${process.pid}`;
const run = shared.createSandboxRun({ runsRoot: RUNS_ROOT, runId, port });
const TOKEN = randomBytes(24).toString("hex");
const BASE = run.baseURL;

report.runId = runId;
report.port = port;
report.baseURL = BASE;

let kernel = null;
let fatalError = null;
let reportSaved = false;

function saveReport() {
    try {
        mkdirSync(REPORT_DIR, { recursive: true });
        report.finishedAt = new Date().toISOString();
        report.fatalError = fatalError ? String(fatalError.message || fatalError) : null;
        writeFileSync(path.join(REPORT_DIR, "e2e-report.json"), JSON.stringify(report, null, 2), "utf8");
        reportSaved = true;
    } catch (e) {
        console.error("saveReport failed:", snippet(e?.message || e));
    }
}

function prepareWorkspace() {
    mkdirSync(path.join(run.wsDir, "conf"), { recursive: true });
    mkdirSync(path.join(run.wsDir, "data", "plugins", PLUGIN_NAME), { recursive: true });
    mkdirSync(path.join(run.wsDir, "data", "storage", "petal"), { recursive: true });
    mkdirSync(path.join(run.wsDir, "data", "assets"), { recursive: true });

    writeFileSync(
        path.join(run.wsDir, "conf", "conf.json"),
        JSON.stringify(
            {
                confVersion: 8,
                appearance: { mode: 0, lang: "zh_CN", themeJS: false },
                lang: "zh_CN",
                bazaar: { trust: true, petalDisabled: false },
                onboarding: false,
                showChangelog: false,
                // 非空锁屏访问码使 CheckAuth 不再对本机匿名请求自动放行；API token 仍可访问 /mcp 与 /api/*
                accessAuthCode: "mcp-poc-lock-only",
                api: { token: TOKEN },
            },
            null,
            2,
        ),
        "utf8",
    );

    writeFileSync(
        path.join(run.wsDir, "data", "storage", "petal", "petals.json"),
        JSON.stringify(
            [
                {
                    name: PLUGIN_NAME,
                    displayName: manifest.displayName?.["zh-CN"] ?? "小驴拾遗",
                    version: manifest.version,
                    enabled: true,
                    incompatible: false,
                    disabledInPublish: true,
                    userDisabledInPublish: false,
                    disallowInstall: false,
                    js: "",
                    css: "",
                    i18n: null,
                    kernel: { js: "", existed: true, incompatible: false },
                },
            ],
            null,
            2,
        ),
        "utf8",
    );

    cpSync(DIST_DIR, path.join(run.wsDir, "data", "plugins", PLUGIN_NAME), { recursive: true });
}

async function startKernel(extraArgs = ["--mode", "prod"]) {
    kernel = await shared.startIsolatedKernel({
        run,
        extraArgs,
        timeoutMs: 60000,
    });
    report.evidence.kernelVersion = kernel.version;
    return kernel;
}

async function stopKernel() {
    if (!kernel) return;
    const current = kernel;
    kernel = null;
    await shared.stopIsolatedKernel({
        kernel: current,
        port: run.port,
        expectedMarker: current.expectedMarker || null,
    });
    const free = await shared.waitForPortFree(run.port, 10000);
    if (!free) throw new Error("port did not become free after kernel stop");
}

function confPath() {
    return path.join(run.wsDir, "conf", "conf.json");
}

function readConf() {
    return JSON.parse(readFileSync(confPath(), "utf8"));
}

function writeConf(conf) {
    writeFileSync(confPath(), JSON.stringify(conf, null, 2), "utf8");
}

async function api(apiPath, body = {}) {
    let attempts = 0;
    for (;;) {
        const res = await fetch(BASE + apiPath, {
            method: "POST",
            headers: { Authorization: `Token ${TOKEN}`, "Content-Type": "application/json" },
            body: JSON.stringify(body),
        });
        const text = await res.text();
        if (!res.ok) throw new Error(`kernel api ${apiPath} HTTP ${res.status}`);
        let json;
        try {
            json = JSON.parse(text);
        } catch {
            throw new Error(`kernel api ${apiPath} non-JSON response`);
        }
        if (json.code !== 0 && /metadata is not ready|indexUnavailable/i.test(String(json.msg ?? "")) && attempts++ < 8) {
            await sleep(400);
            continue;
        }
        if (json.code !== 0) throw new Error(`kernel api ${apiPath} code=${json.code} msg=${snippet(json.msg, 100)}`);
        return json.data;
    }
}

function parseMcpResponse(contentType, text) {
    const messages = [];
    if (String(contentType || "").includes("text/event-stream")) {
        let dataLines = [];
        const flush = () => {
            if (!dataLines.length) return;
            const raw = dataLines.join("\n").trim();
            dataLines = [];
            if (!raw) return;
            try {
                messages.push(JSON.parse(raw));
            } catch {
                /* ignore non-JSON event */
            }
        };
        for (const line of String(text || "").split(/\r?\n/)) {
            if (line === "") {
                flush();
                continue;
            }
            if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
        }
        flush();
    } else if (String(text || "").trim()) {
        try {
            const parsed = JSON.parse(text);
            if (Array.isArray(parsed)) messages.push(...parsed);
            else messages.push(parsed);
        } catch {
            /* non-JSON */
        }
    }
    return messages;
}

class McpClient {
    constructor() {
        this.sessionId = "";
        this.protocolVersion = "";
        this.nextId = 1;
    }

    headers(extra = {}) {
        const h = {
            Authorization: `Token ${TOKEN}`,
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
            ...extra,
        };
        if (this.sessionId) h["Mcp-Session-Id"] = this.sessionId;
        if (this.protocolVersion) h["MCP-Protocol-Version"] = this.protocolVersion;
        return h;
    }

    async rawPost(payload, extraHeaders = {}) {
        return fetch(BASE + "/mcp", {
            method: "POST",
            headers: this.headers(extraHeaders),
            body: JSON.stringify(payload),
        });
    }

    async post(payload, { allowEmpty = false } = {}) {
        const res = await this.rawPost(payload);
        const sid = res.headers.get("mcp-session-id");
        if (sid) this.sessionId = sid;
        const text = await res.text();
        if (!res.ok) {
            if (allowEmpty && (res.status === 202 || res.status === 204)) return { status: res.status, messages: [] };
            throw new Error(`/mcp HTTP ${res.status}: ${snippet(text, 160)}`);
        }
        const messages = parseMcpResponse(res.headers.get("content-type"), text);
        return { status: res.status, messages };
    }

    async request(method, params) {
        const id = this.nextId++;
        const { messages } = await this.post({ jsonrpc: "2.0", id, method, params });
        const response = messages.find((m) => m && m.id === id);
        if (!response) throw new Error(`no JSON-RPC response for ${method}`);
        if (response.error) {
            const err = new Error(`RPC ${method} error ${response.error.code}: ${snippet(response.error.message, 200)}`);
            err.rpcError = response.error;
            throw err;
        }
        return response.result;
    }

    async initialize(requestedVersion = "2026-07-28") {
        const result = await this.request("initialize", {
            protocolVersion: requestedVersion,
            capabilities: {},
            clientInfo: { name: "xiaolv-glean-mcp-e2e", version: "0.1.0" },
        });
        this.protocolVersion = result?.protocolVersion || requestedVersion;
        const note = await this.post({ jsonrpc: "2.0", method: "notifications/initialized" }, { allowEmpty: true });
        if (note.status !== 200 && note.status !== 202 && note.status !== 204) {
            throw new Error(`notifications/initialized HTTP ${note.status}`);
        }
        return result;
    }

    async listTools() {
        return await this.request("tools/list", {});
    }

    async callTool(name, args) {
        return await this.request("tools/call", { name, arguments: args });
    }
}

function toolText(result) {
    const content = Array.isArray(result?.content) ? result.content : [];
    const textItem = content.find((c) => c && c.type === "text");
    return String(textItem?.text ?? "");
}

function parseToolPayload(result) {
    const text = toolText(result);
    try {
        return { payload: JSON.parse(text), rawText: text };
    } catch {
        return { payload: null, rawText: text };
    }
}

function parseRpcTextFromInvalidRequest(result) {
    if (!result) return "";
    return snippet(JSON.stringify(result), 240);
}

let seededData = null;

async function seedTestData() {
    const pluginPetalDir = path.join(run.wsDir, "data", "storage", "petal", PLUGIN_NAME);
    mkdirSync(pluginPetalDir, { recursive: true });

    async function createNotebook(name) {
        const data = await api("/api/notebook/createNotebook", { name });
        const id = data?.notebook?.id ?? data?.notebook ?? data?.id ?? "";
        if (!id) throw new Error(`createNotebook returned no notebook id for ${name}`);
        return id;
    }
    async function createClipDoc(notebookId, docPath, title, attrs, body = "MCP 演示文档。") {
        const docData = await api("/api/filetree/createDocWithMd", {
            notebook: notebookId,
            path: docPath,
            markdown: `# ${title}\n\n${body}\n`,
        });
        const docId = typeof docData === "string" ? docData : docData?.id || "";
        if (!docId) throw new Error(`createDocWithMd failed for ${title}`);
        await api("/api/attr/setBlockAttrs", { id: docId, attrs });
        return docId;
    }

    const openNid = await createNotebook("lv-glean-mcp-open");
    const closedNid = await createNotebook("lv-glean-mcp-closed");
    const encNid = await createNotebook("lv-glean-mcp-enc");
    const otherNid = await createNotebook("lv-glean-mcp-other");

    const now = Date.now();
    const today = (() => {
        const pad = (n) => String(n).padStart(2, "0");
        const d = new Date();
        return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
    })();
    const longSummary = "长摘要核心：" + "摘".repeat(2300) + "SUMMARY_TAIL_SECRET_REAL";
    const longBody = [
        "正文开头真实摘录：" + "文".repeat(600),
        "第二段：" + "章".repeat(600),
        "第三段：" + "节".repeat(600),
        "第四段：" + "阅".repeat(600),
        "第五段：" + "读".repeat(600),
        "BODY_TAIL_SECRET_REAL 结尾标记不应出现在截断摘录中。",
    ].join("\n\n");

    const inboxId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/待分拣文章甲", "待分拣文章甲", {
        "custom-clip-status": "inbox",
        "custom-clip-url": "https://example.com/a",
        "custom-clip-site": "example.com",
        "custom-clip-author": "张三",
        "custom-clip-time": "20200101080000",
        "custom-clip-words": "1200",
        "custom-clip-minutes": "4",
        "custom-clip-priority": "5",
        "custom-clip-rating": "4",
        "custom-clip-favorite": "true",
        "custom-clip-ai-tags": "效率,阅读",
        "custom-clip-summary": longSummary,
        "custom-clip-src": "web-clipper",
        "custom-clip-content-type": "fulltext",
        "custom-clip-time-source": "source",
    }, longBody);
    const laterId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/稍后读乙", "稍后读文章乙", {
        "custom-clip-status": "later",
        "custom-clip-url": "https://example.com/later",
        "custom-clip-site": "example.com",
        "custom-clip-author": "王五",
        "custom-clip-time": "20261226080000",
        "custom-clip-words": "800",
        "custom-clip-minutes": "2",
        "custom-clip-priority": "4",
        "custom-clip-rating": "3",
        "custom-clip-ai-tags": "效率",
        "custom-clip-summary": "真实稍后读摘要",
        "custom-clip-src": "web-clipper",
        "custom-clip-last-surfaced": today,
    });
    const doneId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/已读丙", "已读文章丙", {
        "custom-clip-status": "done",
        "custom-clip-url": "https://example.com/done",
        "custom-clip-site": "example.com",
        "custom-clip-author": "钱七",
        "custom-clip-time": "20261224080000",
        "custom-clip-words": "500",
        "custom-clip-minutes": "2",
        "custom-clip-priority": "3",
        "custom-clip-rating": "5",
        "custom-clip-summary": "真实已读摘要",
        "custom-clip-src": "import-pocket",
    });
    const archivedId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/归档丁", "归档文章丁", {
        "custom-clip-status": "archived",
        "custom-clip-url": "https://example.com/archived",
        "custom-clip-site": "example.com",
        "custom-clip-author": "孙八",
        "custom-clip-time": "20261223080000",
        "custom-clip-words": "400",
        "custom-clip-minutes": "1",
        "custom-clip-priority": "2",
        "custom-clip-rating": "1",
        "custom-clip-summary": "真实归档摘要",
        "custom-clip-src": "manual",
    });
    const staleDeletedId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/陈旧缓存待删", "陈旧缓存待删文档", {
        "custom-clip-status": "inbox",
        "custom-clip-url": "https://example.invalid/stale-del",
        "custom-clip-site": "example.invalid",
        "custom-clip-author": "缓存",
        "custom-clip-time": "20261222080000",
        "custom-clip-words": "100",
        "custom-clip-minutes": "1",
        "custom-clip-priority": "3",
        "custom-clip-rating": "0",
        "custom-clip-ai-tags": "缓存",
        "custom-clip-summary": "STALE_DELETED_SUMMARY_REAL",
        "custom-clip-src": "manual",
    }, "STALE_DELETED_BODY_REAL");
    const staleMovedId = await createClipDoc(openNid, "/04-小驴拾遗/MCP演示/陈旧缓存待迁", "陈旧缓存待迁文档", {
        "custom-clip-status": "inbox",
        "custom-clip-url": "https://example.invalid/stale-moved",
        "custom-clip-site": "example.invalid",
        "custom-clip-author": "缓存",
        "custom-clip-time": "20261222080000",
        "custom-clip-words": "100",
        "custom-clip-minutes": "1",
        "custom-clip-priority": "3",
        "custom-clip-rating": "0",
        "custom-clip-ai-tags": "缓存",
        "custom-clip-summary": "STALE_MOVED_SUMMARY_REAL",
        "custom-clip-src": "manual",
    }, "STALE_MOVED_BODY_REAL");
    const closedSecretId = await createClipDoc(closedNid, "/关闭本/MCP保密文章", "SECRET_CLOSED_TITLE_REAL", {
        "custom-clip-status": "inbox",
        "custom-clip-summary": "SECRET_CLOSED_SUMMARY_REAL",
        "custom-clip-url": "https://secret.invalid/closed",
        "custom-clip-src": "manual",
    }, "SECRET_CLOSED_BODY_REAL");
    const encSecretId = await createClipDoc(encNid, "/加密本/MCP保密文章", "SECRET_ENC_TITLE_REAL", {
        "custom-clip-status": "inbox",
        "custom-clip-summary": "SECRET_ENC_SUMMARY_REAL",
        "custom-clip-url": "https://secret.invalid/enc",
        "custom-clip-src": "manual",
    }, "SECRET_ENC_BODY_REAL");
    const otherSecretId = await createClipDoc(otherNid, "/越界本/MCP保密文章", "SECRET_OTHER_TITLE_REAL", {
        "custom-clip-status": "inbox",
        "custom-clip-summary": "SECRET_OTHER_SUMMARY_REAL",
        "custom-clip-url": "https://secret.invalid/other",
        "custom-clip-src": "manual",
    }, "SECRET_OTHER_BODY_REAL");

    let indexed = 0;
    for (let i = 0; i < 50; i++) {
        const rows = await api("/api/query/sql", {
            stmt: "SELECT COUNT(*) AS c FROM attributes WHERE name = 'custom-clip-status'",
        });
        indexed = Number(rows?.[0]?.c ?? 0);
        if (indexed >= 9) break;
        await sleep(500);
    }
    if (indexed < 9) throw new Error(`custom-clip attributes not indexed, count=${indexed}`);

    await api("/api/notebook/closeNotebook", { notebook: closedNid });
    const lsAfterClose = await api("/api/notebook/lsNotebooks", {});
    const closedMeta = (lsAfterClose?.notebooks || []).find((nb) => nb.id === closedNid);
    if (!closedMeta || closedMeta.closed !== true) throw new Error("closed notebook did not report closed=true");

    writeFileSync(
        path.join(pluginPetalDir, "settings.json"),
        JSON.stringify({
            version: 1,
            anchorNotebooks: [openNid, closedNid, "missing-anchor-id"],
            resurface: { dailyCount: 2, includeDoneHighlights: false },
            staleDays: 90,
        }, null, 2),
        "utf8",
    );
    writeFileSync(
        path.join(pluginPetalDir, "glean-index.json"),
        JSON.stringify({
            version: 1,
            updatedAt: new Date(now).toISOString(),
            clips: {
                "doc-stale-cache-only": {
                    id: "doc-stale-cache-only",
                    title: "STALE_CACHE_ONLY_TITLE",
                    hpath: "/04-小驴拾遗/陈旧纯缓存",
                    box: openNid,
                    status: "inbox",
                    summary: "STALE_CACHE_ONLY_SUMMARY",
                    updated: "20261228080000",
                },
                "doc-stale-moved": {
                    id: staleMovedId,
                    title: "陈旧缓存待迁文档",
                    hpath: "/04-小驴拾遗/MCP演示/陈旧缓存待迁",
                    box: openNid,
                    status: "inbox",
                    summary: "STALE_MOVED_SUMMARY_REAL",
                    updated: "20261228080000",
                },
                "doc-stale-deleted": {
                    id: staleDeletedId,
                    title: "陈旧缓存待删文档",
                    hpath: "/04-小驴拾遗/MCP演示/陈旧缓存待删",
                    box: openNid,
                    status: "inbox",
                    summary: "STALE_DELETED_SUMMARY_REAL",
                    updated: "20261228080000",
                },
                "doc-closed-secret": {
                    id: closedSecretId,
                    title: "SECRET_CLOSED_TITLE_REAL",
                    hpath: "/关闭本/MCP保密文章",
                    box: closedNid,
                    status: "inbox",
                    summary: "SECRET_CLOSED_SUMMARY_REAL",
                    updated: "20261228080000",
                },
                "doc-enc-secret": {
                    id: encSecretId,
                    title: "SECRET_ENC_TITLE_REAL",
                    hpath: "/加密本/MCP保密文章",
                    box: encNid,
                    status: "inbox",
                    summary: "SECRET_ENC_SUMMARY_REAL",
                    updated: "20261228080000",
                },
                "doc-other-secret": {
                    id: otherSecretId,
                    title: "SECRET_OTHER_TITLE_REAL",
                    hpath: "/越界本/MCP保密文章",
                    box: otherNid,
                    status: "inbox",
                    summary: "SECRET_OTHER_SUMMARY_REAL",
                    updated: "20261228080000",
                },
            },
            candidates: {
                "cand-open": { id: "cand-open", box: openNid, title: "候选开放" },
                "cand-open-2": { id: "cand-open-2", box: openNid, title: "候选开放2" },
                "cand-closed": { id: "cand-closed", box: closedNid, title: "候选关闭" },
                "cand-enc": { id: "cand-enc", box: encNid, title: "候选加密" },
                "cand-other": { id: "cand-other", box: otherNid, title: "候选越界" },
            },
        }, null, 2),
        "utf8",
    );
    return {
        openNid,
        closedNid,
        encNid,
        otherNid,
        today,
        docIds: { inboxId, laterId, doneId, archivedId, staleDeletedId, staleMovedId, closedSecretId, encSecretId, otherSecretId },
        indexed,
    };
}

async function waitForPluginTool(client) {
    let lastNames = [];
    for (let i = 0; i < 30; i++) {
        const tools = await client.listTools();
        lastNames = (tools?.tools || []).map((t) => t?.name).filter(Boolean);
        if (lastNames.some(isPluginToolName)) {
            return tools;
        }
        await sleep(500);
    }
    const logs = (kernel?.getLogs?.() || []).filter((l) => /plugin|petal|kernel\.js/i.test(l));
    throw new Error(`plugin tool not found in tools/list; names=${JSON.stringify(lastNames.slice(0, 20))}; logs=${JSON.stringify(logs.slice(-25))}`);
}

async function runNormalScenario() {
    await startKernel(["--mode", "prod"]);
    try {
        const initPayload = JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            method: "initialize",
            params: { protocolVersion: "2026-07-28", capabilities: {}, clientInfo: { name: "anon", version: "0" } },
        });
        for (const [label, headers] of [
            ["无 token", { "Content-Type": "application/json", Accept: "application/json, text/event-stream" }],
            ["错误 token", { Authorization: "Token not-a-valid-token", "Content-Type": "application/json", Accept: "application/json, text/event-stream" }],
        ]) {
            const res = await fetch(BASE + "/mcp", { method: "POST", headers, body: initPayload });
            const text = await res.text();
            report.evidence[label === "无 token" ? "auth_missing" : "auth_wrong"] = { status: res.status, body: snippet(text, 120) };
            const rejected = res.status === 401 || res.status === 403 ||
                (String(text || "").includes('"code":-1') && !String(text || "").includes("serverInfo"));
            must(`/mcp ${label} 被拒绝（401/403 或业务拒绝码）`, rejected, `HTTP ${res.status}`);
        }

        const client = new McpClient();
        const init = await client.initialize();
        report.evidence.initialize = { protocolVersion: init?.protocolVersion, serverInfo: init?.serverInfo, sessionCreated: Boolean(client.sessionId) };
        must("initialize 成功并建立会话", Boolean(init?.serverInfo) && Boolean(client.sessionId), `protocol=${init?.protocolVersion}`);

        const tools = await waitForPluginTool(client);
        const allTools = tools?.tools || [];
        const pluginTools = allTools.filter((t) => isPluginToolName(t?.name));
        const pluginTool = pluginTools[0];
        must("tools/list 出现 plugin__siyuan_glean__lv_glean__* 工具", Boolean(pluginTool), pluginTool?.name || "");
        report.evidence.tool = {
            name: pluginTool.name,
            title: pluginTool.title,
            description: snippet(pluginTool.description, 280),
            inputSchema: pluginTool.inputSchema,
            annotations: pluginTool.annotations ?? null,
            nativeToolCount: allTools.length - pluginTools.length,
        };
        must("工具 inputSchema 为 additionalProperties:false 且 required=[action]",
            pluginTool.inputSchema?.additionalProperties === false &&
                Array.isArray(pluginTool.inputSchema?.required) && pluginTool.inputSchema.required.includes("action"));
        must("工具 schema 暴露 4 个只读 action 枚举",
            Array.isArray(pluginTool.inputSchema?.properties?.action?.enum) &&
                JSON.stringify(pluginTool.inputSchema.properties.action.enum) === JSON.stringify(["stats", "list_inbox", "search_items", "get_item"]),
            JSON.stringify(pluginTool.inputSchema?.properties?.action?.enum));

        const seed = await seedTestData();
        seededData = seed;
        report.evidence.seed = {
            openNid: seed.openNid, closedNid: seed.closedNid, encNid: seed.encNid, otherNid: seed.otherNid,
            docIds: seed.docIds, indexedAttributes: seed.indexed,
        };

        const call = async (action, extra = {}) => {
            try {
                const result = await client.callTool(pluginTool.name, { action, ...extra });
                return { result, parsed: parseToolPayload(result) };
            } catch (e) {
                return { result: { thrown: String(e?.message || e) }, parsed: { payload: null, rawText: String(e?.rpcError?.message || e?.message || e) } };
            }
        };

        const stats = await call("stats");
        const st = stats.parsed.payload;
        must("stats 聚合正确（total=6 / 状态计数 / 候选2 / 今日重浮 / 未读 / 逾期）",
            st?.ok === true && st?.data?.total === 6 &&
                st.data.byStatus?.inbox === 3 && st.data.byStatus?.later === 1 &&
                st.data.byStatus?.reading === 0 && st.data.byStatus?.done === 1 && st.data.byStatus?.archived === 1 &&
                st.data.byStatus?.reference === 0 &&
                st.data.pendingTriage === 3 && st.data.pendingCandidates === 2 &&
                st.data.todayResurfaced === 1 && st.data.todayResurfaceReadable === 2 &&
                st.data.unread?.total === 4 && st.data.overdue === 1 &&
                st.data.anchorNotebooks?.configured === 3 && st.data.anchorNotebooks?.allowed === 1,
            snippet(st?.data ?? st, 300));
        const statsRaw = JSON.stringify(stats.result);
        for (const secret of ["SECRET_CLOSED", "SECRET_ENC", "SECRET_OTHER"]) {
            must(`stats 不泄露 ${secret}`, !statsRaw.includes(secret));
        }

        const inbox = await call("list_inbox", { limit: 50 });
        const ib = inbox.parsed.payload;
        const inboxItem = ib?.data?.items?.find((it) => it.id === seed.docIds.inboxId);
        must("list_inbox 返回 inbox 元数据且不含摘要/正文",
            ib?.ok === true && ib?.data?.total === 3 && ib?.data?.items?.length === 3 &&
                inboxItem?.title === "待分拣文章甲" &&
                inboxItem?.box === seed.openNid &&
                ib.data.items.every((it) => !("summary" in it) && !("excerpt" in it) && !("content" in it) && !("markdown" in it)),
            snippet(inboxItem ?? ib, 220));

        const searchKeyword = await call("search_items", { keyword: "长摘要核心" });
        const sk = searchKeyword.parsed.payload;
        const sItem = sk?.data?.items?.[0];
        must("search_items(keyword=长摘要核心) 命中且摘要截断 ≤2000、不含尾部/正文",
            sk?.ok === true && sk?.data?.total === 1 && sItem?.id === seed.docIds.inboxId &&
                typeof sItem?.summary === "string" && sItem.summary.length <= 2000 &&
                sItem.summary.startsWith("长摘要核心") && !sItem.summary.includes("SUMMARY_TAIL_SECRET_REAL") &&
                !("excerpt" in sItem) && !("content" in sItem) && !("markdown" in sItem),
            snippet(sItem ?? sk, 240));

        const searchStatus = await call("search_items", { status: "archived" });
        must("search_items(status=archived) 仅命中归档文章",
            searchStatus.parsed.payload?.ok === true &&
                searchStatus.parsed.payload?.data?.items?.map((i) => i.id).join(",") === seed.docIds.archivedId,
            snippet(searchStatus.parsed.payload?.data?.items ?? searchStatus.parsed.payload, 200));
        const searchTag = await call("search_items", { tag: "重要" });
        must("search_items(tag=重要) 未命中时返回空列表（真实元数据 tags 由思源根块标签提供）", searchTag.parsed.payload?.ok === true && Array.isArray(searchTag.parsed.payload?.data?.items));
        const searchAiTag = await call("search_items", { aiTag: "效率", author: "张三" });
        must("search_items(aiTag=效率, author=张三) 命中待分拣文章甲",
            searchAiTag.parsed.payload?.ok === true && searchAiTag.parsed.payload?.data?.total === 1 &&
                searchAiTag.parsed.payload.data.items[0].id === seed.docIds.inboxId);
        const searchSource = await call("search_items", { source: "web-clipper" });
        must("search_items(source=web-clipper) 命中 2 篇 web-clipper 文章",
            searchSource.parsed.payload?.ok === true && searchSource.parsed.payload?.data?.total === 2);
        const searchCacheOnly = await call("search_items", { query: "STALE_CACHE_ONLY" });
        must("search_items 不复活仅存在于陈旧的同锚点缓存条目",
            searchCacheOnly.parsed.payload?.ok === true && searchCacheOnly.parsed.payload?.data?.total === 0);
        const searchCache = await call("search_items", { query: "缓存" });
        must("search_items(query=缓存) 命中实时存在的 2 篇待迁/待删文档",
            searchCache.parsed.payload?.ok === true && searchCache.parsed.payload?.data?.total === 2 &&
                searchCache.parsed.payload?.data?.items?.map((i) => i.id).sort().join(",") === [seed.docIds.staleDeletedId, seed.docIds.staleMovedId].sort().join(","));
        const searchPage1 = await call("search_items", { limit: 2 });
        const searchPage2 = await call("search_items", { limit: 2, cursor: searchPage1.parsed.payload?.data?.nextCursor });
        must("search_items 分页 limit=2 + cursor 连续",
            searchPage1.parsed.payload?.data?.total === 6 &&
                searchPage1.parsed.payload?.data?.items?.length === 2 &&
                searchPage1.parsed.payload?.data?.nextCursor === "2" &&
                searchPage2.parsed.payload?.data?.items?.length === 2 &&
                searchPage2.parsed.payload?.data?.items?.[0]?.id !== searchPage1.parsed.payload?.data?.items?.[0]?.id,
            `p1=${searchPage1.parsed.payload?.data?.nextCursor}`);

        for (const [label, keyword] of [["closed", "SECRET_CLOSED"], ["enc", "SECRET_ENC"], ["other", "SECRET_OTHER"]]) {
            const r = await call("search_items", { keyword });
            must(`search_items 不泄露 ${label} 本内容`, r.parsed.payload?.ok === true && r.parsed.payload?.data?.total === 0, snippet(r.parsed.payload, 160));
        }

        const detail = await call("get_item", { id: seed.docIds.inboxId });
        const item = detail.parsed.payload?.data?.item;
        must("get_item 返回元数据 + 摘要/摘录均 ≤2000 且不含正文尾部",
            detail.parsed.payload?.ok === true && item?.id === seed.docIds.inboxId &&
                typeof item?.summary === "string" && item.summary.length <= 2000 &&
                typeof item?.excerpt === "string" && item.excerpt.length > 0 && item.excerpt.length <= 2000 &&
                /真实摘录|第二段|第三段|第四段|第五段/.test(item.excerpt) &&
                !item.excerpt.includes("BODY_TAIL_SECRET_REAL") && !item.summary.includes("SUMMARY_TAIL_SECRET_REAL") &&
                !("content" in item) && !("markdown" in item),
            snippet({ summaryLen: item?.summary?.length, excerptLen: item?.excerpt?.length, head: item?.excerpt?.slice(0, 40) }, 220));
        const detailAlias = await call("get_item", { itemId: seed.docIds.laterId });
        must("get_item(itemId 别名) 可用", detailAlias.parsed.payload?.ok === true && detailAlias.parsed.payload?.data?.item?.id === seed.docIds.laterId);

        for (const [label, id] of [["closed", seed.docIds.closedSecretId], ["enc", seed.docIds.encSecretId], ["other", seed.docIds.otherSecretId], ["missing", "doc-not-exist"]]) {
            const r = await call("get_item", { id });
            must(`get_item 拒绝 ${label} 条目（ITEM_NOT_FOUND 且无泄露）`,
                r.parsed.payload?.ok === false && r.parsed.payload?.error?.code === "ITEM_NOT_FOUND" &&
                    !JSON.stringify(r.result).includes("SECRET_"));
        }
        const missingId = await call("get_item");
        must("get_item 缺 id 返回 MISSING_ARGUMENT", missingId.parsed.payload?.ok === false && missingId.parsed.payload?.error?.code === "MISSING_ARGUMENT");

        const rejected = (r, expectedCode) => (r.parsed?.payload?.ok === false && r.parsed.payload?.error?.code === expectedCode) || r.result?.isError === true;
        const badStatus = await call("search_items", { status: "bogus" });
        must("非法 status 被拒绝（schema/INVALID_ARGUMENT）", rejected(badStatus, "INVALID_ARGUMENT"), JSON.stringify(badStatus.result).slice(0, 200));
        const badLimit = await call("search_items", { limit: 51 });
        must("limit>50 被拒绝（schema/INVALID_ARGUMENT）", rejected(badLimit, "INVALID_ARGUMENT"));
        const badCursor = await call("list_inbox", { cursor: "not-a-cursor" });
        must("非法 cursor 被拒绝（INVALID_ARGUMENT）", rejected(badCursor, "INVALID_ARGUMENT"));
        const unknown = await call("delete_item");
        must("未知 action 被拒绝（UNKNOWN_ACTION/schema）", rejected(unknown, "UNKNOWN_ACTION"));

        let extraRejected = false;
        try {
            const extraRes = await client.callTool(pluginTool.name, { action: "stats", bogus: 1 });
            extraRejected = Boolean(extraRes?.isError) || /bogus|INVALID_ARGUMENT/.test(String(extraRes?.content?.[0]?.text || ""));
        } catch (e) {
            extraRejected = true;
        }
        must("additionalProperties:false 拒绝未知参数 bogus", extraRejected);
        const dryRead = await call("stats", { dryRun: true });
        must("只读 action 拒绝 dryRun 控制参数", rejected(dryRead, "INVALID_ARGUMENT"));

        // 2026-07-28 现代无状态协议
        const modernMeta = { "io.modelcontextprotocol/protocolVersion": "2026-07-28", "io.modelcontextprotocol/clientCapabilities": {} };
        let modernReqId = 1;
        const modernPost = async (method, params, extraHeaders = {}) => {
            const res = await fetch(BASE + "/mcp", {
                method: "POST",
                headers: {
                    Authorization: `Token ${TOKEN}`, "Content-Type": "application/json",
                    Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2026-07-28",
                    "Mcp-Method": method, ...extraHeaders,
                },
                body: JSON.stringify({ jsonrpc: "2.0", id: modernReqId++, method, params: { ...params, _meta: modernMeta } }),
            });
            const text = await res.text();
            let json = null;
            try { json = JSON.parse(text); } catch { /* keep text */ }
            return { status: res.status, json, text, sessionId: res.headers.get("mcp-session-id") };
        };
        const modernInit = await modernPost("initialize", { protocolVersion: "2026-07-28", capabilities: {}, clientInfo: { name: "xiaolv-glean-mcp-e2e-modern", version: "0.1.0" } });
        report.evidence.modernInitialize = { status: modernInit.status, protocolVersion: modernInit.json?.result?.protocolVersion ?? null, sessionId: modernInit.sessionId, error: modernInit.json?.error ?? null };
        must("2026-07-28 现代协议为无状态协议：initialize 返回 JSON-RPC -32601（无会话）",
            modernInit.json?.error?.code === -32601 && !modernInit.sessionId,
            `HTTP ${modernInit.status}, error=${snippet(modernInit.json?.error ?? modernInit.text, 120)}, sid=${modernInit.sessionId || "none"}`);
        const modernList = await modernPost("tools/list", {});
        const modernTools = modernList.json?.result?.tools || [];
        must("现代协议 tools/list（Mcp-Method + _meta）返回插件工具",
            modernList.status === 200 && modernTools.some((t) => isPluginToolName(t?.name)),
            `HTTP ${modernList.status}, tools=${modernTools.length}`);
        const modernCall = await modernPost("tools/call", { name: pluginTool.name, arguments: { action: "stats" } }, { "Mcp-Name": pluginTool.name });
        const modernCallParsed = JSON.parse(toolText(modernCall.json?.result) || "{}");
        must("现代协议 tools/call（Mcp-Method + Mcp-Name + _meta）返回 stats 成功信封",
            modernCall.status === 200 && modernCallParsed?.ok === true && modernCallParsed?.data?.total === 6,
            `HTTP ${modernCall.status}, total=${modernCallParsed?.data?.total}`);
        report.evidence.modernList = { status: modernList.status, toolsCount: modernTools.length };
        report.evidence.modernCall = { status: modernCall.status, total: modernCallParsed?.data?.total ?? null };
        const modernNoMethod = await (async () => {
            const res = await fetch(BASE + "/mcp", {
                method: "POST",
                headers: { Authorization: `Token ${TOKEN}`, "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2026-07-28" },
                body: JSON.stringify({ jsonrpc: "2.0", id: 99, method: "tools/list", params: { _meta: modernMeta } }),
            });
            const text = await res.text();
            let json = null;
            try { json = JSON.parse(text); } catch { /* keep text */ }
            return { status: res.status, json };
        })();
        must("现代协议缺少 Mcp-Method 被 400 header mismatch 拒绝", modernNoMethod.status === 400 && Boolean(modernNoMethod.json?.error), `HTTP ${modernNoMethod.status}`);

        // legacy 2025-03-26 回退 + 2025-11-25 显式兼容
        const legacyClient = new McpClient();
        const legacyInit = await legacyClient.initialize("2025-03-26");
        const legacyList = await legacyClient.listTools();
        const legacyPluginTools = (legacyList?.tools || []).filter((t) => isPluginToolName(t?.name));
        report.evidence.legacy0326 = { requested: "2025-03-26", negotiated: legacyInit?.protocolVersion ?? null, serverInfo: legacyInit?.serverInfo ?? null, sessionCreated: Boolean(legacyClient.sessionId), pluginTools: legacyPluginTools.map((t) => t?.name) };
        must("legacy 2025-03-26 回退协商成功且 tools/list 可见插件工具",
            Boolean(legacyInit?.serverInfo) && ["2025-03-26", "2025-11-25"].includes(String(legacyInit?.protocolVersion || "")) && legacyPluginTools.some((t) => t?.name === pluginTool.name));
        const client1125 = new McpClient();
        const init1125 = await client1125.initialize("2025-11-25");
        const list1125 = await client1125.listTools();
        must("2025-11-25 协商成功且 tools/list 可见插件工具",
            Boolean(init1125?.serverInfo) && init1125.protocolVersion === "2025-11-25" &&
                (list1125?.tools || []).some((t) => t?.name === pluginTool.name),
            `negotiated=${init1125?.protocolVersion}`);
        report.evidence.legacy1125 = { requested: "2025-11-25", negotiated: init1125?.protocolVersion ?? null, pluginTools: (list1125?.tools || []).filter((t) => isPluginToolName(t?.name)).map((t) => t?.name) };

        const allRaw = JSON.stringify([stats.result, inbox.result, searchKeyword.result, detail.result]);
        must("tool 响应不泄露测试 API token", !allRaw.includes(TOKEN), "token absent from outputs");
        const kernelLogs = pluginFilterLogs(kernel?.getLogs?.() || []);
        report.evidence.kernelLogs = kernelLogs.slice(-40);
        must("内核日志记录能力注册名且不含 token",
            kernelLogs.some((l) => l.includes(CAPABILITY_PREFIX)) && !kernelLogs.join("\n").includes(TOKEN),
            `logLines=${kernelLogs.length}`);
    } finally {
        await stopKernel();
    }
}

async function runEncryptedScenario() {
    if (!seededData) throw new Error("seededData missing before encrypted scenario");
    const { encNid } = seededData;
    const nbConfPath = path.join(run.wsDir, "data", encNid, ".siyuan", "conf.json");
    if (!existsSync(nbConfPath)) throw new Error("encrypted notebook conf missing: " + nbConfPath);
    const nbConf = JSON.parse(readFileSync(nbConfPath, "utf8"));
    nbConf.encrypted = true;
    writeFileSync(nbConfPath, JSON.stringify(nbConf, null, 2), "utf8");
    const settingsPath = path.join(run.wsDir, "data", "storage", "petal", PLUGIN_NAME, "settings.json");
    const settings = JSON.parse(readFileSync(settingsPath, "utf8"));
    settings.anchorNotebooks = Array.from(new Set([...(settings.anchorNotebooks || []), encNid]));
    writeFileSync(settingsPath, JSON.stringify(settings, null, 2), "utf8");

    await startKernel(["--mode", "prod"]);
    try {
        const ls = await api("/api/notebook/lsNotebooks", {});
        const encMeta = (ls?.notebooks || []).find((nb) => nb.id === encNid);
        report.evidence.encryptedNotebook = encMeta ? {
            id: encMeta.id, encrypted: encMeta.encrypted, closed: encMeta.closed, unlocked: encMeta.unlocked, state: encMeta.state ?? null,
        } : null;
        must("隔离真核 lsNotebooks 将 encNid 标记为 encrypted=true", Boolean(encMeta && encMeta.encrypted === true), snippet(encMeta ?? null, 160));

        const seed = seededData;
        await api("/api/filetree/removeDocByID", { id: seed.docIds.staleDeletedId });
        const staleRows = await api("/api/query/sql", { stmt: `SELECT path FROM blocks WHERE type='d' AND id='${seed.docIds.staleMovedId}' LIMIT 1` });
        const stalePath = String(staleRows?.[0]?.path || "");
        if (!stalePath) throw new Error("stale moved doc path missing");
        const otherRows = await api("/api/query/sql", { stmt: `SELECT path FROM blocks WHERE type='d' AND id='${seed.docIds.otherSecretId}' LIMIT 1` });
        const otherPath = String(otherRows?.[0]?.path || "");
        let moved = false;
        let moveErr = "";
        for (const toPath of [otherPath.replace(/\.sy$/, ""), otherPath, "/"].filter(Boolean)) {
            try {
                await api("/api/filetree/moveDocs", { fromPaths: [stalePath], toNotebook: seed.otherNid, toPath });
                moved = true;
                break;
            } catch (e) { moveErr = String(e?.message || e); }
        }
        if (!moved) throw new Error("moveDocs failed: " + moveErr);
        let staleSynced = false;
        let movedBox = "";
        for (let i = 0; i < 40; i++) {
            const delRows = await api("/api/query/sql", { stmt: `SELECT COUNT(*) AS c FROM blocks WHERE type='d' AND id='${seed.docIds.staleDeletedId}'` });
            const mvRows = await api("/api/query/sql", { stmt: `SELECT box FROM blocks WHERE type='d' AND id='${seed.docIds.staleMovedId}' LIMIT 1` });
            movedBox = String(mvRows?.[0]?.box || "");
            if (Number(delRows?.[0]?.c ?? 0) === 0 && movedBox === seed.otherNid) { staleSynced = true; break; }
            await sleep(300);
        }
        report.evidence.staleCache = { deletedId: seed.docIds.staleDeletedId, movedId: seed.docIds.staleMovedId, movedBox, staleSynced };
        must("真实内核完成陈旧缓存夹具迁出/删除（删除不可见、迁至非锚点 otherNid）", staleSynced, snippet(report.evidence.staleCache, 200));

        const client = new McpClient();
        await client.initialize();
        const tools = await waitForPluginTool(client);
        const pluginTool = (tools?.tools || []).find((t) => isPluginToolName(t?.name));
        must("加密本场景 tools/list 仍有 lv_glean 工具", Boolean(pluginTool));
        const call = async (action, extra = {}) => parseToolPayload(await client.callTool(pluginTool.name, { action, ...extra })).payload;
        const stats = await call("stats");
        must("加密本/迁出/删除/陈旧缓存均被剔除（allowed=1 / total=4 / 候选 2）",
            stats?.ok === true && stats.data.total === 4 && stats.data.anchorNotebooks?.configured === 4 &&
                stats.data.anchorNotebooks?.allowed === 1 && stats.data.pendingCandidates === 2 &&
                stats.data.byStatus?.inbox === 1 && stats.data.byStatus?.later === 1 &&
                stats.data.todayResurfaceReadable === 1 && stats.data.unread?.total === 2 &&
                !["SECRET_ENC", "STALE_MOVED", "STALE_DELETED", "STALE_CACHE_ONLY"].some((m) => JSON.stringify(stats).includes(m)),
            snippet(stats?.data ?? stats, 280));
        for (const [label, keyword] of [["enc", "SECRET_ENC"], ["staleMoved", "STALE_MOVED"], ["staleDeleted", "STALE_DELETED"], ["staleCacheOnly", "STALE_CACHE_ONLY"]]) {
            const search = await call("search_items", { keyword });
            must(`${label} search_items 零命中`, search?.ok === true && search.data.total === 0 &&
                !JSON.stringify(search).includes(keyword), snippet(search?.data ?? search, 140));
        }
        for (const [label, id, marker] of [
            ["加密本", seededData.docIds.encSecretId, "SECRET_ENC"],
            ["迁出陈旧缓存", seededData.docIds.staleMovedId, "STALE_MOVED"],
            ["删除陈旧缓存", seededData.docIds.staleDeletedId, "STALE_DELETED"],
            ["纯陈旧缓存", "doc-stale-cache-only", "STALE_CACHE_ONLY"],
        ]) {
            const get = await call("get_item", { id });
            must(`${label}条目 get_item 返回 ITEM_NOT_FOUND 且不泄露`,
                get?.ok === false && get?.error?.code === "ITEM_NOT_FOUND" && !JSON.stringify(get).includes(marker),
                snippet(get ?? null, 140));
        }
    } finally {
        await stopKernel();
    }
}

function pluginFilterLogs(lines) {
    return lines.filter((l) => /plugin:siyuan-glean|lv_glean|kernel plugin manager/i.test(l));
}

async function runReadonlyScenario() {
    await startKernel(["--mode", "prod", "--readonly", "true"]);
    try {
        const res = await fetch(BASE + "/mcp", {
            method: "POST",
            headers: {
                Authorization: `Token ${TOKEN}`,
                "Content-Type": "application/json",
                Accept: "application/json, text/event-stream",
            },
            body: JSON.stringify({
                jsonrpc: "2.0",
                id: 1,
                method: "initialize",
                params: { protocolVersion: "2026-07-28", capabilities: {}, clientInfo: { name: "readonly-check", version: "0" } },
            }),
        });
        const text = await res.text();
        let parsed = null;
        try {
            parsed = JSON.parse(text);
        } catch {
            /* keep text */
        }
        const businessReject = parsed && typeof parsed === "object" && parsed.code !== undefined && parsed.code !== 0 && !parsed.result;
        const httpReject = res.status === 401 || res.status === 403;
        const gotServerInfo = Boolean(parsed && parsed.result && parsed.result.serverInfo);
        report.evidence.readonly = {
            status: res.status,
            body: snippet(text, 180),
            businessReject,
            gotServerInfo,
        };
        must("只读模式下 POST /mcp 被拒（非成功 initialize）", !gotServerInfo && (businessReject || httpReject), `HTTP ${res.status} ${snippet(text, 140)}`);
    } finally {
        await stopKernel();
    }
}

async function runExposureDenyScenario() {
    const conf = readConf();
    const ai = conf.ai && typeof conf.ai === "object" ? conf.ai : {};
    ai.mcp = { ...(ai.mcp && typeof ai.mcp === "object" ? ai.mcp : {}), exposurePolicy: { default: "deny", overrides: {} } };
    conf.ai = ai;
    writeConf(conf);

    await startKernel(["--mode", "prod"]);
    try {
        const client = new McpClient();
        await client.initialize();
        const tools = await client.listTools();
        const names = (tools?.tools || []).map((t) => t?.name).filter(Boolean);
        const hasPlugin = names.some(isPluginToolName);
        report.evidence.exposureDeny = {
            toolsCount: names.length,
            hasPluginTool: hasPlugin,
            sampleNames: names.slice(0, 8),
        };
        must("exposurePolicy.default=deny 时 tools/list 隐藏插件工具", !hasPlugin, `tools=${names.length}`);
    } finally {
        await stopKernel();
    }
}

async function runDisabledPluginScenario() {
    const conf = readConf();
    if (conf.ai && typeof conf.ai === "object") {
        delete conf.ai.mcp;
    }
    writeConf(conf);

    const petalsPath = path.join(run.wsDir, "data", "storage", "petal", "petals.json");
    const petals = JSON.parse(readFileSync(petalsPath, "utf8"));
    for (const p of petals) {
        if (p && p.name === PLUGIN_NAME) p.enabled = false;
    }
    writeFileSync(petalsPath, JSON.stringify(petals, null, 2), "utf8");

    await startKernel(["--mode", "prod"]);
    try {
        const client = new McpClient();
        await client.initialize();
        const tools = await client.listTools();
        const names = (tools?.tools || []).map((t) => t?.name).filter(Boolean);
        const hasPlugin = names.some(isPluginToolName);
        report.evidence.disabledPlugin = { toolsCount: names.length, hasPluginTool: hasPlugin };
        must("禁用插件后 tools/list 不再出现插件工具", !hasPlugin, `tools=${names.length}`);
    } finally {
        await stopKernel();
    }
}

let dirDeleted;
let hostUnchanged;
try {
    prepareWorkspace();
    report.evidence.initialConfKeys = Object.keys(readConf());
    await runNormalScenario();
    await runEncryptedScenario();
    await runReadonlyScenario();
    await runExposureDenyScenario();
    await runDisabledPluginScenario();
} catch (e) {
    fatalError = e;
    console.error("FATAL:", snippet(e?.stack || e?.message || e, 800));
} finally {
    try {
        await stopKernel();
    } catch (e) {
        console.error("stopKernel cleanup error:", snippet(e?.message || e, 300));
    }
    try {
        dirDeleted = shared.safeDeleteSandboxRun(run);
    } catch (e) {
        dirDeleted = false;
        console.error("safeDeleteSandboxRun error:", snippet(e?.message || e, 300));
    }
    try {
        const hostCheck = shared.assertHostUnchanged(hostBefore);
        hostUnchanged = Boolean(hostCheck?.ok);
        report.evidence.hostConfigUnchanged = hostUnchanged;
    } catch (e) {
        hostUnchanged = false;
        report.evidence.hostConfigError = snippet(e?.message || e, 200);
    }
    report.evidence.sandboxDirDeleted = dirDeleted;
    record("宿主 .config/siyuan 配置未被修改", hostUnchanged === true, `unchanged=${hostUnchanged}`);
    record("临时沙箱目录已删除", dirDeleted === true, `dir=${run.runDir}`);
    saveReport();
}

const failed = checks.filter((c) => !c.ok);
console.log(`\n${!fatalError && failed.length === 0 ? "ALL MCP POC CHECKS PASSED" : `FAILED ${failed.length} CHECK(S)${fatalError ? " + FATAL" : ""}`} · report=${path.join(REPORT_DIR, "e2e-report.json")}${reportSaved ? "" : " (save failed)"}`);
if (fatalError || failed.length > 0) process.exit(1);
