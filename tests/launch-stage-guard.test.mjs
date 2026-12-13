import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { afterEach } from "node:test";
import {
    assertManagedSandboxWorkspace,
    assertSafeManagedTargetPath,
    OWNER_MARKER_FILE,
    parseKernelCommandLineArgs,
    safeRemoveManagedWorkspace,
    verifyOwnedKernelProcess,
    writeOwnerMarker,
} from "../scripts/lib/isolated-sandbox-guard.mjs";
import {
    copyPluginDist,
    stopRunningInstance,
    tryReuseStageInstance,
    verifyStageProcessOwnership,
} from "../scripts/launch-stage.mjs";

const tempDirs = [];

// win32 生产路径只在 Windows 上成立：非 win32 平台换成本机绝对路径，basename 仍为
// SiYuan-Kernel.exe，让 path.isAbsolute()/可执行文件身份校验照常走到被测分支
//（fixture 自适应，不跳过用例；产品侧 win32-only 守卫本身不改）。
const KERNEL_PATH = process.platform === "win32"
    ? "D:\\RJ\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe"
    : path.join(os.tmpdir(), "lv-glean-kernel-fixture", "SiYuan-Kernel.exe");
const OTHER_KERNEL_PATH = process.platform === "win32"
    ? "D:\\Other\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe"
    : path.join(os.tmpdir(), "lv-glean-kernel-fixture-other", "SiYuan-Kernel.exe");

function makeSandboxTempRoot(prefix = "lv-glean-stage-guard-") {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
}

function seedStageWorkspace(ws, { port = 46919, pid = 44556, kernelPath = KERNEL_PATH, createdAtMs = 1764000000000, managedRoots } = {}) {
    fs.mkdirSync(ws, { recursive: true });
    fs.writeFileSync(path.join(ws, "siyuan-glean-stage.json"), JSON.stringify({
        createdBy: "siyuan-glean-stage",
        createdAt: new Date(createdAtMs).toISOString(),
        workspace: ws,
    }, null, 2));
    writeOwnerMarker(ws, {
        owner: "siyuan-glean-stage",
        workspace: ws,
        port,
        pid: process.pid,
        kernelPid: pid,
        kernelCreatedAtMs: createdAtMs,
        processCreationDate: new Date(createdAtMs).toISOString(),
        startedAt: new Date(createdAtMs).toISOString(),
        kernelPath,
    }, { managedRoots, allowExactManagedRoot: false });
    fs.writeFileSync(path.join(ws, "stage-session.json"), JSON.stringify({
        owner: "siyuan-glean-stage",
        pid,
        port,
        workspace: ws,
        kernelPath,
        kernelCreatedAtMs: createdAtMs,
        processCreationDate: new Date(createdAtMs).toISOString(),
        appUrl: `http://127.0.0.1:${port}/stage/build/desktop/`,
    }, null, 2));
}

afterEach(() => {
    for (const d of tempDirs.splice(0)) {
        try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    }
});

test("负例：拒绝非沙箱路径、禁止目录与无 owner marker 的递归删除", () => {
    const root = makeSandboxTempRoot();
    assert.throws(
        () => assertManagedSandboxWorkspace("D:\\SIYUAN", { managedRoots: [root] }),
        /SANDBOX-SECURITY/,
    );
    assert.throws(
        () => assertManagedSandboxWorkspace("C:\\Users\\Admin\\Documents\\Notes", { managedRoots: [root] }),
        /SANDBOX-SECURITY/,
    );
    assert.throws(
        () => assertManagedSandboxWorkspace(os.tmpdir(), { managedRoots: [root] }),
        /SANDBOX-SECURITY/,
    );

    const unmanaged = path.join(root, "unmanaged-dir");
    fs.mkdirSync(unmanaged, { recursive: true });
    assert.throws(
        () => safeRemoveManagedWorkspace(unmanaged, { expectedOwner: "siyuan-glean-stage", managedRoots: [root] }),
        /SANDBOX-MARKER/,
    );
    assert.equal(fs.existsSync(unmanaged), true, "缺少 owner marker 时绝不可删除目录");
});

