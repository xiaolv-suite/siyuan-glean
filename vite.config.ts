import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "path";
import { defineConfig, type Plugin } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { svelte } from "@sveltejs/vite-plugin-svelte";
import fg from "fast-glob";

import { useLiveReload } from "./scripts/siyuan_live_reload.js";

const env = process.env;
const isSrcmap = env.VITE_SOURCEMAP === "inline";
const isDev = env.NODE_ENV === "development";
const outputDir = isDev ? "dev" : "dist";
const ALLOWED_CHUNKS = [
    "stats-view",
    "highlight-view",
    "quote-card",
    "settings",
    "migrate",
    "import-dialog",
    "link-clip",
    "link-clip-ext",
    "link-clip-v2",
    "ai-batch",
    "onboarding",
    "roaming-dialog",
    "library-qa",
    "annotation-editor",
    "lifecycle-dialogs",
    "reader-dialogs",
    "reader-tab",
    "workbench-preview",
    "dock-panel",
];
const chunkTarget = ALLOWED_CHUNKS.includes(env.VITE_CHUNK ?? "") ? env.VITE_CHUNK! : "";
// W5-B2 路径 C 第三轮：dock-panel 经虚拟代理读取主包写入的 canonical sharedSlots（不新增任何 window 字符串全局键）。
// 必须在 defineConfig 之前初始化（配置阶段即调用插件工厂）。
const GLEAN_SHARED_KIT_SLOTS = [
    {
        name: "lv-ui-prefs",
        target: "src/libs/lv-ui-prefs.ts",
        slot: "plugin.siyuan-glean.lv-ui-prefs",
        exports: ["resolveEffectiveMotion"],
        chunks: ["dock-panel"],
    },
] as const;
// 内核只读 MCP（lv_glean）：VITE_BUILD_TARGET=kernel 产出根目录 kernel.js；前端 app/chunks 构建路径不变。
const buildTarget = env.VITE_BUILD_TARGET === "kernel" ? "kernel" : "app";

const svelteSharedOptions = {
    compilerOptions: {
        // Default Svelte scope hashes (`svelte-xxxxxx`) repeat in every scoped selector and
        // dominate chunk CSS bytes. A 5-char collision-checked-per-build hash keeps scoping intact
        // while shrinking every emitted CSS file (raw + gzip) for the only-decrease CSS budget.
        cssHash: ({ hash, filename }: { hash: (value: string) => string; filename: string }) =>
            `g${hash(String(filename).replace(/\\/g, "/")).slice(0, 4)}`,
    },
};

const SVELTE_CHUNK_EXTERNALS = {
    "svelte": "lv-glean-svelte",
    "svelte/internal/client": "lv-glean-svelte-internal-client",
    "svelte/internal/init-operations": "lv-glean-svelte-init-operations",
    "svelte/reactivity": "lv-glean-svelte-reactivity",
} as const;

const SVELTE_CHUNK_GLOBALS: Record<string, string> = {
    "lv-glean-svelte": "__lvGleanSvelte",
    "lv-glean-svelte-internal-client": "__lvGleanSvelteInternalClient",
    "lv-glean-svelte-init-operations": "__lvGleanSvelteInitOperations",
    "lv-glean-svelte-reactivity": "__lvGleanSvelteReactivity",
};

const pluginManifest = JSON.parse(readFileSync(resolve(import.meta.dirname, "plugin.json"), "utf8"));
const packageImageTargets = [
    ["icon", "icon.png"],
    ["preview", "preview.png"],
].flatMap(([field, legacyName]) => {
    const fileName = pluginManifest[field] || (existsSync(legacyName) ? legacyName : "");
    return fileName ? [{ src: `./${fileName}`, dest: "./" }] : [];
});

console.log("isDev=>", isDev);
console.log("isSrcmap=>", isSrcmap);
console.log("outputDir=>", outputDir);
if (chunkTarget) console.log("chunkTarget=>", chunkTarget);

