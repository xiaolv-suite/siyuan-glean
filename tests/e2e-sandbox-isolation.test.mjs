import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test, { afterEach } from "node:test";
import {
    assertSelfStartedSandboxOnly,
    findChromePidsForProfile,
    launchVerifiedSandboxBrowser,
    loadSharedSandbox,
    performEmergencyCleanup,
    runInVerifiedHermeticSandbox,
} from "../scripts/lib/hermetic-sandbox-runner.mjs";

const tempDirs = [];

function makeFakeRun(port = 32456) {
    const runDir = fs.mkdtempSync(path.join(os.tmpdir(), "lv-glean-sandbox-spec-"));
    tempDirs.push(runDir);
    const wsDir = path.join(runDir, "ws");
    const homeDir = path.join(runDir, "home");
    const tmpDir = path.join(runDir, "tmp");
    const browserProfileDir = path.join(runDir, "browser-profile");
    fs.mkdirSync(wsDir);
    fs.mkdirSync(homeDir);
    fs.mkdirSync(tmpDir);
    fs.mkdirSync(browserProfileDir);
    fs.writeFileSync(path.join(runDir, ".xiaolv-sandbox.json"), JSON.stringify({
        marker: "xiaolv-wave0-sandbox",
        runId: path.basename(runDir),
        port,
    }), "utf8");
    return {
        runId: path.basename(runDir),
        port,
        runDir,
        canonicalRealpath: fs.realpathSync(runDir),
        wsDir,
        homeDir,
        tmpDir,
        browserProfileDir,
        baseURL: `http://127.0.0.1:${port}`,
    };
}

afterEach(() => {
    for (const d of tempDirs.splice(0)) {
        try { fs.rmSync(d, { recursive: true, force: true }); } catch {}
    }
});

test("拒绝通过 --base/--token 或环境变量附着外部实例", () => {
    assert.throws(() => assertSelfStartedSandboxOnly({ argv: ["--base", "http://127.0.0.1:6806"], env: {} }), /SANDBOX-ONLY/);
    assert.throws(() => assertSelfStartedSandboxOnly({ argv: ["--token=abc"], env: {} }), /SANDBOX-ONLY/);
    assert.throws(() => assertSelfStartedSandboxOnly({ argv: [], env: { SIYUAN_BASE_URL: "http://127.0.0.1:6806" } }), /SANDBOX-ONLY/);
    assert.throws(() => assertSelfStartedSandboxOnly({ argv: [], env: { SIYUAN_TOKEN: "tok" } }), /SANDBOX-ONLY/);
    assert.doesNotThrow(() => assertSelfStartedSandboxOnly({ argv: [], env: {} }));
});

test("e2e-isolated.mjs 源码强制复用共享 hermetic-sandbox、CHROME_PATH、serviceWorkers:block 且不吞 ctx.close() 异常", () => {
    const src = fs.readFileSync(path.resolve(import.meta.dirname, "../scripts/e2e-isolated.mjs"), "utf8");
    assert.ok(src.includes("hermetic-sandbox-runner.mjs"), "必须接入 hermetic-sandbox-runner.mjs");
    assert.ok(src.includes("launchVerifiedSandboxBrowser"), "必须经 launchVerifiedSandboxBrowser 启动并校验浏览器 PID");
    assert.ok(!src.includes("chromium.launch("), "禁止回退未受管 chromium.launch");
    assert.ok(src.includes("markBrowserCloseError"), "关窗失败必须登记 markBrowserCloseError");
    assert.ok(src.includes("throw closeErr"), "关窗失败禁止被吞掉");
    assert.ok(src.includes("AggregateError"), "主体失败且关窗也失败时必须用 AggregateError 保留双错误");

    const runnerSrc = fs.readFileSync(path.resolve(import.meta.dirname, "../scripts/lib/hermetic-sandbox-runner.mjs"), "utf8");
    assert.ok(runnerSrc.includes('serviceWorkers: "block"'), "必须启用 serviceWorkers: block 防思源原生 SW 竞态");
    assert.ok(runnerSrc.includes("executablePath: shared.CHROME_PATH"), "必须只使用共享 CHROME_PATH");
    assert.ok(runnerSrc.includes("run.browserProfileDir"), "必须使用沙箱 browserProfileDir");
    assert.ok(runnerSrc.includes("browserRegistrationComplete"), "必须校验完整浏览器 PID 登记标记");
});

