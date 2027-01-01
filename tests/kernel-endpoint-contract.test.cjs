const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { pathToFileURL } = require("node:url");

// T-W4-07 PR4：把插件对内核端点的假设钉在共享契约快照上。
// 本仓 tests/fixtures/siyuan-api-contract.json 是根仓共享契约
// rules/kernel-endpoint-contract.json（xiaolv-kernel-endpoint-contract/v1）的封条快照。
// 共享契约读取优先级：XIAOLV_KERNEL_CONTRACT_FILE > monorepo 根仓相对路径 > 仓内快照。
// 找到根仓 scripts/api-contract-probe.mjs 时直接复用根仓导出函数；独立 CI 无根仓
// checkout 时回退到 scripts/kernel-contract-probe.cjs 的同口径纯函数副本。

const ROOT = path.resolve(__dirname, "..");
const FIXTURE_PATH = path.join(ROOT, "tests/fixtures/siyuan-api-contract.json");
const localProbe = require("../scripts/kernel-contract-probe.cjs");
const fixture = localProbe.loadKernelEndpointContract(FIXTURE_PATH);
const byPath = new Map(fixture.endpoints.map((e) => [e.path, e]));

async function importRootProbeIfAvailable(contractPath) {
    if (path.basename(contractPath) !== "kernel-endpoint-contract.json") return null;
    const repoRoot = path.dirname(path.dirname(contractPath));
    const probePath = path.join(repoRoot, "scripts", "api-contract-probe.mjs");
    if (!fs.existsSync(probePath)) return null;
    try {
        const mod = await import(pathToFileURL(probePath).href);
        const required = [
            "loadKernelEndpointContract",
            "verifyKernelEndpointContract",
            "computeKernelContractSubsetSha256",
            "compareKernelContractWithSchema",
        ];
        if (required.every((name) => typeof mod[name] === "function")) {
            return { ...mod, sourcePath: probePath };
        }
    } catch {
        // 根仓探针不可用（例如依赖缺失）时回退到本地同口径副本，不阻断独立 CI。
    }
    return null;
}

const ready = (async () => {
    const sharedPath = localProbe.resolveKernelContractPath({ root: ROOT });
    const rootProbe = await importRootProbeIfAvailable(sharedPath);
    const probe = rootProbe || { ...localProbe, sourcePath: path.join(ROOT, "scripts/kernel-contract-probe.cjs") };
    const sharedContract = probe.loadKernelEndpointContract(sharedPath);
    return { sharedPath, probe, sharedContract };
})();

test("shared kernel endpoint contract snapshot conforms to root schema and seal", async () => {
    const { probe, sharedContract, sharedPath } = await ready;

    assert.equal(probe.verifyKernelEndpointContract(fixture).ok, true);
    assert.equal(fixture.schema, localProbe.KERNEL_ENDPOINT_CONTRACT_SCHEMA);
    assert.equal(fixture.source.repo, "siyuan-note/siyuan");
    assert.equal(fixture.source.kernelVersion, "3.9.0");
    assert.match(fixture.source.retrievedAt, /^\d{4}-\d{2}-\d{2}$/,
        "fixture 必须记录快照取回日期");
    assert.equal(fixture.promotedFrom.repo, "siyuan-speed-switch");
    assert.equal(fixture.promotedFrom.path, "tests/fixtures/siyuan-api-contract.json");
    assert.equal(fixture.endpoints.length, 39);
    assert.equal(fixture.nonKernel.length, 4);
    assert.equal(
        localProbe.computeKernelContractSubsetSha256(fixture.endpoints),
        fixture.source.subsetSha256,
        "fixture 被手改过；请用根仓 rules/kernel-endpoint-contract.json 同步快照");

    assert.ok(sharedPath);
    assert.equal(sharedContract.schema, localProbe.KERNEL_ENDPOINT_CONTRACT_SCHEMA);
    assert.equal(
        probe.computeKernelContractSubsetSha256(sharedContract.endpoints),
        sharedContract.source.subsetSha256,
        `${sharedPath} 的 subsetSha256 封条不一致`);
    assert.equal(sharedContract.source.subsetSha256, fixture.source.subsetSha256,
        `共享契约 ${sharedPath} 与本地快照漂移，请同步 tests/fixtures/siyuan-api-contract.json`);
    assert.deepEqual(sharedContract.endpoints, fixture.endpoints,
        "本地快照 endpoints 必须与共享契约逐字段一致");
    assert.deepEqual(sharedContract.nonKernel, fixture.nonKernel,
        "本地快照 nonKernel 必须与共享契约一致");

    // 防手改负向：篡改 endpoint 字段后封条校验失败
    const tampered = structuredClone(fixture);
    tampered.endpoints[0].method = "GET";
    const verdict = probe.verifyKernelEndpointContract(tampered);
    assert.equal(verdict.ok, false);
    assert.ok(verdict.issues.some((issue) => /fixture 被手改过/.test(issue)));
    assert.throws(
        () => probe.loadKernelEndpointContract(path.join(ROOT, "does-not-exist.json")),
        /ENOENT|no such file/i);
});