function resolveReleaseZipMtime(): Date {
    const envEpoch = Number.parseInt(process.env.SOURCE_DATE_EPOCH || "", 10);
    if (Number.isFinite(envEpoch) && envEpoch > 0) return new Date(envEpoch * 1000);
    const calver = /^(\d{4})\.(\d{1,2})\.(\d{1,3})(?:$|[.-])/.exec(String(pluginManifest.version || ""));
    if (calver) {
        const year = Number(calver[1]);
        const month = Number(calver[2]);
        const patch = Number(calver[3]);
        if (year >= 2000 && month >= 1 && month <= 12 && patch >= 0) {
            const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
            if (patch <= lastDay) {
                return new Date(Date.UTC(year, month - 1, Math.max(1, patch), 12, 0, 0));
            }
            // 三段 CalVer 的第三段是构建序号，可能超过当月天数（如 2026.12.60）：
            // 锚定当月最后一日 12:00Z，并按 DOS 2 秒精度单调递增，绝不跨月溢出到次年。
            const extraSeconds = (patch - lastDay) * 2;
            return new Date(Date.UTC(year, month - 1, lastDay, 12, 0, 0) + extraSeconds * 1000);
        }
    }
    return new Date(Date.UTC(2026, 0, 1, 12, 0, 0));
}
const RELEASE_ZIP_MTIME = resolveReleaseZipMtime();
function deterministicZipPack(options: { inDir: string; outDir: string; outFileName: string }): Plugin {
    return {
        name: "deterministic-zip-pack",
        apply: "build",
        enforce: "post",
        closeBundle: {
            sequential: true,
            async handler() {
                const req = createRequire(import.meta.url);
                const jszipPath = req.resolve("jszip", { paths: [req.resolve("vite-plugin-zip-pack")] });
                const JSZip = req(jszipPath);
                const zip = new JSZip();
                function addDir(dir: string, zipFolder: any) {
                    const entries = readdirSync(dir).sort();
                    for (const entry of entries) {
                        const fullPath = resolve(dir, entry);
                        const stat = statSync(fullPath);
                        if (stat.isDirectory()) {
                            zipFolder.file(entry, null, { dir: true, date: RELEASE_ZIP_MTIME });
                            addDir(fullPath, zipFolder.folder(entry));
                        } else {
                            zipFolder.file(entry, readFileSync(fullPath), { date: RELEASE_ZIP_MTIME });
                        }
                    }
                }
                addDir(resolve(options.inDir), zip);
                const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
                writeFileSync(resolve(options.outDir, options.outFileName), buffer);
                const digest = createHash("sha256").update(buffer).digest("hex");
                console.log(`  - Deterministic package.zip generated (${buffer.length} bytes, SHA-256: ${digest})`);
            },
        },
    };
}

