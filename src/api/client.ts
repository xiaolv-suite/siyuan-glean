/**
 * 内核 HTTP 传输层：api/ 是唯一允许发内核请求的地方（AGENTS.md 铁律）。
 * 端点形状以 docs/DATA-CONTRACT.md §5 与 scripts/spike 实证为准。
 */
import * as siyuan from "siyuan";
import { CLIP_REQUEST_ID_ATTR } from "../domain/schema";
import { fetchWithTimeout } from "../libs/core/lv-http";

export { CLIP_REQUEST_ID_ATTR };

export interface KernelResponse<T> {
    code: number;
    msg: string;
    data: T;
}

export const KERNEL_TIMEOUT_DEFAULT_MS = 60_000;
export const KERNEL_TIMEOUT_LONG_MS = 180_000;

/**
 * 内核传输错误的统一分类。错误对象保留原始 Error 身份（兼容宿主调用方），
 * 同时附加这些字段，调用方可用 isKernelRequestError 做结构化判断。
 */
export type KernelErrorKind = "network" | "timeout" | "permission" | "protocol" | "kernel" | "aborted" | "superseded";

export class KernelRequestError extends Error {
    readonly kind: KernelErrorKind;
    readonly route: string;
    readonly code?: number;
    readonly retryable: boolean;

    constructor(route: string, kind: KernelErrorKind, message: string, code?: number, retryable = kind === "network" || kind === "timeout") {
        super(message);
        this.name = "KernelRequestError";
        this.kind = kind;
        this.route = route;
        this.code = code;
        this.retryable = retryable;
    }
}

export function isKernelRequestError(error: unknown): error is KernelRequestError {
    if (!error || typeof error !== "object") return false;
    const value = error as Partial<KernelRequestError>;
    return typeof value.kind === "string" && typeof value.route === "string" && typeof value.retryable === "boolean";
}

/** 兼容宿主原始 Error 的分类读取；未知异常按内核错误处理。 */
export function kernelErrorKind(error: unknown): KernelErrorKind {
    if (isKernelRequestError(error)) return error.kind;
    const kind = (error as { kind?: unknown } | null)?.kind;
    if (kind === "permission" || kind === "network" || kind === "timeout" || kind === "protocol" || kind === "kernel" || kind === "aborted" || kind === "superseded") return kind;
    const message = error instanceof Error ? error.message : String(error ?? "");
    if (/timeout|超时/iu.test(message)) return "timeout";
    if (/network|offline|fetch|连接|网络/iu.test(message)) return "network";
    return "kernel";
}

export interface KernelRetryOptions {
    /** 总尝试次数（含第一次）；必须由调用方显式传入，最大 4 次。 */
    attempts?: number;
    /** 首次重试前等待毫秒数，默认 200。 */
    delayMs?: number;
    /** 指数退避倍数，默认 2。 */
    backoffFactor?: number;
    /** 单次等待上限，默认 2 秒。 */
    maxDelayMs?: number;
}

export interface KernelRequestOptions {
    timeoutMs?: number;
    signal?: AbortSignal;
    /** 显式请求键；只有传入该键时才合并相同 route 的并发请求。 */
    requestKey?: string;
    /** 显式最新请求键；同一键的旧响应会被丢弃并以 superseded 错误结束。 */
    latestKey?: string;
    /** 只有调用方确认本操作幂等/只读时设为 true，写操作必须保持 false。 */
    retryable?: boolean;
    /** 仅 retry + retryable:true 同时设置时重试。 */
    retry?: KernelRetryOptions;
}

const inflightRequests = new Map<string, Promise<unknown>>();
const latestGenerations = new Map<string, object>();

function decorateError(
    error: unknown,
    route: string,
    kind: KernelErrorKind,
    options: { code?: number; retryable?: boolean } = {},
): KernelRequestError {
    const message = error instanceof Error ? error.message : String(error ?? `${route} 请求失败`);
    const target = error instanceof Error ? error as KernelRequestError : new KernelRequestError(route, kind, message, options.code, options.retryable ?? (kind === "network" || kind === "timeout"));
    Object.defineProperties(target, {
        kind: { value: kind, enumerable: false, configurable: true },
        route: { value: route, enumerable: false, configurable: true },
        code: { value: options.code, enumerable: false, configurable: true },
        retryable: { value: options.retryable ?? (kind === "network" || kind === "timeout"), enumerable: false, configurable: true },
    });
    return target;
}

function permissionCode(code: number, message: string): boolean {
    return [401, 403, -401, -403].includes(code)
        || /(?:401|403|unauthori[sz]ed|forbidden|permission|权限|未登录|登录过期|订阅)/i.test(message);
}

const SYNC_LOCK_ERROR_RE = /(?:Access is denied|locked|正在应用同步改动|同步过程中|同步中止|正在同步)/i;

function isSyncLockMessage(message: string): boolean {
    return SYNC_LOCK_ERROR_RE.test(message);
}

export function formatKernelErrorForUser(error: unknown, fallback = "操作失败"): string {
    const raw = error instanceof Error ? error.message : String(error ?? "");
    if (!raw.trim()) return fallback;
    if (isSyncLockMessage(raw)) return "思源正在同步数据，请稍候再试";
    if (isKernelRequestError(error)) {
        if (error.kind === "aborted") return "操作已取消";
        if (error.kind === "timeout") return "请求超时，请重试";
        if (error.kind === "network") return "网络异常，请重试";
        if (error.kind === "permission") return "权限不足";
    }
    const cleaned = raw
        .replace(/\[?\/api\/[a-z0-9_/-]+\]?/gi, "")
        .replace(/\bkernel\s*error\b/gi, "")
        .replace(/\(?\bcode\s*[:=：]\s*-?\d+\)?/gi, "")
        .replace(/\bmsg\s*[:=：]/gi, "")
        .replace(/\(\s*fatal\s*\)/gi, "")
        .replace(/^[\s:：()\-.,]+|[\s:：()\-.,]+$/g, "")
        .trim();
    if (!cleaned || /^(TypeError|Error|AbortError|NetworkError|Failed to fetch|HTTP\s+\d+)/i.test(cleaned)) {
        if (/abort/i.test(raw)) return "操作已取消";
        if (/fetch|network|timeout/i.test(raw)) return "连接超时，请重试";
        return fallback;
    }
    return cleaned.length > 100 ? `${cleaned.slice(0, 97)}...` : cleaned;
}

function responseError<T>(route: string, response: KernelResponse<T>): KernelRequestError {
    const message = `${route} code=${response.code} msg=${response.msg || ""}`;
    if (permissionCode(response.code, response.msg || "")) {
        return decorateError(message, route, "permission", { code: response.code, retryable: false });
    }
    const isLockError = isSyncLockMessage(response.msg || "");
    return decorateError(message, route, "kernel", { code: response.code, retryable: isLockError });
}

function abortError(route: string): KernelRequestError {
    return decorateError(`${route} 请求已取消`, route, "aborted", { retryable: false });
}

function validateRetry(options: KernelRetryOptions | undefined): Required<KernelRetryOptions> | null {
    if (!options) return null;
    const attempts = Number.isSafeInteger(options.attempts) ? Math.min(4, Math.max(1, options.attempts!)) : 3;
    const delayMs = Number.isFinite(options.delayMs) ? Math.min(10_000, Math.max(0, options.delayMs!)) : 200;
    const backoffFactor = Number.isFinite(options.backoffFactor) ? Math.min(4, Math.max(1, options.backoffFactor!)) : 2;
    const maxDelayMs = Number.isFinite(options.maxDelayMs) ? Math.min(30_000, Math.max(0, options.maxDelayMs!)) : 2_000;
    return { attempts, delayMs, backoffFactor, maxDelayMs };
}

function waitBeforeRetry(route: string, delayMs: number, signal?: AbortSignal): Promise<void> {
    if (delayMs <= 0) {
        if (signal?.aborted) return Promise.reject(abortError(route));
        return Promise.resolve();
    }
    return new Promise<void>((resolve, reject) => {
        let timer: ReturnType<typeof setTimeout> | undefined;
        const onAbort = () => {
            if (timer) clearTimeout(timer);
            signal?.removeEventListener("abort", onAbort);
            reject(abortError(route));
        };
        timer = setTimeout(() => {
            signal?.removeEventListener("abort", onAbort);
            resolve();
        }, delayMs);
        if (signal) {
            if (signal.aborted) onAbort();
            else signal.addEventListener("abort", onAbort, { once: true });
        }
    });
}

function requestKeyFor(route: string, key: string | undefined): string | null {
    const trimmed = key?.trim();
    return trimmed ? `${route}\u0000${trimmed}` : null;
}

/** 写成功后淘汰同资源的在途读取，避免之后的读者复用旧响应。 */
function invalidateReadFlights(route: string, matches: (requestKey: string) => boolean): void {
    const prefix = `${route}\u0000`;
    for (const key of inflightRequests.keys()) {
        if (!key.startsWith(prefix)) continue;
        if (!matches(key.slice(prefix.length))) continue;
        inflightRequests.delete(key);
        latestGenerations.delete(key);
    }
}

function isReadProgressOnlyAttrs(attrs: unknown): boolean {
    if (!attrs || typeof attrs !== "object" || Array.isArray(attrs)) return false;
    const keys = Object.keys(attrs as Record<string, unknown>);
    if (keys.length === 0) return false;
    return keys.every((k) => k === "custom-lv-read-point" || k === "custom-clip-reading-position" || k === "custom-clip-reading-pos");
}

function invalidateBlockAttrReads(docId: string, options: { skipSql?: boolean } = {}): void {
    invalidateReadFlights("/api/attr/getBlockAttrs", (key) => key === `block-attrs:${docId}`);
    invalidateReadFlights("/api/attr/batchGetBlockAttrs", (key) => key.startsWith("batch-block-attrs:") && key.slice("batch-block-attrs:".length).split(",").includes(docId));
    if (!options.skipSql) {
        invalidateSqlReads();
    }
}

