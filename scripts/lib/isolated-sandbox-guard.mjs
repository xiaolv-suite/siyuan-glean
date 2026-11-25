import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

export const OWNER_MARKER_FILE = ".xiaolv-sandbox-owner.json";

export const DEFAULT_FORBIDDEN_PORTS = new Set([
    2727,
    3727,
    6806,
    6807,
    6808,
    14680,
    43919,
    43920,
    43921,
    43925,
    43928,
    43929,
    43930,
    43939,
]);

export const DEFAULT_FORBIDDEN_ROOTS = Object.freeze([
    "D:\\SIYUAN",
    "C:\\SIYUAN",
    "D:\\思源插件",
    "C:\\Users\\Admin\\.config\\siyuan",
    "C:\\Users\\Admin\\SiYuan",
]);

export function normalizePath(p) {
    return path.resolve(String(p || "")).toLowerCase().replace(/\\/g, "/").replace(/\/+$/, "");
}

export function isStrictlyInside(parentDir, childDir) {
    const parentNorm = normalizePath(parentDir);
    const childNorm = normalizePath(childDir);
    if (!parentNorm || !childNorm || parentNorm === childNorm) return false;
    const rel = path.relative(parentNorm, childNorm).replace(/\\/g, "/");
    return Boolean(rel) && !rel.startsWith("..") && !path.isAbsolute(rel);
}

export function isPathInsideOrEqual(parentDir, childDir, allowEqual = false) {
    const parentNorm = normalizePath(parentDir);
    const childNorm = normalizePath(childDir);
    if (allowEqual && parentNorm === childNorm) return true;
    return isStrictlyInside(parentDir, childDir);
}

function lstatSafe(targetPath, fsOps = fs) {
    try {
        return fsOps.lstatSync(targetPath);
    } catch (err) {
        if (err && (err.code === "ENOENT" || err.code === "ENOTDIR")) {
            return null;
        }
        throw err;
    }
}

export function assertNoReparsePointAncestors(targetPath, fsOps = fs) {
    let cur = path.resolve(String(targetPath || ""));
    while (true) {
        const st = lstatSafe(cur, fsOps);
        if (st) {
            if (st.isSymbolicLink()) {
                throw new Error(`[SANDBOX-SECURITY] Ancestor is symlink/reparse point: ${cur}`);
            }
            const real = fsOps.realpathSync(cur);
            if (normalizePath(real) !== normalizePath(cur)) {
                throw new Error(`[SANDBOX-SECURITY] Ancestor resolves through reparse/junction path: ${cur} -> ${real}`);
            }
        }
        const parent = path.dirname(cur);
        if (!parent || parent === cur) break;
        cur = parent;
    }
}

function assertSafeExistingSubtree(dirPath, canonicalWs, fsOps = fs) {
    const entries = fsOps.readdirSync(dirPath);
    for (const entry of entries) {
        const name = typeof entry === "string" ? entry : entry.name;
        const childPath = path.join(dirPath, name);
        const childSt = lstatSafe(childPath, fsOps);
        if (!childSt) continue;
        if (childSt.isSymbolicLink()) {
            throw new Error(`[SANDBOX-SECURITY] Existing target subtree contains symlink/reparse point: ${childPath}`);
        }
        const realChild = fsOps.realpathSync(childPath);
        if (normalizePath(realChild) !== normalizePath(childPath)) {
            throw new Error(`[SANDBOX-SECURITY] Existing target subtree resolves through reparse/junction: ${childPath} -> ${realChild}`);
        }
        if (!isStrictlyInside(canonicalWs, realChild)) {
            throw new Error(`[SANDBOX-SECURITY] Existing target subtree escapes workspace: ${childPath} -> ${realChild}`);
        }
        if (childSt.isDirectory()) {
            assertSafeExistingSubtree(childPath, canonicalWs, fsOps);
        }
    }
}