export default defineConfig(buildTarget === "kernel" ? {
    build: {
        outDir: outputDir,
        emptyOutDir: false,
        minify: true,
        sourcemap: isSrcmap ? "inline" : false,
        lib: {
            entry: resolve(import.meta.dirname, "src/kernel.ts"),
            name: "LvGleanKernel",
            fileName: () => "kernel.js",
            formats: ["iife"],
        },
        rollupOptions: {
            plugins: isDev ? [
                watchExternalFiles(["src/kernel.ts", "src/libs/lv-kernel-mcp.ts", "src/libs/core/lv-kernel-readonly.ts"]),
            ] : [
                deterministicZipPack({
                    inDir: "./dist",
                    outDir: "./",
                    outFileName: "package.zip",
                }),
            ],
            external: [],
            output: {
                entryFileNames: "kernel.js",
            },
        },
    },
} : chunkTarget ? {
    resolve: {
        alias: {
            "@": resolve(import.meta.dirname, "src"),
        },
    },
    publicDir: false,
    plugins: [svelte(svelteSharedOptions), externalizeGleanNoticeKit(), externalizeGleanSharedKitSlots(), externalizeGleanSvelteRuntime(), stripCssHashUpdateMarker(), ensureChunkCss(chunkTarget)],
    define: {
        "process.env.DEV_MODE": JSON.stringify(isDev),
        "process.env.NODE_ENV": JSON.stringify(env.NODE_ENV),
        "__LV_VERSION__": JSON.stringify(pluginManifest.version),
    },
    build: {
        outDir: outputDir,
        emptyOutDir: false,
        minify: true,
        sourcemap: isSrcmap ? "inline" : false,
        lib: {
            entry: resolve(import.meta.dirname, `src/chunks/${chunkTarget}.ts`),
            name: `lvGleanChunk_${chunkTarget.replace(/[^a-zA-Z0-9_]/g, "_")}`,
            fileName: () => `chunks/${chunkTarget}.js`,
            formats: ["iife"],
            cssFileName: chunkTarget,
        },
        rollupOptions: {
            external: [
                "siyuan",
                "process",
                "lv-glean-notice-kit",
                "lv-glean-secret-host",
                "lv-glean-ai-router",
                "lv-glean-ecosystem-bridge",
                "lv-glean-encrypted-notebook",
                "lv-glean-schema",
                "lv-glean-settings-service",
                "lv-glean-index-store",
                "lv-glean-prefs",
                ...Object.keys(SVELTE_CHUNK_GLOBALS),
            ],
            output: {
                entryFileNames: `chunks/${chunkTarget}.js`,
                assetFileNames: (assetInfo) => assetInfo.name?.endsWith(".css") ? `chunks/${chunkTarget}[extname]` : (assetInfo.name ?? "asset"),
                globals: {
                    siyuan: "__lvSiyuan",
                    process: "process",
                    "lv-glean-notice-kit": "__lvGleanNoticeKit",
                    "lv-glean-secret-host": "__lvGleanSecretHost",
                    "lv-glean-ai-router": "__lvGleanAiRouter",
                    "lv-glean-ecosystem-bridge": "__lvGleanEcosystemBridge",
                    "lv-glean-encrypted-notebook": "__lvGleanEncryptedNotebook",
                    "lv-glean-schema": "__lvGleanSchema",
                    "lv-glean-settings-service": "__lvGleanSettingsService",
                    "lv-glean-index-store": "__lvGleanIndexStore",
                    "lv-glean-prefs": "__lvGleanPrefs",
                    ...SVELTE_CHUNK_GLOBALS,
                },
            },
        },
    },
} : {
    resolve: {
        alias: {
            "@": resolve(import.meta.dirname, "src"),
        }
    },

    publicDir: "public",

    plugins: [
        svelte(svelteSharedOptions),
        stripCssHashUpdateMarker(),
        viteStaticCopy({
            targets: [
                ...packageImageTargets,
                { src: "./README*.md", dest: "./" },
                { src: "./plugin.json", dest: "./" },
            ],
        }),
        /* i18n 兼容别名：源只保留 zh_CN/en_US 一份权威，构建时生成连字符命名副本。
           writeBundle 阶段写入 dist，zipPack 在其后的 closeBundle 打包，能进 package.zip。 */
        i18nAliases([
            ["public/i18n/zh_CN.json", "zh-CN.json"],
            ["public/i18n/en_US.json", "en.json"],
        ]),
    ],

    define: {
        "process.env.DEV_MODE": JSON.stringify(isDev),
        "process.env.NODE_ENV": JSON.stringify(env.NODE_ENV),
        "__LV_VERSION__": JSON.stringify(pluginManifest.version),
    },

    build: {
        outDir: outputDir,
        emptyOutDir: false,
        minify: true,
        sourcemap: isSrcmap ? "inline" : false,

        lib: {
            entry: resolve(import.meta.dirname, "src/index.ts"),
            fileName: () => "index.js",
            cssFileName: "index",
            formats: ["cjs"],
        },
        rollupOptions: {
            plugins: isDev ? [
                useLiveReload({ outputDir }),
                watchExternalFiles([
                    "public/i18n/**",
                    "./README*.md",
                    "./plugin.json"
                ])
            ] : [
                /* zip 条目 mtime 必须是真实构建时间：若被固定为 1980 纪元，
                   集市包会被 WebDAV 同步按 mtime 判旧而回滚用户已装的新版
                   （siyuan-speed-switch 0.23.1 实故）。vite-plugin-zip-pack
                   直接采用 dist 文件落盘时间，满足该约束。 */
                deterministicZipPack({
                    inDir: "./dist",
                    outDir: "./",
                    outFileName: "package.zip"
                })
            ],

            external: ["siyuan", "process"],

            // 思源插件装载器只加载 index.js 单文件：主入口动态 import 必须内联；
            // 低频重型视图通过独立确定性 IIFE chunk 在运行时按需加载。
            output: {
                codeSplitting: false,
                entryFileNames: "[name].js",
                assetFileNames: (assetInfo) => assetInfo.name ?? "asset",
            },
        },
    },
});

