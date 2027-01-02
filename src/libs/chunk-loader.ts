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
    | "link-clip"
    | "link-clip-ext"
    | "link-clip-v2"
    | "ai-batch"
    | "onboarding"
    | "roaming-dialog"
    | "library-qa"
    | "annotation-editor"
    | "lifecycle-dialogs"
    | "reader-dialogs"
    | "reader-tab"
    | "workbench-preview"
    | "dock-panel";

/** 共享 window.__lvChunks 中的拾遗专属键前缀：避免与闪卡/考试/人脉/其他分包裸键冲突。 */
export const GLEAN_CHUNK_REGISTRY_PREFIX = "siyuan-glean:";
export function gleanChunkRegistryKey(name: GleanChunkName): string {
    return `${GLEAN_CHUNK_REGISTRY_PREFIX}${name}`;
}

/** 共享 DOM 的脚本/样式节点 id 专属前缀（拾遗已使用 lv-glean-chunk，显式收口防跨插件互删）。 */
export function gleanChunkDomId(kind: "js" | "css", name: GleanChunkName): string {
    return `lv-glean-chunk-${kind}-${name}`;
}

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
        __lvGleanSvelte?: unknown;
        __lvGleanSvelteInternalClient?: unknown;
        __lvGleanSvelteInitOperations?: unknown;
        __lvGleanSvelteReactivity?: unknown;
        __lvGleanNoticeKit?: unknown;
        __lvGleanSecretHost?: unknown;
        __lvGleanAiRouter?: unknown;
        __lvGleanEcosystemBridge?: unknown;
        __lvGleanEncryptedNotebook?: unknown;
        __lvGleanSchema?: unknown;
        __lvGleanSettingsService?: unknown;
        __lvGleanIndexStore?: unknown;
        __lvGleanPrefs?: unknown;
    }
}

declare const __LV_VERSION__: string | undefined;

export const APPROVED_GLEAN_CHUNK_NAMES: ReadonlySet<string> = new Set<GleanChunkName>([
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
]);

const pending: Partial<Record<GleanChunkName, Promise<GleanChunkMount>>> = {};
const verifiedLoadedMounts = new WeakMap<object, Map<string, GleanChunkMount>>();

export function isApprovedGleanChunkName(name: string): name is GleanChunkName {
    return APPROVED_GLEAN_CHUNK_NAMES.has(String(name || ""));
}