export function assertSafeManagedTargetPath(
    targetPath,
    canonicalWorkspace,
    {
        allowEqual = false,
        fsOps = fs,
    } = {},
) {
    if (!targetPath || typeof targetPath !== "string" || targetPath.includes("\0") || !targetPath.trim()) {
        throw new Error("[SANDBOX-SECURITY] Empty or invalid managed target path");
    }
    if (!canonicalWorkspace || typeof canonicalWorkspace !== "string" || canonicalWorkspace.includes("\0") || !canonicalWorkspace.trim()) {
        throw new Error("[SANDBOX-SECURITY] Empty or invalid canonical workspace path");
    }

    assertNoReparsePointAncestors(canonicalWorkspace, fsOps);
    const canonicalWs = resolveCanonicalPath(canonicalWorkspace, fsOps);
    const resolvedTarget = path.resolve(targetPath);

    if (!isPathInsideOrEqual(canonicalWs, resolvedTarget, allowEqual)) {
        throw new Error(`[SANDBOX-SECURITY] Target path outside canonical workspace (${canonicalWs}): ${resolvedTarget}`);
    }

    const wsSt = lstatSafe(canonicalWs, fsOps);
    if (wsSt) {
        if (wsSt.isSymbolicLink()) {
            throw new Error(`[SANDBOX-SECURITY] Canonical workspace is symlink/reparse point: ${canonicalWs}`);
        }
        const realWs = fsOps.realpathSync(canonicalWs);
        if (normalizePath(realWs) !== normalizePath(canonicalWs)) {
            throw new Error(`[SANDBOX-SECURITY] Canonical workspace resolves through reparse/junction: ${canonicalWs} -> ${realWs}`);
        }
    }

    const rel = path.relative(canonicalWs, resolvedTarget);
    const segments = rel ? rel.split(/[\\/]+/).filter(Boolean) : [];
    let cur = canonicalWs;
    let leafSt = wsSt;

    for (let i = 0; i < segments.length; i += 1) {
        cur = path.join(cur, segments[i]);
        const st = lstatSafe(cur, fsOps);
        if (!st) {
            leafSt = null;
            break;
        }
        if (st.isSymbolicLink()) {
            throw new Error(`[SANDBOX-SECURITY] Target path segment is symlink/reparse point: ${cur}`);
        }
        const realCur = fsOps.realpathSync(cur);
        if (normalizePath(realCur) !== normalizePath(cur)) {
            throw new Error(`[SANDBOX-SECURITY] Target path segment resolves through reparse/junction: ${cur} -> ${realCur}`);
        }
        if (!isPathInsideOrEqual(canonicalWs, realCur, allowEqual)) {
            throw new Error(`[SANDBOX-SECURITY] Target path segment escapes canonical workspace: ${cur} -> ${realCur}`);
        }
        if (i < segments.length - 1 && !st.isDirectory()) {
            throw new Error(`[SANDBOX-SECURITY] Non-directory ancestor in target path: ${cur}`);
        }
        leafSt = st;
    }

    if (leafSt && leafSt.isDirectory() && segments.length > 0) {
        assertSafeExistingSubtree(resolvedTarget, canonicalWs, fsOps);
    }

    return { resolved: resolvedTarget, canonicalWorkspace: canonicalWs };
}

export function resolveCanonicalPath(targetPath, fsOps = fs) {
    const resolved = path.resolve(String(targetPath || ""));
    let existing = resolved;
    const trailing = [];
    while (!fsOps.existsSync(existing)) {
        const parent = path.dirname(existing);
        if (!parent || parent === existing) break;
        trailing.unshift(path.basename(existing));
        existing = parent;
    }
    const realBase = fsOps.existsSync(existing) ? fsOps.realpathSync(existing) : existing;
    return trailing.length > 0 ? path.join(realBase, ...trailing) : realBase;
}

