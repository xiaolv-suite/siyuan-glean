/**
 * 思源资产上传 /api/asset/upload 非阻塞传输（FormData 只能用 fetch，fetchSyncPost 不支持）。
 * 加密本准入由调用方在请求前完成（services/link-clip-service），此处只负责有界上传与 succMap 解析。
 */
export const ASSET_UPLOAD_ENDPOINT = "/api/asset/upload";
export const ASSET_UPLOAD_TIMEOUT_MS = 20000;

export interface UploadedAsset {
    name: string;
    path: string;
}

export interface UploadAssetOptions {
    assetsPath?: string;
    signal?: AbortSignal;
    timeoutMs?: number;
    fetchImpl?: typeof fetch;
}

export async function uploadAssetBytes(
    bytes: Uint8Array,
    filename: string,
    mimeType: string,
    options: UploadAssetOptions = {},
): Promise<UploadedAsset> {
    if (!bytes || bytes.length === 0) throw new Error("asset-empty");
    if (typeof FormData === "undefined" || typeof Blob === "undefined") throw new Error("asset-formdata-unavailable");
    const fetchImpl = options.fetchImpl ?? (typeof fetch === "function" ? fetch : undefined);
    if (!fetchImpl) throw new Error("fetch-unavailable");
    const safeName = String(filename || "image").replace(/[^\w.\-]+/g, "_").slice(-80) || "image";
    const form = new FormData();
    form.append("file[]", new Blob([bytes as unknown as BlobPart], {type: mimeType || "application/octet-stream"}), safeName);
    form.append("assetsPath", options.assetsPath || "/assets/");
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onAbort = () => controller?.abort();
    if (controller && options.signal) {
        if (options.signal.aborted) controller.abort();
        else options.signal.addEventListener("abort", onAbort, {once: true});
    }
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
            try { controller?.abort(); } catch { /* ignore */ }
            reject(new Error("asset-upload-timeout"));
        }, Math.max(1000, Math.min(60000, options.timeoutMs ?? ASSET_UPLOAD_TIMEOUT_MS)));
    });
    try {
        const res = await Promise.race([
            fetchImpl(ASSET_UPLOAD_ENDPOINT, {method: "POST", body: form, ...(controller ? {signal: controller.signal} : {})}),
            timeout,
        ]);
        if (!res || typeof res.json !== "function") throw new Error("asset-upload-invalid-response");
        const payload = await res.json().catch(() => null) as {code?: number; msg?: string; data?: {succMap?: Record<string, string>}} | null;
        if (!payload || payload.code !== 0) throw new Error(payload?.msg || "asset-upload-failed");
        const succMap = payload.data?.succMap && typeof payload.data.succMap === "object" ? payload.data.succMap : {};
        const entry = Object.entries(succMap).find(([, value]) => typeof value === "string" && value.trim());
        if (!entry) throw new Error("asset-upload-empty-succmap");
        const [name, rawPath] = entry;
        const path = rawPath.startsWith("assets/") ? rawPath : `assets/${rawPath.replace(/^\/+/, "")}`;
        return {name, path};
    } finally {
        if (timer) clearTimeout(timer);
        if (controller && options.signal) options.signal.removeEventListener?.("abort", onAbort);
    }
}