test("负例：端口被外部进程占用中止时，零连接/零HTTP退出请求/零强杀", async () => {
    const fakeRun = makeFakeRun(32457);
    let stopCalls = 0;
    let waitCalls = 0;
    const shared = {
        assertValidPort: () => {},
        getListeningPids: () => new Set([99999]),
        captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
        assertHostUnchanged: () => ({ ok: true }),
        createSandboxRun: () => fakeRun,
        startIsolatedKernel: async () => {
            throw new Error("[SANDBOX-PORT-OCCUPIED] Port 32457 already occupied");
        },
        cleanupVerifiedBrowserPids: async () => [],
        stopIsolatedKernel: async () => { stopCalls += 1; },
        inspectProcessIdentity: () => null,
        waitForPortFree: async () => { waitCalls += 1; return true; },
        safeDeleteSandboxRun: () => {
            fs.rmSync(fakeRun.runDir, { recursive: true, force: true });
            return true;
        },
        emergencyCleanupSandbox: () => ({}),
    };

    await assert.rejects(
        runInVerifiedHermeticSandbox({ port: 32457, shared, registerSignals: false }, async () => {}),
        /SANDBOX-PORT-OCCUPIED/,
    );
    assert.equal(stopCalls, 0);
    assert.equal(waitCalls, 0);
});