function invalidateSqlReads(): void {
    invalidateReadFlights("/api/query/sql", () => true);
}

function invalidateAllBlockReads(): void {
    invalidateSqlReads();
    invalidateReadFlights("/api/attr/getBlockAttrs", () => true);
    invalidateReadFlights("/api/attr/batchGetBlockAttrs", () => true);
    invalidateReadFlights("/api/block/getChildBlocks", () => true);
}

function invalidateAvReads(avId: string): void {
    if (!avId) return;
    invalidateReadFlights("/api/av/renderAttributeView", (key) => key.startsWith(`view:${avId}:`));
    invalidateReadFlights("/api/av/getAttributeViewItemIDsByBoundIDs", (key) => key.startsWith(`bound-docs:${avId}:`));
}

function invalidateAfterSuccessfulKernelWrite(route: string, body: Record<string, unknown> | FormData): void {
    const payload = typeof FormData !== "undefined" && body instanceof FormData ? {} : body as Record<string, unknown>;
    switch (route) {
        case "/api/attr/setBlockAttrs": {
            if (typeof payload.id === "string") {
                invalidateBlockAttrReads(payload.id, { skipSql: isReadProgressOnlyAttrs(payload.attrs) });
            }
            break;
        }
        case "/api/attr/batchSetBlockAttrs": {
            const rows = Array.isArray(payload.blockAttrs) ? payload.blockAttrs : [];
            for (const row of rows) {
                const id = (row as { id?: unknown } | null)?.id;
                if (typeof id === "string") invalidateBlockAttrReads(id);
            }
            break;
        }
        case "/api/filetree/createDocWithMd":
        case "/api/filetree/createDailyNote":
        case "/api/filetree/moveDocs":
            invalidateSqlReads();
            break;
        case "/api/filetree/removeDoc":
        case "/api/filetree/removeDocByID":
            invalidateAllBlockReads();
            break;
        case "/api/block/insertBlock":
        case "/api/block/prependBlock":
        case "/api/block/appendBlock":
        case "/api/block/updateBlock":
        case "/api/block/deleteBlock": {
            invalidateSqlReads();
            const parentId = typeof payload.parentID === "string" ? payload.parentID : "";
            invalidateReadFlights("/api/block/getChildBlocks", (key) => !parentId || key === `child-blocks:${parentId}`);
            invalidateReadFlights("/api/export/exportMdContent", () => true);
            invalidateReadFlights("/api/export/exportHTML", () => true);
            break;
        }
        case "/api/av/addAttributeViewKey":
        case "/api/av/addAttributeViewBlocks":
        case "/api/av/setAttributeViewBlockAttr":
            invalidateAvReads(typeof payload.avID === "string" ? payload.avID : "");
            break;
        case "/api/av/renderAttributeView":
            if (payload.createIfNotExist === true) invalidateAvReads(typeof payload.id === "string" ? payload.id : "");
            break;
        case "/api/inbox/removeShorthands":
            invalidateReadFlights("/api/inbox/getShorthands", () => true);
            invalidateReadFlights("/api/inbox/getShorthand", () => true);
            break;
        case "/api/ai/editor/saveAction":
        case "/api/ai/editor/removeAction":
            invalidateReadFlights("/api/ai/editor/lsActions", () => true);
            break;
        case "/api/riff/createRiffDeck":
        case "/api/riff/addRiffCards":
            invalidateReadFlights("/api/riff/getRiffDecks", () => true);
            break;
        // 3.9 闪卡 V2：卡组/卡片写成功后淘汰同一在途的 reviewSet 列表读取，
        // 避免之后的操作复用迁移前的旧响应。
        case "/api/flashcard/mutateEntities":
        case "/api/flashcard/createQuickSources":
        case "/api/flashcard/setReviewSetMemberships":
            invalidateReadFlights("/api/flashcard/listEntities", () => true);
            break;
        default:
            break;
    }
}

function supersededError(route: string): KernelRequestError {
    return decorateError(`${route} 请求已被更新的请求替代`, route, "superseded", { retryable: false });
}

async function kernelPostOnce<T>(route: string, body: Record<string, unknown> | FormData, options: KernelRequestOptions): Promise<T> {
    if (options.signal?.aborted) throw abortError(route);
    const fetchSyncPost = (siyuan as unknown as { fetchSyncPost?: (route: string, body: unknown) => Promise<KernelResponse<T>> }).fetchSyncPost;
    const fetchPost = (siyuan as unknown as { fetchPost?: (route: string, body: unknown, callback: (response: KernelResponse<T>) => void, failCallback?: (response: unknown) => void) => void }).fetchPost;
    const timeoutMs = options.timeoutMs ?? KERNEL_TIMEOUT_DEFAULT_MS;
    if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) throw new RangeError("timeoutMs must be positive");
    // SiYuan's promise API reports non-zero responses reliably; retain fetchPost only as a compatibility fallback.
    if (typeof fetchPost === "function" && typeof fetchSyncPost !== "function") {
        return new Promise<T>((resolve, reject) => {
            let settled = false;
            let timer: ReturnType<typeof setTimeout> | undefined;
            const cleanup = () => {
                if (timer) clearTimeout(timer);
                options.signal?.removeEventListener("abort", onAbort);
            };
            const finish = (callback: () => void) => {
                if (settled) return;
                settled = true;
                cleanup();
                callback();
            };
            const onAbort = () => finish(() => reject(abortError(route)));
            timer = setTimeout(() => finish(() => reject(decorateError(`${route} 请求超时（${Math.round(timeoutMs / 1000)}s 无响应）`, route, "timeout"))), timeoutMs);
            if (options.signal) options.signal.addEventListener("abort", onAbort, { once: true });
            if (options.signal?.aborted) {
                onAbort();
                return;
            }
            try {
                fetchPost(route, body, (response) => finish(() => {
                    if (!response || typeof response.code !== "number" || !Number.isFinite(response.code)) reject(decorateError(`${route} 返回异常响应`, route, "protocol", { retryable: false }));
                    else if (response.code !== 0) reject(responseError(route, response));
                    else resolve(response.data as T);
                }), () => finish(() => reject(decorateError(`${route} 网络请求失败`, route, "network"))));
            } catch (error) {
                finish(() => reject(decorateError(error, route, "network")));
            }
        });
    }
    // 关键优化：在真机浏览器中严禁对 AI 类与语义检索类长耗时请求调用 fetchSyncPost，杜绝全屏 Requesting... 阻塞遮罩
    const isNonBlockingFetch = (
        route.startsWith("/api/ai/")
        || route.includes("/ai/chat")
        || route === "/api/search/semanticSearchBlock"
    ) && typeof window !== "undefined";
    if (isNonBlockingFetch && typeof fetch === "function") {
        const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
        let timer: ReturnType<typeof setTimeout> | undefined;
        let timedOut = false;
        const onAbort = () => controller?.abort();
        if (options.signal) {
            if (options.signal.aborted) throw abortError(route);
            options.signal.addEventListener("abort", onAbort, { once: true });
        }
        if (controller) {
            timer = setTimeout(() => {
                timedOut = true;
                controller.abort();
            }, timeoutMs);
        }
        try {
            const timeoutPromise = new Promise<never>((_, reject) => {
                if (!controller) {
                    timer = setTimeout(() => reject(decorateError(`${route} 请求超时（${Math.round(timeoutMs / 1000)}s 无响应）`, route, "timeout")), timeoutMs);
                }
            });
            const fetchPromise = fetch(route, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body ?? {}),
                ...(controller ? { signal: controller.signal } : options.signal ? { signal: options.signal } : {}),
            }).catch((error) => {
                if (options.signal?.aborted) throw abortError(route);
                if (timedOut) throw decorateError(`${route} 请求超时（${Math.round(timeoutMs / 1000)}s 无响应）`, route, "timeout");
                throw decorateError(error, route, "network");
            }).then(async (res) => {
                const text = await res.text();
                if (options.signal?.aborted) throw abortError(route);
                let payload: unknown;
                try { payload = JSON.parse(text); } catch {
                    if (!res.ok) throw decorateError(`${route} HTTP ${res.status}`, route, res.status === 401 || res.status === 403 ? "permission" : "network", { code: res.status });
                    payload = { code: 0, msg: text, data: text };
                }
                if (!payload || typeof payload !== "object") {
                    throw decorateError(`${route} 返回异常响应`, route, "protocol", { retryable: false });
                }
                const record = payload as KernelResponse<T>;
                if (typeof record.code === "number" && Number.isFinite(record.code)) {
                    if (record.code !== 0) throw responseError(route, record);
                    return record.data as T;
                }
                if (!res.ok) throw decorateError(`${route} HTTP ${res.status}`, route, res.status === 401 || res.status === 403 ? "permission" : "network", { code: res.status });
                return payload as T;
            });
            return await (controller ? fetchPromise : Promise.race([fetchPromise, timeoutPromise]));
        } finally {
            if (timer) clearTimeout(timer);
            if (options.signal) options.signal.removeEventListener("abort", onAbort);
        }
    }

    if (typeof fetchSyncPost !== "function") throw decorateError("思源内核请求接口不可用", route, "protocol", { retryable: false });
    let timer: ReturnType<typeof setTimeout> | undefined;
    let abortListener: (() => void) | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(decorateError(`${route} 请求超时（${Math.round(timeoutMs / 1000)}s 无响应）`, route, "timeout")), timeoutMs);
    });
    const aborted = options.signal ? new Promise<never>((_, reject) => {
        abortListener = () => reject(abortError(route));
        if (options.signal!.aborted) abortListener();
        else options.signal!.addEventListener("abort", abortListener, { once: true });
    }) : null;
    try {
        const response = await Promise.race([Promise.resolve().then(() => fetchSyncPost(route, body)).catch((error) => { throw decorateError(error, route, "network"); }).then((value) => {
            if (!value || typeof value.code !== "number" || !Number.isFinite(value.code)) throw decorateError(`${route} 返回异常响应`, route, "protocol", { retryable: false });
            if (value.code !== 0) throw responseError(route, value);
            return value.data as T;
        }), timeout, aborted].filter(Boolean) as Promise<T>[]);
        return response;
    } finally {
        if (timer) clearTimeout(timer);
        if (abortListener) options.signal?.removeEventListener("abort", abortListener);
    }
}

