/**
 * Phase 2 扩展服务（独立懒分包 link-clip-ext，按需加载）：
 * - B 站可选 SESSDATA 字幕：凭据只经 lv-secret-host 保存/读取，绝不落明文；无 Cookie 零网络降级；
 * - 小红书公开页尽力提取 + 分享文案降级；不做任何签名逆向/登录绕过/公共代理；
 * - 人脉信任清单只读查询：window.siyuanContacts.lookupCreatorTrust，内存缓存，无匹配/未安装静默返回 null。
 */
import {
    BILI_API_BASE, renderSubtitleMarkdown, parseSubtitleJson, parseSubtitleTrackList, parseWbiKeys, pickSubtitleTrack, signWbiQuery,
    type BiliSubtitleSegment,
} from "../domain/bili-subtitle";
import {
    buildXhsPreview, extractXhsUrl, isXhsInput, parseXhsPublicHtml, parseXhsShareText,
} from "../domain/xhs-link";
import {
    badgeFromTrustRecord, buildCreatorTrustQuery, trustCacheKey, type CreatorTrustBadge,
} from "../domain/creator-trust-badge";
import { getLvSecretHostService, type LvSecretHostService, type LvSecretHostSession } from "../libs/lv-secret-host";

export const BILI_SESSDATA_SLOT = "lv_glean_bilibili_sessdata";
export const BILI_SESSDATA_OWNER = "siyuan-glean-link-clip";
const PROXY_ENDPOINT = "/api/network/forwardProxy";
const PROXY_TIMEOUT_MS = 12000;
const TRUST_TIMEOUT_MS = 2500;
const TRUST_CACHE_TTL_MS = 60_000;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export interface ExtDeps {
    fetchImpl?: typeof fetch;
    secretService?: LvSecretHostService;
    now?: () => number;
    getWindow?: () => any;
    signal?: AbortSignal;
}

type ForwardResult = { status: number; body: string; contentType: string };

function proxyFetch(url: string, opts: { headers?: Record<string, string>; deps?: ExtDeps; signal?: AbortSignal; timeoutMs?: number } = {}): Promise<ForwardResult> {
    const deps = opts.deps || {};
    const fetchImpl = deps.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
    if (!fetchImpl) return Promise.reject(new Error("fetch-unavailable"));
    const allowed = /^https:\/\/(?:api\.bilibili\.com|(?:[a-z0-9-]+\.)*hdslb\.com|(?:[a-z0-9-]+\.)*bilibili\.com|(?:[a-z0-9-]+\.)*bilivideo\.com|(?:www\.)?xiaohongshu\.com|(?:www\.)?xhslink\.com)(?:[/:?#]|$)/i;
    if (!allowed.test(url)) return Promise.reject(new Error("blocked-url"));
    const timeoutMs = Math.max(1000, Math.min(30000, opts.timeoutMs ?? PROXY_TIMEOUT_MS));
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const external = opts.signal ?? deps.signal;
    const onAbort = () => controller?.abort();
    if (controller && external) {
        if (external.aborted) controller.abort();
        else external.addEventListener("abort", onAbort, {once: true});
    }
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            try { controller?.abort(); } catch { /* ignore */ }
            reject(new Error("forward-timeout"));
        }, timeoutMs);
    });
    const headers = Object.entries(opts.headers || {}).map(([key, value]) => ({[key]: String(value)}));
    const payload = {
        url,
        method: "GET",
        headers,
        timeout: timeoutMs,
        redirect: true,
    };
    const request = Promise.resolve().then(() => fetchImpl(PROXY_ENDPOINT, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify(payload),
        ...(controller ? {signal: controller.signal} : {}),
    })).then(async (res) => {
        if (!res || typeof res.json !== "function") throw new Error("forward-invalid-response");
        const envelope = await res.json().catch(() => null) as {code?: number; msg?: string; data?: Record<string, unknown>} | null;
        if (!envelope || typeof envelope !== "object") throw new Error("forward-bad-envelope");
        if (envelope.code !== 0) throw new Error(String(envelope.msg || "forward-failed").slice(0, 160));
        const data = envelope.data || {};
        const status = Number(data.status ?? 0);
        const body = typeof data.body === "string" ? data.body : JSON.stringify(data.body ?? "");
        const contentType = String(data.contentType ?? "").trim();
        if (status >= 400) throw new Error(`http-${status}`);
        return { status, body, contentType };
    });
    return Promise.race([request, timeout]).finally(() => {
        if (timer) clearTimeout(timer);
        if (controller && external) external.removeEventListener?.("abort", onAbort);
    });
}

