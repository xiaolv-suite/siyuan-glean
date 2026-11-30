/**
 * 确定性 IIFE 懒加载分包器（对齐小驴人脉 Pilot 范式）：
 * - 通过 <script> 与 <link> 离线按需加载 dist/chunks/<name>.js(.css)，零 eval/CSP 依赖；
 * - 优先使用 resolveLvAssetBase("siyuan-glean") 根绝对路径（适配 Electron /stage/build/app/ 与移动 WebView），
 *   并兼容相对路径回退（./plugins/siyuan-glean/、./）；
 * - 加载失败、超时或注册表缺失时清理脏节点并抛出明确错误，绝不静默假装为空，支持用户点击重试重新请求。
 */
const PLUGIN_ID = "siyuan-glean";

export type GleanChunkName =
    | "stats-view"
    | "highlight-view"
    | "quote-card"
    | "settings"
    | "migrate"
    | "import-dialog"
    | "ai-batch"
    | "onboarding"
    | "roaming-dialog"
    | "library-qa"
    | "annotation-editor"
    | "lifecycle-dialogs";

export interface GleanChunkMount {
    mount(
        target: HTMLElement,
        props: Record<string, unknown>,
    ): {
        update?(nextProps: Record<string, unknown>): void;
        destroy(): void;
    };
}

export interface LoadGleanChunkOptions {
    version?: string;
    timeoutMs?: number;
    baseCandidates?: readonly string[];
    scriptInjector?: (name: GleanChunkName, baseUrl: string, version: string, timeoutMs: number) => Promise<void>;
    cssInjector?: (name: GleanChunkName, baseUrl: string, version: string) => void;
}

declare global {
    interface Window {
        __lvChunks?: Record<string, any>;
        __lvSiyuan?: unknown;
        __lvGleanNoticeKit?: unknown;
    }
}

declare const __LV_VERSION__: string | undefined;

const pending: Partial<Record<GleanChunkName, Promise<GleanChunkMount>>> = {};

export function resolveGleanAssetBase(): string {
    try {
        const loc =
            typeof window !== "undefined" && window.location
                ? window.location
                : typeof location !== "undefined"
                    ? location
                    : undefined;
        const proto = String(loc?.protocol || "").toLowerCase();
        if (proto !== "http:" && proto !== "https:") return "./";
        const pathname = String(loc?.pathname || "");
        const stageIdx = pathname.indexOf("/stage/");
        const basePrefix = stageIdx >= 0 ? pathname.slice(0, stageIdx) : "";
        return `${basePrefix}/plugins/${encodeURIComponent(PLUGIN_ID)}/`;
    } catch {
        return "./";
    }
}

export function buildGleanChunkBaseCandidates(): string[] {
    const candidates: string[] = [];
    const resolved = resolveGleanAssetBase();
    if (resolved) candidates.push(resolved.endsWith("/") ? resolved : `${resolved}/`);
    candidates.push(`/plugins/${PLUGIN_ID}/`);
    candidates.push(`./plugins/${PLUGIN_ID}/`);
    candidates.push("./");
    return [...new Set(candidates)];
}

export function invalidateGleanChunk(name: GleanChunkName): void {
    delete pending[name];
    if (typeof document !== "undefined" && typeof document.getElementById === "function") {
        document.getElementById(`lv-glean-chunk-js-${name}`)?.remove();
        document.getElementById(`lv-glean-chunk-css-${name}`)?.remove();
    }
    if (typeof window !== "undefined" && window.__lvChunks) {
        delete window.__lvChunks[name];
    }
}

function injectChunkCss(name: GleanChunkName, baseUrl: string, version: string): void {
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    const parent = document.head || document.body;
    if (!parent) return;
    const id = `lv-glean-chunk-css-${name}`;
    const href = `${baseUrl}chunks/${name}.css?v=${encodeURIComponent(version)}`;
    const existing = document.getElementById(id) as HTMLLinkElement | null;
    if (existing) {
        const currentHref = existing.getAttribute("href");
        try {
            if (!currentHref || new URL(currentHref, document.baseURI).href === new URL(href, document.baseURI).href) {
                return;
            }
        } catch {
            if (currentHref === href) return;
        }
        existing.remove();
    }
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href = href;
    parent.appendChild(link);
}