function kernelPost<T>(
    route: string,
    body: Record<string, unknown> | FormData = {},
    options: KernelRequestOptions = {},
): Promise<T> {
    if (options.signal?.aborted) return Promise.reject(abortError(route));
    const key = options.signal ? null : requestKeyFor(route, options.requestKey);
    const existing = key ? inflightRequests.get(key) as Promise<T> | undefined : undefined;
    if (existing) return existing;
    const retry = options.retryable === true ? validateRetry(options.retry) : null;
    const latestKey = requestKeyFor(route, options.latestKey);
    const latestGeneration = latestKey ? {} : null;
    if (latestKey && latestGeneration) latestGenerations.set(latestKey, latestGeneration);
    const isLatest = () => !latestKey || latestGenerations.get(latestKey) === latestGeneration;
    const execute = async (): Promise<T> => {
        let attempt = 0;
        let lastError: unknown;
        const maxAttempts = retry ? retry.attempts : 3;
        while (attempt < maxAttempts) {
            attempt += 1;
            if (!isLatest()) throw supersededError(route);
            try {
                const result = await kernelPostOnce(route, body, options);
                if (!isLatest()) throw supersededError(route);
                invalidateAfterSuccessfulKernelWrite(route, body);
                return result as T;
            } catch (error) {
                lastError = error;
                if (!isLatest()) throw supersededError(route);
                const typed = isKernelRequestError(error) ? error : decorateError(error, route, "network");
                const isSyncLock = isSyncLockMessage(typed.message);
                const canRetry = retry ? (attempt < retry.attempts && typed.retryable) : (isSyncLock && attempt < 3);
                if (!canRetry) throw typed;
                const baseDelay = retry ? retry.delayMs : 250;
                const factor = retry ? retry.backoffFactor : 2;
                const maxD = retry ? retry.maxDelayMs : 1000;
                const delay = Math.min(maxD, baseDelay * factor ** (attempt - 1));
                await waitBeforeRetry(route, delay, options.signal);
            }
        }
        throw lastError;
    };
    if (!key) {
        const request = execute();
        if (latestKey) void request.then(() => undefined, () => undefined).finally(() => {
            if (latestGeneration && latestGenerations.get(latestKey) === latestGeneration) latestGenerations.delete(latestKey);
        });
        return request;
    }
    const request = execute();
    inflightRequests.set(key, request);
    void request.then(() => undefined, () => undefined).finally(() => {
        if (inflightRequests.get(key) === request) inflightRequests.delete(key);
        if (latestKey && latestGeneration && latestGenerations.get(latestKey) === latestGeneration) latestGenerations.delete(latestKey);
    });
    return request;
}

export { kernelPost };

export const BLOCK_ID_PATTERN = /^\d{14}-[0-9a-z]{7}$/;

export function isValidBlockId(value: unknown): value is string {
    return typeof value === "string" && BLOCK_ID_PATTERN.test(value.trim());
}

const createDocFlights = new Map<string, Promise<unknown>>();

/** 按 (notebookId, hPath, requestId) 合并并发建文请求，避免双击或竞争产生同名重复文档。
 *  剪藏入口必须传 requestId：不同凭证绝不能共用同一个 Promise，否则会把一篇文档记成两次创建。 */
export async function withCreateDocSingleFlight<T>(
    notebookId: string,
    hPath: string,
    task: () => Promise<T>,
    options: { requestId?: string } = {},
): Promise<T> {
    const key = `${notebookId.trim()}::${hPath.trim()}::${options.requestId?.trim() || ""}`;
    const existing = createDocFlights.get(key) as Promise<T> | undefined;
    if (existing) return existing;
    const promise = (async () => task())();
    createDocFlights.set(key, promise);
    try {
        return await promise;
    } finally {
        if (createDocFlights.get(key) === promise) {
            createDocFlights.delete(key);
        }
    }
}

/** 实时查询指定笔记本和路径下的文档 ID 列表（不依赖异步 SQL 索引）。 */
export async function getDocIdsByHPath(notebookId: string, hPath: string): Promise<string[]> {
    if (!notebookId?.trim() || !hPath?.trim()) return [];
    const data = await kernelPost<unknown>("/api/filetree/getIDsByHPath", {
        notebook: notebookId.trim(),
        path: hPath.trim(),
    });
    if (!Array.isArray(data)) return [];
    return data
        .map((id) => (typeof id === "string" ? id.trim() : ""))
        .filter((id) => isValidBlockId(id));
}

/** 同本只读回查：当 createDocWithMd 超时或返回异常时，先按精确 (notebook, hPath) 回查是否已落盘。
 *  注意：本函数没有"本次创建"凭证，查到的同路径最大 ID 可能是同名旧文，只允许用于
 *  非破坏性判断；剪藏建文必须改用 {@link findCreatedClipDoc}。 */
export async function findCreatedDocInNotebook(notebookId: string, hPath: string): Promise<string | null> {
    const nb = notebookId?.trim();
    const path = hPath?.trim();
    if (!nb || !path) return null;
    try {
        const ids = await getDocIdsByHPath(nb, path);
        if (ids.length > 0) {
            return [...ids].sort().at(-1) ?? ids[0] ?? null;
        }
    } catch {
        // 回退只读 SQL 再次核对同本同路径
    }
    try {
        const rows = await querySql<{ id?: unknown; box?: unknown; hpath?: unknown }>(
            `SELECT id, box, hpath FROM blocks WHERE box = '${nb.replace(/'/g, "''")}' AND hpath = '${path.replace(/'/g, "''")}' AND type = 'd' ORDER BY created DESC LIMIT 5`,
        );
        for (const row of rows ?? []) {
            const id = typeof row?.id === "string" ? row.id.trim() : "";
            const box = typeof row?.box === "string" ? row.box.trim() : "";
            const rowPath = typeof row?.hpath === "string" ? row.hpath.trim() : "";
            if (isValidBlockId(id) && box === nb && rowPath === path) {
                return id;
            }
        }
    } catch {
        // 回查失败维持 null，交由调用方 fail-closed 处理
    }
    return null;
}

/** 建文前预生成的唯一凭证。内核 createDocWithMd 支持显式 id（3.8.4+ 已核实），
 *  超时后只认这个 ID / 属性，不再按同路径最大 ID 猜测。 */
export function newClipRequestId(now: Date = new Date()): string {
    return newNodeId(now);
}

export interface ClipCreateLookup {
    /** found：凭证命中的本次文档；absent：两次只读查询都确认没有文档；unverifiable：无法自证。 */
    status: "found" | "absent" | "unverifiable";
    docId?: string;
    /** 同路径已存在的候选文档（含同名旧文），仅在无法自证时返回。 */
    candidates: string[];
}

function uniqueValidIds(ids: Iterable<unknown>): string[] {
    const out: string[] = [];
    const seen = new Set<string>();
    for (const value of ids) {
        const id = typeof value === "string" ? value.trim() : "";
        if (!isValidBlockId(id) || seen.has(id)) continue;
        seen.add(id);
        out.push(id);
    }
    return out;
}

/** 超时回查只认本次建文凭证：预生成的文档 ID，或文档上的 CLIP_REQUEST_ID_ATTR。
 *  查不到凭证时返回同路径候选，绝不把最大 ID 当新建文档。 */
export async function findCreatedClipDoc(
    notebookId: string,
    hPath: string,
    requestId: string,
): Promise<ClipCreateLookup> {
    const nb = notebookId?.trim();
    const path = hPath?.trim();
    const req = requestId?.trim();
    if (!nb || !path || !isValidBlockId(req)) {
        return { status: "unverifiable", candidates: [] };
    }

    const ids = new Set<string>();
    let hpathReadOk = false;
    let sqlReadOk = false;

    try {
        for (const id of await getDocIdsByHPath(nb, path)) ids.add(id);
        hpathReadOk = true;
    } catch {
        // 继续用 SQL 兜底；两次都失败才会判 unverifiable
    }

    if (!ids.has(req)) {
        try {
            const rows = await querySql<{ id?: unknown }>(
                `SELECT id FROM blocks WHERE box = '${nb.replace(/'/g, "''")}' AND hpath = '${path.replace(/'/g, "''")}' AND type = 'd' ORDER BY created DESC LIMIT 20`,
            );
            for (const row of rows ?? []) {
                const id = typeof row?.id === "string" ? row.id.trim() : "";
                if (isValidBlockId(id)) ids.add(id);
            }
            sqlReadOk = true;
        } catch {
            // 见上
        }
    }

    const all = uniqueValidIds(ids);
    if (ids.has(req)) {
        return { status: "found", docId: req, candidates: all.filter((id) => id !== req) };
    }

    // 双保险：内核未按显式 id 建文时，读取同路径候选的属性凭证。
    for (const id of all) {
        try {
            const attrs = await getBlockAttrs(id);
            if (attrs?.[CLIP_REQUEST_ID_ATTR] === req) {
                return { status: "found", docId: id, candidates: all.filter((candidate) => candidate !== id) };
            }
        } catch {
            // 单篇属性读失败不影响其它候选
        }
    }

    if (!hpathReadOk || !sqlReadOk) {
        return { status: "unverifiable", candidates: all };
    }
    if (all.length > 0) {
        return { status: "unverifiable", candidates: all };
    }
    return { status: "absent", candidates: [] };
}