test("负例：拒绝 Windows Junction / Symlink 重解析点祖先路径", () => {
    const root = makeSandboxTempRoot();
    const realTarget = path.join(root, "real-target");
    const junctionPath = path.join(root, "junction-ws");
    fs.mkdirSync(realTarget, { recursive: true });
    fs.symlinkSync(realTarget, junctionPath, "junction");

    assert.throws(
        () => assertManagedSandboxWorkspace(junctionPath, { managedRoots: [root] }),
        /SANDBOX-SECURITY/,
    );
    assert.throws(
        () => assertManagedSandboxWorkspace(path.join(junctionPath, "nested"), { managedRoots: [root] }),
        /SANDBOX-SECURITY/,
    );
});

test("负例：陈旧 session、PID 重用、仅端口文本匹配而工作区不符、端口换主与非支持平台均 fail-closed 拒绝", async () => {
    const root = makeSandboxTempRoot();
    const ws = path.join(root, "stage-ws-1");
    const port = 46919;
    const pid = 55667;
    const kernelPath = KERNEL_PATH;
    const createdAtMs = 1764000000000;
    seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
    const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

    let killCalls = 0;
    let copyCalls = 0;
    const baseDeps = {
        managedRoots: [root],
        allowExactManagedRoot: false,
        platform: "win32",
        isPidAliveFn: () => true,
        killFn: () => { killCalls += 1; },
        copyDistFn: () => { copyCalls += 1; },
    };

    // 1. 仅端口文本匹配但 --workspace 指向别的目录（如用户主目录）
    const wrongWsDeps = {
        ...baseDeps,
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs,
            commandLine: `"${kernelPath}" serve --workspace "D:\\SIYUAN" --port ${port}`,
        }),
    };
    const wrongWsOwnership = verifyStageProcessOwnership(pid, ws, session, wrongWsDeps);
    assert.equal(wrongWsOwnership.owned, false);
    assert.match(wrongWsOwnership.reason, /cmdline_workspace_mismatch/);
    const stopWrongWs = stopRunningInstance(ws, wrongWsDeps);
    assert.equal(stopWrongWs.refused, true);
    assert.equal(killCalls, 0);
    await assert.rejects(
        tryReuseStageInstance({ workspace: ws, port }, wrongWsDeps),
        /拒绝复用未通过归属校验的实例/,
    );
    assert.equal(copyCalls, 0);

    // 2. PID 重用（CreationDate 偏差超过 2s）
    const pidReusedDeps = {
        ...baseDeps,
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs + 60_000,
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
        }),
    };
    assert.equal(stopRunningInstance(ws, pidReusedDeps).refused, true);
    assert.equal(killCalls, 0);
    await assert.rejects(
        tryReuseStageInstance({ workspace: ws, port }, pidReusedDeps),
        /creation_time_mismatch_pid_reused/,
    );
    assert.equal(copyCalls, 0);

    // 3. 端口换主（监听 PID 不是 session.pid）
    const portHijackDeps = {
        ...baseDeps,
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    99881\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs,
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
        }),
    };
    assert.equal(stopRunningInstance(ws, portHijackDeps).refused, true);
    assert.equal(killCalls, 0);
    await assert.rejects(
        tryReuseStageInstance({ workspace: ws, port }, portHijackDeps),
        /port_listener_mismatch/,
    );

    // 4. 非受支持平台（如 linux / darwin）严禁退化返回 true
    const unsupportedDeps = {
        ...baseDeps,
        platform: "linux",
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs,
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
        }),
    };
    const unsupportedOwnership = verifyStageProcessOwnership(pid, ws, session, unsupportedDeps);
    assert.equal(unsupportedOwnership.owned, false);
    assert.match(unsupportedOwnership.reason, /unsupported_platform/);
    assert.equal(stopRunningInstance(ws, unsupportedDeps).refused, true);
    assert.equal(killCalls, 0);

    // 5. 陈旧 session（缺少或伪造 marker / 进程已退出）
    const staleDeps = {
        ...baseDeps,
        isPidAliveFn: () => false,
        portProbeFn: () => "  TCP    127.0.0.1:12345    0.0.0.0:0    LISTENING    1\n",
    };
    const staleStop = stopRunningInstance(ws, staleDeps);
    assert.equal(staleStop.stopped, true);
    assert.equal(killCalls, 0, "已退出的陈旧 session 不得调用 killFn");
    assert.equal(fs.existsSync(path.join(ws, "stage-session.json")), false);

    // 6. 可执行文件子串伪装（非真实 SiYuan-Kernel.exe）
    const fakeExePath = path.join(root, "fake-siyuan-kernel.exe");
    const fakeExeCheck = verifyOwnedKernelProcess({
        pid,
        expectedPort: port,
        expectedWorkspace: ws,
        expectedKernelPath: kernelPath,
        expectedCreatedAtMs: createdAtMs,
        managedRoots: [root],
        platform: "win32",
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "fake-siyuan-kernel.exe",
            executablePath: fakeExePath,
            creationTimeMs: createdAtMs,
            commandLine: `"${fakeExePath}" serve --workspace "${ws}" --port ${port}`,
        }),
    });
    assert.equal(fakeExeCheck.owned, false);
    assert.match(fakeExeCheck.reason, /executable_mismatch/);
});