export function isApprovedChunkBaseCandidate(baseUrl: string): boolean {
    if (typeof baseUrl !== "string") return false;
    const trimmed = baseUrl.trim();
    if (!trimmed || trimmed !== baseUrl || /[\u0000-\u001f?#\\]/.test(trimmed)) return false;
    if (trimmed.startsWith("//")) return false;
    const rawPathPart = trimmed.split(/[?#]/)[0] || "";
    if (rawPathPart.split("/").some((seg) => seg === "..")) return false;

    const loc =
        typeof window !== "undefined" && window.location
            ? window.location
            : typeof location !== "undefined"
                ? location
                : undefined;
    const proto = String(loc?.protocol || "").toLowerCase();
    const hasOrigin = typeof (loc as { origin?: unknown } | undefined)?.origin === "string"
        && (loc as { origin: string }).origin !== "null"
        && (loc as { origin: string }).origin.length > 0;

    if ((proto === "http:" || proto === "https:") && hasOrigin && typeof (loc as { href?: unknown })?.href === "string") {
        try {
            const resolved = new URL(trimmed, (loc as { href: string }).href);
            if (resolved.origin !== (loc as { origin: string }).origin) return false;
            if (resolved.protocol !== "http:" && resolved.protocol !== "https:") return false;
            if (resolved.pathname.split("/").some((seg) => seg === "..")) return false;
            return true;
        } catch {
            return false;
        }
    }

    // 无完整 window.location.origin 时仅允许相对路径（./ 或单斜杠 /），严禁任何外域/协议前缀
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) return false;
    return trimmed.startsWith("./") || (trimmed.startsWith("/") && !trimmed.startsWith("//"));
}

function getVerifiedMountMap(win: object): Map<string, GleanChunkMount> {
    let map = verifiedLoadedMounts.get(win);
    if (!map) {
        map = new Map<string, GleanChunkMount>();
        verifiedLoadedMounts.set(win, map);
    }
    return map;
}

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

/** 分包是否已经加载完成：弹层据此跳过「加载中」首帧，避免每次打开都闪一下骨架。 */
export function isGleanChunkLoaded(name: GleanChunkName): boolean {
    if (typeof window === "undefined" || !isApprovedGleanChunkName(name)) return false;
    if (pending[name]) return false;
    if (window.__lvChunks?.[gleanChunkRegistryKey(name)]) return true;
    return Boolean(verifiedLoadedMounts.get(window)?.has(name));
}

export function invalidateGleanChunk(name: GleanChunkName): void {
    delete pending[name];
    if (typeof window !== "undefined") {
        verifiedLoadedMounts.get(window)?.delete(name);
    }
    if (typeof document !== "undefined" && typeof document.getElementById === "function") {
        document.getElementById(gleanChunkDomId("js", name))?.remove();
        document.getElementById(gleanChunkDomId("css", name))?.remove();
    }
    const registryKey = gleanChunkRegistryKey(name);
    if (typeof window !== "undefined" && window.__lvChunks) {
        delete window.__lvChunks[registryKey];
    }
    const globalRegistry = (globalThis as { __lvChunks?: Record<string, unknown> }).__lvChunks;
    if (globalRegistry) delete globalRegistry[registryKey];
}

function injectChunkCss(name: GleanChunkName, baseUrl: string, version: string): void {
    if (!isApprovedGleanChunkName(name) || !isApprovedChunkBaseCandidate(baseUrl)) return;
    if (typeof document === "undefined" || typeof document.getElementById !== "function") return;
    const parent = document.head || document.body;
    if (!parent) return;
    const id = gleanChunkDomId("css", name);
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
            reject(new Error(`无 DOM：${name}`));
            return;
        }
        const parent = document.head || document.body;
        if (!parent || typeof parent.appendChild !== "function") {
            reject(new Error(`无容器：${name}`));
            return;
        }
        const id = gleanChunkDomId("js", name);
        const registryKey = gleanChunkRegistryKey(name);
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
            if (sameSrc && window.__lvChunks?.[registryKey]) {
                resolve();
                return;
            }
            existing.remove();
            if (window.__lvChunks) {
                delete window.__lvChunks[registryKey];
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
    if (!isApprovedGleanChunkName(name)) {
        return Promise.reject(new Error(`[GleanChunk] rejected unapproved chunk: ${String(name ?? "")}`));
    }
    const registryKey = gleanChunkRegistryKey(name);
    if (typeof window !== "undefined") {
        const verified = verifiedLoadedMounts.get(window)?.get(name);
        if (
            verified &&
            window.__lvChunks?.[registryKey] === verified &&
            typeof verified.mount === "function"
        ) {
            return Promise.resolve(verified);
        }
    }
    return (pending[name] ??= (async () => {
        const version =
            options.version ?? (typeof __LV_VERSION__ !== "undefined" ? __LV_VERSION__ : "2026.12.2");
        const timeoutMs = options.timeoutMs ?? 15000;
        const rawBases = options.baseCandidates ? [...options.baseCandidates] : buildGleanChunkBaseCandidates();
        const bases = rawBases.filter((candidate) => isApprovedChunkBaseCandidate(candidate));
        if (bases.length === 0) {
            throw new Error(`[GleanChunk] rejected untrusted base candidates for ${name}`);
        }
        const runScript = options.scriptInjector ?? injectChunkScript;
        const runCss = options.cssInjector ?? injectChunkCss;

        let lastError: unknown;
        for (const baseUrl of bases) {
            try {
                // 清理未经过本 loader 校验的预置全局对象，防止未受信任预注冒充已加载分包
                if (typeof window !== "undefined" && window.__lvChunks && !verifiedLoadedMounts.get(window)?.has(name)) {
                    delete window.__lvChunks[registryKey];
                }
                await runScript(name, baseUrl, version, timeoutMs);
                const reg = ((typeof window !== "undefined"
                    ? (window as unknown as { __lvChunks?: Record<string, unknown> }).__lvChunks
                    : undefined) ?? (globalThis as { __lvChunks?: Record<string, unknown> }).__lvChunks);
                const mod = reg?.[registryKey] as { mount?: unknown } | undefined;
                if (!mod || typeof mod !== "object" || typeof mod.mount !== "function") {
                    lastError = new Error(`拾遗分包缺少有效注册导出：${name}（${baseUrl}）`);
                    continue;
                }
                if (typeof window !== "undefined") {
                    getVerifiedMountMap(window).set(name, mod as GleanChunkMount);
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