/** 校验文档是否由本次 requestId 创建：ID 等于凭证，或文档带本次凭证属性。
 *  跨入口并发时，收到别人的 ID 必须 fail-closed，不得打标、不得出队。 */
export async function verifyClipDocOwnership(docId: string, requestId: string): Promise<boolean> {
    const id = docId?.trim();
    const req = requestId?.trim();
    if (!isValidBlockId(id) || !isValidBlockId(req)) return false;
    if (id === req) return true;
    try {
        const attrs = await getBlockAttrs(id);
        return attrs?.[CLIP_REQUEST_ID_ATTR] === req;
    } catch {
        return false;
    }
}

function normalizeExportedBody(text: unknown): string {
    return String(text ?? "")
        .replace(/\r\n?/g, "\n")
        // 内核会把换行导出为 Markdown 硬换行（行尾两个空格）；只消除这个已知附加格式。
        .replace(/[ \t]+$/gm, "")
        .replace(/\n+$/, "");
}

/** 出队/报成功前核对本文正文完整落库。只去掉内核附加的 YAML/标题（导出参数关闭）和尾部换行；
 *  保留用户原有的空白与头部，任何截断/替换都不算成功。 */
export async function verifyClipDocBody(docId: string, markdown: string): Promise<boolean> {
    if (!isValidBlockId(docId) || !String(markdown ?? "").trim()) return false;
    try {
        const exported = await exportMdContent(docId, { yfm: false, addTitle: false });
        const actual = normalizeExportedBody(exported?.content);
        const expected = normalizeExportedBody(markdown);
        return Boolean(actual) && actual === expected;
    } catch {
        return false;
    }
}

/** 删除建文占位文档前必须自证：ID 等于本次凭证，或文档属性带本次凭证；且不能已有收录状态。
 *  读属性失败、凭证不符、已带状态一律返回 false，绝不删除。按 ID 删除，避免同路径多篇时删错旧文。 */
export async function removeClipPlaceholderIfOwned(docId: string, requestId: string): Promise<boolean> {
    const id = docId?.trim();
    const req = requestId?.trim();
    if (!isValidBlockId(id) || !isValidBlockId(req)) return false;
    try {
        const attrs = await getBlockAttrs(id);
        if (attrs?.["custom-clip-status"]) return false;
        const owned = id === req || attrs?.[CLIP_REQUEST_ID_ATTR] === req;
        if (!owned) return false;
        await removeDocByID(id);
        return true;
    } catch {
        return false;
    }
}

/** 生成合法节点 ID（yyyyMMddHHmmss-xxxxxxx，同 Lute.NewNodeID 格式）。 */
export function newNodeId(now: Date = new Date()): string {
    const pad = (value: number, width: number) => String(value).padStart(width, "0");
    const stamp = `${now.getFullYear()}${pad(now.getMonth() + 1, 2)}${pad(now.getDate(), 2)}${pad(now.getHours(), 2)}${pad(now.getMinutes(), 2)}${pad(now.getSeconds(), 2)}`;
    const charset = "0123456789abcdefghijklmnopqrstuvwxyz";
    let rand = "";
    for (let i = 0; i < 7; i += 1) rand += charset[Math.floor(Math.random() * charset.length)];
    return `${stamp}-${rand}`;
}

/* ---------- attr：文档属性（根块 IAL） ---------- */

export type Ial = Record<string, string>;