export function assertManagedSandboxWorkspace(
    targetPath,
    {
        managedRoots = [],
        allowExactManagedRoot = false,
        extraForbiddenRoots = [],
        fsOps = fs,
    } = {},
) {
    if (!targetPath || typeof targetPath !== "string" || targetPath.includes("\0") || !targetPath.trim()) {
        throw new Error("[SANDBOX-SECURITY] Empty or invalid sandbox workspace path");
    }
    const resolved = path.resolve(targetPath);
    const norm = normalizePath(resolved);
    const parsedRoot = path.parse(resolved);
    if (norm === normalizePath(parsedRoot.root)) {
        throw new Error(`[SANDBOX-SECURITY] Refusing drive root: ${resolved}`);
    }
    if (norm === normalizePath(os.homedir())) {
        throw new Error(`[SANDBOX-SECURITY] Refusing user homedir: ${resolved}`);
    }
    if (norm === normalizePath(os.tmpdir())) {
        throw new Error(`[SANDBOX-SECURITY] Refusing bare os.tmpdir() root: ${resolved}`);
    }

    const forbidden = [...DEFAULT_FORBIDDEN_ROOTS, ...extraForbiddenRoots];
    for (const forb of forbidden) {
        if (!forb) continue;
        if (isPathInsideOrEqual(forb, resolved, true)) {
            throw new Error(`[SANDBOX-SECURITY] Workspace inside forbidden root (${forb}): ${resolved}`);
        }
    }

    assertNoReparsePointAncestors(resolved, fsOps);
    const canonical = resolveCanonicalPath(resolved, fsOps);
    const canonicalNorm = normalizePath(canonical);

    for (const forb of forbidden) {
        if (!forb) continue;
        const canonForb = fsOps.existsSync(forb) ? resolveCanonicalPath(forb, fsOps) : path.resolve(forb);
        if (isPathInsideOrEqual(canonForb, canonical, true)) {
            throw new Error(`[SANDBOX-SECURITY] Canonical workspace inside forbidden root (${forb}): ${canonical}`);
        }
    }

    if (!Array.isArray(managedRoots) || managedRoots.length === 0) {
        throw new Error("[SANDBOX-SECURITY] No managedRoots configured (fail-closed)");
    }

    let contained = false;
    for (const root of managedRoots) {
        if (!root) continue;
        assertNoReparsePointAncestors(root, fsOps);
        const canonicalRoot = resolveCanonicalPath(root, fsOps);
        if (isPathInsideOrEqual(canonicalRoot, canonical, allowExactManagedRoot)) {
            contained = true;
            break;
        }
        // Reject even if canonicalRoot wasn't matched due to case/format
        if (allowExactManagedRoot && canonicalNorm === normalizePath(canonicalRoot)) {
            contained = true;
            break;
        }
    }
    if (!contained) {
        throw new Error(`[SANDBOX-SECURITY] Workspace outside managed sandbox roots: ${canonical}`);
    }

    return { resolved, canonical };
}

export function tokenizeCommandLine(cmdLine) {
    const raw = String(cmdLine || "").trim();
    const tokens = [];
    let current = "";
    let quote = null;
    for (let i = 0; i < raw.length; i += 1) {
        const ch = raw[i];
        if (quote) {
            if (ch === quote) {
                quote = null;
            } else {
                current += ch;
            }
            continue;
        }
        if (ch === "\"" || ch === "'") {
            quote = ch;
            continue;
        }
        if (/\s/.test(ch)) {
            if (current.length > 0) {
                tokens.push(current);
                current = "";
            }
            continue;
        }
        current += ch;
    }
    if (current.length > 0) tokens.push(current);
    return tokens;
}

export function parseKernelCommandLineArgs(cmdLine) {
    const tokens = tokenizeCommandLine(cmdLine);
    const executable = tokens[0] || "";
    const workspaces = [];
    const ports = [];
    for (let i = 1; i < tokens.length; i += 1) {
        const tok = tokens[i];
        const lower = tok.toLowerCase();
        if (lower === "--workspace" || lower === "-w") {
            if (i + 1 < tokens.length) {
                workspaces.push(tokens[i + 1]);
                i += 1;
            }
        } else if (lower.startsWith("--workspace=")) {
            workspaces.push(tok.slice("--workspace=".length));
        } else if (lower.startsWith("-w=")) {
            workspaces.push(tok.slice("-w=".length));
        } else if (tok.startsWith("-w") && !tok.startsWith("--") && tok.length > 2) {
            workspaces.push(tok.slice(2));
        } else if (lower === "--port") {
            if (i + 1 < tokens.length) {
                ports.push(tokens[i + 1]);
                i += 1;
            }
        } else if (lower.startsWith("--port=")) {
            ports.push(tok.slice("--port=".length));
        }
    }
    return { executable, workspaces, ports, tokens };
}