test("XIAOLV_KERNEL_CONTRACT_FILE override and local relative fallback resolve reproducibly", async () => {
    const configured = localProbe.resolveKernelContractPath({
        root: ROOT,
        env: { XIAOLV_KERNEL_CONTRACT_FILE: FIXTURE_PATH },
    });
    assert.equal(configured, FIXTURE_PATH);

    assert.throws(
        () => localProbe.resolveKernelContractPath({
            root: ROOT,
            env: { XIAOLV_KERNEL_CONTRACT_FILE: path.join(ROOT, "missing-kernel-contract.json") },
        }),
        /XIAOLV_KERNEL_CONTRACT_FILE/);

    const fallback = localProbe.resolveKernelContractPath({ root: ROOT, env: {} });
    assert.ok(fs.existsSync(fallback));
    assert.equal(localProbe.loadKernelEndpointContract(fallback).source.subsetSha256,
        fixture.source.subsetSha256);
});

// ── 共享契约 ↔ 3.9/4.0 上游 schema 字段级 diff ──
function shapeToSchema(shape) {
    if (!shape || typeof shape !== "object") return { type: "string" };
    if (shape.kind === "array") return { type: "array", items: shapeToSchema(shape.item || { kind: "object" }) };
    if (shape.kind === "object") {
        const props = {};
        const fields = Array.isArray(shape.fields) && shape.fields.length > 0
            ? shape.fields
            : Object.keys(shape.props || {}).sort();
        for (const field of fields) {
            props[field] = shape.props && shape.props[field] ? shapeToSchema(shape.props[field]) : { type: "string" };
        }
        if (shape.itemKind === "freeformMap") return { type: "object", properties: props, additionalProperties: true };
        return { type: "object", properties: props };
    }
    if (shape.enum) return { type: "string", enum: shape.enum };
    if (["string", "integer", "boolean", "null", "number"].includes(shape.kind)) return { type: shape.kind };
    return { type: "string" };
}

/** 由共享契约 fixture 合成"与 3.9 契约一致的"上游 kernel/apicontract/schema.json 形状。 */
function buildUpstreamSchemaFromContract(contract) {
    const endpoints = contract.endpoints.map((entry) => {
        const requestProps = {};
        for (const [name, meta] of Object.entries(entry.request?.properties || {})) {
            requestProps[name] = { type: String(meta?.type || "string").split("|")[0] || "string" };
        }
        const successProps = { code: { enum: [0] }, msg: { type: "string" } };
        for (const field of entry.response?.successTopFields || []) {
            if (field === "code" || field === "msg") continue;
            if (field === "data") {
                if (entry.response?.data) successProps.data = shapeToSchema(entry.response.data);
                continue;
            }
            const topShape = entry.response?.[`top:${field}`];
            successProps[field] = topShape ? shapeToSchema(topShape) : { type: "string" };
        }
        if (entry.response?.data && !successProps.data) successProps.data = shapeToSchema(entry.response.data);
        const anyOf = [
            {
                type: "object",
                required: Array.isArray(entry.response?.successRequired) ? entry.response.successRequired : [],
                properties: successProps,
            },
            { type: "object", properties: { code: { enum: [-1] }, msg: { type: "string" } } },
        ];
        return {
            path: entry.path,
            method: entry.method,
            body: entry.body,
            request: {
                type: "object",
                required: Array.isArray(entry.request?.required) ? entry.request.required : [],
                properties: requestProps,
            },
            response: { anyOf },
        };
    });
    return { $defs: {}, endpoints };
}

function successBranch(schema, endpointPath) {
    const endpoint = schema.endpoints.find((entry) => entry.path === endpointPath);
    assert.ok(endpoint, `missing endpoint ${endpointPath}`);
    const branch = endpoint.response.anyOf.find((item) => (item?.properties?.code?.enum || []).includes(0));
    assert.ok(branch, `missing success branch ${endpointPath}`);
    return branch;
}

test("shared contract matches synthetic 3.9 upstream schema on all 39 endpoints", async () => {
    const { probe, sharedContract } = await ready;
    const schema = buildUpstreamSchemaFromContract(sharedContract);
    const report = probe.compareKernelContractWithSchema(sharedContract, schema);
    assert.equal(report.ok, true, JSON.stringify(report.diffs.slice(0, 10)));
    assert.equal(report.schema, "xiaolv-kernel-contract-schema-diff/v1");
    assert.equal(report.mode, "kernel-contract-schema-diff");
    assert.equal(report.contract.endpoints, 39);
    assert.equal(report.contract.kernelVersion, "3.9.0");
    assert.equal(report.contract.subsetSha256, sharedContract.source.subsetSha256);
    assert.equal(report.upstream.endpointCount, 39);
    assert.equal(report.summary.contractEndpoints, 39);
    assert.equal(report.summary.comparedEndpoints, 39);
    assert.equal(report.summary.diffCount, 0);
    assert.deepEqual(report.summary.byKind, {});
    assert.equal(report.summary.upstreamOnlyEndpoints, 0);
    assert.deepEqual(report.diffs, []);
    assert.deepEqual(report.upstreamOnly, []);
});

