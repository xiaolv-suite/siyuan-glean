/**
 * 内核只读 MCP 传输层：仅由 src/kernel.ts 在 goja 内核插件里使用。
 * 所有 /api/* 请求集中在此文件（遵守 api/ 唯一内核传输层的架构门禁）；
 * 不 import DOM / Node 内置模块 / Svelte / 浏览器 client，保持 goja 安全。
 */
export interface KernelReadonlyStorageObjectLike {
    text(): Promise<string>;
}

export interface KernelReadonlyResponseLike {
    ok: boolean;
    status: number;
    text(): Promise<string>;
}

export interface KernelReadonlyApiLike {
    storage: {
        get(relPath: string): Promise<KernelReadonlyStorageObjectLike>;
    };
    client: {
        fetch(
            endpoint: `/api/${string}`,
            init: { method: "POST"; headers: Record<string, string>; body: string },
        ): Promise<KernelReadonlyResponseLike>;
    };
}

export interface KernelReadonlyNotebook {
    id: string;
    closed?: boolean;
    encrypted?: boolean;
    unlocked?: boolean;
    state?: string;
}

export interface KernelReadonlyTransport {
    storageJson(relPath: string): Promise<unknown | null>;
    sqlRows(statement: string): Promise<Record<string, unknown>[]>;
    notebookAccess(): Promise<Map<string, KernelReadonlyNotebook>>;
    childBlocks(id: string): Promise<Record<string, unknown>[]>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asText(value: unknown, fallback = ""): string {
    return typeof value === "string" ? value : fallback;
}

function asNumber(value: unknown): number | null {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() && Number.isFinite(Number(value))) return Number(value);
    return null;
}

function errText(error: unknown): string {
    if (error instanceof Error) return error.message || error.name;
    return String(error);
}

function shortText(value: string, max = 160): string {
    const text = String(value ?? "").replace(/\s+/g, " ").trim();
    return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

export function createKernelReadonlyTransport(api: KernelReadonlyApiLike): KernelReadonlyTransport {
    async function kernelPost(endpoint: `/api/${string}`, payload: Record<string, unknown>): Promise<unknown> {
        const res = await api.client.fetch(endpoint, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
        });
        const rawText = await res.text();
        let parsed: unknown;
        try {
            parsed = rawText ? JSON.parse(rawText) : null;
        } catch {
            throw new Error(`内核接口 ${endpoint} 返回非 JSON（HTTP ${res.status}）`);
        }
        if (!res.ok) throw new Error(`内核接口 ${endpoint} HTTP ${res.status}`);
        if (!isRecord(parsed)) throw new Error(`内核接口 ${endpoint} 响应格式异常`);
        const code = asNumber(parsed.code);
        if (code !== 0) {
            const msg = asText(parsed.msg, "未知错误");
            throw new Error(`内核接口 ${endpoint} 失败 code=${code ?? "?"}：${shortText(msg)}`);
        }
        return parsed.data;
    }

    async function storageJson(relPath: string): Promise<unknown | null> {
        try {
            const obj = await api.storage.get(relPath);
            const text = await obj.text();
            if (!text || !text.trim()) return null;
            return JSON.parse(text);
        } catch (error: unknown) {
            const message = errText(error);
            if (/no such file|not exist|not found|ENOENT|404/i.test(message)) return null;
            throw error;
        }
    }

    async function sqlRows(statement: string): Promise<Record<string, unknown>[]> {
        const data = await kernelPost("/api/query/sql", { stmt: statement });
        if (!Array.isArray(data)) return [];
        return data.filter(isRecord);
    }

    async function notebookAccess(): Promise<Map<string, KernelReadonlyNotebook>> {
        const data = await kernelPost("/api/notebook/lsNotebooks", {});
        const out = new Map<string, KernelReadonlyNotebook>();
        const list = Array.isArray(data)
            ? data
            : isRecord(data) && Array.isArray(data.notebooks)
              ? data.notebooks
              : [];
        for (const item of list) {
            if (!isRecord(item)) continue;
            const id = asText(item.id).trim();
            if (!id) continue;
            out.set(id, {
                id,
                closed: item.closed === true,
                encrypted: item.encrypted === true,
                unlocked: item.unlocked === true,
                state: asText(item.state),
            });
        }
        return out;
    }

    async function childBlocks(id: string): Promise<Record<string, unknown>[]> {
        const data = await kernelPost("/api/block/getChildBlocks", { id });
        if (!Array.isArray(data)) return [];
        return data.filter(isRecord);
    }

    return { storageJson, sqlRows, notebookAccess, childBlocks };
}