export async function getBlockAttrs(id: string): Promise<Ial> {
    return kernelPost<Ial>("/api/attr/getBlockAttrs", { id }, {
        requestKey: `block-attrs:${id}`,
        latestKey: `block-attrs:${id}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
}

export async function setBlockAttrs(id: string, attrs: Record<string, string | null>): Promise<void> {
    await kernelPost("/api/attr/setBlockAttrs", { id, attrs });
}

export interface BlockAttrsPair {
    id: string;
    attrs: Ial;
}

/**
 * 批量读属性。内核响应是 `{[id]: attrs}` 映射（apicontract.BatchGetBlockAttrs，
 * kernel/api/attr.go:36），此处拍平成数组；请求里不存在的 id 不会出现在结果中。
 */
export async function batchGetBlockAttrs(ids: string[]): Promise<BlockAttrsPair[]> {
    if (ids.length === 0) return [];
    const requestIds = [...new Set(ids)].sort();
    const requestKey = `batch-block-attrs:${requestIds.join(",")}`;
    const data = await kernelPost<Record<string, Ial>>("/api/attr/batchGetBlockAttrs", { ids }, {
        requestKey,
        latestKey: requestKey,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    const pairs: BlockAttrsPair[] = [];
    for (const [id, attrs] of Object.entries(data ?? {})) {
        pairs.push({ id, attrs: attrs ?? {} });
    }
    return pairs;
}

export async function batchSetBlockAttrs(
    reqs: { id: string; attrs: Record<string, string | null> }[]
): Promise<void> {
    if (reqs.length === 0) return;
    // 内核请求形状：{blockAttrs: [{id, attrs}]}（apicontract.BatchSetBlockAttrsRequest）
    await kernelPost("/api/attr/batchSetBlockAttrs", {
        blockAttrs: reqs.map((req) => ({ id: req.id, attrs: req.attrs })),
    });
}

/* ---------- SQL ---------- */

export interface DocRow {
    id: string;
    content: string;
    hpath: string;
    box: string;
    updated: string;
    /** 搜索结果中的块标签；资格仍由精确 token 校验，SQL LIKE 只圈定范围。 */
    tag?: string;
}

/** 跑一条只读 SQL；思源索引异步刷新，写后立刻查可能短暂滞后 */
export async function querySql<T = Record<string, unknown>>(stmt: string): Promise<T[]> {
    const data = await kernelPost<T[]>("/api/query/sql", { stmt }, {
        requestKey: `sql:${stmt}`,
        latestKey: `sql:${stmt}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    return Array.isArray(data) ? data : [];
}

/* ---------- notebook / filetree ---------- */

export interface NotebookMeta {
    id: string;
    name: string;
    closed?: boolean;
    /** 3.9 加密笔记本标记（lsNotebooks 原始字段，未加密时不返回） */
    encrypted?: boolean;
    unlocked?: boolean;
    state?: string;
}

interface RawNotebookMeta {
    id: string;
    name: string;
    closed?: boolean;
    encrypted?: unknown;
    unlocked?: unknown;
    state?: unknown;
}

/** lsNotebooks 原始条目 → 准入视图（3.9 起带 encrypted/unlocked/state，仅保留布尔/字符串形态） */
export function toNotebookMeta(raw: RawNotebookMeta): NotebookMeta {
    const out: NotebookMeta = { id: raw.id, name: raw.name };
    if (typeof raw.closed === "boolean") out.closed = raw.closed;
    if (raw.encrypted === true) out.encrypted = true;
    if (raw.unlocked === true) out.unlocked = true;
    if (typeof raw.state === "string" && raw.state.trim()) out.state = raw.state.trim();
    return out;
}

export async function listNotebooks(): Promise<NotebookMeta[]> {
    const data = await kernelPost<{ notebooks: RawNotebookMeta[] }>("/api/notebook/lsNotebooks", {}, {
        requestKey: "all",
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    return (data?.notebooks ?? []).map(toNotebookMeta).filter((notebook) => !notebook.closed);
}

/** 全量笔记本准入清单（含已关闭笔记本）：加密本前置拦截用，与 listNotebooks 共用同一端点。
 *  只读尽力而为：不重试、不占 UI 的 requestKey，失败时由调用方放行给内核兜底。 */
export async function listAllNotebookAccess(): Promise<NotebookMeta[]> {
    const data = await kernelPost<{ notebooks: RawNotebookMeta[] }>("/api/notebook/lsNotebooks", {}, {
        retryable: false,
    });
    return (data?.notebooks ?? []).map(toNotebookMeta);
}

/** 导出文档为 markdown（迁移器读正文用；返回 content 已含正文 markdown） */
export interface ExportMarkdownOptions {
    yfm?: boolean;
    addTitle?: boolean;
    refMode?: 2;
}

/** 只读检查思源 /data/<target> 资源是否存在；缺失/存在/网络未知不抛错（供只读死链体检）。 */
export const GLEAN_ASSET_CHECK_TIMEOUT_MS = 15_000;

export async function checkSiyuanAssetExists(
    target: string,
    options: { timeoutMs?: number; fetchImpl?: typeof fetch } = {},
): Promise<boolean | null> {
    const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
    if (!fetchImpl) return null;
    const timeoutMs = Number.isFinite(options.timeoutMs) && (options.timeoutMs ?? 0) > 0
        ? options.timeoutMs!
        : GLEAN_ASSET_CHECK_TIMEOUT_MS;
    try {
        return await fetchWithTimeout("/api/file/getFile", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: `/data/${String(target ?? "").replace(/^\/+/, "")}` }),
        }, {
            timeoutMs,
            fetchFn: fetchImpl,
            read: async (res) => {
                if (res.status === 404) return false;
                if (!res.ok) return null;
                const contentType = res.headers?.get?.("content-type") || "";
                if (contentType.includes("application/json")) {
                    const payload = await res.json().catch(() => null) as { code?: unknown } | null;
                    if (payload && typeof payload.code === "number") return payload.code === 0;
                    return Boolean(payload);
                }
                try { void res.body?.cancel?.(); } catch { /* ignore body cancel */ }
                return true;
            },
        });
    } catch {
        return null;
    }
}

export async function exportMdContent(id: string, options: ExportMarkdownOptions = {}): Promise<{ hPath: string; content: string }> {
    // 大文档导出可能超过默认 60s，走长超时（迁移器/收录主链路）
    const key = `markdown:${id}:${JSON.stringify(options)}`;
    return kernelPost<{ hPath: string; content: string }>("/api/export/exportMdContent", { id, ...options }, {
        timeoutMs: KERNEL_TIMEOUT_LONG_MS,
        requestKey: key,
        latestKey: key,
        retryable: true,
        retry: { attempts: 2, delayMs: 250, maxDelayMs: 500 },
    });
}

const readyMetadataNotebooks = new Set<string>();
const ensuredParentPaths = new Set<string>();
const parentMetaFlights = new Map<string, Promise<void>>();

function clearDocPathMetadataCache(notebookId: string, hPath: string): void {
    readyMetadataNotebooks.delete(notebookId);
    const parts = String(hPath || "").split("/").filter(Boolean);
    for (let i = 1; i < parts.length; i += 1) {
        const prefix = `/${parts.slice(0, i).join("/")}`;
        ensuredParentPaths.delete(`${notebookId}:${prefix}`);
    }
}

async function ensureNotebookAndParentMetadata(notebookId: string, hPath: string): Promise<void> {
    if (!readyMetadataNotebooks.has(notebookId)) {
        try {
            const listed = await kernelPost<{ notebooks: NotebookMeta[] }>("/api/notebook/lsNotebooks", {});
            const target = (listed?.notebooks ?? []).find((nb) => nb.id === notebookId);
            if (target?.closed) {
                await kernelPost("/api/notebook/openNotebook", { notebook: notebookId });
                await new Promise((resolve) => setTimeout(resolve, 200));
            }
            readyMetadataNotebooks.add(notebookId);
        } catch (error) {
            readyMetadataNotebooks.delete(notebookId);
            throw error;
        }
    }
    const parts = String(hPath || "").split("/").filter(Boolean);
    if (parts.length <= 1) return;
    for (let i = 1; i < parts.length; i += 1) {
        const prefix = `/${parts.slice(0, i).join("/")}`;
        const cacheKey = `${notebookId}:${prefix}`;
        if (ensuredParentPaths.has(cacheKey)) continue;
        const active = parentMetaFlights.get(cacheKey);
        if (active) {
            await active;
            continue;
        }
        const ensureOneParent = (async () => {
            const existing = await querySql<{ id: string }>(
                `SELECT id FROM blocks WHERE box = '${notebookId.replace(/'/g, "''")}' AND hpath = '${prefix.replace(/'/g, "''")}' AND type = 'd' LIMIT 1`
            );
            if (existing.length > 0) {
                ensuredParentPaths.add(cacheKey);
                return;
            }
            try {
                await kernelPost<string>("/api/filetree/createDocWithMd", {
                    notebook: notebookId,
                    path: prefix,
                    markdown: `# ${parts[i - 1]}`,
                });
                ensuredParentPaths.add(cacheKey);
                await new Promise((resolve) => setTimeout(resolve, 150));
            } catch (error) {
                ensuredParentPaths.delete(cacheKey);
                throw error;
            }
        })();
        parentMetaFlights.set(cacheKey, ensureOneParent);
        try {
            await ensureOneParent;
        } finally {
            if (parentMetaFlights.get(cacheKey) === ensureOneParent) {
                parentMetaFlights.delete(cacheKey);
            }
        }
    }
}

/** 创建文档（同路径会再建新文档，不幂等——调用方先查重，人脉 D-0007 同款结论）。返回文档 ID。
 * 思源 3.8.9+ 新建笔记本或自动补建多级父目录时，若父级或笔记本 document_metadata 尚未就绪会返回前置拒止 "document metadata is not ready"（未发生目标文档写入），对此按需打开已关闭笔记本并确保父目录就绪后再创建。
 */
/**
 * 中央加密本写入口卫兵：所有建文档最终都走 createDocWithMd，把「目标笔记本是否加密」
 * 的判定注册到这里，任何漏加前置守卫的调用方也会在写第一个文档前失败，而不是写到一半。
 * 注册方（services/encrypted-notebook）自己持有缓存并抛可读错误；未注册时放行给内核兜底。
 */
export type DocWriteGuard = (notebookId: string) => Promise<void> | void;
let docWriteGuard: DocWriteGuard | null = null;
export function registerDocWriteGuard(guard: DocWriteGuard | null): void {
    docWriteGuard = guard;
}

export interface CreateDocOptions {
    /** 建文凭证：预生成文档 ID。内核 API 支持显式 id（3.8.4+），超时回查只认这个 ID。 */
    id?: string;
}

export async function createDocWithMd(
    notebookId: string,
    hPath: string,
    markdown: string,
    tags?: string,
    options: CreateDocOptions = {},
): Promise<string> {
    if (docWriteGuard) await docWriteGuard(notebookId);
    const payload = {
        notebook: notebookId,
        path: hPath,
        markdown,
        ...(tags ? { tags } : {}),
        ...(options.id ? { id: options.id } : {}),
    };
    for (let attempt = 0; attempt < 10; attempt += 1) {
        try {
            return await kernelPost<string>("/api/filetree/createDocWithMd", payload);
        } catch (error) {
            clearDocPathMetadataCache(notebookId, hPath);
            if (attempt < 9 && /document metadata is not ready/i.test(String((error as Error)?.message ?? error ?? ""))) {
                await ensureNotebookAndParentMetadata(notebookId, hPath);
                await new Promise((resolve) => setTimeout(resolve, 200));
                continue;
            }
            throw error;
        }
    }
    return kernelPost<string>("/api/filetree/createDocWithMd", payload);
}

/** 移动文档到目标笔记本/文档路径；生命周期服务只通过此 API 调用内核。 */
export async function moveDocs(fromPaths: string[], toNotebook: string, toPath: string): Promise<void> {
    if (fromPaths.length === 0) return;
    if (!fromPaths.every((path) => typeof path === "string" && path.length > 0)) throw new Error("Invalid move paths");
    await kernelPost("/api/filetree/moveDocs", { fromPaths, toNotebook, toPath });
}

/** 永久删除文档；调用方必须先完成路径与 ID 配对确认。 */
export async function removeDoc(notebookId: string, path: string): Promise<void> {
    if (!notebookId || !path) throw new Error("Invalid document removal target");
    await kernelPost("/api/filetree/removeDoc", { notebook: notebookId, path });
}

/** 按文档 ID 永久删除；同名同路径存在多篇时不会误删第一篇。 */
export async function removeDocByID(id: string): Promise<void> {
    if (!isValidBlockId(id)) throw new Error("Invalid document removal target");
    await kernelPost("/api/filetree/removeDocByID", { id });
}

/* ---------- block 子块（高亮聚合） ---------- */

export interface BlockRow {
    id: string;
    content: string;
    markdown: string;
    type: string;
    root_id: string;
    box: string;
    ial?: string;
}

export interface HeadingRow {
    id: string;
    content: string;
    type: string;
    subtype?: string;
    root_id: string;
    sort: number;
}

export async function listHeadingBlocks(
    rootDocId: string,
    afterSort = -1,
    afterId = "",
    limit = 500,
): Promise<HeadingRow[]> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(rootDocId)) throw new Error("Invalid outline root ID");
    if (!Number.isSafeInteger(afterSort) || afterSort < -1) throw new Error("Invalid outline cursor");
    if (afterId && !/^\d{14}-[0-9a-z]{7}$/.test(afterId)) throw new Error("Invalid outline cursor ID");
    const pageSize = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 500) : 500;
    return querySql<HeadingRow>(
        `SELECT id, content, type, subtype, root_id, sort FROM blocks WHERE root_id = '${rootDocId}' AND type = 'h' AND subtype IN ('h1','h2','h3','h4','h5','h6') AND (sort > ${afterSort} OR (sort = ${afterSort} AND id > '${afterId}')) ORDER BY sort ASC, id ASC LIMIT ${pageSize}`,
    );
}

export interface ChildBlockRow {
    id: string;
    type: string;
    subType?: string;
    content?: string;
}

