import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { afterEach } from "node:test";
import {
    assertManagedSandboxWorkspace,
    parseKernelCommandLineArgs,
    safeRemoveManagedWorkspace,
    verifyOwnedKernelProcess,
    writeOwnerMarker,
} from "../scripts/lib/isolated-sandbox-guard.mjs";
import {
    stopRunningInstance,
    tryReuseStageInstance,
    verifyStageProcessOwnership,
} from "../scripts/launch-stage.mjs";

const tempDirs = [];

function makeSandboxTempRoot(prefix = "lv-glean-stage-guard-") {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
    tempDirs.push(dir);
    return dir;
}

function seedStageWorkspace(ws, { port = 46919, pid = 44556, kernelPath = "D:\\RJ\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe", createdAtMs = 1764000000000, managedRoots } = {}) {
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
    const kernelPath = "D:\\RJ\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe";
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
            executablePath: "C:\\Temp\\fake-siyuan-kernel.exe",
            creationTimeMs: createdAtMs,
            commandLine: `"C:\\Temp\\fake-siyuan-kernel.exe" serve --workspace "${ws}" --port ${port}`,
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
    const kernelPath = "D:\\RJ\\SiYuan\\resources\\kernel\\SiYuan-Kernel.exe";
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
            commandLine: `"${kernelPath}" serve --workspace "${ws}" --wd "D:\\RJ\\SiYuan\\resources" --port ${port} --lang zh-CN`,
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