/* ---------------------------------- SESSDATA ---------------------------------- */

export function normalizeSessdataInput(raw: string): { ok: true; value: string } | { ok: false; reason: "empty" | "invalid" } {
    let text = String(raw ?? "").trim();
    if (!text) return { ok: false, reason: "empty" };
    const match = /(?:^|;\s*)SESSDATA\s*=\s*([^;\s]+)/i.exec(text);
    if (match) text = match[1]!.trim();
    if (!text || text.length > 4096 || /[\s\u0000-\u001f\u007f;,"'<>]/.test(text)) return { ok: false, reason: "invalid" };
    return { ok: true, value: text };
}

const sessionCache = new WeakMap<object, LvSecretHostSession>();

function sessdataSession(deps: ExtDeps = {}): LvSecretHostSession | null {
    try {
        const service = deps.secretService ?? getLvSecretHostService();
        let session = sessionCache.get(service as object);
        if (!session) {
            session = service.installSession(BILI_SESSDATA_OWNER, [BILI_SESSDATA_SLOT]);
            sessionCache.set(service as object, session);
        }
        return session;
    } catch {
        return null;
    }
}

export function readSessdata(deps: ExtDeps = {}): string {
    const session = sessdataSession(deps);
    if (!session) return "";
    try {
        const value = session.readSlot(BILI_SESSDATA_SLOT);
        return value && normalizeSessdataInput(value).ok ? value.trim() : "";
    } catch {
        return "";
    }
}

export function sessdataStatus(deps: ExtDeps = {}): { configured: boolean; source?: string } {
    const session = sessdataSession(deps);
    if (!session) return { configured: false };
    try {
        const item = session.status([BILI_SESSDATA_SLOT])[0];
        return { configured: Boolean(item?.configured), ...(item?.source ? {source: item.source} : {}) };
    } catch {
        return { configured: false };
    }
}

export async function saveSessdata(raw: string, deps: ExtDeps = {}): Promise<{ ok: boolean; reason?: string; configured?: boolean }> {
    const normalized = normalizeSessdataInput(raw);
    if (!normalized.ok) return { ok: false, reason: normalized.reason };
    const session = sessdataSession(deps);
    if (!session) return { ok: false, reason: "session-unavailable" };
    try {
        const result = await session.saveSlots({ [BILI_SESSDATA_SLOT]: normalized.value }, {
            purpose: "Bilibili subtitle fetch",
            source: "siyuan-glean/link-clip",
        });
        // 禁止任何明文兜底：保存失败即返回失败，不写浏览器本地存储/配置/文档。
        return result.ok && result.persisted ? { ok: true, configured: true } : { ok: false, reason: result.reason || "save-failed", configured: false };
    } catch {
        return { ok: false, reason: "save-failed", configured: false };
    }
}

export async function clearSessdata(deps: ExtDeps = {}): Promise<{ ok: boolean; reason?: string }> {
    const session = sessdataSession(deps);
    if (!session) return { ok: false, reason: "session-unavailable" };
    try {
        const result = await session.saveSlots({ [BILI_SESSDATA_SLOT]: "" }, {
            purpose: "Clear Bilibili subtitle cookie",
            source: "siyuan-glean/link-clip",
        });
        return result.ok && result.persisted ? { ok: true } : { ok: false, reason: result.reason || "clear-failed" };
    } catch {
        return { ok: false, reason: "clear-failed" };
    }
}

/* ------------------------------- Bilibili subtitles ------------------------------- */

export interface SubtitleOutcome {
    ok: boolean;
    segments: BiliSubtitleSegment[];
    reason?: "no-cred" | "expired" | "risk" | "no-subtitle" | "network" | "timeout" | "blocked";
}

function biliHeaders(sessdata: string): Record<string, string> {
    return { Cookie: `SESSDATA=${sessdata}`, Referer: "https://www.bilibili.com/", "User-Agent": UA };
}

export async function fetchBiliSubtitles(
    bvid: string,
    cid: number,
    sessdata: string,
    deps: ExtDeps = {},
): Promise<SubtitleOutcome> {
    if (!sessdata) return { ok: false, segments: [], reason: "no-cred" };
    if (!/^BV[0-9A-Za-z]{10}$/.test(bvid) || !Number.isFinite(cid) || cid <= 0) return { ok: false, segments: [], reason: "no-subtitle" };
    const now = deps.now ?? (() => Date.now());
    try {
        const nav = await proxyFetch(`${BILI_API_BASE}/x/web-interface/nav`, { headers: biliHeaders(sessdata), deps });
        let navPayload: unknown;
        try { navPayload = JSON.parse(nav.body); } catch { return { ok: false, segments: [], reason: "network" }; }
        const navCode = Number((navPayload as {code?: number})?.code ?? 0);
        if (navCode === -101) return { ok: false, segments: [], reason: "expired" };
        if (navCode === -412 || navCode === -352 || navCode === 429) return { ok: false, segments: [], reason: "risk" };
        const keys = parseWbiKeys(navPayload);
        if (!keys) return { ok: false, segments: [], reason: navCode === 0 ? "network" : "expired" };
        const query = signWbiQuery({ bvid, cid: String(cid) }, keys, Math.floor(now() / 1000));
        const playerRes = await proxyFetch(`${BILI_API_BASE}/x/player/wbi/v2?${query}`, { headers: biliHeaders(sessdata), deps });
        let playerPayload: unknown;
        try { playerPayload = JSON.parse(playerRes.body); } catch { return { ok: false, segments: [], reason: "network" }; }
        const code = Number((playerPayload as {code?: number})?.code ?? 0);
        if (code === -101) return { ok: false, segments: [], reason: "expired" };
        if (code === -412 || code === -352 || code === 429) return { ok: false, segments: [], reason: "risk" };
        if (code !== 0) return { ok: false, segments: [], reason: "network" };
        const track = pickSubtitleTrack(parseSubtitleTrackList(playerPayload));
        if (!track) return { ok: false, segments: [], reason: "no-subtitle" };
        let subPayload: unknown;
        try {
            const subRes = await proxyFetch(track.url, { headers: biliHeaders(sessdata), deps });
            subPayload = JSON.parse(subRes.body);
        } catch {
            return { ok: false, segments: [], reason: "network" };
        }
        const segments = parseSubtitleJson(subPayload);
        return segments.length ? { ok: true, segments } : { ok: false, segments: [], reason: "no-subtitle" };
    } catch (error) {
        const msg = error instanceof Error ? error.message : "";
        if (/timeout/i.test(msg)) return { ok: false, segments: [], reason: "timeout" };
        if (/blocked/.test(msg)) return { ok: false, segments: [], reason: "blocked" };
        return { ok: false, segments: [], reason: "network" };
    }
}

export async function enrichPreview(preview: any, deps: ExtDeps = {}): Promise<{ preview: any; subtitle: { state: string; count?: number; degraded?: boolean } }> {
    if (!preview || preview.platform !== "bilibili-video") return { preview, subtitle: { state: "not-bilibili", degraded: true } };
    if (String(preview.markdown || "").includes("## 字幕全文")) return { preview, subtitle: { state: "already" } };
    const bvid = String(preview.bvid || /BV[0-9A-Za-z]{10}/.exec(String(preview.url || ""))?.[0] || "");
    const cid = Number(preview.cid || 0);
    if (!bvid || !cid) return { preview, subtitle: { state: "no-cid", degraded: true } };
    const sessdata = readSessdata(deps);
    if (!sessdata) return { preview, subtitle: { state: "no-cred", degraded: true } };
    const outcome = await fetchBiliSubtitles(bvid, cid, sessdata, deps);
    if (!outcome.ok || outcome.segments.length === 0) {
        return { preview, subtitle: { state: outcome.reason || "no-subtitle", degraded: true } };
    }
    const subMarkdown = renderSubtitleMarkdown(outcome.segments, bvid);
    if (!subMarkdown) return { preview, subtitle: { state: "no-subtitle", degraded: true } };
    const markdown = `${String(preview.markdown || "").trim()}\n\n${subMarkdown}`;
    return { preview: { ...preview, markdown, subtitleCount: outcome.segments.length }, subtitle: { state: "ok", count: outcome.segments.length } };
}

/* ---------------------------------- Xiaohongshu ---------------------------------- */

export interface XhsPreviewOutcome {
    ok: boolean;
    preview?: any;
    degraded?: boolean;
    source?: "public" | "share-text";
    code?: string;
    message?: string;
}

export async function xhsPreview(raw: string, deps: ExtDeps = {}): Promise<XhsPreviewOutcome | null> {
    if (!isXhsInput(raw)) return null;
    const share = parseXhsShareText(raw);
    const url = share.url || extractXhsUrl(raw);
    if (!url) return { ok: false, code: "xhs-no-link", message: "请粘贴包含小红书链接的分享文案" };
    let publicParsed: ReturnType<typeof parseXhsPublicHtml> | null = null;
    try {
        const res = await proxyFetch(url, {
            headers: {"User-Agent": UA, Referer: "https://www.xiaohongshu.com/"},
            deps,
        });
        if (res.body) publicParsed = parseXhsPublicHtml(res.body, url);
    } catch {
        publicParsed = null;
    }
    const shareHasText = Boolean(share.description || (share.title && share.title !== "小红书笔记"));
    if (publicParsed?.ok) {
        const page = publicParsed.page;
        const tags = Array.from(new Set([...page.tags, ...share.tags])).slice(0, 20);
        const preview = buildXhsPreview({
            url,
            title: page.title || share.title || "小红书笔记",
            description: page.description || share.description,
            author: page.author || share.author,
            tags,
            cover: page.cover,
            degraded: false,
            source: "public",
        });
        return { ok: true, preview, degraded: false, source: "public" };
    }
    if (shareHasText) {
        const preview = buildXhsPreview({
            url,
            title: share.title,
            description: share.description,
            author: share.author,
            tags: share.tags,
            degraded: true,
            source: "share-text",
        });
        return { ok: true, preview, degraded: true, source: "share-text" };
    }
    return { ok: false, code: "xhs-degraded", message: "小红书公开页不可用（登录/验证/风控）；请粘贴 App 分享文案（含标题与链接）降级收录" };
}

/* ---------------------------------- Creator trust ---------------------------------- */

const trustCache = new Map<string, { at: number; badge: CreatorTrustBadge | null }>();
const trustInflight = new Map<string, Promise<CreatorTrustBadge | null>>();

export function clearTrustCache(): void {
    trustCache.clear();
    trustInflight.clear();
}

export async function lookupTrust(site: string, author: string, url: string, accountId?: string, deps: ExtDeps = {}): Promise<CreatorTrustBadge | null> {
    const query = buildCreatorTrustQuery(site, author, url, accountId);
    if (!query) return null;
    const getWindow = deps.getWindow ?? (() => (typeof window !== "undefined" ? window : (typeof globalThis !== "undefined" ? globalThis : undefined)));
    const win = getWindow() as any;
    const bridge = win?.siyuanContacts;
    const lookup = bridge && typeof bridge.lookupCreatorTrust === "function" ? bridge.lookupCreatorTrust.bind(bridge) : null;
    if (!lookup) return null;
    const key = trustCacheKey(query);
    const now = deps.now ?? (() => Date.now());
    const cached = trustCache.get(key);
    if (cached && now() - cached.at < TRUST_CACHE_TTL_MS) return cached.badge;
    const pending = trustInflight.get(key);
    if (pending) return pending;
    const task = (async () => {
        try {
            const record = await Promise.race([
                Promise.resolve().then(() => lookup(query)),
                new Promise<null>((resolve) => setTimeout(() => resolve(null), TRUST_TIMEOUT_MS)),
            ]);
            const badge = badgeFromTrustRecord(record);
            trustCache.set(key, { at: now(), badge });
            return badge;
        } catch {
            return null;
        } finally {
            trustInflight.delete(key);
        }
    })();
    trustInflight.set(key, task);
    return task;
}

export const linkClipExtApi = {
    normalizeSessdataInput,
    readSessdata,
    sessdataStatus,
    saveSessdata,
    clearSessdata,
    fetchBiliSubtitles,
    enrichPreview,
    xhsPreview,
    lookupTrust,
    clearTrustCache,
};
