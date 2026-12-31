import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const root = path.resolve(import.meta.dirname, "..");
const read = (rel: string) => fs.readFileSync(path.join(root, rel), "utf8");

function transpileCjs(source: string): Record<string, any> {
    const js = ts.transpileModule(source, {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const module = { exports: {} as Record<string, any> };
    const run = new Function("module", "exports", js);
    run(module, module.exports);
    return module.exports;
}

function loadLvHttp() {
    return transpileCjs(read("src/libs/core/lv-http.ts")) as {
        fetchWithTimeout: (...args: any[]) => Promise<any>;
        isLvFetchTimeoutError: (error: unknown) => boolean;
    };
}

function loadClientTimeouts() {
    const source = read("src/api/client.ts");
    const sf = ts.createSourceFile("client.ts", source, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS);
    const picked = sf.statements.filter((statement) => {
        if (ts.isVariableStatement(statement)) {
            return statement.getText(sf).startsWith("export const GLEAN_ASSET_CHECK_TIMEOUT_MS");
        }
        if (ts.isFunctionDeclaration(statement)) {
            return statement.name?.text === "checkSiyuanAssetExists" || statement.name?.text === "readSiyuanCommentSettings";
        }
        return false;
    });
    assert.equal(picked.length, 3, "应能定位超时常量、checkSiyuanAssetExists 与 readSiyuanCommentSettings 源码");
    const js = ts.transpileModule(picked.map((statement) => statement.getText(sf)).join("\n"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    const lvHttp = loadLvHttp();
    const module = { exports: {} as Record<string, any> };
    const run = new Function("module", "exports", "fetchWithTimeout", "isLvFetchTimeoutError", js);
    run(module, module.exports, lvHttp.fetchWithTimeout, lvHttp.isLvFetchTimeoutError);
    return module.exports as {
        GLEAN_ASSET_CHECK_TIMEOUT_MS: number;
        checkSiyuanAssetExists: (target: string, options?: any) => Promise<boolean | null>;
        readSiyuanCommentSettings: () => Promise<Record<string, unknown> | null>;
    };
}

test("T-W2-16 glean: checkSiyuanAssetExists 默认有超时并 abort 底层 fetch", async () => {
    const { checkSiyuanAssetExists, GLEAN_ASSET_CHECK_TIMEOUT_MS } = loadClientTimeouts();
    assert.ok(GLEAN_ASSET_CHECK_TIMEOUT_MS > 0);
    let aborted = false;
    let capturedSignal: AbortSignal | null = null;
    const hangingFetch = ((_url: string, init?: RequestInit) => {
        capturedSignal = init?.signal ?? null;
        return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () => {
                aborted = true;
                reject(Object.assign(new Error("aborted"), { name: "AbortError" }));
            });
        });
    }) as typeof fetch;
    const started = Date.now();
    const result = await checkSiyuanAssetExists("assets/dead-link.png", { fetchImpl: hangingFetch, timeoutMs: 20 });
    assert.equal(result, null, "超时按未知处理，不误报存在/缺失");
    assert.equal(aborted, true, "超时必须 abort 底层 fetch");
    assert.ok(capturedSignal instanceof AbortSignal);
    assert.ok(Date.now() - started < 1000);

    const exists = await checkSiyuanAssetExists("assets/ok.png", {
        timeoutMs: 1000,
        fetchImpl: (async () => new Response(JSON.stringify({ code: 0 }), {
            status: 200,
            headers: { "content-type": "application/json" },
        })) as typeof fetch,
    });
    assert.equal(exists, true);
    const missing = await checkSiyuanAssetExists("assets/missing.png", {
        timeoutMs: 1000,
        fetchImpl: (async () => new Response("missing", { status: 404 })) as typeof fetch,
    });
    assert.equal(missing, false);
});

test("T-W2-16 glean: 可收口 fetch 超时复用 lv-http 共享原语", () => {
    const client = read("src/api/client.ts");
    assert.match(client, /import \{ fetchWithTimeout \} from "\.\.\/libs\/core\/lv-http"/);
    assert.match(client, /fetchWithTimeout\("\/api\/file\/getFile"/);

    const storage = read("src/api/plugin-storage.ts");
    assert.match(storage, /fetchWithTimeout\(GET_FILE_ROUTE/);
    assert.doesNotMatch(storage, /new AbortController\(\)/);

    const deadLink = read("src/services/dead-link-audit-service.ts");
    assert.match(deadLink, /createLinkedTimeoutSignal\(null, 8000\)/);
    assert.match(deadLink, /linked\.cleanup\(\)/);
    assert.doesNotMatch(deadLink, /new AbortController\(\)/);
});
test("T-W2-16 glean: readSiyuanCommentSettings 3s 超时返回 null 并 abort signal", async (context) => {
    const { readSiyuanCommentSettings } = loadClientTimeouts();
    const prevFetch = globalThis.fetch;
    context.mock.timers.enable({ apis: ["setTimeout"] });
    let capturedSignal: AbortSignal | null = null;
    globalThis.fetch = ((_url: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal ?? null;
        return new Promise<Response>(() => {});
    }) as typeof fetch;
    try {
        const pending = readSiyuanCommentSettings();
        await context.mock.timers.tick(3010);
        assert.equal(await pending, null);
        assert.ok(capturedSignal instanceof AbortSignal);
        assert.equal(capturedSignal!.aborted, true);
    } finally {
        globalThis.fetch = prevFetch;
        context.mock.timers.reset();
    }
});

test("T-W2-16 glean: 所有 window.open(_blank) 都带 noopener,noreferrer", () => {
    const offenders: string[] = [];
    const files: string[] = [];
    function walk(dir: string) {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) walk(full);
            else if (/\.(svelte|ts)$/.test(entry.name)) files.push(full);
        }
    }
    walk(path.join(root, "src"));
    for (const file of files) {
        const source = fs.readFileSync(file, "utf8");
        source.split(/\r?\n/).forEach((line, index) => {
            if (!/window\.open\(/.test(line)) return;
            if (!/["']_blank["']/.test(line)) return;
            const match = line.match(/window\.open\(([\s\S]*)\)/);
            const args = match?.[1] ?? "";
            if (!/noopener/.test(args) || !/noreferrer/.test(args)) {
                offenders.push(`${path.relative(root, file)}:${index + 1}: ${line.trim()}`);
            }
        });
    }
    assert.deepEqual(offenders, [], `window.open 外链缺少 noopener,noreferrer:\n${offenders.join("\n")}`);

    assert.match(read("src/ui/DockPanel.svelte"), /window\.open\(url, "_blank", "noopener,noreferrer"\)/);
    assert.match(read("src/ui/DockPanel.svelte"), /window\.open\(path\.startsWith\("\/"\) \? path : `\/\$\{path\}`, "_blank", "noopener,noreferrer"\)/);
    assert.match(read("src/ui/ResurfaceView.svelte"), /window\.open\(snapPath\.startsWith\("\/"\) \? snapPath : `\/\$\{snapPath\}`, "_blank", "noopener,noreferrer"\)/);
    assert.match(read("src/ui/WorkbenchPreview.svelte"), /window\.open\(snapPath\.startsWith\("\/"\) \? snapPath : `\/\$\{snapPath\}`, "_blank", "noopener,noreferrer"\)/);
    assert.match(read("src/ui/RoamingDrawerDialog.svelte"), /window\.open\(snap\.startsWith\("\/"\) \? snap : `\/\$\{snap\}`, "_blank", "noopener,noreferrer"\)/);
});