export function isSiYuanKernelExecutablePath(actualExePath, expectedKernelPath = "", fsOps = fs) {
    if (!actualExePath || typeof actualExePath !== "string") return false;
    const base = path.basename(actualExePath.trim()).toLowerCase();
    if (base !== "siyuan-kernel.exe") return false;
    if (!expectedKernelPath) return true;
    const actualNorm = normalizePath(fsOps.existsSync(actualExePath) ? resolveCanonicalPath(actualExePath, fsOps) : actualExePath);
    const expectedNorm = normalizePath(fsOps.existsSync(expectedKernelPath) ? resolveCanonicalPath(expectedKernelPath, fsOps) : expectedKernelPath);
    return actualNorm === expectedNorm;
}

function resolvePowerShellExe(fsOps = fs) {
    const candidates = [
        "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
        "C:\\Windows\\System32\\powershell.exe",
    ];
    for (const c of candidates) {
        if (fsOps.existsSync(c)) return c;
    }
    return "pwsh";
}

export function getListeningPids(
    port,
    {
        platform = process.platform,
        portProbeFn = null,
    } = {},
) {
    const numPort = Number(port);
    if (!Number.isInteger(numPort) || numPort < 1 || numPort > 65535) {
        throw new Error(`[SANDBOX-PORT] Invalid port: ${port}`);
    }
    if (platform !== "win32") {
        throw new Error(`[SANDBOX-UNSUPPORTED-PLATFORM] Port ownership probe unsupported on platform: ${platform}`);
    }
    let output = "";
    try {
        if (typeof portProbeFn === "function") {
            output = portProbeFn(numPort);
        } else {
            output = execFileSync("netstat", ["-ano", "-p", "tcp"], {
                encoding: "utf8",
                windowsHide: true,
                stdio: ["ignore", "pipe", "pipe"],
            });
        }
    } catch (err) {
        throw new Error(`[SANDBOX-PORT-PROBE-FAILED] netstat failed on port ${numPort}: ${err.message}`);
    }
    if (typeof output !== "string" || !output.trim()) {
        throw new Error(`[SANDBOX-PORT-PROBE-FAILED] Empty netstat output for port ${numPort}`);
    }
    const pids = new Set();
    const portPattern = new RegExp(`(?:127\\.0\\.0\\.1|0\\.0\\.0\\.0|\\[::\\]|\\[::1\\]|\\*):${numPort}\\b`);
    for (const line of output.split(/\r?\n/)) {
        if (!portPattern.test(line) || !/\bLISTEN(?:ING)?\b/i.test(line)) continue;
        const m = line.trim().match(/(\d+)\s*$/);
        if (m && m[1]) {
            const pid = Number(m[1]);
            if (pid > 0) pids.add(pid);
        }
    }
    return pids;
}