function ensureChunkCss(chunkName: string): Plugin {
    return {
        name: "ensure-glean-chunk-css",
        apply: "build",
        closeBundle() {
            // chunk-loader 会给每个分包注入 chunks/<name>.css；若该分包组件没有 <style> 块
            // （如 roaming-dialog，样式全写在 src/index.scss），Vite 不产出 CSS，浏览器就 404。
            // 补齐一个空样式文件，维持「每个分包都有 CSS」的加载契约，避免夜里用户控制台报错。
            if (isDev) return;
            const file = resolve(import.meta.dirname, outputDir, "chunks", `${chunkName}.css`);
            if (existsSync(file)) return;
            mkdirSync(dirname(file), { recursive: true });
            writeFileSync(file, `/* ${chunkName}.css: styles in src/index.scss */\n`, "utf8");
        },
    };
}

function stripCssHashUpdateMarker(): Plugin {
    return {
        name: "strip-glean-css-hash-marker",
        apply: "build",
        enforce: "post",
        generateBundle(_options, bundle) {
            for (const asset of Object.values(bundle)) {
                if (asset.type === "asset" && asset.fileName.endsWith(".css") && typeof asset.source === "string") {
                    let css = asset.source.replace(/\/\*\$vite\$:\d+\*\//g, "");
                    // 等价瘦身（2027.1.1 预算收口）：Lightning CSS 会为 color-scheme 作用域注入
                    // --lightningcss-light/--lightningcss-dark 兼容变量；仅当产物确实使用
                    // light-dark()/var(--lightningcss-*) 时保留，否则这两段是零引用死代码，移除不改变视觉。
                    if (!/var\(--lightningcss-|light-dark\(/.test(css)) {
                        css = css.replace(/--lightningcss-light:\s*;--lightningcss-dark:initial;/g, "");
                    }
                    // CSS 末尾换行对解析/渲染无语义影响，统一去除以稳定预算字节。
                    asset.source = css.replace(/\s+$/, "");
                }
            }
        },
    };
}

/**
 * W5-B2 路径 C 第三轮：活跃懒分包对共享 kit 库的导入重定向到虚拟代理模块，
 * 运行时直接读取 canonical `Symbol.for("xiaolv.runtime.v2").sharedSlots` 中主包启动时写入的槽位
 * （inline 读取避免分包额外打入 lv-shared-slots），不新增任何 window 字符串全局键。
 */
function externalizeGleanSharedKitSlots(): Plugin[] {
    return GLEAN_SHARED_KIT_SLOTS.filter((entry) => (entry.chunks as readonly string[]).includes(chunkTarget)).map((entry) => {
        const targetAbs = resolve(import.meta.dirname, entry.target).replace(/\\/g, "/");
        const basename = entry.target.split("/").pop()!.replace(/\.ts$/, "");
        const VIRTUAL_ID = `\0virtual:glean-shared-${entry.name}`;
        const isTargetImport = (source: string, importer?: string): boolean => {
            const normalized = String(source).replace(/\\/g, "/");
            if (normalized === targetAbs || normalized === targetAbs.replace(/\.ts$/, "")) return true;
            if (normalized === `@/libs/${basename}` || normalized === `@/libs/${basename}.ts`) return true;
            if (importer && (source.startsWith("./") || source.startsWith("../"))) {
                const cleanImporter = importer.split("?")[0];
                const resolved = resolve(dirname(cleanImporter), source).replace(/\\/g, "/");
                return resolved === targetAbs || `${resolved}.ts` === targetAbs;
            }
            return false;
        };
        return {
            name: `externalize-glean-shared-slot-${entry.name}`,
            enforce: "pre" as const,
            resolveId(source: string, importer?: string) {
                return isTargetImport(source, importer) ? VIRTUAL_ID : null;
            },
            load(id: string) {
                if (id !== VIRTUAL_ID) return null;
                this.addWatchFile(targetAbs);
                const lines = [
                    `const __state = (typeof globalThis !== "undefined" ? globalThis : window)[Symbol.for("xiaolv.runtime.v2")];`,
                    `const __slots = __state && __state.sharedSlots;`,
                    `const __rec = __slots && typeof __slots.get === "function" ? __slots.get(${JSON.stringify(entry.slot)}) : null;`,
                    `const __kit = (__rec && __rec.value) || {};`,
                    ...entry.exports.map((exp) => `export const ${exp} = __kit.${exp};`),
                ];
                return lines.join("\n");
            },
        };
    });
}

function externalizeGleanSvelteRuntime(): Plugin {
    return {
        name: "externalize-glean-svelte-runtime",
        enforce: "pre",
        resolveId(source) {
            const externalId = SVELTE_CHUNK_EXTERNALS[source as keyof typeof SVELTE_CHUNK_EXTERNALS];
            if (externalId) {
                return { id: externalId, external: true };
            }
            return null;
        },
    };
}

function externalizeGleanNoticeKit(): Plugin {
    const externalTargets = [
        { file: "lv-notice-kit", dir: "libs", module: "@/libs/lv-notice-kit", globalId: "lv-glean-notice-kit" },
        { file: "lv-secret-host", dir: "libs", module: "@/libs/lv-secret-host", globalId: "lv-glean-secret-host" },
        { file: "lv-ai-router", dir: "libs", module: "@/libs/lv-ai-router", globalId: "lv-glean-ai-router" },
        { file: "ecosystem-bridge-kit", dir: "libs", module: "@/libs/ecosystem-bridge-kit", globalId: "lv-glean-ecosystem-bridge" },
        { file: "lv-encrypted-notebook", dir: "libs", module: "@/libs/lv-encrypted-notebook", globalId: "lv-glean-encrypted-notebook" },
        { file: "schema", dir: "domain", module: "@/domain/schema", globalId: "lv-glean-schema" },
        { file: "settings", dir: "services", module: "@/services/settings", globalId: "lv-glean-settings-service" },
        { file: "index-store", dir: "services", module: "@/services/index-store", globalId: "lv-glean-index-store" },
        { file: "prefs", dir: "services", module: "@/services/prefs", globalId: "lv-glean-prefs" },
    ].map((t) => ({ ...t, abs: resolve(import.meta.dirname, `src/${t.dir}/${t.file}.ts`).replace(/\\/g, "/") }));
    return {
        name: "externalize-glean-shared-kits",
        enforce: "pre",
        resolveId(source, importer) {
            for (const t of externalTargets) {
                if (source === t.module) {
                    return { id: t.globalId, external: true };
                }
                if (importer && (source.endsWith(`/${t.file}`) || source.endsWith(`/${t.file}.ts`))) {
                    const resolved = resolve(dirname(importer), source).replace(/\\/g, "/");
                    if (resolved === t.abs || `${resolved}.ts` === t.abs) {
                        return { id: t.globalId, external: true };
                    }
                }
            }
            return null;
        },
    };
}

function watchExternalFiles(patterns: string[]): Plugin {
    return {
        name: "watch-external",
        async buildStart() {
            const files = await fg(patterns);
            for (const file of files) {
                this.addWatchFile(file);
            }
        }
    };
}

function i18nAliases(pairs: Array<[source: string, alias: string]>): Plugin {
    return {
        name: "lv-i18n-aliases",
        apply: "build",
        writeBundle(options) {
            const outDir = options.dir ?? resolve(import.meta.dirname, outputDir);
            const i18nDir = resolve(outDir, "i18n");
            mkdirSync(i18nDir, { recursive: true });
            for (const [source, alias] of pairs) {
                copyFileSync(resolve(import.meta.dirname, source), resolve(i18nDir, alias));
            }
        }
    };
}
