/**
 * 小驴拾遗 · 独立靶场与可视化实机体验环境启动脚本
 *
 * 1. 默认在 D 盘建立专属独立思源工作区 (D:\SiYuan-Glean-Stage)；
 * 2. 分配独立测试端口 (46919，与小驴管家 43919 及作者主实例 6806 严格区隔)；
 * 3. 部署生产 dist/ 产物并注册 petals.json 信任插件；
 * 4. 自动生成专属测试笔记本与带有「正文导读档案卡」的示范长文；
 * 5. 在后台持久运行，输出可在浏览器中直接打开的桌面端完整网页入口：
 *    http://127.0.0.1:46919/stage/build/desktop/
 *
 * 用法：
 *   node scripts/launch-stage.mjs          # 启动或保鲜独立靶场
 *   node scripts/launch-stage.mjs --stop   # 停止当前靶场内核实例
 */

import { execFileSync, execSync, spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildMetaCalloutMarkdown } from "../src/domain/meta-callout.ts";
import {
    DEFAULT_FORBIDDEN_PORTS,
    DEFAULT_FORBIDDEN_ROOTS,
    assertManagedSandboxWorkspace,
    assertNoReparsePointAncestors,
    assertSafeManagedTargetPath,
    getListeningPids,
    inspectProcessIdentity,
    isPathInsideOrEqual,
    isSiYuanKernelExecutablePath,
    normalizePath,
    resolveCanonicalPath,
    resolveStrictCreationMs,
    verifyOwnedKernelProcess,
    verifyOwnerMarker,
    writeOwnerMarker,
} from "./lib/isolated-sandbox-guard.mjs";

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(REPO, "dist");
const PLUGIN_ID = "siyuan-glean";
const HOST = "127.0.0.1";
const DEFAULT_PORT = 46919;
const DEFAULT_WORKSPACE = "D:\\SiYuan-Glean-Stage";
const TEMP_STAGE_SANDBOX_ROOT = path.join(os.tmpdir(), "siyuan-glean-stage-sandboxes");
const DEFAULT_MANAGED_ROOTS = [DEFAULT_WORKSPACE, TEMP_STAGE_SANDBOX_ROOT];
const STAGE_OWNER = "siyuan-glean-stage";
const MARKER_FILE = "siyuan-glean-stage.json";
const SESSION_FILE = "stage-session.json";

export function parseArgs(argv = process.argv.slice(2)) {
    const options = {
        stop: argv.includes("--stop"),
        port: DEFAULT_PORT,
        workspace: DEFAULT_WORKSPACE,
    };
    for (let i = 0; i < argv.length; i += 1) {
        if (argv[i] === "--port" && argv[i + 1]) {
            options.port = Number(argv[i + 1]);
            i += 1;
        } else if (argv[i] === "--workspace" && argv[i + 1]) {
            options.workspace = path.resolve(argv[i + 1]);
            i += 1;
        }
    }
    if (!Number.isInteger(options.port) || options.port < 1024 || options.port > 65535 || DEFAULT_FORBIDDEN_PORTS.has(options.port)) {
        throw new Error(`[stage] 非法或禁止使用的端口: ${options.port}`);
    }
    return options;
}

function resolvePowerShell() {
    const paths = [
        "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
        "C:\\Windows\\System32\\powershell.exe",
    ];
    for (const p of paths) {
        if (fs.existsSync(p)) return p;
    }
    return "powershell.exe";
}

function resolveTaskkill() {
    const p = "C:\\Windows\\System32\\taskkill.exe";
    return fs.existsSync(p) ? p : "taskkill";
}

export function resolveKernel() {
    const candidates = [
        process.env.SIYUAN_KERNEL,
        "D:\\RJ\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe",
        "D:\\biji\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe",
        path.join(process.env.ProgramFiles || "C:\\Program Files", "SiYuan", "resources", "kernel", "SiYuan-Kernel.exe"),
    ].filter(Boolean);
    const kernel = candidates.find((c) => fs.existsSync(c) && isSiYuanKernelExecutablePath(c));
    if (!kernel) throw new Error("未找到真实的 SiYuan-Kernel.exe，请检查思源安装路径或 SIYUAN_KERNEL");
    const canonicalKernel = resolveCanonicalPath(kernel);
    const appDir = path.resolve(path.dirname(canonicalKernel), "..");
    for (const req of ["stage", "appearance"]) {
        if (!fs.existsSync(path.join(appDir, req))) throw new Error(`思源 resources 缺少 ${req}: ${appDir}`);
    }
    return { kernel: canonicalKernel, appDir };
}

function checkPortFree(port) {
    return new Promise((resolve, reject) => {
        const srv = net.createServer();
        srv.once("error", reject);
        srv.listen({ host: HOST, port, exclusive: true }, () => srv.close((e) => (e ? reject(e) : resolve())));
    });
}

