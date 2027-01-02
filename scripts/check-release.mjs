/* 发布门禁：版本一致性 + dist 产物完整性 + 确定性 IIFE 0-require/0-:has( 分包 + package.zip 校验和。任何一项不过即退出码 1。 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const failures = [];
const check = (name, ok, detail = "") => {
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
    if (!ok) failures.push(name);
};

const plugin = JSON.parse(fs.readFileSync(path.join(root, "plugin.json"), "utf8"));
const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));

check("版本一致（plugin.json = package.json）", plugin.version === pkg.version, `${plugin.version} / ${pkg.version}`);
check("插件名 = 仓库名约定", plugin.name === pkg.name, plugin.name);

const REQUIRED_CHUNK_FILES = [
    "chunks/stats-view.js",
    "chunks/stats-view.css",
    "chunks/highlight-view.js",
    "chunks/highlight-view.css",
    "chunks/quote-card.js",
    "chunks/quote-card.css",
    "chunks/settings.js",
    "chunks/settings.css",
    "chunks/migrate.js",
    "chunks/migrate.css",
    "chunks/import-dialog.js",
    "chunks/import-dialog.css",
    "chunks/link-clip.js",
    "chunks/link-clip.css",
    "chunks/link-clip-ext.js",
    "chunks/link-clip-ext.css",
    "chunks/link-clip-v2.js",
    "chunks/link-clip-v2.css",
    "chunks/ai-batch.js",
    "chunks/ai-batch.css",
    "chunks/onboarding.js",
    "chunks/onboarding.css",
    "chunks/roaming-dialog.js",
    "chunks/roaming-dialog.css",
    "chunks/library-qa.js",
    "chunks/library-qa.css",
    "chunks/annotation-editor.js",
    "chunks/annotation-editor.css",
    "chunks/lifecycle-dialogs.js",
    "chunks/lifecycle-dialogs.css",
    "chunks/reader-dialogs.js",
    "chunks/reader-dialogs.css",
    "chunks/reader-tab.js",
    "chunks/reader-tab.css",
    "chunks/workbench-preview.js",
    "chunks/workbench-preview.css",
    "chunks/dock-panel.js",
    "chunks/dock-panel.css",
];

const REQUIRED_LV_KIT_RESOURCES = [
    "lv-kit-ai-hub.js",
    "lv-kit-ba-store.js",
    "lv-kit-compass.js",
    "lv-kit-compass-daily.js",
    "lv-kit-compass-dock.js",
    "lv-kit-compass-settings.js",
    "lv-kit-reconcile.js",
    "lv-kit-runtime.js",
    "lv-kit-capture.js",
    "lv-kit-vault.js",
    "lv-sponsor-card.png",
];

const dist = path.join(root, "dist");
for (const file of [
    "index.js",
    "index.css",
    "kernel.js",
    "plugin.json",
    "icon.png",
    "preview.png",
    "README.md",
    "i18n/zh_CN.json",
    "i18n/en_US.json",
    ...REQUIRED_CHUNK_FILES,
    ...REQUIRED_LV_KIT_RESOURCES,
]) {
    const p = path.join(dist, file);
    check(`dist/${file}`, fs.existsSync(p) && fs.statSync(p).size > 0);
}

const publishResources = Array.isArray(plugin.publish?.resources) ? plugin.publish.resources : [];
for (const requiredResource of [...REQUIRED_CHUNK_FILES, ...REQUIRED_LV_KIT_RESOURCES]) {
    check(`plugin.json publish.resources 包含 ${requiredResource}`, publishResources.includes(requiredResource));
}

const distManifest = JSON.parse(fs.readFileSync(path.join(dist, "plugin.json"), "utf8"));
check("dist/plugin.json 与源一致", JSON.stringify(distManifest) === JSON.stringify(plugin));

const zip = path.join(root, "package.zip");
check("package.zip 存在且非空", fs.existsSync(zip) && fs.statSync(zip).size > 1024, fs.existsSync(zip) ? `${fs.statSync(zip).size}B` : "缺失");
const checksumPath = path.join(root, "package.zip.sha256");
if (fs.existsSync(zip) && fs.statSync(zip).size > 0 && fs.existsSync(checksumPath)) {
    const expected = fs.readFileSync(checksumPath, "utf8").trim().split(/\s+/)[0].toLowerCase();
    const actual = createHash("sha256").update(fs.readFileSync(zip)).digest("hex");
    check("package.zip SHA-256 校验和", /^[0-9a-f]{64}$/.test(expected) && expected === actual, `${expected || "缺失"} / ${actual}`);
} else {
    check("package.zip SHA-256 校验和", false, "package.zip 或 package.zip.sha256 缺失");
}

check("icon.png ≤ 64KiB（集市限制）", fs.statSync(path.join(root, "icon.png")).size <= 64 * 1024, `${fs.statSync(path.join(root, "icon.png")).size}B`);
check("preview.png ≤ 512KiB（集市限制）", fs.statSync(path.join(root, "preview.png")).size <= 512 * 1024, `${fs.statSync(path.join(root, "preview.png")).size}B`);

const distFiles = fs.readdirSync(dist, { recursive: false });
const ALLOWED_LV_KIT_CHUNKS = /^lv-kit-(?:compass|compass-daily|compass-dock|compass-settings|ba-store|ai-hub|vault|capture|reconcile|runtime)\.js$/;
const ALLOWED_ROOT_JS = new Set(["index.js", "kernel.js"]);
const extraJs = distFiles.filter((name) => /\.cjs$|\.mjs$/.test(name) || (/\.js$/.test(name) && !ALLOWED_ROOT_JS.has(name) && !ALLOWED_LV_KIT_CHUNKS.test(name)));
check("dist 无非白名单 js chunk（宿主 require shim 不解析相对路径）", extraJs.length === 0, extraJs.join(",") || "仅 index.js + kernel.js + lv-kit 确定性分包");

if (fs.existsSync(path.join(dist, "kernel.js"))) {
    const kernelJs = fs.readFileSync(path.join(dist, "kernel.js"), "utf8");
    const forbidden = [
        [/\\p\{/, "\\p{"],
        [/\bwindow\b/, "window"],
        [/\bdocument\b/, "document"],
        [/\brequire\s*\(/, "require("],
        [/\bprocess\s*\./, "process."],
        [/\blocalStorage\b/, "localStorage"],
        [/\bmodule\.exports\b/, "module.exports"],
        [/\bglobalThis\b/, "globalThis"],
        [/\bBuffer\b/, "Buffer"],
        [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
        [/\bcrypto\b/, "crypto"],
        [/\bsetTimeout\b/, "setTimeout"],
    ].filter(([re]) => re.test(kernelJs)).map(([, label]) => label);
    check("kernel.js goja 安全（无 \\p{ / DOM / Node 全局）", forbidden.length === 0, forbidden.join(",") || "clean");
}

const chunksDir = path.join(dist, "chunks");
const chunkFiles = fs.existsSync(chunksDir) ? fs.readdirSync(chunksDir) : [];
const allowedChunkBasenames = new Set(REQUIRED_CHUNK_FILES.map((f) => path.basename(f)));
const unexpectedChunkFiles = chunkFiles.filter((name) => !allowedChunkBasenames.has(name));
check("dist/chunks 仅含白名单 IIFE 分包", unexpectedChunkFiles.length === 0, unexpectedChunkFiles.join(",") || `${chunkFiles.length} 个文件`);

if (fs.existsSync(path.join(dist, "index.js"))) {
    const indexJs = fs.readFileSync(path.join(dist, "index.js"), "utf8");
    const requiredIds = [...indexJs.matchAll(/\brequire\(\s*(["'])([^"']+)\1\s*\)/g)].map((match) => match[2]);
    const foreignRequires = [...new Set(requiredIds.filter((id) => id !== "siyuan"))];
    check("index.js require 仅限 siyuan", foreignRequires.length === 0, foreignRequires.join(",") || `共 ${requiredIds.length} 处均为 siyuan`);
}

if (fs.existsSync(path.join(dist, "index.css"))) {
    const indexCss = fs.readFileSync(path.join(dist, "index.css"), "utf8");
    check("dist/index.css 包含 0 条 :has(", (indexCss.match(/:has\(/g) ?? []).length === 0);
}

for (const rel of REQUIRED_CHUNK_FILES) {
    const fullPath = path.join(dist, rel);
    if (!fs.existsSync(fullPath)) continue;
    if (rel.endsWith(".js")) {
        const js = fs.readFileSync(fullPath, "utf8");
        const chunkRequires = [...js.matchAll(/\brequire\(\s*(["'])([^"']+)\1\s*\)/g)].map((match) => match[2]);
        check(`${rel} 为纯 IIFE（0 require）`, chunkRequires.length === 0, chunkRequires.join(",") || "0 require");
    } else if (rel.endsWith(".css")) {
        const css = fs.readFileSync(fullPath, "utf8");
        check(`${rel} 包含 0 条 :has(`, (css.match(/:has\(/g) ?? []).length === 0);
    }
}

if (failures.length > 0) {
    console.error(`\n发布门禁未通过：${failures.length} 项`);
    process.exit(1);
}
console.log("\n发布门禁全部通过 ✔");