export function inspectProcessIdentity(
    pid,
    {
        platform = process.platform,
        processInspectorFn = null,
        fsOps = fs,
    } = {},
) {
    const numPid = Number(pid);
    if (!Number.isSafeInteger(numPid) || numPid <= 4) return null;
    if (platform !== "win32") {
        throw new Error(`[SANDBOX-UNSUPPORTED-PLATFORM] Process identity probe unsupported on platform: ${platform}`);
    }
    if (typeof processInspectorFn === "function") {
        return processInspectorFn(numPid);
    }
    const ps = resolvePowerShellExe(fsOps);
    const cmd = `$p = Get-CimInstance Win32_Process -Filter "ProcessId = ${numPid}" -ErrorAction Stop; if ($null -eq $p) { "NULL" } else { [pscustomobject]@{ pid = [int]$p.ProcessId; name = [string]$p.Name; executablePath = [string]$p.ExecutablePath; creationTimeMs = ([datetimeoffset]$p.CreationDate).ToUnixTimeMilliseconds(); processCreationDate = ([datetimeoffset]$p.CreationDate).ToString("o"); commandLine = [string]$p.CommandLine } | ConvertTo-Json -Compress }`;
    let out = "";
    try {
        out = execFileSync(ps, ["-NoProfile", "-Command", cmd], {
            encoding: "utf8",
            windowsHide: true,
            stdio: ["ignore", "pipe", "pipe"],
        }).trim();
    } catch (err) {
        throw new Error(`[SANDBOX-PROC-INSPECT-FAILED] Cannot verify PID ${numPid} identity: ${err.message}`);
    }
    if (!out || out === "NULL") return null;
    return JSON.parse(out);
}

export function writeOwnerMarker(
    workspace,
    payload,
    {
        managedRoots = [],
        allowExactManagedRoot = false,
        extraForbiddenRoots = [],
        fsOps = fs,
    } = {},
) {
    const { canonical } = assertManagedSandboxWorkspace(workspace, {
        managedRoots,
        allowExactManagedRoot,
        extraForbiddenRoots,
        fsOps,
    });
    const markerPath = path.join(canonical, OWNER_MARKER_FILE);
    assertSafeManagedTargetPath(markerPath, canonical, { fsOps });
    const record = {
        ...payload,
        workspace: canonical,
    };
    fsOps.writeFileSync(markerPath, `${JSON.stringify(record, null, 2)}\n`, "utf8");
    return { markerPath, record };
}

export function verifyOwnerMarker(
    workspace,
    {
        expectedOwner,
        legacyMarkerFile = "",
        expectedLegacyCreatedBy = "",
        managedRoots = [],
        allowExactManagedRoot = false,
        extraForbiddenRoots = [],
        fsOps = fs,
    } = {},
) {
    const { canonical } = assertManagedSandboxWorkspace(workspace, {
        managedRoots,
        allowExactManagedRoot,
        extraForbiddenRoots,
        fsOps,
    });
    const markerPath = path.join(canonical, OWNER_MARKER_FILE);
    if (!fsOps.existsSync(markerPath)) {
        throw new Error(`[SANDBOX-MARKER] Missing owner marker file: ${markerPath}`);
    }
    if (fsOps.lstatSync(markerPath).isSymbolicLink()) {
        throw new Error(`[SANDBOX-MARKER] Owner marker is a symlink: ${markerPath}`);
    }
    const marker = JSON.parse(fsOps.readFileSync(markerPath, "utf8"));
    if (!marker || marker.owner !== expectedOwner) {
        throw new Error(`[SANDBOX-MARKER] Owner mismatch: expected=${expectedOwner}, actual=${marker?.owner}`);
    }
    if (normalizePath(marker.workspace) !== normalizePath(canonical)) {
        throw new Error(`[SANDBOX-MARKER] Workspace mismatch in marker: expected=${canonical}, actual=${marker.workspace}`);
    }
    if (legacyMarkerFile) {
        const legacyPath = path.join(canonical, legacyMarkerFile);
        if (!fsOps.existsSync(legacyPath) || fsOps.lstatSync(legacyPath).isSymbolicLink()) {
            throw new Error(`[SANDBOX-MARKER] Missing or invalid legacy marker: ${legacyPath}`);
        }
        const legacy = JSON.parse(fsOps.readFileSync(legacyPath, "utf8"));
        if (expectedLegacyCreatedBy && legacy?.createdBy !== expectedLegacyCreatedBy) {
            throw new Error(`[SANDBOX-MARKER] Legacy marker createdBy mismatch: ${legacy?.createdBy}`);
        }
    }
    return { canonical, marker };
}