export async function listChildBlocks(id: string): Promise<ChildBlockRow[]> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(id)) throw new Error("Invalid child block parent ID");
    const rows = await kernelPost<unknown>("/api/block/getChildBlocks", { id }, {
        requestKey: `child-blocks:${id}`,
        latestKey: `child-blocks:${id}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    if (!Array.isArray(rows) || rows.length > 50000) throw new Error("Invalid child block response");
    const ids = new Set<string>();
    return rows.map((raw) => {
        const row = raw as Partial<ChildBlockRow> | null;
        if (!row || typeof row.id !== "string" || !/^\d{14}-[0-9a-z]{7}$/.test(row.id)
            || ids.has(row.id) || typeof row.type !== "string" || !row.type
            || (row.subType !== undefined && typeof row.subType !== "string")
            || (row.content !== undefined && typeof row.content !== "string")) throw new Error("Invalid child block row");
        ids.add(row.id);
        return { id: row.id, type: row.type, subType: row.subType, content: row.content };
    });
}

function highlightSqlIdList(ids: readonly string[]): string[] {
    if (ids.length > 200 || ids.some((id) => !/^\d{14}-[0-9a-z]{7}$/.test(id))) throw new Error("Invalid highlight IDs");
    return [...new Set(ids)];
}

function highlightSqlIds(ids: readonly string[]): string {
    return highlightSqlIdList(ids).map((id) => `'${id}'`).join(",");
}

/** 高亮块/文档批量读取的分片大小：≤64 且带显式 LIMIT，避免内核默认 64 行截断。 */
const HIGHLIGHT_SQL_ID_CHUNK_SIZE = 50;

async function highlightQuery<T>(stmt: string): Promise<T[]> {
    const data = await kernelPost<T[]>("/api/query/sql", { stmt }, {
        requestKey: `sql:${stmt}`,
        latestKey: `sql:${stmt}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
    if (!Array.isArray(data)) throw new Error("Invalid highlight query response");
    return data;
}

export async function listHighlightBlocks(rootDocIds: readonly string[], afterId = "", limit = 500): Promise<BlockRow[]> {
    const roots = highlightSqlIds(rootDocIds);
    if (!roots) return [];
    if (afterId && !/^\d{14}-[0-9a-z]{7}$/.test(afterId)) throw new Error("Invalid highlight cursor");
    const pageSize = Number.isSafeInteger(limit) && limit > 0 ? Math.min(limit, 500) : 500;
    const marker = 'custom-clip-highlight="';
    const tail = `substr(ial, instr(ial, '${marker}') + ${marker.length})`;
    return highlightQuery<BlockRow>(
        `SELECT id, content, markdown, type, root_id, box, ial FROM blocks
         WHERE root_id IN (${roots}) AND type <> 'd'
         AND (instr(ial, 'custom-clip-unmarked="true"') = 0 AND instr(ial, 'custom-clip-unmarked=true') = 0)
         AND (type = 'b' OR instr(ial, 'custom-lv-glean-highlight=') > 0
              OR (instr(ial, '${marker}') > 0 AND trim(substr(${tail}, 1, instr(${tail}, '"') - 1)) <> '')
              OR instr(ial, 'custom-siyuan-comment="') > 0 OR instr(ial, 'custom-siyuan-comment=') > 0
              OR (instr(ial, 'memo="') > 0 AND instr(ial, 'custom-glean-slot=') = 0))
         ${afterId ? `AND id > '${afterId}'` : ""}
         ORDER BY id ASC LIMIT ${pageSize}`
    );
}

async function queryHighlightBlocksByChunks(ids: readonly string[]): Promise<BlockRow[]> {
    const unique = highlightSqlIdList(ids);
    if (unique.length === 0) return [];
    const rows: BlockRow[] = [];
    for (let offset = 0; offset < unique.length; offset += HIGHLIGHT_SQL_ID_CHUNK_SIZE) {
        const chunk = unique.slice(offset, offset + HIGHLIGHT_SQL_ID_CHUNK_SIZE);
        const inList = chunk.map((id) => `'${id}'`).join(",");
        const part = await highlightQuery<BlockRow>(
            `SELECT id, content, markdown, type, root_id, box, ial FROM blocks WHERE id IN (${inList}) ORDER BY id ASC LIMIT ${chunk.length}`,
        );
        rows.push(...part);
    }
    return rows.sort((a, b) => String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
}

export async function getHighlightBlocks(ids: readonly string[]): Promise<BlockRow[]> {
    return queryHighlightBlocksByChunks(ids);
}

export async function listHighlightDocuments(ids: readonly string[]): Promise<DocRow[]> {
    const unique = highlightSqlIdList(ids);
    if (unique.length === 0) return [];
    const rows: DocRow[] = [];
    for (let offset = 0; offset < unique.length; offset += HIGHLIGHT_SQL_ID_CHUNK_SIZE) {
        const chunk = unique.slice(offset, offset + HIGHLIGHT_SQL_ID_CHUNK_SIZE);
        const inList = chunk.map((id) => `'${id}'`).join(",");
        const part = await highlightQuery<DocRow>(
            `SELECT id, content, hpath, box, updated FROM blocks WHERE type = 'd' AND id IN (${inList}) ORDER BY id ASC LIMIT ${chunk.length}`,
        );
        rows.push(...part);
    }
    return rows.sort((a, b) => String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
}

export async function listQuoteBlocks(rootDocId: string, limit = 200): Promise<BlockRow[]> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(rootDocId)) return [];
    return listHighlightBlocks([rootDocId], "", limit);
}

export interface CrossDocCommentHit {
    row: BlockRow;
    sourceRootId: string;
    sourceMissing?: boolean;
}

/**
 * 查询跨文档存储的鲸鱼快速批注（siyuan-comment 支持写入今日日记、指定目标文档或子文档）。
 * 1. 先从源文章块上的 custom-comment-refs 反向收集关联批注块 ID；
 * 2. 再补扫未出现在源文档内的 custom-siyuan-comment 块并解析其 custom-comment-source 归属文档。
 */
export async function listCrossDocSiyuanComments(
    rootDocIds: readonly string[],
    options: { includeOrphans?: boolean } = {},
): Promise<CrossDocCommentHit[]> {
    const validRoots = [...new Set(rootDocIds)].filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id));
    if (validRoots.length === 0 && !options.includeOrphans) return [];
    const rootSet = new Set(validRoots);

    // 1. 扫描带有 custom-comment-refs 的源块（按指定文档分批精准检索，避免全库扫描超限遗漏）
    const commentIdToSourceRoot = new Map<string, string>();
    const batchSize = 100;
    for (let offset = 0; offset < validRoots.length; offset += batchSize) {
        const batch = validRoots.slice(offset, offset + batchSize);
        const rootsClause = highlightSqlIds(batch);
        if (!rootsClause) continue;
        let refRows: Array<{ id?: unknown; root_id?: unknown; ial?: unknown }> = [];
        try {
            refRows = await highlightQuery<{ id?: unknown; root_id?: unknown; ial?: unknown }>(
                `SELECT id, root_id, ial FROM blocks WHERE "root_id" IN (${rootsClause}) AND instr(ial, 'custom-comment-refs=') > 0 AND type <> 'd' ORDER BY id ASC LIMIT 1000`,
            );
        } catch {
            refRows = [];
        }
        for (const row of refRows) {
            if (typeof row.root_id !== "string" || !rootSet.has(row.root_id) || typeof row.ial !== "string") continue;
            const m = /(?:^|[\s{])custom-comment-refs="([^"]*)"/.exec(row.ial);
            if (!m?.[1]) continue;
            for (const cid of m[1].split(",").map((s) => s.trim()).filter(Boolean)) {
                if (/^\d{14}-[0-9a-z]{7}$/.test(cid) && !commentIdToSourceRoot.has(cid)) {
                    commentIdToSourceRoot.set(cid, row.root_id);
                }
            }
        }
    }

    // 2. 扫描全库中跨文档放置的 custom-siyuan-comment 块（按块 ID 游标分页拉取，避免 2000 条硬截断）
    let allWhaleRows: BlockRow[] = [];
    try {
        let cursorId = "";
        const pageSize = 500;
        for (let page = 0; page < 20; page += 1) {
            const pageRows = await highlightQuery<BlockRow>(
                `SELECT id, content, markdown, type, root_id, box, ial FROM blocks
                 WHERE instr(ial, 'custom-siyuan-comment=') > 0
                   AND instr(ial, 'custom-siyuan-comment-zone') = 0
                   ${cursorId ? `AND id < '${cursorId}'` : ""}
                 ORDER BY id DESC LIMIT ${pageSize}`,
            );
            if (!pageRows.length) break;
            allWhaleRows.push(...pageRows);
            if (pageRows.length < pageSize) break;
            const lastId = pageRows[pageRows.length - 1]?.id ?? "";
            if (!/^\d{14}-[0-9a-z]{7}$/.test(lastId) || lastId === cursorId) break;
            cursorId = lastId;
        }
    } catch {
        // 保留已分页取得的记录
    }

    const rowMap = new Map<string, BlockRow>();
    const unresolvedSources = new Set<string>();
    const rowSourceBlockId = new Map<string, string>();

    for (const row of allWhaleRows) {
        if (!row?.id || !/^\d{14}-[0-9a-z]{7}$/.test(row.id)) continue;
        rowMap.set(row.id, row);
        if (rootSet.has(row.root_id)) continue; // 同文档已由 listHighlightBlocks 拾取
        if (commentIdToSourceRoot.has(row.id)) continue;
        const ialStr = typeof row.ial === "string" ? row.ial : (row.ial && typeof row.ial === "object" ? JSON.stringify(row.ial) : "");
        const srcMatch = /(?:^|[\s{])custom-comment-source="([^"]*)"/.exec(ialStr)
            || (typeof row.ial === "object" && (row.ial as any)?.["custom-comment-source"] ? [, (row.ial as any)["custom-comment-source"]] : null);
        const srcId = srcMatch?.[1]?.trim() ?? "";
        if (/^\d{14}-[0-9a-z]{7}$/.test(srcId)) {
            rowSourceBlockId.set(row.id, srcId);
            if (rootSet.has(srcId)) {
                commentIdToSourceRoot.set(row.id, srcId);
            } else {
                unresolvedSources.add(srcId);
            }
        }
    }

    // 对 refs 引用到但未落在前 500 条里的鲸鱼块补拉实体
    const missingRefIds = [...commentIdToSourceRoot.keys()].filter((cid) => !rowMap.has(cid));
    for (let offset = 0; offset < missingRefIds.length; offset += 200) {
        const batch = missingRefIds.slice(offset, offset + 200);
        const extra = await getHighlightBlocks(batch).catch(() => []);
        for (const r of extra) {
            if (r?.id) rowMap.set(r.id, r);
        }
    }

    // 解析 custom-comment-source 所属文档 root_id
    const orphanCommentIds = new Set<string>();
    if (unresolvedSources.size > 0) {
        const srcList = [...unresolvedSources];
        const sourceToRoot = new Map<string, string>();
        for (let offset = 0; offset < srcList.length; offset += 200) {
            const batch = srcList.slice(offset, offset + 200);
            const blocks = await getHighlightBlocks(batch).catch(() => []);
            for (const b of blocks) {
                if (b?.id && b?.root_id) sourceToRoot.set(b.id, b.root_id);
            }
        }
        for (const [commentId, srcId] of rowSourceBlockId.entries()) {
            const resolvedRoot = sourceToRoot.get(srcId);
            if (resolvedRoot && rootSet.has(resolvedRoot)) {
                commentIdToSourceRoot.set(commentId, resolvedRoot);
            } else if (options.includeOrphans && !resolvedRoot) {
                commentIdToSourceRoot.set(commentId, srcId);
                orphanCommentIds.add(commentId);
            }
        }
    }

    const hits: CrossDocCommentHit[] = [];
    for (const [commentId, sourceRootId] of commentIdToSourceRoot.entries()) {
        const row = rowMap.get(commentId);
        if (!row) continue;
        if (rootSet.has(row.root_id)) continue; // 同文档交给 collectHighlights 避免重复
        const ialStr = typeof row.ial === "string" ? row.ial : (row.ial && typeof row.ial === "object" ? JSON.stringify(row.ial) : String(row.ial || ""));
        if (ialStr.includes("custom-siyuan-comment-zone")) continue;
        hits.push({ row, sourceRootId, ...(orphanCommentIds.has(commentId) ? { sourceMissing: true } : {}) });
    }
    return hits;
}