test("负例：浏览器 PID 枚举失败或 0 PID / 漏登记 browserRegistrationComplete 时严禁 page.goto 且保留沙箱目录", async () => {
    assert.throws(
        () => findChromePidsForProfile("C:\\tmp\\profile-x", {
            execSyncFn: () => { throw new Error("CIM probe unavailable"); },
        }),
        /SANDBOX-BROWSER-PROBE-FAILED/,
    );

    // Case A: 0 PID 发现 -> launchVerifiedSandboxBrowser 先关闭已创建 ctx 后再抛出，绝不泄漏句柄或导航
    const fakeRunA = makeFakeRun(32458);
    let gotoAttempted = false;
    let ctxCloseCountA = 0;
    let unverifiedReason = "";
    let registrationCompleted = false;
    await assert.rejects(
        launchVerifiedSandboxBrowser({
            run: fakeRunA,
            shared: { CHROME_PATH: process.execPath },
            chromium: {
                launchPersistentContext: async () => ({
                    close: async () => { ctxCloseCountA += 1; },
                    newPage: async () => ({ goto: async () => { gotoAttempted = true; } }),
                }),
            },
            markBrowserLaunchStarted: () => {},
            markBrowserRegistrationComplete: () => { registrationCompleted = true; },
            markBrowserUnverified: (r) => { unverifiedReason = r; },
            markBrowserCloseError: () => {},
            registerBrowserPid: () => {},
            findPids: () => ({ allPids: [], mainPids: [] }),
        }),
        /SANDBOX-BROWSER-UNVERIFIED/,
    );
    assert.equal(ctxCloseCountA, 1, "0 PID 时必须关闭已创建的 ctx，绝不泄漏 Chrome 进程");
    assert.equal(gotoAttempted, false, "0 PID 时严禁执行任何 page.goto");
    assert.equal(registrationCompleted, false);
    assert.match(unverifiedReason, /browser_main_pid_unverified/);

    // Case A2: 上下文已创建但 findPids 探针抛错 -> 必须先关闭 ctx，不登记也不导航
    let ctxCloseCountProbe = 0;
    let unverifiedProbeReason = "";
    await assert.rejects(
        launchVerifiedSandboxBrowser({
            run: fakeRunA,
            shared: { CHROME_PATH: process.execPath },
            chromium: {
                launchPersistentContext: async () => ({
                    close: async () => { ctxCloseCountProbe += 1; },
                    newPage: async () => ({ goto: async () => { gotoAttempted = true; } }),
                }),
            },
            markBrowserLaunchStarted: () => {},
            markBrowserRegistrationComplete: () => { registrationCompleted = true; },
            markBrowserUnverified: (r) => { unverifiedProbeReason = r; },
            markBrowserCloseError: () => {},
            registerBrowserPid: () => { throw new Error("should not register"); },
            findPids: () => { throw new Error("[SANDBOX-BROWSER-PROBE-FAILED] probe crashed"); },
        }),
        /SANDBOX-BROWSER-PROBE-FAILED/,
    );
    assert.equal(ctxCloseCountProbe, 1, "PID 探针抛错时必须关闭已创建的 ctx");
    assert.match(unverifiedProbeReason, /SANDBOX-BROWSER-PROBE-FAILED/);

    // Case A3: 上下文已创建、PID 登记拒绝且 ctx.close() 也失败 -> 记录 markBrowserCloseError 并抛 AggregateError 保留双错
    let ctxCloseErrRecorded = null;
    await assert.rejects(
        launchVerifiedSandboxBrowser({
            run: fakeRunA,
            shared: { CHROME_PATH: process.execPath },
            chromium: {
                launchPersistentContext: async () => ({
                    close: async () => { throw new Error("close pipe broken"); },
                    newPage: async () => ({ goto: async () => { gotoAttempted = true; } }),
                }),
            },
            markBrowserLaunchStarted: () => {},
            markBrowserRegistrationComplete: () => { registrationCompleted = true; },
            markBrowserUnverified: () => {},
            markBrowserCloseError: (err) => { ctxCloseErrRecorded = err; },
            registerBrowserPid: () => { throw new Error("[SANDBOX-BROWSER-UNVERIFIED] ownership rejected"); },
            findPids: () => ({ allPids: [9101], mainPids: [9101] }),
        }),
        (err) => {
            assert.ok(err instanceof AggregateError, "登记失败且 ctx.close() 失败必须抛出 AggregateError");
            assert.equal(err.errors.length, 2);
            assert.match(err.errors[0].message, /ownership rejected/);
            assert.match(err.errors[1].message, /close pipe broken/);
            return true;
        },
    );
    assert.match(String(ctxCloseErrRecorded), /close pipe broken/);
    assert.equal(gotoAttempted, false);
    assert.equal(registrationCompleted, false);

    // Case B: 已登记 1 个 PID 但未完成 browserRegistrationComplete（漏登记）-> 保留沙箱目录并抛非零错误
    let deletedCount = 0;
    const sharedB = {
        assertValidPort: () => {},
        getListeningPids: () => new Set(),
        captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
        assertHostUnchanged: () => ({ ok: true }),
        createSandboxRun: () => fakeRunA,
        startIsolatedKernel: async ({ onSpawn }) => {
            const info = { child: null, pid: 55501, port: 32458, expectedMarker: { kernelPid: 55501 } };
            onSpawn?.(info);
            return info;
        },
        cleanupVerifiedBrowserPids: async () => [{ pid: 77701, released: true }],
        stopIsolatedKernel: async () => ({ httpExitSent: true, probeError: null }),
        inspectProcessIdentity: (pid) => (pid === 77701 ? { pid: 77701, name: "chrome.exe", creationTimeMs: 1000 } : null),
        verifyBrowserProcessOwnership: () => ({ owned: true, reason: "verified" }),
        waitForPortFree: async () => true,
        safeDeleteSandboxRun: () => { deletedCount += 1; return true; },
        emergencyCleanupSandbox: () => ({}),
    };

    await assert.rejects(
        runInVerifiedHermeticSandbox({ port: 32458, shared: sharedB, registerSignals: false, releaseWaitMs: 50 }, async ({ markBrowserLaunchStarted, registerBrowserPid }) => {
            markBrowserLaunchStarted();
            registerBrowserPid(77701);
            // 故意不调用 markBrowserRegistrationComplete()
        }),
        /Browser PID registration incomplete/,
    );
    assert.equal(deletedCount, 0, "漏登记 browserRegistrationComplete 时绝不能删除沙箱目录");
    assert.equal(fs.existsSync(fakeRunA.runDir), true);
    assert.equal(fs.existsSync(path.join(fakeRunA.runDir, ".xiaolv-sandbox.json")), true);
});