export function safeRemoveManagedWorkspace(
    workspace,
    {
        expectedOwner,
        legacyMarkerFile = "",
        expectedLegacyCreatedBy = "",
        managedRoots = [],
        allowExactManagedRoot = false,
        extraForbiddenRoots = [],
        fsOps = fs,
    } = {},
) {
    if (!workspace || !fsOps.existsSync(workspace)) return false;
    const { canonical } = verifyOwnerMarker(workspace, {
        expectedOwner,
        legacyMarkerFile,
        expectedLegacyCreatedBy,
        managedRoots,
        allowExactManagedRoot,
        extraForbiddenRoots,
        fsOps,
    });
    const st = fsOps.lstatSync(canonical);
    if (st.isSymbolicLink()) {
        throw new Error(`[SANDBOX-SECURITY] Refusing to remove symlink workspace: ${canonical}`);
    }
    fsOps.rmSync(canonical, { recursive: true, force: true });
    return true;
}

export function resolveStrictCreationMs(msValue, dateStr) {
    const hasMs = msValue !== null && msValue !== undefined && msValue !== "";
    const parsedMs = hasMs ? Number(msValue) : NaN;
    if (hasMs && (!Number.isFinite(parsedMs) || parsedMs <= 0)) {
        return NaN;
    }

    const hasDate = typeof dateStr === "string" && dateStr.trim().length > 0;
    const parsedDate = hasDate ? Date.parse(dateStr.trim()) : NaN;
    if (hasDate && (!Number.isFinite(parsedDate) || parsedDate <= 0)) {
        return NaN;
    }

    if (hasMs && hasDate) {
        return parsedMs === parsedDate ? parsedMs : NaN;
    }
    if (hasMs) return parsedMs;
    if (hasDate) return parsedDate;
    return NaN;
}

function extractSubMsFraction(dateStr) {
    if (typeof dateStr !== "string") return "";
    const m = dateStr.trim().match(/\.(\d+)/);
    return m && m[1] ? m[1].padEnd(7, "0").slice(0, 7) : "";
}