export interface FindBlockByTextOptions {
    contextBefore?: string;
    contextAfter?: string;
    occurrenceIndex?: number;
}

function scoreBlockTextContext(
    content: string,
    needle: string,
    contextBefore: string,
    contextAfter: string,
): number {
    if (!contextBefore && !contextAfter) return 0;
    let best = 0;
    let from = 0;
    while (true) {
        const idx = content.indexOf(needle, from);
        if (idx === -1) break;
        let score = 0;
        if (contextBefore) {
            const left = content.slice(Math.max(0, idx - contextBefore.length - 4), idx).trimEnd();
            for (let len = Math.min(left.length, contextBefore.length); len >= 2; len -= 1) {
                if (left.endsWith(contextBefore.slice(-len))) {
                    score += len;
                    break;
                }
            }
        }
        if (contextAfter) {
            const afterStart = idx + needle.length;
            const right = content.slice(afterStart, afterStart + contextAfter.length + 4).trimStart();
            for (let len = Math.min(right.length, contextAfter.length); len >= 2; len -= 1) {
                if (right.startsWith(contextAfter.slice(0, len))) {
                    score += len;
                    break;
                }
            }
        }
        if (score > best) best = score;
        from = idx + Math.max(1, needle.length);
    }
    return best;
}

/** 在指定文档内按文本片段定位最近的叶子正文块 ID（供预览态划线/批注反查落点）。 */
export async function findBlockIdByTextInDoc(
    docId: string,
    text: string,
    options: FindBlockByTextOptions = {},
): Promise<string> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(docId)) return "";
    const normalized = text.replace(/\u200b/g, "").replace(/\s+/g, " ").trim();
    if (!normalized) return "";
    const contextBefore = (options.contextBefore ?? "").replace(/\u200b/g, "").replace(/\s+/g, " ").trim().slice(-30);
    const contextAfter = (options.contextAfter ?? "").replace(/\u200b/g, "").replace(/\s+/g, " ").trim().slice(0, 30);
    const candidates = [
        normalized.slice(0, 36),
        normalized.slice(0, 18),
        normalized.length > 24 ? normalized.slice(Math.floor(normalized.length / 3), Math.floor(normalized.length / 3) + 16) : "",
    ].map((s) => s.trim()).filter((s) => s.length >= 2);
    for (const raw of candidates) {
        const snippet = raw.replace(/'/g, "''");
        try {
            let rows = await querySql<{ id?: unknown; content?: unknown; type?: unknown }>(
                `SELECT id, content, type FROM blocks WHERE root_id = '${docId}' AND type IN ('p','h','c','t','m') AND instr(content, '${snippet}') > 0 ORDER BY sort ASC LIMIT 50`,
            );
            if (!rows?.length) {
                rows = await querySql<{ id?: unknown; content?: unknown; type?: unknown }>(
                    `SELECT id, content, type FROM blocks WHERE root_id = '${docId}' AND type IN ('i','b','l') AND instr(content, '${snippet}') > 0 ORDER BY CASE type WHEN 'i' THEN 0 WHEN 'b' THEN 1 ELSE 2 END ASC, sort ASC LIMIT 20`,
                );
            }
            const validRows = (rows ?? []).filter(
                (r): r is { id: string; content?: unknown; type?: unknown } =>
                    typeof r?.id === "string" && /^\d{14}-[0-9a-z]{7}$/.test(r.id),
            );
            if (validRows.length === 0) continue;
            if (validRows.length === 1) return validRows[0].id;

            if (contextBefore || contextAfter) {
                let bestId = "";
                let bestScore = 0;
                let tie = false;
                for (const row of validRows) {
                    const rowContent = String(row.content ?? "").replace(/\u200b/g, "").replace(/\s+/g, " ");
                    const score = scoreBlockTextContext(rowContent, raw, contextBefore, contextAfter);
                    if (score > bestScore) {
                        bestScore = score;
                        bestId = row.id;
                        tie = false;
                    } else if (score > 0 && score === bestScore) {
                        tie = true;
                    }
                }
                if (bestScore > 0 && !tie && bestId) return bestId;
            }

            if (typeof options.occurrenceIndex === "number" && options.occurrenceIndex >= 0) {
                let remaining = options.occurrenceIndex;
                for (const row of validRows) {
                    const rowContent = String(row.content ?? "").replace(/\u200b/g, "").replace(/\s+/g, " ");
                    let count = 0;
                    let pos = 0;
                    while (true) {
                        const hit = rowContent.indexOf(raw, pos);
                        if (hit === -1) break;
                        count += 1;
                        pos = hit + Math.max(1, raw.length);
                    }
                    count = Math.max(1, count);
                    if (remaining < count) return row.id;
                    remaining -= count;
                }
                return validRows[validRows.length - 1].id;
            }

            return validRows[0].id;
        } catch {
            /* try shorter candidate */
        }
    }
    return "";
}

/** 读取鲸鱼快速批注插件的 settings 文件（仅用于获取自定义标签定义，缺失时静默返回 null）。 */
export async function readSiyuanCommentSettings(): Promise<Record<string, unknown> | null> {
    if (typeof fetch !== "function") return null;
    try {
        return await fetchWithTimeout<Record<string, unknown> | null>("/api/file/getFile", {
            method: "POST",
            credentials: "same-origin",
            cache: "no-store",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ path: "/data/storage/petal/siyuan-comment/settings" }),
        }, {
            timeoutMs: 3000,
            read: async (res) => {
                if (!res.ok) return null;
                const json = await res.json().catch(() => null);
                if (!json || typeof json !== "object" || Array.isArray(json)) return null;
                const obj = json as Record<string, unknown>;
                if (typeof obj.code === "number" && obj.code !== 0) return null;
                return obj;
            },
        });
    } catch {
        return null;
    }
}

/* ---------- 搜索 ---------- */

export interface SemanticSearchOptions {
    query: string;
    /** 块类型过滤，内核形状是 map[string]bool（如 {d: true}），不是数组 */
    types?: Record<string, boolean>;
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
}

export interface SemanticSearchHit {
    id: string;
    content?: string;
}

/**
 * 语义搜索（v3.8.5 契约，spike 实证）：请求 `{query, types:{d:true}, page, pageSize}`，
 * 响应 `data.blocks`；请求无 boxes 参数（框定笔记本需客户端过滤或用 paths）。
 * 需用户在思源设置里启用嵌入模型；未启用/未配置时内核返回非 0 code，
 * 由调用方捕获后降级（面板隐藏语义功能），此处不吞错误。
 */
export async function semanticSearchBlock(options: SemanticSearchOptions): Promise<SemanticSearchHit[]> {
    const body = {
        query: options.query,
        types: options.types ?? { d: true },
        page: options.page ?? 1,
        pageSize: options.pageSize ?? 10,
    };
    const requestKey = JSON.stringify(body);
    const data = await kernelPost<{ blocks?: SemanticSearchHit[] }>("/api/search/semanticSearchBlock", {
        ...body,
    }, {
        requestKey,
        latestKey: requestKey,
        signal: options.signal,
        retryable: true,
        retry: { attempts: 2, delayMs: 200, maxDelayMs: 400 },
    });
    return data?.blocks ?? [];
}

/** v3.8.5 /api/ai/embeddingStat 响应（spike 实证）；enabled=false 时语义功能全部降级隐藏 */
export interface EmbeddingStat {
    total: number;
    indexed: number;
    pending: number;
    failed: number;
    ignoredByLen: number;
    ignoredByConfig: number;
    enabled: boolean;
}

export async function embeddingStat(options: { signal?: AbortSignal } = {}): Promise<EmbeddingStat> {
    return kernelPost<EmbeddingStat>("/api/ai/embeddingStat", {}, {
        requestKey: "current",
        latestKey: "current",
        ...(options.signal ? { signal: options.signal } : {}),
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 300 },
    });
}

interface InsertBlockTransaction {
    doOperations?: Array<{ id?: unknown }>;
}

/** 从 insertBlock 事务响应中按操作顺序提取节点 ID。 */
export function extractInsertBlockIds(data: unknown): string[] {
    const transactions = Array.isArray(data) ? data : data ? [data] : [];
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const transaction of transactions as InsertBlockTransaction[]) {
        for (const operation of transaction?.doOperations ?? []) {
            if (typeof operation?.id === "string" && operation.id && !seen.has(operation.id)) {
                seen.add(operation.id);
                ids.push(operation.id);
            }
        }
    }
    return ids;
}

async function insertDomBlockIds(body: Record<string, unknown>): Promise<string[]> {
    const data = await kernelPost<unknown>('/api/block/insertBlock', body);
    const ids = extractInsertBlockIds(data);
    if (ids.length === 0) throw new Error('insertBlock 未返回节点 ID');
    return ids;
}

/** 向父块插入 DOM 块，返回事务中所有新节点 ID（按 DOM 操作顺序）。 */
export async function insertBlockDomIds(parentBlockId: string, dom: string): Promise<string[]> {
    return insertDomBlockIds({
        dataType: 'dom',
        parentID: parentBlockId,
        data: dom,
    });
}