test("负例：浏览器归属校验失败或 ctx.close() 关窗失败时严格保留沙箱目录与 marker 并抛错", async () => {
    // Case A: 归属校验拒绝
    const runA = makeFakeRun(32461);
    let deletedA = 0;
    const sharedA = {
        assertValidPort: () => {},
        getListeningPids: () => new Set(),
        captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
        assertHostUnchanged: () => ({ ok: true }),
        createSandboxRun: () => runA,
        startIsolatedKernel: async ({ onSpawn }) => {
            const info = { child: null, pid: 55502, port: 32461, expectedMarker: { kernelPid: 55502 } };
            onSpawn?.(info);
            return info;
        },
        cleanupVerifiedBrowserPids: async () => [],
        stopIsolatedKernel: async () => ({ httpExitSent: true, probeError: null }),
        inspectProcessIdentity: (pid) => (pid === 77777 ? { pid: 77777, name: "chrome.exe", creationTimeMs: 1000 } : null),
        verifyBrowserProcessOwnership: () => ({ owned: false, reason: "browser_user_data_dir_mismatch" }),
        waitForPortFree: async () => true,
        safeDeleteSandboxRun: () => { deletedA += 1; return true; },
        emergencyCleanupSandbox: () => ({}),
    };

    await assert.rejects(
        runInVerifiedHermeticSandbox({ port: 32461, shared: sharedA, registerSignals: false, releaseWaitMs: 50 }, async ({ markBrowserLaunchStarted, registerBrowserPid }) => {
            markBrowserLaunchStarted();
            registerBrowserPid(77777);
        }),
        /SANDBOX-BROWSER-UNVERIFIED/,
    );
    assert.equal(deletedA, 0);
    assert.equal(fs.existsSync(runA.runDir), true);
    assert.equal(fs.existsSync(path.join(runA.runDir, ".xiaolv-sandbox.json")), true);

    // Case B: ctx.close() 关窗失败
    const runB = makeFakeRun(32462);
    let deletedB = 0;
    const sharedB = {
        ...sharedA,
        createSandboxRun: () => runB,
        startIsolatedKernel: async ({ onSpawn }) => {
            const info = { child: null, pid: 55503, port: 32462, expectedMarker: { kernelPid: 55503 } };
            onSpawn?.(info);
            return info;
        },
        inspectProcessIdentity: (pid) => (pid === 88888 ? { pid: 88888, name: "chrome.exe", creationTimeMs: 1000 } : null),
        verifyBrowserProcessOwnership: () => ({ owned: true, reason: "verified" }),
        cleanupVerifiedBrowserPids: async () => [{ pid: 88888, released: true }],
        safeDeleteSandboxRun: () => { deletedB += 1; return true; },
    };

    await assert.rejects(
        runInVerifiedHermeticSandbox({ port: 32462, shared: sharedB, registerSignals: false, releaseWaitMs: 50 }, async ({ markBrowserLaunchStarted, registerBrowserPid, markBrowserRegistrationComplete, markBrowserCloseError }) => {
            markBrowserLaunchStarted();
            registerBrowserPid(88888);
            markBrowserRegistrationComplete();
            markBrowserCloseError(new Error("Target page, context or browser has been closed"));
        }),
        /Browser context close failed/,
    );
    assert.equal(deletedB, 0);
    assert.equal(fs.existsSync(runB.runDir), true);
    assert.equal(fs.existsSync(path.join(runB.runDir, ".xiaolv-sandbox.json")), true);
});