function isPidAlive(pid) {
    if (!Number.isSafeInteger(pid) || pid <= 4) return false;
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

function readSession(workspace, fsOps = fs) {
    const sessionPath = path.join(workspace, SESSION_FILE);
    try {
        const st = fsOps.lstatSync(sessionPath);
        if (st.isSymbolicLink()) return null;
        return JSON.parse(fsOps.readFileSync(sessionPath, "utf8"));
    } catch {
        return null;
    }
}

export function verifyStageProcessOwnership(pid, workspace, session, deps = {}) {
    const managedRoots = deps.managedRoots || DEFAULT_MANAGED_ROOTS;
    const allowExactManagedRoot = deps.allowExactManagedRoot ?? true;
    const fsOps = deps.fsOps || fs;

    let canonicalWs;
    let marker;
    try {
        ({ canonical: canonicalWs, marker } = verifyOwnerMarker(workspace, {
            expectedOwner: STAGE_OWNER,
            legacyMarkerFile: MARKER_FILE,
            expectedLegacyCreatedBy: STAGE_OWNER,
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        }));
    } catch (err) {
        return { owned: false, reason: err.message };
    }
    if (!session || typeof session !== "object") {
        return { owned: false, reason: "missing_stage_session" };
    }

    if (session.owner !== STAGE_OWNER) {
        return { owned: false, reason: `session_owner_mismatch:${session.owner || "missing"}` };
    }
    if (!session.workspace || typeof session.workspace !== "string") {
        return { owned: false, reason: "missing_session_workspace" };
    }
    try {
        assertNoReparsePointAncestors(session.workspace, fsOps);
    } catch (err) {
        return { owned: false, reason: `session_workspace_reparse:${err.message}` };
    }
    if (normalizePath(resolveCanonicalPath(session.workspace, fsOps)) !== normalizePath(canonicalWs)) {
        return {
            owned: false,
            reason: `session_workspace_mismatch:expected=${canonicalWs},actual=${session.workspace}`,
        };
    }

    const argPid = Number(pid);
    const sessionPid = Number(session.pid);
    const markerKernelPid = Number(marker.kernelPid);
    if (!Number.isSafeInteger(argPid) || argPid <= 4) {
        return { owned: false, reason: `invalid_arg_pid:${pid}` };
    }
    if (!Number.isSafeInteger(sessionPid) || sessionPid <= 4) {
        return { owned: false, reason: `invalid_session_pid:${session.pid}` };
    }
    if (!Number.isSafeInteger(markerKernelPid) || markerKernelPid <= 4) {
        return { owned: false, reason: `missing_or_invalid_marker_kernel_pid:${marker.kernelPid}` };
    }
    if (argPid !== sessionPid || markerKernelPid !== sessionPid) {
        return {
            owned: false,
            reason: `marker_session_pid_mismatch:arg=${argPid},session=${sessionPid},marker=${markerKernelPid}`,
        };
    }

    const sessionPort = Number(session.port);
    const markerPort = Number(marker.port);
    if (!Number.isInteger(sessionPort) || sessionPort < 1 || sessionPort > 65535) {
        return { owned: false, reason: `invalid_session_port:${session.port}` };
    }
    if (!Number.isInteger(markerPort) || markerPort < 1 || markerPort > 65535) {
        return { owned: false, reason: `invalid_marker_port:${marker.port}` };
    }
    if (markerPort !== sessionPort) {
        return {
            owned: false,
            reason: `marker_session_port_mismatch:marker=${markerPort},session=${sessionPort}`,
        };
    }

    const markerKernelPath = typeof marker.kernelPath === "string" ? marker.kernelPath.trim() : "";
    const sessionKernelPath = typeof session.kernelPath === "string" ? session.kernelPath.trim() : "";
    if (!markerKernelPath || !path.isAbsolute(markerKernelPath)) {
        return { owned: false, reason: `missing_or_invalid_marker_kernel_path:${marker.kernelPath || "missing"}` };
    }
    if (!sessionKernelPath || !path.isAbsolute(sessionKernelPath)) {
        return { owned: false, reason: `missing_or_invalid_session_kernel_path:${session.kernelPath || "missing"}` };
    }
    if (
        !isSiYuanKernelExecutablePath(markerKernelPath, sessionKernelPath, fsOps) ||
        !isSiYuanKernelExecutablePath(sessionKernelPath, markerKernelPath, fsOps)
    ) {
        return {
            owned: false,
            reason: `marker_session_kernel_path_mismatch:marker=${markerKernelPath},session=${sessionKernelPath}`,
        };
    }

    const markerDateRaw = marker.processCreationDate ?? marker.creationDate;
    const sessionDateRaw = session.processCreationDate ?? session.creationDate;
    const markerDateStr = typeof markerDateRaw === "string" ? markerDateRaw.trim() : "";
    const sessionDateStr = typeof sessionDateRaw === "string" ? sessionDateRaw.trim() : "";
    if (!markerDateStr || !sessionDateStr) {
        return { owned: false, reason: "missing_marker_or_session_process_creation_date" };
    }
    const markerCreationMs = resolveStrictCreationMs(marker.kernelCreatedAtMs, markerDateStr);
    const sessionCreationMs = resolveStrictCreationMs(session.kernelCreatedAtMs, sessionDateStr);
    if (!Number.isFinite(markerCreationMs) || !Number.isFinite(sessionCreationMs)) {
        return { owned: false, reason: "invalid_or_inconsistent_marker_or_session_creation_time" };
    }
    if (markerCreationMs !== sessionCreationMs || markerDateStr !== sessionDateStr) {
        return {
            owned: false,
            reason: `marker_session_creation_time_mismatch:marker=${markerDateStr}(${markerCreationMs}),session=${sessionDateStr}(${sessionCreationMs})`,
        };
    }

    return verifyOwnedKernelProcess({
        pid: argPid,
        expectedPort: sessionPort,
        expectedWorkspace: canonicalWs,
        expectedKernelPath: sessionKernelPath,
        expectedCreatedAtMs: sessionCreationMs,
        expectedProcessCreationDate: sessionDateStr,
        managedRoots,
        allowExactManagedRoot,
        platform: deps.platform ?? process.platform,
        portProbeFn: deps.portProbeFn || null,
        processInspectorFn: deps.processInspectorFn || null,
        fsOps,
    });
}

export function isOwnedStageProcess(pid, workspace, session, deps = {}) {
    return verifyStageProcessOwnership(pid, workspace, session, deps).owned;
}

export function stopRunningInstance(workspace, deps = {}) {
    const managedRoots = deps.managedRoots || DEFAULT_MANAGED_ROOTS;
    const allowExactManagedRoot = deps.allowExactManagedRoot ?? true;
    const fsOps = deps.fsOps || fs;
    const pidAliveFn = deps.isPidAliveFn || isPidAlive;
    const killFn = deps.killFn || ((targetPid) => {
        execFileSync(resolveTaskkill(), ["/F", "/T", "/PID", String(targetPid)], { stdio: "ignore", windowsHide: true });
    });

    let canonicalWs;
    try {
        ({ canonical: canonicalWs } = assertManagedSandboxWorkspace(workspace, {
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        }));
        verifyOwnerMarker(canonicalWs, {
            expectedOwner: STAGE_OWNER,
            legacyMarkerFile: MARKER_FILE,
            expectedLegacyCreatedBy: STAGE_OWNER,
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        });
    } catch (err) {
        console.warn(`[stage] 工作区 ${workspace} 未通过沙箱归属/标记校验，拒绝清理进程: ${err.message}`);
        return { stopped: false, refused: true, reason: err.message };
    }

    const session = readSession(canonicalWs, fsOps);
    const pid = Number(session?.pid);
    if (!Number.isSafeInteger(pid) || pid <= 4 || pid === process.pid) {
        console.log(`[stage] 工作区 ${canonicalWs} 未发现活跃的合法 session PID 记录`);
        return { stopped: false, refused: true, reason: "missing_or_invalid_session_pid" };
    }

    if (pidAliveFn(pid)) {
        const firstCheck = verifyStageProcessOwnership(pid, canonicalWs, session, {
            ...deps,
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        });
        if (!firstCheck.owned) {
            console.warn(`[stage] PID=${pid} 不属于本靶场 SiYuan-Kernel 实例 (${firstCheck.reason})，已拒绝终止`);
            return { stopped: false, refused: true, reason: firstCheck.reason };
        }
        // 强杀前二次完整重验身份（防 TOCTOU PID 复用）
        const recheck = verifyStageProcessOwnership(pid, canonicalWs, session, {
            ...deps,
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        });
        if (!recheck.owned) {
            console.warn(`[stage] PID=${pid} 强杀前二次核验失败 (${recheck.reason})，已拒绝终止`);
            return { stopped: false, refused: true, reason: `recheck:${recheck.reason}` };
        }
        try {
            killFn(pid);
            console.log(`[stage] 已成功停止内核进程 PID=${pid} (端口 ${session.port})`);
        } catch (e) {
            console.warn(`[stage] 停止内核进程失败: ${e.message}`);
            return { stopped: false, refused: false, reason: `kill_failed:${e.message}` };
        }
    } else {
        console.log(`[stage] 记录中的 PID=${pid} 已经退出`);
    }

    try {
        const sessionPath = path.join(canonicalWs, SESSION_FILE);
        assertSafeManagedTargetPath(sessionPath, canonicalWs, { fsOps });
        fsOps.unlinkSync(sessionPath);
    } catch {}
    return { stopped: true, refused: false, pid };
}

function prepareWorkspace(workspace, { managedRoots = DEFAULT_MANAGED_ROOTS, allowExactManagedRoot = true, port = DEFAULT_PORT, kernelPath = "" } = {}) {
    const { canonical } = assertManagedSandboxWorkspace(workspace, {
        managedRoots,
        allowExactManagedRoot,
    });
    if (fs.existsSync(canonical)) {
        const entries = fs.readdirSync(canonical);
        if (entries.length > 0) {
            verifyOwnerMarker(canonical, {
                expectedOwner: STAGE_OWNER,
                legacyMarkerFile: MARKER_FILE,
                expectedLegacyCreatedBy: STAGE_OWNER,
                managedRoots,
                allowExactManagedRoot,
            });
        }
    }
    const petalDir = path.join(canonical, "data", "storage", "petal");
    const pluginTargetDir = path.join(canonical, "data", "plugins", PLUGIN_ID);
    const legacyMarkerPath = path.join(canonical, MARKER_FILE);
    const confPath = path.join(canonical, "conf", "conf.json");
    assertSafeManagedTargetPath(petalDir, canonical);
    assertSafeManagedTargetPath(pluginTargetDir, canonical);
    assertSafeManagedTargetPath(legacyMarkerPath, canonical);
    assertSafeManagedTargetPath(confPath, canonical);

    fs.mkdirSync(petalDir, { recursive: true });
    fs.mkdirSync(pluginTargetDir, { recursive: true });
    const nowIso = new Date().toISOString();
    fs.writeFileSync(
        legacyMarkerPath,
        JSON.stringify({ createdBy: STAGE_OWNER, createdAt: nowIso, workspace: canonical }, null, 2) + "\n",
    );
    writeOwnerMarker(canonical, {
        owner: STAGE_OWNER,
        workspace: canonical,
        port,
        pid: process.pid,
        kernelPid: null,
        kernelCreatedAtMs: null,
        processCreationDate: "",
        startedAt: nowIso,
        kernelPath,
    }, { managedRoots, allowExactManagedRoot });
    return canonical;
}

export function copyPluginDist(workspace, deps = {}) {
    const fsOps = deps.fsOps || fs;
    const distDir = deps.distDir || DIST;
    if (!workspace || typeof workspace !== "string" || workspace.includes("\0") || !workspace.trim()) {
        throw new Error("[SANDBOX-SECURITY] Empty or invalid workspace for copyPluginDist");
    }
    const resolvedWs = path.resolve(workspace);
    const normWs = normalizePath(resolvedWs);
    if (
        normWs === normalizePath(path.parse(resolvedWs).root) ||
        normWs === normalizePath(os.homedir()) ||
        normWs === normalizePath(os.tmpdir())
    ) {
        throw new Error(`[SANDBOX-SECURITY] Refusing unsafe root workspace: ${resolvedWs}`);
    }
    for (const forb of DEFAULT_FORBIDDEN_ROOTS) {
        if (forb && isPathInsideOrEqual(forb, resolvedWs, true)) {
            throw new Error(`[SANDBOX-SECURITY] Workspace inside forbidden root (${forb}): ${resolvedWs}`);
        }
    }

    assertNoReparsePointAncestors(resolvedWs, fsOps);
    const canonicalWs = deps.managedRoots
        ? assertManagedSandboxWorkspace(resolvedWs, {
            managedRoots: deps.managedRoots,
            allowExactManagedRoot: deps.allowExactManagedRoot ?? true,
            fsOps,
        }).canonical
        : resolveCanonicalPath(resolvedWs, fsOps);

    for (const forb of DEFAULT_FORBIDDEN_ROOTS) {
        if (!forb) continue;
        const canonForb = fsOps.existsSync(forb) ? resolveCanonicalPath(forb, fsOps) : path.resolve(forb);
        if (isPathInsideOrEqual(canonForb, canonicalWs, true)) {
            throw new Error(`[SANDBOX-SECURITY] Canonical workspace inside forbidden root (${forb}): ${canonicalWs}`);
        }
    }

    const target = path.join(canonicalWs, "data", "plugins", PLUGIN_ID);
    const petalsPath = path.join(canonicalWs, "data", "storage", "petal", "petals.json");
    const confPath = path.join(canonicalWs, "conf", "conf.json");

    // 写入前全路径重解析点与越界围栏（全部通过后才允许读 dist / 建目录 / 复制写盘）
    assertSafeManagedTargetPath(target, canonicalWs, { fsOps });
    assertSafeManagedTargetPath(petalsPath, canonicalWs, { fsOps });
    assertSafeManagedTargetPath(confPath, canonicalWs, { fsOps });

    if (!fsOps.existsSync(path.join(distDir, "index.js"))) {
        throw new Error("dist/index.js 不存在，请先运行 pnpm build");
    }
    const manifest = JSON.parse(fsOps.readFileSync(path.join(distDir, "plugin.json"), "utf8"));
    const petals = [
        {
            name: PLUGIN_ID,
            displayName: manifest.displayName?.["zh-CN"] || manifest.displayName?.default || "小驴拾遗",
            version: manifest.version || "1.4.2",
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
    ];

    fsOps.mkdirSync(path.dirname(target), { recursive: true });
    fsOps.mkdirSync(path.dirname(petalsPath), { recursive: true });
    assertSafeManagedTargetPath(target, canonicalWs, { fsOps });
    assertSafeManagedTargetPath(petalsPath, canonicalWs, { fsOps });

    fsOps.cpSync(distDir, target, { recursive: true });
    fsOps.writeFileSync(petalsPath, JSON.stringify(petals, null, "\t"));
}

async function requestKernel(base, token, route, body = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Token ${token}`;
    const res = await fetch(`${base}${route}`, {
        method: "POST",
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20000),
    });
    return res.json();
}

async function waitForKernel(base, token) {
    const deadline = Date.now() + 60000;
    while (Date.now() < deadline) {
        try {
            const p = await requestKernel(base, token, "/api/system/bootProgress");
            if (p?.code === 0 && Number(p?.data?.progress) >= 100) return true;
        } catch {}
        await new Promise((r) => setTimeout(r, 400));
    }
    return false;
}

function readToken(workspace) {
    try {
        const canonicalWs = resolveCanonicalPath(workspace);
        const confPath = path.join(canonicalWs, "conf", "conf.json");
        assertSafeManagedTargetPath(confPath, canonicalWs);
        const conf = JSON.parse(fs.readFileSync(confPath, "utf8"));
        return conf?.api?.token || "";
    } catch {
        return "";
    }
}

export async function tryReuseStageInstance(opts, deps = {}) {
    const managedRoots = deps.managedRoots || DEFAULT_MANAGED_ROOTS;
    const allowExactManagedRoot = deps.allowExactManagedRoot ?? true;
    const fsOps = deps.fsOps || fs;
    const pidAliveFn = deps.isPidAliveFn || isPidAlive;
    const copyDistFn = deps.copyDistFn
        || ((ws) => copyPluginDist(ws, { managedRoots, allowExactManagedRoot, fsOps, distDir: deps.distDir }));

    const { canonical: canonicalWs } = assertManagedSandboxWorkspace(opts.workspace, {
        managedRoots,
        allowExactManagedRoot,
        fsOps,
    });
    const existing = readSession(canonicalWs, fsOps);
    if (!existing) {
        return { reused: false, reason: "no_existing_session" };
    }
    const existingPid = Number(existing.pid);
    const checkPort = Number(existing.port) || opts.port;
    const listeningPids = getListeningPids(checkPort, {
        platform: deps.platform ?? process.platform,
        portProbeFn: deps.portProbeFn || null,
    });

    if (pidAliveFn(existingPid) || listeningPids.size > 0) {
        const ownership = verifyStageProcessOwnership(existingPid, canonicalWs, existing, {
            ...deps,
            managedRoots,
            allowExactManagedRoot,
            fsOps,
        });
        if (!ownership.owned) {
            throw new Error(`[stage] 拒绝复用未通过归属校验的实例 (PID=${existingPid}, port=${checkPort}): ${ownership.reason}`);
        }
        await Promise.resolve(copyDistFn(canonicalWs));
        return { reused: true, canonicalWs, session: existing, ownership };
    }
    return { reused: false, stale: true, canonicalWs };
}

export async function main(argv = process.argv.slice(2)) {
    const opts = parseArgs(argv);

    if (opts.stop) {
        const res = stopRunningInstance(opts.workspace);
        if (res.refused) process.exitCode = 1;
        return;
    }

    const { canonical: canonicalWs } = assertManagedSandboxWorkspace(opts.workspace, {
        managedRoots: DEFAULT_MANAGED_ROOTS,
        allowExactManagedRoot: true,
    });

    // 检查是否有仍在运行的本靶场实例（严格归属核验，fail-closed）
    const reuse = await tryReuseStageInstance({ ...opts, workspace: canonicalWs });
    if (reuse.reused) {
        const existing = reuse.session;
        console.log(`[stage] 检测到已有靶场实例在运行中（已通过归属核验）:`);
        console.log(`  - 地址: ${existing.appUrl}`);
        console.log(`  - 端口: ${existing.port}`);
        console.log(`  - 进程: PID=${existing.pid}`);
        console.log(`  - 目录: ${existing.workspace}`);
        console.log(`[stage] 插件代码已同步！请直接刷新网页体验：${existing.appUrl}`);
        return;
    }

    const { kernel, appDir } = resolveKernel();

    // 检查端口是否被占用（OS 端口探针 fail-closed + 绑定测试）
    const preListeners = getListeningPids(opts.port);
    if (preListeners.size > 0) {
        throw new Error(`端口 ${opts.port} 已被 PID [${[...preListeners].join(", ")}] 占用，拒绝启动`);
    }
    try {
        await checkPortFree(opts.port);
    } catch {
        throw new Error(`端口 ${opts.port} 已被占用，请指定其他端口（如 node scripts/launch-stage.mjs --port 47919）`);
    }

    console.log(`[stage] 正在初始化 D 盘独立靶场: ${canonicalWs}`);
    prepareWorkspace(canonicalWs, { port: opts.port, kernelPath: kernel });
    copyPluginDist(canonicalWs);

    console.log(`[stage] 启动 SiYuan 内核 (端口 ${opts.port})...`);
    let pid = 0;
    if (process.platform === "win32") {
        const ps = resolvePowerShell();
        const pidOutput = execSync(
            `"${ps}" -NoProfile -Command "(Start-Process -FilePath '${kernel}' -ArgumentList 'serve','--workspace','${canonicalWs.replace(/'/g, "''")}','--wd','${appDir.replace(/'/g, "''")}','--port','${opts.port}','--lang','zh-CN' -WindowStyle Hidden -PassThru).Id"`,
            { encoding: "utf8" }
        ).trim();
        pid = Number(pidOutput) || 0;
    } else {
        throw new Error(`[stage] 不支持在非 Windows 平台启动未受控靶场: ${process.platform}`);
    }

    const spawnedProc = inspectProcessIdentity(pid);
    if (!spawnedProc || !isSiYuanKernelExecutablePath(spawnedProc.executablePath, kernel)) {
        throw new Error(`[stage] 启动后的 PID=${pid} 未通过 SiYuan-Kernel.exe 身份核验`);
    }

    const base = `http://${HOST}:${opts.port}`;
    const appUrl = `${base}/stage/build/desktop/`;

    console.log(`[stage] 等待内核就绪 (PID=${pid})...`);
    let token = "";
    const booted = await waitForKernel(base, token);
    if (!booted) {
        throw new Error(`内核在 ${base} 启动超时`);
    }

    const bootListeners = getListeningPids(opts.port);
    if (bootListeners.size !== 1 || !bootListeners.has(pid)) {
        throw new Error(`[stage] 端口 ${opts.port} 监听归属校验失败: [${[...bootListeners].join(", ")}] !== {${pid}}`);
    }

    token = readToken(canonicalWs);
    // 信任集市插件
    await requestKernel(base, token, "/api/setting/setBazaar", { trust: true, petal: true });

    // 初始化测试笔记本与精读文章
    try {
        const lsRes = await requestKernel(base, token, "/api/notebook/lsNotebooks");
        let notebookId = lsRes?.data?.notebooks?.[0]?.id;
        if (!notebookId) {
            const nbRes = await requestKernel(base, token, "/api/notebook/createNotebook", { name: "📖 拾遗测试工坊" });
            notebookId = nbRes?.data?.notebook?.id;
        }

        if (notebookId) {
            // 写入两篇示范文章
            const demoDocMd = `# 深度工作与注意力管理

> 🌐 来源：[https://example.com/articles/deep-work](https://example.com/articles/deep-work)
> ✍️ 作者：卡尔·纽波特

在信息高度碎片化的时代，深度工作能力正变得像工业时代的机器生产力一样稀缺。

### 第一节：注意力残留的代价
当你从一项任务快速切换到另一项任务时，你的注意力并不会瞬间完整转移。总有一部分认知带宽滞留在上一项工作中，这就是注意力残留。

> 💡 即使是一秒钟的通知打断，也会在神经层面留下长达数分钟的认知碎片。

### 第二节：构建深度工作仪式
真正的专注并不依靠脆弱的意志力，而是依靠结构化的仪式。固定时段、物理隔离、明确边界。
`;
            const docRes = await requestKernel(base, token, "/api/filetree/createDocWithMd", {
                notebook: notebookId,
                path: "/深度工作与注意力管理",
                markdown: demoDocMd,
            });
            const docId = docRes?.data;
            if (docId) {
                // 打上剪藏属性
                await requestKernel(base, token, "/api/attr/setBlockAttrs", {
                    id: docId,
                    attrs: {
                        "custom-clip-status": "reading",
                        "custom-clip-url": "https://example.com/articles/deep-work",
                        "custom-clip-site": "example.com",
                        "custom-clip-author": "卡尔·纽波特",
                        "custom-clip-priority": "4",
                        "custom-clip-rating": "5",
                        "custom-clip-words": "3200",
                        "custom-clip-minutes": "8",
                        "custom-clip-summary": "深入剖析注意力残留对脑力工作的结构性破坏，并提供建立仪式化专注的具体法则。",
                        "custom-clip-content-type": "fulltext",
                        "custom-clip-time": "20261031120000",
                    },
                });

                // 同步正文导读档案卡
                const calloutMd = buildMetaCalloutMarkdown({
                    id: docId,
                    title: "深度工作与注意力管理",
                    url: "https://example.com/articles/deep-work",
                    site: "example.com",
                    author: "卡尔·纽波特",
                    status: "reading",
                    priority: 4,
                    rating: 5,
                    words: 3200,
                    minutes: 8,
                    tags: ["深度阅读", "效率", "思维模型"],
                    summary: "深入剖析注意力残留对脑力工作的结构性破坏，并提供建立仪式化专注的具体法则。",
                });

                await requestKernel(base, token, "/api/block/prependBlock", {
                    dataType: "markdown",
                    parentID: docId,
                    data: calloutMd,
                });

                // 写入第 2 篇示范长文（稍后读）
                const demoDoc2Md = `# 为什么我们需要构建第二大脑

大脑是用来思考的，而不是用来记事的。通过结构化记录外包记忆，释放无限创造力。

### 第一节：数字时代的认知超载
每天我们接收的海量信息远超大脑的进化负荷。没有外部知识系统，我们只能陷入收藏夹的死胡同。

### 第二节：CODE 模型闭环
抓取 (Capture) ➔ 组织 (Organize) ➔ 提炼 (Distill) ➔ 表达 (Express)。
`;
                const doc2Res = await requestKernel(base, token, "/api/filetree/createDocWithMd", {
                    notebook: notebookId,
                    path: "/为什么我们需要构建第二大脑",
                    markdown: demoDoc2Md,
                });
                const doc2Id = doc2Res?.data;
                if (doc2Id) {
                    await requestKernel(base, token, "/api/attr/setBlockAttrs", {
                        id: doc2Id,
                        attrs: {
                            "custom-clip-status": "later",
                            "custom-clip-url": "https://example.com/articles/second-brain",
                            "custom-clip-site": "example.com",
                            "custom-clip-author": "蒂亚戈·福特",
                            "custom-clip-priority": "5",
                            "custom-clip-rating": "0",
                            "custom-clip-words": "2600",
                            "custom-clip-minutes": "7",
                            "custom-clip-summary": "介绍 CODE 知识流转模型，通过数字笔记系统建立个人第二大脑，实现从被动收藏到主动创造的飞跃。",
                            "custom-clip-content-type": "fulltext",
                            "custom-clip-time": "20261031121000",
                        },
                    });

                    const callout2Md = buildMetaCalloutMarkdown({
                        id: doc2Id,
                        title: "为什么我们需要构建第二大脑",
                        url: "https://example.com/articles/second-brain",
                        site: "example.com",
                        author: "蒂亚戈·福特",
                        status: "later",
                        priority: 5,
                        rating: 0,
                        words: 2600,
                        minutes: 7,
                        tags: ["知识管理", "心智模型"],
                        summary: "介绍 CODE 知识流转模型，通过数字笔记系统建立个人第二大脑，实现从被动收藏到主动创造的飞跃。",
                    });

                    await requestKernel(base, token, "/api/block/prependBlock", {
                        dataType: "markdown",
                        parentID: doc2Id,
                        data: callout2Md,
                    });
                }

                // 固化设置与索引到靶场存储中
                const petalStorage = path.join(canonicalWs, "data", "storage", "petal", PLUGIN_ID);
                const settingsPath = path.join(petalStorage, "settings.json");
                const uiPrefsPath = path.join(petalStorage, "ui-prefs.json");
                const indexPath = path.join(petalStorage, "glean-index.json");
                assertSafeManagedTargetPath(petalStorage, canonicalWs);
                assertSafeManagedTargetPath(settingsPath, canonicalWs);
                assertSafeManagedTargetPath(uiPrefsPath, canonicalWs);
                assertSafeManagedTargetPath(indexPath, canonicalWs);
                fs.mkdirSync(petalStorage, { recursive: true });
                const defaultSettings = {
                    version: 1,
                    anchorNotebooks: [notebookId],
                    ai: {
                        enrichMode: "manual",
                        aiDailyCap: 20,
                        dedupOnEnrich: false,
                        relatedWhileReading: false,
                        formattingEnabled: false,
                        authorSuggestionEnabled: false,
                        questionCardEnabled: false,
                        articleQuestionEnabled: false,
                        presetActions: false,
                        channel: "siyuan",
                        customBaseUrl: "",
                        customModel: "",
                        customSecretName: "glean",
                    },
                    resurface: { dailyCount: 3, includeDoneHighlights: false },
                    inboxQuota: 50,
                    staleDays: 90,
                    migrateBatchSize: 25,
                    integration: { checkinEnabled: false, checkinItemId: "", bridgeWriteEnabled: false, dailyNoteEnabled: true },
                    reader: { openInTab: false, defaultMode: "read" },
                };
                fs.writeFileSync(settingsPath, JSON.stringify(defaultSettings, null, 2));
                fs.writeFileSync(uiPrefsPath, JSON.stringify({
                    onboardingDone: true,
                    onboardingStep: 1,
                    onboardingInterrupted: false,
                    themePalette: "teal",
                }, null, 2));

                const initialIndex = {
                    version: 1,
                    updatedAt: new Date().toISOString(),
                    clips: {
                        [docId]: {
                            id: docId,
                            title: "深度工作与注意力管理",
                            hpath: "/深度工作与注意力管理",
                            box: notebookId,
                            status: "reading",
                            url: "https://example.com/articles/deep-work",
                            site: "example.com",
                            author: "卡尔·纽波特",
                            time: "20261031120000",
                            words: 3200,
                            minutes: 8,
                            priority: 4,
                            rating: 5,
                            summary: "深入剖析注意力残留对脑力工作的结构性破坏，并提供建立仪式化专注的具体法则。",
                            contentType: "fulltext",
                            timeSource: "document",
                            updated: "20261031120000",
                            tags: ["深度阅读", "效率"],
                            aiTags: [],
                        },
                        ...(doc2Id ? {
                            [doc2Id]: {
                                id: doc2Id,
                                title: "为什么我们需要构建第二大脑",
                                hpath: "/为什么我们需要构建第二大脑",
                                box: notebookId,
                                status: "later",
                                url: "https://example.com/articles/second-brain",
                                site: "example.com",
                                author: "蒂亚戈·福特",
                                time: "20261031121000",
                                words: 2600,
                                minutes: 7,
                                priority: 5,
                                rating: 0,
                                summary: "介绍 CODE 知识流转模型，通过数字笔记系统建立个人第二大脑，实现从被动收藏到主动创造的飞跃。",
                                contentType: "fulltext",
                                timeSource: "document",
                                updated: "20261031121000",
                                tags: ["知识管理", "心智模型"],
                                aiTags: [],
                            }
                        } : {}),
                    },
                    candidates: {},
                };
                fs.writeFileSync(indexPath, JSON.stringify(initialIndex, null, 2));
            }
        }
    } catch (e) {
        console.debug("[stage] 初始化示范文档略过:", e.message);
    }

    // 记录 Session 与完整 owner marker 身份
    const startedAt = new Date().toISOString();
    writeOwnerMarker(canonicalWs, {
        owner: STAGE_OWNER,
        workspace: canonicalWs,
        port: opts.port,
        pid: process.pid,
        kernelPid: pid,
        kernelCreatedAtMs: spawnedProc.creationTimeMs,
        processCreationDate: spawnedProc.processCreationDate || "",
        startedAt,
        kernelPath: spawnedProc.executablePath || kernel,
    }, {
        managedRoots: DEFAULT_MANAGED_ROOTS,
        allowExactManagedRoot: true,
    });
    const sessionData = {
        owner: STAGE_OWNER,
        pid,
        port: opts.port,
        base,
        appUrl,
        workspace: canonicalWs,
        kernelPath: spawnedProc.executablePath || kernel,
        kernelCreatedAtMs: spawnedProc.creationTimeMs,
        processCreationDate: spawnedProc.processCreationDate || "",
        token,
        createdAt: startedAt,
    };
    const sessionFilePath = path.join(canonicalWs, SESSION_FILE);
    assertSafeManagedTargetPath(sessionFilePath, canonicalWs);
    fs.writeFileSync(sessionFilePath, JSON.stringify(sessionData, null, 2) + "\n");

    console.log(`\n======================================================`);
    console.log(`🎉 小驴拾遗 · 独立靶场实机环境已就绪！`);
    console.log(`======================================================`);
    console.log(`📂 工作区目录：${canonicalWs} (D盘专用，绝不干扰主笔记)`);
    console.log(`🔌 内核端口：  ${opts.port} (PID: ${pid})`);
    console.log(`🌐 网页直达入口（请在浏览器打开测试）：`);
    console.log(`   👉 ${appUrl}`);
    console.log(`======================================================\n`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
    main().catch((err) => {
        console.error("[stage] 启动失败:", err);
        process.exit(1);
    });
}