test("4.0 schema field-level diff catches endpoint/method/body/required/request-field/response-kind/response-field", async () => {
    const { probe, sharedContract } = await ready;
    const schema = buildUpstreamSchemaFromContract(sharedContract);

    // 1) missing-endpoint
    const missing = structuredClone(schema);
    missing.endpoints = missing.endpoints.filter((entry) => entry.path !== "/api/system/getConf");
    const missingReport = probe.compareKernelContractWithSchema(sharedContract, missing);
    assert.equal(missingReport.ok, false);
    assert.ok(missingReport.diffs.some((diff) => diff.kind === "missing-endpoint" && diff.path === "/api/system/getConf"));
    assert.equal(missingReport.summary.comparedEndpoints, 38);

    // 2) method / body
    const muted = structuredClone(schema);
    muted.endpoints.find((entry) => entry.path === "/api/notebook/lsNotebooks").method = "GET";
    muted.endpoints.find((entry) => entry.path === "/api/filetree/listDocsByPath").body = "none";

    // 3) required + request-field
    const sqlEndpoint = muted.endpoints.find((entry) => entry.path === "/api/query/sql");
    sqlEndpoint.request.required = ["mode"];
    delete sqlEndpoint.request.properties.mode;
    delete sqlEndpoint.request.properties.stmt;

    // 4) response top field
    delete successBranch(muted, "/api/query/sql").properties.truncated;

    // 5) response-kind（object → string）
    successBranch(muted, "/api/filetree/getDoc").properties.data = { type: "string" };

    // 6) response-field scope=data（object data 丢字段）
    delete successBranch(muted, "/api/filetree/listDocsByPath").properties.data.properties.files;

    // 7) response-field scope=data[]（array item 丢字段）
    delete successBranch(muted, "/api/storage/getRecentDocs").properties.data.items.properties.title;

    // 8) 4.0 新增未使用端点只计入 upstreamOnly，不算 diff
    muted.endpoints.push({
        path: "/api/siyuan40/newEndpoint",
        method: "POST",
        body: "json",
        request: { type: "object", required: [], properties: {} },
        response: { anyOf: [{ type: "object", properties: { code: { enum: [0] }, msg: { type: "string" }, data: { type: "object" } } }] },
    });

    const bad = probe.compareKernelContractWithSchema(sharedContract, muted);
    assert.equal(bad.ok, false);
    const hasDiff = (kind, pathValue, field, extra = {}) => bad.diffs.some((diff) =>
        diff.kind === kind && diff.path === pathValue && (!field || diff.field === field)
        && Object.entries(extra).every(([key, value]) => diff[key] === value));
    assert.ok(hasDiff("method", "/api/notebook/lsNotebooks", "method"));
    assert.ok(hasDiff("body", "/api/filetree/listDocsByPath", "body"));
    assert.ok(hasDiff("required", "/api/query/sql", "mode", { expected: "optional", actual: "required" }));
    assert.ok(hasDiff("required", "/api/query/sql", "stmt", { expected: "required", actual: "optional" }));
    assert.ok(hasDiff("request-field", "/api/query/sql", "mode"));
    assert.ok(hasDiff("request-field", "/api/query/sql", "stmt"));
    assert.ok(hasDiff("response-field", "/api/query/sql", "truncated", { scope: "top" }));
    assert.ok(hasDiff("response-kind", "/api/filetree/getDoc", "data", { expected: "object", actual: "string" }));
    assert.ok(hasDiff("response-field", "/api/filetree/listDocsByPath", "files", { scope: "data" }));
    assert.ok(hasDiff("response-field", "/api/storage/getRecentDocs", "title", { scope: "data[]" }));
    assert.deepEqual(bad.upstreamOnly, ["/api/siyuan40/newEndpoint"]);
    assert.equal(bad.summary.upstreamOnlyEndpoints, 1);
    assert.ok(bad.summary.byKind.method >= 1);
    assert.ok(bad.summary.byKind.body >= 1);
    assert.ok(bad.summary.byKind.required >= 2);
    assert.ok(bad.summary.byKind["request-field"] >= 2);
    assert.ok(bad.summary.byKind["response-kind"] >= 1);
    assert.ok(bad.summary.byKind["response-field"] >= 3);
});