test("负例：浏览器启动期间触发信号中断 (SIGINT / emergencyCleanup)，只停核不删沙箱目录与 marker", async () => {
    const realShared = await loadSharedSandbox();
    const run = makeFakeRun(32463);
    const emergencyReports = [];
    const exitCodes = [];
    let emergencyCalledWith = null;
    let deletedCount = 0;

    const wrappedShared = {
        ...realShared,
        assertValidPort: () => {},
        getListeningPids: () => new Set(),
        captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
        assertHostUnchanged: () => ({ ok: true }),
        createSandboxRun: () => run,
        startIsolatedKernel: async ({ onSpawn }) => {
            const info = {
                child: null,
                pid: 66601,
                port: 32463,
                expectedMarker: { kernelPid: 66601, kernelCreatedAtMs: null },
            };
            onSpawn?.(info);
            return info;
        },
        cleanupVerifiedBrowserPids: async () => [],
        stopIsolatedKernel: async () => ({ httpExitSent: true, probeError: null }),
        inspectProcessIdentity: () => null,
        waitForPortFree: async () => true,
        emergencyCleanupSandbox: (args) => {
            emergencyCalledWith = args;
            return realShared.emergencyCleanupSandbox(args);
        },
        safeDeleteSandboxRun: () => {
            deletedCount += 1;
            fs.rmSync(run.runDir, { recursive: true, force: true });
            return true;
        },
    };

    await assert.rejects(
        runInVerifiedHermeticSandbox(
            {
                port: 32463,
                shared: wrappedShared,
                registerSignals: true,
                releaseWaitMs: 50,
                exitFn: (code) => exitCodes.push(code),
                onEmergencyCleanup: (rep) => emergencyReports.push(rep),
            },
            async ({ markBrowserLaunchStarted }) => {
                markBrowserLaunchStarted();
                process.emit("SIGINT", "SIGINT");
                throw new Error("interrupted during browser launch");
            },
        ),
        /interrupted during browser launch/,
    );

    assert.deepEqual(exitCodes, [130]);
    assert.equal(emergencyCalledWith?.run?.runDir, "");
    assert.equal(emergencyReports[0]?.browsersCleared, false);
    assert.equal(emergencyReports[0]?.dirDeleted, false);
    assert.equal(emergencyReports[0]?.preservedForDoctor, true);
    assert.equal(deletedCount, 0);
    assert.equal(fs.existsSync(run.runDir), true);
    assert.equal(fs.existsSync(path.join(run.runDir, ".xiaolv-sandbox.json")), true);

    const directOut = performEmergencyCleanup({
        shared: realShared,
        run,
        spawned: null,
        browserEntries: [],
        browserLaunchStarted: true,
        browserRegistrationComplete: false,
        releaseWaitMs: 50,
    });
    assert.equal(directOut.dirDeleted, false);
    assert.equal(directOut.preservedForDoctor, true);
    assert.equal(fs.existsSync(run.runDir), true);
});

