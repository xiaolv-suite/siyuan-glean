#!/usr/bin/env node
/**
 * 分包体积门禁（GL-07）：统计 dist/chunks/*.js、dist/chunks/*.css + dist/index.css 的 raw 与 gzip，
 * 对照 chunk-budget.json 执行「只降不升」棘轮。
 *
 * 口径与 check-bundle-budget.mjs 一致：node:zlib gzipSync(bytes, { level: 6 }).length。
 * 主包 dist/index.js 仍由 bundle-budget.json + check-bundle-budget.mjs 约束。
 *
 * 用法：
 *   node scripts/check-chunk-budget.mjs
 *   node scripts/check-chunk-budget.mjs --dist dist --config chunk-budget.json
 *   node scripts/check-chunk-budget.mjs --update-baseline  # 仅下调/登记新分包/清理已删分包，拒绝上调
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
    const opts = {
        dist: path.join(REPO_ROOT, "dist"),
        config: path.join(REPO_ROOT, "chunk-budget.json"),
        updateBaseline: false,
    };
    for (let i = 0; i < argv.length; i++) {
        const arg = argv[i];
        if (arg === "--dist") opts.dist = path.resolve(argv[++i] ?? "");
        else if (arg === "--config") opts.config = path.resolve(argv[++i] ?? "");
        else if (arg === "--update-baseline") opts.updateBaseline = true;
        else if (arg === "--help" || arg === "-h") {
            console.log("usage: node scripts/check-chunk-budget.mjs [--dist <dir>] [--config <path>] [--update-baseline]");
            process.exit(0);
        } else {
            console.error(`[chunk-budget] unknown argument: ${arg}`);
            process.exit(2);
        }
    }
    return opts;
}

function fail(message) {
    console.error(`[chunk-budget] ${message}`);
    process.exit(1);
}

function loadConfig(configPath) {
    let raw;
    try {
        raw = fs.readFileSync(configPath, "utf8");
    } catch (err) {
        fail(`cannot read config ${configPath}: ${err.message}`);
    }
    let config;
    try {
        config = JSON.parse(raw);
    } catch (err) {
        fail(`invalid JSON in ${configPath}: ${err.message}`);
    }
    if (!config || typeof config !== "object" || !config.files || typeof config.files !== "object") {
        fail("config.files must be an object keyed by dist-relative path");
    }
    for (const [file, entry] of Object.entries(config.files)) {
        if (!entry || !Number.isInteger(entry.raw) || entry.raw <= 0 || !Number.isInteger(entry.gzip) || entry.gzip <= 0) {
            fail(`config.files["${file}"] must hold positive integer raw and gzip bytes`);
        }
    }
    return config;
}

function collectActualFiles(distDir) {
    if (!fs.existsSync(distDir) || !fs.statSync(distDir).isDirectory()) {
        fail(`dist directory not found: ${distDir} (run \`pnpm build\` first)`);
    }
    const files = [];
    const indexCss = path.join(distDir, "index.css");
    if (!fs.existsSync(indexCss)) {
        fail("dist/index.css not found (run `pnpm build` first)");
    }
    files.push("index.css");
    const chunksDir = path.join(distDir, "chunks");
    if (!fs.existsSync(chunksDir) || !fs.statSync(chunksDir).isDirectory()) {
        fail("dist/chunks directory not found (run `pnpm build` first)");
    }
    const chunkJs = fs
        .readdirSync(chunksDir)
        .filter((name) => name.endsWith(".js"))
        .sort();
    if (chunkJs.length === 0) fail("dist/chunks contains no .js chunks (run `pnpm build` first)");
    const chunkCss = fs
        .readdirSync(chunksDir)
        .filter((name) => name.endsWith(".css"))
        .sort();
    for (const name of [...chunkJs, ...chunkCss]) files.push(`chunks/${name}`);

    return files.map((rel) => {
        const bytes = fs.readFileSync(path.join(distDir, rel));
        return {
            rel,
            raw: bytes.length,
            gzip: zlib.gzipSync(bytes, { level: 6 }).length,
        };
    });
}

function signed(diff) {
    return `${diff >= 0 ? "+" : ""}${diff}`;
}

function main() {
    const opts = parseArgs(process.argv.slice(2));
    const config = loadConfig(opts.config);
    const actual = collectActualFiles(opts.dist);
    const actualByRel = new Map(actual.map((item) => [item.rel, item]));

    if (opts.updateBaseline) {
        const nextFiles = { ...config.files };
        const raises = [];
        const changes = [];
        for (const item of actual) {
            const baseline = config.files[item.rel];
            if (!baseline) {
                nextFiles[item.rel] = { raw: item.raw, gzip: item.gzip };
                changes.push(`added ${item.rel}: raw ${item.raw} B, gzip ${item.gzip} B`);
                continue;
            }
            if (item.raw > baseline.raw || item.gzip > baseline.gzip) {
                raises.push(`${item.rel}: raw ${baseline.raw} -> ${item.raw} (${signed(item.raw - baseline.raw)}), gzip ${baseline.gzip} -> ${item.gzip} (${signed(item.gzip - baseline.gzip)})`);
                continue;
            }
            if (item.raw < baseline.raw || item.gzip < baseline.gzip) {
                nextFiles[item.rel] = { raw: item.raw, gzip: item.gzip };
                changes.push(`lowered ${item.rel}: raw ${baseline.raw} -> ${item.raw}, gzip ${baseline.gzip} -> ${item.gzip}`);
            }
        }
        for (const rel of Object.keys(config.files)) {
            if (!actualByRel.has(rel)) {
                delete nextFiles[rel];
                changes.push(`removed ${rel} (missing from dist)`);
            }
        }
        if (raises.length > 0) {
            console.error("[chunk-budget] refusing to raise baseline:");
            for (const line of raises) console.error(`[chunk-budget]   ${line}`);
            process.exit(1);
        }
        if (changes.length === 0) {
            console.log("[chunk-budget] baseline unchanged (all files equal current sizes)");
            process.exit(0);
        }
        const sorted = Object.fromEntries(Object.entries(nextFiles).sort(([a], [b]) => a.localeCompare(b)));
        const next = { ...config, updatedAt: new Date().toISOString().slice(0, 10), files: sorted };
        fs.writeFileSync(opts.config, `${JSON.stringify(next, null, 2)}\n`, "utf8");
        for (const line of changes) console.log(`[chunk-budget] ${line}`);
        console.log(`[chunk-budget] baseline updated: ${path.relative(REPO_ROOT, opts.config) || opts.config}`);
        process.exit(0);
    }

    const breaches = [];
    for (const item of actual) {
        const baseline = config.files[item.rel];
        if (!baseline) {
            breaches.push(`${item.rel} is not registered in ${path.basename(opts.config)} (raw ${item.raw} B, gzip ${item.gzip} B)`);
            console.log(`[chunk-budget] FAIL  ${item.rel}  raw ${item.raw} B  gzip ${item.gzip} B  (untracked)`);
            continue;
        }
        const rawDiff = item.raw - baseline.raw;
        const gzipDiff = item.gzip - baseline.gzip;
        const over = rawDiff > 0 || gzipDiff > 0;
        if (over) {
            breaches.push(`${item.rel}: raw ${item.raw} B > ${baseline.raw} B (${signed(rawDiff)}), gzip ${item.gzip} B > ${baseline.gzip} B (${signed(gzipDiff)})`);
        }
        console.log(
            `[chunk-budget] ${over ? "FAIL" : "PASS"}  ${item.rel}  raw ${item.raw} B (${signed(rawDiff)})  gzip ${item.gzip} B (${signed(gzipDiff)})`,
        );
    }
    for (const rel of Object.keys(config.files)) {
        if (!actualByRel.has(rel)) {
            breaches.push(`${rel} is configured in ${path.basename(opts.config)} but missing from dist`);
        }
    }
    if (breaches.length > 0) {
        console.error(`[chunk-budget] FAIL — ${breaches.length} breach(es):`);
        for (const line of breaches) console.error(`[chunk-budget]   ${line}`);
        console.error("[chunk-budget] 新能力请进既有懒包/新分包或先瘦身；基线只能在发布时用 --update-baseline 下调，CI 不会自动放宽。");
        process.exit(1);
    }
    const totalRaw = actual.reduce((sum, item) => sum + item.raw, 0);
    const totalGzip = actual.reduce((sum, item) => sum + item.gzip, 0);
    console.log(`[chunk-budget] PASS — ${actual.length} files within only-decrease ratchet (raw ${totalRaw} B, gzip ${totalGzip} B)`);
}

main();
