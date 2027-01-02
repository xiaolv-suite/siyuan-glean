/**
 * 内核公开转发代理 /api/network/forwardProxy 的非阻塞传输层（AIWAIT-012）。
 * - 仅对用户显式触发的链接剪藏请求调用；始终走非阻塞 fetch，避免全屏 Requesting 遮罩；
 * - 出站前统一过 validateExternalClipUrl（仅 http/https 公网地址，拒绝本机/内网/凭据 URL）；
 * - 有界超时 + AbortSignal 取消，返回上游 HTTP 状态与正文（支持 base64 二进制）。
 */
import { LinkClipError, validateExternalClipUrl } from "../domain/link-clip";

export const FORWARD_PROXY_ENDPOINT = "/api/network/forwardProxy";
export const FORWARD_PROXY_TIMEOUT_MS = 12000;

export interface ForwardProxyOptions {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    payload?: unknown;
    timeoutMs?: number;
    signal?: AbortSignal;
    redirect?: boolean;
    binary?: boolean;
    fetchImpl?: typeof fetch;
}

export interface ForwardProxyResult {
    status: number;
    body: string;
    bytes?: Uint8Array;
    contentType: string;
    headers: Record<string, string>;
}

function decodeBase64(value: string): Uint8Array | null {
    const clean = value.replace(/\s+/g, "");
    if (!clean) return new Uint8Array();
    try {
        const raw = atob(clean);
        const out = new Uint8Array(raw.length);
        for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
        return out;
    } catch {
        return null;
    }
}

function headerMap(raw: unknown): Record<string, string> {
    const out: Record<string, string> = {};
    if (!raw || typeof raw !== "object") return out;
    if (Array.isArray(raw)) {
        for (const item of raw) {
            if (Array.isArray(item) && item.length >= 2) out[String(item[0]).toLowerCase()] = String(item[1]);
            else if (item && typeof item === "object") {
                for (const [k, v] of Object.entries(item as Record<string, unknown>)) out[k.toLowerCase()] = String(v);
            }
        }
        return out;
    }
    for (const [k, v] of Object.entries(raw as Record<string, unknown>)) out[k.toLowerCase()] = String(v);
    return out;
}

export async function forwardProxy(rawUrl: string, options: ForwardProxyOptions = {}): Promise<ForwardProxyResult> {
    const valid = validateExternalClipUrl(rawUrl);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
    if (!fetchImpl) throw new LinkClipError("network", "当前环境不支持网络请求");
    const timeoutMs = Math.max(1000, Math.min(30000, options.timeoutMs ?? FORWARD_PROXY_TIMEOUT_MS));
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timedOut = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => controller?.abort();
    if (controller && options.signal) {
        if (options.signal.aborted) controller.abort();
        else options.signal.addEventListener("abort", onAbort, {once: true});
    }
    const timeoutPromise = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            timedOut = true;
            try { controller?.abort(); } catch { /* ignore */ }
            reject(new LinkClipError("timeout", "抓取超时，请稍后重试"));
        }, timeoutMs);
    });
    const headers = Object.entries(options.headers || {}).map(([key, value]) => ({[key]: String(value)}));
    const payload = {
        url: valid.url,
        method: options.method || "GET",
        headers,
        timeout: timeoutMs,
        redirect: options.redirect !== false,
        ...(options.payload !== undefined ? { payload: options.payload } : {}),
        ...(options.binary ? { responseEncoding: "base64" } : {}),
    };
    try {
        const request = Promise.resolve().then(() => fetchImpl(FORWARD_PROXY_ENDPOINT, {
            method: "POST",
            headers: {"Content-Type": "application/json"},
            body: JSON.stringify(payload),
            ...(controller ? {signal: controller.signal} : {}),
        }));
        const res = await Promise.race([request, timeoutPromise]);
        if (!res || typeof res.json !== "function") throw new LinkClipError("protocol", "转发代理响应无效");
        const envelope = await res.json().catch(() => null) as {code?: number; msg?: string; data?: Record<string, unknown>} | null;
        if (!envelope || typeof envelope !== "object") throw new LinkClipError("protocol", "转发代理响应解析失败");
        if (envelope.code !== 0) {
            const msg = String(envelope.msg || `forward proxy failed (${envelope.code ?? "unknown"})`).slice(0, 200);
            const status = /\b(403|412|429|451)\b/.test(msg) ? 403 : undefined;
            throw new LinkClipError(status === 403 ? "challenge" : "http", msg, status);
        }
        const data = envelope.data || {};
        const status = Number(data.status ?? 0);
        const bodyRaw = data.body ?? "";
        const body = typeof bodyRaw === "string" ? bodyRaw : JSON.stringify(bodyRaw ?? "");
        const contentType = String(data.contentType ?? headerMap(data.header || data.headers)["content-type"] ?? "").trim();
        const result: ForwardProxyResult = {status, body, contentType, headers: headerMap(data.header || data.headers)};
        if (options.binary) {
            const decoded = decodeBase64(body) ?? new TextEncoder().encode(body);
            result.bytes = decoded;
        }
        if (status === 412 || status === 429 || status === 451) throw new LinkClipError("challenge", `上游返回 HTTP ${status}`, status);
        if (status >= 400) throw new LinkClipError("http", `上游返回 HTTP ${status}`, status);
        return result;
    } catch (error) {
        if (error instanceof LinkClipError) throw error;
        if (timedOut) throw new LinkClipError("timeout", "抓取超时，请稍后重试");
        if (options.signal?.aborted) throw new LinkClipError("network", "已取消抓取");
        throw new LinkClipError("network", error instanceof Error ? error.message : "网络请求失败");
    } finally {
        if (timer) clearTimeout(timer);
        if (controller && options.signal) options.signal.removeEventListener?.("abort", onAbort);
    }
}