function injectChunkScript(
    name: GleanChunkName,
    baseUrl: string,
    version: string,
    timeoutMs = 15000,
): Promise<void> {
    return new Promise((resolve, reject) => {
        if (typeof document === "undefined" || typeof document.getElementById !== "function") {
            reject(new Error(`当前运行环境无 DOM，无法加载分包：${name}`));
            return;
        }
        const parent = document.head || document.body;
        if (!parent || typeof parent.appendChild !== "function") {
            reject(new Error(`页面容器不可用，无法挂载分包脚本：${name}`));
            return;
        }
        const id = `lv-glean-chunk-js-${name}`;
        const src = `${baseUrl}chunks/${name}.js?v=${encodeURIComponent(version)}`;
        const existing = document.getElementById(id) as HTMLScriptElement | null;
        if (existing) {
            const currentSrc = existing.getAttribute("src");
            let sameSrc = !currentSrc || currentSrc === src;
            if (!sameSrc && currentSrc) {
                try {
                    sameSrc = new URL(currentSrc, document.baseURI).href === new URL(src, document.baseURI).href;
                } catch {}
            }
            if (sameSrc && window.__lvChunks?.[name]) {
                resolve();
                return;
            }
            existing.remove();
            if (window.__lvChunks) {
                delete window.__lvChunks[name];
            }
        }
        const script = document.createElement("script");
        script.id = id;
        script.src = src;
        script.async = false;
        const timer = setTimeout(() => {
            script.remove();
            reject(new Error(`拾遗分包加载超时（${src}）`));
        }, timeoutMs);
        script.onload = () => {
            clearTimeout(timer);
            resolve();
        };
        script.onerror = () => {
            clearTimeout(timer);
            script.remove();
            reject(new Error(`拾遗分包加载失败（${src}）`));
        };
        parent.appendChild(script);
    });
}

export function loadGleanChunk(
    name: GleanChunkName,
    options: LoadGleanChunkOptions = {},
): Promise<GleanChunkMount> {
    if (
        typeof window !== "undefined" &&
        window.__lvChunks?.[name] &&
        typeof window.__lvChunks[name] === "object" &&
        typeof window.__lvChunks[name].mount === "function"
    ) {
        return Promise.resolve(window.__lvChunks[name] as GleanChunkMount);
    }
    return (pending[name] ??= (async () => {
        const version =
            options.version ?? (typeof __LV_VERSION__ !== "undefined" ? __LV_VERSION__ : "2026.11.1");
        const timeoutMs = options.timeoutMs ?? 15000;
        const bases = options.baseCandidates ? [...options.baseCandidates] : buildGleanChunkBaseCandidates();
        const runScript = options.scriptInjector ?? injectChunkScript;
        const runCss = options.cssInjector ?? injectChunkCss;

        let lastError: unknown;
        for (const baseUrl of bases) {
            try {
                await runScript(name, baseUrl, version, timeoutMs);
                const reg = typeof window !== "undefined" ? window.__lvChunks : undefined;
                const mod = reg?.[name];
                if (!mod || typeof mod !== "object" || typeof mod.mount !== "function") {
                    lastError = new Error(`拾遗分包缺少有效注册导出：${name}（${baseUrl}）`);
                    continue;
                }
                runCss(name, baseUrl, version);
                return mod as GleanChunkMount;
            } catch (err) {
                lastError = err;
            }
        }
        invalidateGleanChunk(name);
        throw lastError instanceof Error
            ? lastError
            : new Error(`拾遗分包加载失败：${name}`);
    })().catch((err) => {
        delete pending[name];
        throw err;
    }));
}