/** 向父块插入 DOM 块（返回事务里的首个节点 id；兼容既有调用方）。 */
export async function insertBlockDom(parentBlockId: string, dom: string): Promise<string> {
    return (await insertBlockDomIds(parentBlockId, dom))[0];
}

/** 在指定块之后插入同级 DOM 块（D-0030 摘录落点；与 insertBlockDom 同端点，previousID 参数变体）。 */
export async function insertBlockAfterIds(previousBlockId: string, dom: string): Promise<string[]> {
    return insertDomBlockIds({
        dataType: 'dom',
        previousID: previousBlockId,
        data: dom,
    });
}

/** 在指定块之后插入同级 DOM 块（兼容既有调用方）。 */
export async function insertBlockAfter(previousBlockId: string, dom: string): Promise<string> {
    return (await insertBlockAfterIds(previousBlockId, dom))[0];
}

/** 在指定块之后插入同级 Markdown 块。 */
export async function insertBlockMarkdownAfter(previousBlockId: string, markdown: string): Promise<string> {
    const data = await kernelPost<unknown>('/api/block/insertBlock', {
        dataType: 'markdown',
        previousID: previousBlockId,
        data: markdown,
    });
    const ids = extractInsertBlockIds(data);
    if (ids.length === 0) throw new Error('insertBlock 未返回节点 ID');
    return ids[0];
}

/** 向父块开头插入 DOM 块，返回事务中所有新节点 ID（按 DOM 操作顺序）。 */
export async function prependBlockDomIds(parentBlockId: string, dom: string): Promise<string[]> {
    const data = await kernelPost<unknown>('/api/block/prependBlock', {
        dataType: 'dom',
        parentID: parentBlockId,
        data: dom,
    });
    const ids = extractInsertBlockIds(data);
    if (ids.length === 0) throw new Error('prependBlock 未返回节点 ID');
    return ids;
}

/** 向父块开头插入 DOM 块（返回首个节点 ID）。 */
export async function prependBlockDom(parentBlockId: string, dom: string): Promise<string> {
    return (await prependBlockDomIds(parentBlockId, dom))[0];
}

/** 向父块开头插入 Markdown 块（返回首个节点 ID）。 */
export async function prependBlockMarkdown(parentBlockId: string, markdown: string): Promise<string> {
    const data = await kernelPost<unknown>('/api/block/prependBlock', {
        dataType: 'markdown',
        parentID: parentBlockId,
        data: markdown,
    });
    const ids = extractInsertBlockIds(data);
    if (ids.length === 0) throw new Error('prependBlock 未返回节点 ID');
    return ids[0];
}

/** 读取块的真实原始 Kramdown Markdown（包含原生格式标签，未脱敏）；读失败严格 fail-closed 抛错。 */
export async function getBlockKramdown(id: string): Promise<string> {
    if (!/^\d{14}-[0-9a-z]{7}$/.test(id)) throw new Error("无效块 ID，拒绝读取 Kramdown");
    const res = await kernelPost<{ kramdown?: string }>("/api/block/getBlockKramdown", { id }, {
        requestKey: `block-kramdown:${id}`,
        retryable: true,
        retry: { attempts: 2, delayMs: 150, maxDelayMs: 400 },
    });
    if (typeof res?.kramdown !== "string") {
        throw new Error("getBlockKramdown 未返回有效 kramdown");
    }
    return res.kramdown;
}

/** 更新指定块的内容与格式。 */
export async function updateBlock(id: string, data: string, dataType: 'markdown' | 'dom' = 'markdown'): Promise<void> {
    await kernelPost('/api/block/updateBlock', {
        id,
        data,
        dataType,
    }, {
        retryable: true,
        retry: { attempts: 3, delayMs: 150, maxDelayMs: 600 },
    });
}

/** 向父块末尾追加块（返回首个节点 ID）。 */
export async function appendBlock(parentBlockId: string, data: string, dataType: 'markdown' | 'dom' = 'markdown'): Promise<string> {
    const res = await kernelPost<unknown>('/api/block/appendBlock', {
        dataType,
        parentID: parentBlockId,
        data,
    }, {
        retryable: true,
        retry: { attempts: 3, delayMs: 150, maxDelayMs: 600 },
    });
    const ids = extractInsertBlockIds(res);
    if (ids.length === 0) throw new Error('appendBlock 未返回节点 ID');
    return ids[0];
}

/** 创建或获取今日 Daily Note（返回文档 ID）；写操作禁止自动重试，避免超时后重复建档。 */
export async function createDailyNote(notebookId?: string): Promise<string> {
    const payload: Record<string, unknown> = {};
    if (notebookId?.trim()) payload.notebook = notebookId.trim();
    const data = await kernelPost<{ id?: string }>("/api/filetree/createDailyNote", payload);
    const id = data?.id;
    if (typeof id !== "string" || !/^\d{14}-[0-9a-z]{7}$/.test(id)) {
        throw new Error("createDailyNote 未返回有效文档 ID");
    }
    return id;
}

export interface LibraryBodyBlockHit {
    id: string;
    rootId: string;
    content: string;
}

/** 本地读库全文检索：在指定读库文档集合内检索正文段落/标题/列表块，返回精确块 ID 与正文。 */
export interface LibraryBodySearchOptions { priorityDocIds?: readonly string[]; signal?: AbortSignal; fetchImpl?: typeof fetch; }
export type LibraryFtsRunner = (d: readonly string[], t: string, n: number, o: { signal?: AbortSignal; fetchImpl?: typeof fetch }) => Promise<LibraryBodyBlockHit[] | null>;
let libraryFtsRunner: LibraryFtsRunner | null = null;
export const registerLibraryFtsRunner = (r: LibraryFtsRunner | null): void => { libraryFtsRunner = r; };

export async function searchLibraryBodyBlocks(
    docIds: readonly string[],
    terms: readonly string[],
    limit = 80,
    options: LibraryBodySearchOptions = {},
): Promise<LibraryBodyBlockHit[]> {
    const prioritySet = new Set(
        (options.priorityDocIds ?? []).filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id)),
    );
    const validDocs = [...new Set(docIds)]
        .filter((id) => /^\d{14}-[0-9a-z]{7}$/.test(id))
        .sort((a, b) => {
            const pa = prioritySet.has(a) ? 0 : 1;
            const pb = prioritySet.has(b) ? 0 : 1;
            return pa - pb;
        });
    const multiChar = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))];
    const singleChar = multiChar.length === 0 ? [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 1))] : [];
    const cleanTerms = (multiChar.length > 0 ? multiChar : singleChar).slice(0, 12);
    if (validDocs.length === 0 || cleanTerms.length === 0) return [];
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    if (cleanTerms.length === 1) {
        const fts = await libraryFtsRunner?.(validDocs, cleanTerms[0]!, safeLimit, options);
        if (fts) return fts;
    }
    const escapeSqlLike = (raw: string): string =>
        raw.toLowerCase().replace(/\\/g, "\\\\").replace(/%/g, "\\%").replace(/_/g, "\\_").replace(/'/g, "''");
    const likeExpr = cleanTerms
        .map((t) => `lower(content) LIKE '%${escapeSqlLike(t)}%' ESCAPE '\\'`)
        .join(" OR ");
    const BATCH = 150;
    const batchCount = Math.max(1, Math.ceil(validDocs.length / BATCH));
    const perBatchLimit = Math.max(12, Math.min(safeLimit, Math.ceil(safeLimit / batchCount) * 2));
    const scoredHits: Array<LibraryBodyBlockHit & { score: number; updated: string }> = [];
    const seenIds = new Set<string>();
    const lowerTerms = cleanTerms.map((t) => t.toLowerCase());
    for (let i = 0; i < validDocs.length; i += BATCH) {
        const slice = validDocs.slice(i, i + BATCH);
        const inClause = slice.map((id) => `'${id}'`).join(",");
        const rows = await querySql<{ id?: unknown; root_id?: unknown; content?: unknown; updated?: unknown }>(
            `SELECT id, root_id, content, updated FROM blocks WHERE root_id IN (${inClause}) AND type IN ('p','h','l','i','b','c') AND (${likeExpr}) ORDER BY updated DESC LIMIT ${perBatchLimit}`,
        );
        for (const row of rows ?? []) {
            if (
                typeof row?.id === "string" &&
                /^\d{14}-[0-9a-z]{7}$/.test(row.id) &&
                !seenIds.has(row.id) &&
                typeof row?.root_id === "string" &&
                typeof row?.content === "string" &&
                row.content.trim()
            ) {
                seenIds.add(row.id);
                const lowerContent = row.content.toLowerCase();
                let score = 0;
                for (const lt of lowerTerms) {
                    if (lowerContent.includes(lt)) score += lt.length >= 3 ? 2 : 1;
                }
                scoredHits.push({
                    id: row.id,
                    rootId: row.root_id,
                    content: row.content,
                    score,
                    updated: typeof row.updated === "string" ? row.updated : "",
                });
            }
        }
    }
    scoredHits.sort((a, b) => b.score - a.score || b.updated.localeCompare(a.updated));
    return scoredHits.slice(0, safeLimit).map(({ id, rootId, content }) => ({ id, rootId, content }));
}

/** 删除指定块。 */
export async function deleteBlock(id: string): Promise<void> {
    await kernelPost('/api/block/deleteBlock', { id });
}

/** 通用内核请求信封适配（供生态共用库 ensureXiaolvDiaryZone 等经 api/ 层转发）。 */
export async function postKernelEnvelope(
    route: string,
    body: Record<string, unknown> = {},
): Promise<{ code: number; msg: string; data?: any }> {
    try {
        const data = await kernelPost<unknown>(route, body);
        return { code: 0, msg: "", data };
    } catch (error) {
        const code = isKernelRequestError(error) && typeof error.code === "number" ? error.code : -1;
        const msg = error instanceof Error ? error.message : String(error ?? "kernel request failed");
        return { code, msg, data: null };
    }
}