export function verifyOwnedKernelProcess({
    pid,
    expectedPort,
    expectedWorkspace,
    expectedKernelPath = "",
    expectedCreatedAtMs = null,
    expectedProcessCreationDate = "",
    managedRoots = [],
    allowExactManagedRoot = false,
    extraForbiddenRoots = [],
    platform = process.platform,
    portProbeFn = null,
    processInspectorFn = null,
    fsOps = fs,
} = {}) {
    if (platform !== "win32") {
        return { owned: false, reason: `unsupported_platform:${platform}` };
    }
    const numPid = Number(pid);
    if (!Number.isSafeInteger(numPid) || numPid <= 4 || numPid === process.pid || numPid === process.ppid) {
        return { owned: false, reason: `invalid_pid:${pid}` };
    }
    const portNum = Number(expectedPort);
    if (!Number.isInteger(portNum) || portNum < 1 || portNum > 65535) {
        return { owned: false, reason: `invalid_port:${expectedPort}` };
    }

    const trimmedExpectedKernel = typeof expectedKernelPath === "string" ? expectedKernelPath.trim() : "";
    if (!trimmedExpectedKernel || !path.isAbsolute(trimmedExpectedKernel) || !isSiYuanKernelExecutablePath(trimmedExpectedKernel, "", fsOps)) {
        return { owned: false, reason: `missing_or_invalid_expected_kernel_path:${expectedKernelPath || "missing"}` };
    }

    let canonicalWorkspace;
    try {
        ({ canonical: canonicalWorkspace } = assertManagedSandboxWorkspace(expectedWorkspace, {
            managedRoots,
            allowExactManagedRoot,
            extraForbiddenRoots,
            fsOps,
        }));
    } catch (err) {
        return { owned: false, reason: `workspace_fence_failed:${err.message}` };
    }

    let listeningPids;
    try {
        listeningPids = getListeningPids(portNum, { platform, portProbeFn });
    } catch (err) {
        return { owned: false, reason: `port_probe_failed:${err.message}` };
    }
    if (listeningPids.size === 0) {
        return { owned: false, reason: "port_not_listening" };
    }
    if (listeningPids.size !== 1 || !listeningPids.has(numPid)) {
        return {
            owned: false,
            reason: `port_listener_mismatch:expected=${numPid},actual=[${[...listeningPids].join(",")}]`,
        };
    }

    let proc;
    try {
        proc = inspectProcessIdentity(numPid, { platform, processInspectorFn, fsOps });
    } catch (err) {
        return { owned: false, reason: `process_inspect_failed:${err.message}` };
    }
    if (!proc) {
        return { owned: false, reason: "process_not_running" };
    }

    const procName = String(proc.name || "").toLowerCase();
    const actualExePath = typeof proc.executablePath === "string" ? proc.executablePath.trim() : "";
    if (!actualExePath || !path.isAbsolute(actualExePath)) {
        return { owned: false, reason: `executable_mismatch:${actualExePath || proc.name || "missing"}` };
    }
    if (procName !== "siyuan-kernel.exe" || !isSiYuanKernelExecutablePath(actualExePath, trimmedExpectedKernel, fsOps)) {
        return { owned: false, reason: `executable_mismatch:${actualExePath || proc.name || "missing"}` };
    }

    const expectedDateStr = typeof expectedProcessCreationDate === "string" ? expectedProcessCreationDate.trim() : "";
    const actualDateRaw = proc.processCreationDate ?? proc.creationDate;
    const actualDateStr = typeof actualDateRaw === "string" ? actualDateRaw.trim() : "";

    const expectedCreationMs = resolveStrictCreationMs(expectedCreatedAtMs, expectedDateStr);
    const actualCreationMs = resolveStrictCreationMs(proc.creationTimeMs, actualDateStr);
    if (!Number.isFinite(expectedCreationMs) || !Number.isFinite(actualCreationMs)) {
        return { owned: false, reason: "missing_creation_timestamp" };
    }
    if (actualCreationMs !== expectedCreationMs) {
        return {
            owned: false,
            reason: `creation_time_mismatch_pid_reused:expected=${expectedCreationMs},actual=${actualCreationMs}`,
        };
    }
    if (expectedDateStr && actualDateStr) {
        const expectedSub = extractSubMsFraction(expectedDateStr);
        const actualSub = extractSubMsFraction(actualDateStr);
        if (expectedSub && actualSub && expectedDateStr.includes("+") && actualDateStr.includes("+") && expectedDateStr !== actualDateStr) {
            return {
                owned: false,
                reason: `creation_time_mismatch_pid_reused:expected=${expectedDateStr},actual=${actualDateStr}`,
            };
        }
        if (expectedSub && actualSub && expectedSub.slice(3) !== "0000" && actualSub.slice(3) !== "0000" && expectedSub !== actualSub) {
            return {
                owned: false,
                reason: `creation_time_mismatch_pid_reused:expected=${expectedDateStr},actual=${actualDateStr}`,
            };
        }
    }

    const parsed = parseKernelCommandLineArgs(proc.commandLine);
    if (parsed.ports.length !== 1 || parsed.ports[0] !== String(portNum)) {
        return { owned: false, reason: `cmdline_port_mismatch:${JSON.stringify(parsed.ports)}` };
    }
    if (parsed.workspaces.length !== 1) {
        return { owned: false, reason: `cmdline_workspace_missing_or_duplicated:${JSON.stringify(parsed.workspaces)}` };
    }
    try {
        assertNoReparsePointAncestors(parsed.workspaces[0], fsOps);
    } catch (err) {
        return { owned: false, reason: `cmdline_workspace_reparse:${err.message}` };
    }
    const actualWsNorm = normalizePath(resolveCanonicalPath(parsed.workspaces[0], fsOps));
    if (actualWsNorm !== normalizePath(canonicalWorkspace)) {
        return { owned: false, reason: `cmdline_workspace_mismatch:expected=${canonicalWorkspace},actual=${parsed.workspaces[0]}` };
    }

    return {
        owned: true,
        reason: "verified_kernel_ownership",
        proc,
        canonicalWorkspace,
    };
}