test("负例：全 5 路信号/异常句柄 (SIGINT/SIGBREAK/SIGTERM/uncaughtException/unhandledRejection) 均执行 fail-closed 清退且不删凭据目录", async () => {
    const realShared = await loadSharedSandbox();
    const cases = [
        { event: "SIGINT", expectedExit: 130, throws: false },
        { event: "SIGBREAK", expectedExit: 131, throws: false },
        { event: "SIGTERM", expectedExit: 143, throws: false },
        { event: "uncaughtException", expectedExit: null, throws: true },
        { event: "unhandledRejection", expectedExit: null, throws: true },
    ];

    for (const c of cases) {
        const run = makeFakeRun(32465);
        const emergencyReports = [];
        const exitCodes = [];
        let deletedCount = 0;
        const capturedHandlers = new Map();

        const origOnce = process.once.bind(process);
        const origRemove = process.removeListener.bind(process);
        process.once = (ev, fn) => {
            if (["SIGINT", "SIGBREAK", "SIGTERM", "uncaughtException", "unhandledRejection"].includes(ev)) {
                capturedHandlers.set(ev, fn);
                return process;
            }
            return origOnce(ev, fn);
        };
        process.removeListener = (ev, fn) => {
            if (capturedHandlers.get(ev) === fn) {
                capturedHandlers.delete(ev);
                return process;
            }
            return origRemove(ev, fn);
        };

        const wrappedShared = {
            ...realShared,
            assertValidPort: () => {},
            getListeningPids: () => new Set(),
            captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
            assertHostUnchanged: () => ({ ok: true }),
            createSandboxRun: () => run,
            startIsolatedKernel: async ({ onSpawn }) => {
                const info = {
                    child: null,
                    pid: 66602,
                    port: 32465,
                    expectedMarker: { kernelPid: 66602, kernelCreatedAtMs: null },
                };
                onSpawn?.(info);
                return info;
            },
            cleanupVerifiedBrowserPids: async () => [],
            stopIsolatedKernel: async () => ({ httpExitSent: true, probeError: null }),
            inspectProcessIdentity: () => null,
            waitForPortFree: async () => true,
            emergencyCleanupSandbox: (args) => realShared.emergencyCleanupSandbox(args),
            safeDeleteSandboxRun: () => {
                deletedCount += 1;
                fs.rmSync(run.runDir, { recursive: true, force: true });
                return true;
            },
        };

        try {
            await assert.rejects(
                runInVerifiedHermeticSandbox(
                    {
                        port: 32465,
                        shared: wrappedShared,
                        registerSignals: true,
                        releaseWaitMs: 50,
                        exitFn: (code) => exitCodes.push(code),
                        onEmergencyCleanup: (rep) => emergencyReports.push(rep),
                    },
                    async ({ markBrowserLaunchStarted }) => {
                        markBrowserLaunchStarted();
                        const handler = capturedHandlers.get(c.event);
                        assert.equal(typeof handler, "function", `必须注册 ${c.event} 处理器`);
                        if (c.throws) {
                            assert.throws(() => handler(new Error(`boom-${c.event}`)), new RegExp(`boom-${c.event}`));
                        } else {
                            handler(c.event);
                        }
                        throw new Error(`aborted-${c.event}`);
                    },
                ),
                new RegExp(`aborted-${c.event}`),
            );
        } finally {
            process.once = origOnce;
            process.removeListener = origRemove;
        }

        if (c.expectedExit !== null) {
            assert.deepEqual(exitCodes, [c.expectedExit], `${c.event} 必须退出码 ${c.expectedExit}`);
        }
        assert.equal(emergencyReports.length, 1, `${c.event} 必须触发 emergencyCleanup`);
        assert.equal(emergencyReports[0]?.browsersCleared, false);
        assert.equal(emergencyReports[0]?.dirDeleted, false);
        assert.equal(emergencyReports[0]?.preservedForDoctor, true);
        assert.equal(deletedCount, 0, `${c.event} 中断期间绝不能删除沙箱目录`);
        assert.equal(fs.existsSync(run.runDir), true);
        assert.equal(fs.existsSync(path.join(run.runDir, ".xiaolv-sandbox.json")), true);
    }
});

test("正例：内核退出、端口空闲且浏览器 PID 登记并释放后安全清理沙箱目录", async () => {
    const run = makeFakeRun(32464);
    let deletedCount = 0;
    const shared = {
        assertValidPort: () => {},
        getListeningPids: () => new Set(),
        captureHostConfigHashes: () => ({ workspaceJson: "h1", portJson: "h2" }),
        assertHostUnchanged: () => ({ ok: true }),
        createSandboxRun: () => run,
        startIsolatedKernel: async ({ onSpawn }) => {
            const info = { child: null, pid: 33345, port: 32464, expectedMarker: { kernelPid: 33345 } };
            onSpawn?.(info);
            return info;
        },
        cleanupVerifiedBrowserPids: async () => [{ pid: 44455, released: true }],
        stopIsolatedKernel: async () => ({
            httpExitSent: true,
            skippedUnverifiedBarePid: false,
            skippedOnPreKillReverify: false,
            probeError: null,
        }),
        inspectProcessIdentity: (pid) => (pid === 44455 ? { pid: 44455, name: "chrome.exe", creationTimeMs: 1000 } : null),
        verifyBrowserProcessOwnership: () => ({ owned: true, reason: "verified" }),
        waitForPortFree: async () => true,
        safeDeleteSandboxRun: () => {
            deletedCount += 1;
            fs.rmSync(run.runDir, { recursive: true, force: true });
            return true;
        },
        emergencyCleanupSandbox: () => ({}),
    };

    const out = await runInVerifiedHermeticSandbox(
        { port: 32464, shared, registerSignals: false, releaseWaitMs: 50 },
        async ({ markBrowserLaunchStarted, registerBrowserPid, markBrowserRegistrationComplete }) => {
            markBrowserLaunchStarted();
            registerBrowserPid(44455);
            markBrowserRegistrationComplete();
            return 42;
        },
    );
    assert.equal(out.result, 42);
    assert.equal(deletedCount, 1);
    assert.equal(fs.existsSync(run.runDir), false);
});