test("正例：完整校验通过时允许复用热更与安全终止", async () => {
    const root = makeSandboxTempRoot();
    const ws = path.join(root, "stage-ws-ok");
    const port = 46919;
    const pid = 66778;
    const kernelPath = KERNEL_PATH;
    const createdAtMs = 1764000000000;
    seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });

    let killCalls = 0;
    let copyCalls = 0;
    const okDeps = {
        managedRoots: [root],
        allowExactManagedRoot: false,
        platform: "win32",
        isPidAliveFn: () => true,
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs,
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --wd "${path.dirname(path.dirname(kernelPath))}" --port ${port} --lang zh-CN`,
        }),
        killFn: () => { killCalls += 1; },
        copyDistFn: () => { copyCalls += 1; },
    };

    const parsed = parseKernelCommandLineArgs(`"${kernelPath}" serve --workspace "${ws}" --port=${port}`);
    assert.deepEqual(parsed.workspaces, [ws]);
    assert.deepEqual(parsed.ports, [String(port)]);

    const reused = await tryReuseStageInstance({ workspace: ws, port }, okDeps);
    assert.equal(reused.reused, true);
    assert.equal(copyCalls, 1);

    const stopped = stopRunningInstance(ws, okDeps);
    assert.equal(stopped.stopped, true);
    assert.equal(stopped.refused, false);
    assert.equal(killCalls, 1);
});

test("负例：marker 与 session 的 PID、kernelPath、port、processCreationDate 冲突均 fail-closed", async () => {
    const root = makeSandboxTempRoot();
    const port = 46919;
    const pid = 77881;
    const kernelPath = KERNEL_PATH;
    const otherKernelPath = OTHER_KERNEL_PATH;
    const createdAtMs = 1764000000000;

    const makeMockDeps = (ws) => {
        const state = { killCalls: 0, copyCalls: 0 };
        return {
            state,
            deps: {
                managedRoots: [root],
                allowExactManagedRoot: false,
                platform: "win32",
                isPidAliveFn: () => true,
                portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
                processInspectorFn: () => ({
                    pid,
                    name: "SiYuan-Kernel.exe",
                    executablePath: kernelPath,
                    creationTimeMs: createdAtMs,
                    processCreationDate: new Date(createdAtMs).toISOString(),
                    commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
                }),
                killFn: () => { state.killCalls += 1; },
                copyDistFn: () => { state.copyCalls += 1; },
            },
        };
    };

    // 1. marker.kernelPid 与 session.pid 冲突
    {
        const ws = path.join(root, "ws-pid-conflict");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const markerPath = path.join(ws, OWNER_MARKER_FILE);
        const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        marker.kernelPid = pid + 10;
        fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2));
        const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

        const { state, deps } = makeMockDeps(ws);
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /marker_session_pid_mismatch/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(state.killCalls, 0);
        await assert.rejects(tryReuseStageInstance({ workspace: ws, port }, deps), /拒绝复用/);
        assert.equal(state.copyCalls, 0);
    }

    // 2. marker.kernelPath 与 session.kernelPath 冲突
    {
        const ws = path.join(root, "ws-kernel-conflict");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const markerPath = path.join(ws, OWNER_MARKER_FILE);
        const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        marker.kernelPath = otherKernelPath;
        fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2));
        const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

        const { state, deps } = makeMockDeps(ws);
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /marker_session_kernel_path_mismatch/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(state.killCalls, 0);
        await assert.rejects(tryReuseStageInstance({ workspace: ws, port }, deps), /拒绝复用/);
        assert.equal(state.copyCalls, 0);
    }

    // 3. marker.port 与 session.port 冲突
    {
        const ws = path.join(root, "ws-port-conflict");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const markerPath = path.join(ws, OWNER_MARKER_FILE);
        const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        marker.port = port + 1;
        fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2));
        const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

        const { state, deps } = makeMockDeps(ws);
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /marker_session_port_mismatch/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(state.killCalls, 0);
    }

    // 4. marker.processCreationDate 与 session.processCreationDate 冲突
    {
        const ws = path.join(root, "ws-date-conflict");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const markerPath = path.join(ws, OWNER_MARKER_FILE);
        const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        marker.kernelCreatedAtMs = createdAtMs + 500;
        marker.processCreationDate = new Date(createdAtMs + 500).toISOString();
        fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2));
        const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

        const { state, deps } = makeMockDeps(ws);
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /marker_session_creation_time_mismatch/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(state.killCalls, 0);
    }
});

test("负例：session 或 marker 缺失 kernelPath、或仅给文件名时一律 fail-closed 拒绝", async () => {
    const root = makeSandboxTempRoot();
    const port = 46919;
    const pid = 77882;
    const kernelPath = KERNEL_PATH;
    const createdAtMs = 1764000000000;

    // 1. session 缺失 kernelPath
    {
        const ws = path.join(root, "ws-session-no-kernel");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const sessionPath = path.join(ws, "stage-session.json");
        const session = JSON.parse(fs.readFileSync(sessionPath, "utf8"));
        session.kernelPath = "";
        fs.writeFileSync(sessionPath, JSON.stringify(session, null, 2));

        let killCalls = 0;
        let copyCalls = 0;
        const deps = {
            managedRoots: [root],
            allowExactManagedRoot: false,
            platform: "win32",
            isPidAliveFn: () => true,
            portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
            processInspectorFn: () => ({
                pid,
                name: "SiYuan-Kernel.exe",
                executablePath: kernelPath,
                creationTimeMs: createdAtMs,
                commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
            }),
            killFn: () => { killCalls += 1; },
            copyDistFn: () => { copyCalls += 1; },
        };
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /missing_or_invalid_session_kernel_path/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(killCalls, 0);
        await assert.rejects(tryReuseStageInstance({ workspace: ws, port }, deps), /拒绝复用/);
        assert.equal(copyCalls, 0);
    }

    // 2. marker 缺失 kernelPath
    {
        const ws = path.join(root, "ws-marker-no-kernel");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const markerPath = path.join(ws, OWNER_MARKER_FILE);
        const marker = JSON.parse(fs.readFileSync(markerPath, "utf8"));
        delete marker.kernelPath;
        fs.writeFileSync(markerPath, JSON.stringify(marker, null, 2));
        const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

        let killCalls = 0;
        const deps = {
            managedRoots: [root],
            allowExactManagedRoot: false,
            platform: "win32",
            isPidAliveFn: () => true,
            portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
            processInspectorFn: () => ({
                pid,
                name: "SiYuan-Kernel.exe",
                executablePath: kernelPath,
                creationTimeMs: createdAtMs,
                commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
            }),
            killFn: () => { killCalls += 1; },
        };
        const ownership = verifyStageProcessOwnership(pid, ws, session, deps);
        assert.equal(ownership.owned, false);
        assert.match(ownership.reason, /missing_or_invalid_marker_kernel_path/);
        assert.equal(stopRunningInstance(ws, deps).refused, true);
        assert.equal(killCalls, 0);
    }

    // 3. verifyOwnedKernelProcess 缺失 expectedKernelPath 或只传文件名禁止退化为仅验 basename
    {
        const ws = path.join(root, "ws-direct-no-kernel");
        fs.mkdirSync(ws, { recursive: true });
        for (const badExpected of ["", "SiYuan-Kernel.exe"]) {
            const res = verifyOwnedKernelProcess({
                pid,
                expectedPort: port,
                expectedWorkspace: ws,
                expectedKernelPath: badExpected,
                expectedCreatedAtMs: createdAtMs,
                managedRoots: [root],
                platform: "win32",
                portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
                processInspectorFn: () => ({
                    pid,
                    name: "SiYuan-Kernel.exe",
                    executablePath: kernelPath,
                    creationTimeMs: createdAtMs,
                    commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
                }),
            });
            assert.equal(res.owned, false);
            assert.match(res.reason, /missing_or_invalid_expected_kernel_path/);
        }
    }
});

test("负例：移除 2000ms 容差，OS 启动时间晚 1500ms（及 1ms）即判 PID 复用拒绝", async () => {
    const root = makeSandboxTempRoot();
    const ws = path.join(root, "ws-1500ms-drift");
    const port = 46919;
    const pid = 77883;
    const kernelPath = KERNEL_PATH;
    const createdAtMs = 1764000000000;
    seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
    const session = JSON.parse(fs.readFileSync(path.join(ws, "stage-session.json"), "utf8"));

    let killCalls = 0;
    let copyCalls = 0;
    const deps1500 = {
        managedRoots: [root],
        allowExactManagedRoot: false,
        platform: "win32",
        isPidAliveFn: () => true,
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs + 1500,
            processCreationDate: new Date(createdAtMs + 1500).toISOString(),
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
        }),
        killFn: () => { killCalls += 1; },
        copyDistFn: () => { copyCalls += 1; },
    };

    const ownership = verifyStageProcessOwnership(pid, ws, session, deps1500);
    assert.equal(ownership.owned, false);
    assert.match(ownership.reason, /creation_time_mismatch_pid_reused/);
    assert.equal(stopRunningInstance(ws, deps1500).refused, true);
    assert.equal(killCalls, 0);
    await assert.rejects(tryReuseStageInstance({ workspace: ws, port }, deps1500), /creation_time_mismatch_pid_reused/);
    assert.equal(copyCalls, 0);

    const check1ms = verifyOwnedKernelProcess({
        pid,
        expectedPort: port,
        expectedWorkspace: ws,
        expectedKernelPath: kernelPath,
        expectedCreatedAtMs: createdAtMs,
        managedRoots: [root],
        platform: "win32",
        portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
        processInspectorFn: () => ({
            pid,
            name: "SiYuan-Kernel.exe",
            executablePath: kernelPath,
            creationTimeMs: createdAtMs + 1,
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
        }),
    });
    assert.equal(check1ms.owned, false);
    assert.match(check1ms.reason, /creation_time_mismatch_pid_reused/);
});

test("负例：工作区与 marker 合法但内部 data/plugins、data/storage/petal 或预存子树为越界 junction → copyPluginDist 拒绝且 0 写 0 删", async () => {
    const root = makeSandboxTempRoot();
    const fakeDist = path.join(root, "fake-dist");
    fs.mkdirSync(fakeDist, { recursive: true });
    fs.writeFileSync(path.join(fakeDist, "index.js"), "console.log('dist');\n");
    fs.writeFileSync(path.join(fakeDist, "plugin.json"), JSON.stringify({
        name: "siyuan-glean",
        version: "1.4.11",
        displayName: { "zh-CN": "小驴拾遗" },
    }));

    const port = 46919;
    const pid = 77884;
    const kernelPath = KERNEL_PATH;
    const createdAtMs = 1764000000000;

    // Case 1: data/plugins 是指向沙箱外目录的 junction
    {
        const outsideDir = path.join(root, "outside-plugins");
        const sentinelDir = path.join(outsideDir, "siyuan-glean");
        fs.mkdirSync(sentinelDir, { recursive: true });
        fs.writeFileSync(path.join(sentinelDir, "sentinel.txt"), "keep-me");

        const ws = path.join(root, "ws-plugins-junction");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        fs.mkdirSync(path.join(ws, "data", "storage", "petal"), { recursive: true });
        fs.symlinkSync(outsideDir, path.join(ws, "data", "plugins"), "junction");

        assert.throws(
            () => copyPluginDist(ws, { managedRoots: [root], distDir: fakeDist }),
            /SANDBOX-SECURITY/,
        );
        await assert.rejects(
            tryReuseStageInstance({ workspace: ws, port }, {
                managedRoots: [root],
                allowExactManagedRoot: false,
                platform: "win32",
                isPidAliveFn: () => true,
                portProbeFn: () => `  TCP    127.0.0.1:${port}    0.0.0.0:0    LISTENING    ${pid}\n`,
                processInspectorFn: () => ({
                    pid,
                    name: "SiYuan-Kernel.exe",
                    executablePath: kernelPath,
                    creationTimeMs: createdAtMs,
                    commandLine: `"${kernelPath}" serve --workspace "${ws}" --port ${port}`,
                }),
                distDir: fakeDist,
            }),
            /SANDBOX-SECURITY/,
        );
        assert.equal(fs.readFileSync(path.join(sentinelDir, "sentinel.txt"), "utf8"), "keep-me");
        assert.equal(fs.existsSync(path.join(sentinelDir, "index.js")), false, "外部 junction 目标严禁写入任何文件");
        assert.equal(fs.existsSync(path.join(ws, "data", "storage", "petal", "petals.json")), false, "拒绝时 petals.json 也应 0 写入");
    }

    // Case 2: data/storage/petal 是指向沙箱外目录的 junction（data/plugins 合法也应 0 写 0 删）
    {
        const outsidePetal = path.join(root, "outside-petal");
        fs.mkdirSync(outsidePetal, { recursive: true });
        fs.writeFileSync(path.join(outsidePetal, "petals.json"), "{\"keep\":true}");

        const ws = path.join(root, "ws-petal-junction");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        fs.mkdirSync(path.join(ws, "data", "plugins", "siyuan-glean"), { recursive: true });
        fs.writeFileSync(path.join(ws, "data", "plugins", "siyuan-glean", "old.txt"), "unchanged");
        fs.mkdirSync(path.join(ws, "data", "storage"), { recursive: true });
        fs.symlinkSync(outsidePetal, path.join(ws, "data", "storage", "petal"), "junction");

        assert.throws(
            () => copyPluginDist(ws, { managedRoots: [root], distDir: fakeDist }),
            /SANDBOX-SECURITY/,
        );
        assert.equal(fs.readFileSync(path.join(outsidePetal, "petals.json"), "utf8"), "{\"keep\":true}");
        assert.equal(fs.existsSync(path.join(ws, "data", "plugins", "siyuan-glean", "index.js")), false, "前置校验失败时 plugins 目标不得被写入");
        assert.equal(fs.readFileSync(path.join(ws, "data", "plugins", "siyuan-glean", "old.txt"), "utf8"), "unchanged");
    }

    // Case 3: 已存在目标目录内部嵌套子树包含越界 junction
    {
        const outsideNested = path.join(root, "outside-nested");
        fs.mkdirSync(outsideNested, { recursive: true });
        fs.writeFileSync(path.join(outsideNested, "keep.txt"), "intact");

        const ws = path.join(root, "ws-subtree-junction");
        seedStageWorkspace(ws, { port, pid, kernelPath, createdAtMs, managedRoots: [root] });
        const targetDir = path.join(ws, "data", "plugins", "siyuan-glean");
        fs.mkdirSync(targetDir, { recursive: true });
        fs.symlinkSync(outsideNested, path.join(targetDir, "i18n"), "junction");

        assert.throws(
            () => assertSafeManagedTargetPath(targetDir, ws),
            /SANDBOX-SECURITY/,
        );
        assert.throws(
            () => copyPluginDist(ws, { managedRoots: [root], distDir: fakeDist }),
            /SANDBOX-SECURITY/,
        );
        assert.equal(fs.readFileSync(path.join(outsideNested, "keep.txt"), "utf8"), "intact");
    }
});

test("正例：合法受管目标路径允许 copyPluginDist 落盘", () => {
    const root = makeSandboxTempRoot();
    const fakeDist = path.join(root, "ok-dist");
    fs.mkdirSync(fakeDist, { recursive: true });
    fs.writeFileSync(path.join(fakeDist, "index.js"), "console.log('ok');\n");
    fs.writeFileSync(path.join(fakeDist, "plugin.json"), JSON.stringify({
        name: "siyuan-glean",
        version: "1.4.11",
        displayName: { "zh-CN": "小驴拾遗" },
    }));

    const ws = path.join(root, "ws-copy-ok");
    seedStageWorkspace(ws, { managedRoots: [root] });
    copyPluginDist(ws, { managedRoots: [root], distDir: fakeDist });

    assert.equal(fs.readFileSync(path.join(ws, "data", "plugins", "siyuan-glean", "index.js"), "utf8"), "console.log('ok');\n");
    const petals = JSON.parse(fs.readFileSync(path.join(ws, "data", "storage", "petal", "petals.json"), "utf8"));
    assert.equal(petals[0].name, "siyuan-glean");
    assert.equal(petals[0].enabled, true);
});
