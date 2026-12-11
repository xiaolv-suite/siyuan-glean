/**
 * 加密笔记本准入（SiYuan 3.9 适配）。
 *
 * 背景：3.9 起加密笔记本内统一拒绝闪卡/标签/资源写入，内核会直接抛
 * `Conf.Language(313)` 或英文错误。拾遗的剪藏、附件快照、闪卡候选、标签与
 * 属性写回都落在用户笔记本里，必须先在入口给出可读提示，而不是把内核错误
 * 原样丢给用户。
 *
 * 契约：
 * - 只拦「已确认属于加密笔记本」的目标；取不到清单/归属时放行，交给内核兜底，
 *   并且不缓存坏结果（下一次入口仍会重试）。
 * - 读/搜索不受影响：本模块只提供写入口卫兵。
 * - 加密本即使已解锁也一律拒绝写入（跨接口读写与 `?box=` 资源语义不稳定）。
 */
import { listAllNotebookAccess, querySql, type NotebookMeta } from "../api/client";

const CACHE_TTL_MS = 30_000;
const DOC_BOX_CACHE_LIMIT = 2_000;
const ENCRYPTED_STATES = new Set(["Locked", "Unlocked", "Unlocking", "Locking"]);

/** 命中的加密笔记本（按发现顺序去重）。 */
export interface EncryptedNotebookHit {
    notebookIDs: string[];
    names: string[];
}

/** 加密本写入口拒绝异常：message 为可直接展示的中文兜底文案，UI 可用 notebookName 走 i18n 模板。 */
export class EncryptedNotebookError extends Error {
    readonly notebookName: string;
    constructor(notebookName: string, message?: string) {
        super(message ?? `「${notebookName}」是加密笔记本，暂不支持剪藏写入、制卡与资源落盘。请改用普通笔记本。`);
        this.name = "EncryptedNotebookError";
        this.notebookName = notebookName;
    }
}

/** 加密本判定：lsNotebooks 会给 encrypted（3.9 起也带 unlocked/state）。 */
export function isEncryptedNotebook(notebook: Pick<NotebookMeta, "encrypted" | "unlocked" | "state"> | null | undefined): boolean {
    if (!notebook) return false;
    if (notebook.encrypted === true) return true;
    if (notebook.unlocked === true) return true;
    return ENCRYPTED_STATES.has(String(notebook.state ?? "").trim());
}

let encryptedCache: { at: number; map: Map<string, string> } | null = null;
let inflight: Promise<Map<string, string>> | null = null;
const docBoxCache = new Map<string, string>();

/** 丢弃笔记本缓存（同步/切换工作空间/用户解锁加密本后调用）。 */
export function clearEncryptedNotebookCache(): void {
    encryptedCache = null;
    inflight = null;
    docBoxCache.clear();
}

/** 已缓存的加密笔记本 ID（无缓存返回空数组）。 */
export function cachedEncryptedNotebookIDs(): string[] {
    return encryptedCache ? [...encryptedCache.map.keys()] : [];
}

/**
 * 加密笔记本 ID → 名称。读取失败时返回空表并放行（不缓存坏结果）。
 * 无任何加密本时是最常见的快路径，此时块级判定不会产生额外 SQL。
 */
export async function encryptedNotebookMap(now = Date.now()): Promise<Map<string, string>> {
    if (encryptedCache && now - encryptedCache.at <= CACHE_TTL_MS) return encryptedCache.map;
    if (inflight) return inflight;
    inflight = listAllNotebookAccess()
        .then((notebooks) => {
            const map = new Map<string, string>();
            for (const notebook of notebooks ?? []) {
                const id = String(notebook?.id ?? "").trim();
                if (!id || !isEncryptedNotebook(notebook)) continue;
                map.set(id, String(notebook?.name ?? "").trim() || id);
            }
            encryptedCache = { at: Date.now(), map };
            return map;
        })
        .catch(() => new Map<string, string>())
        .finally(() => {
            inflight = null;
        });
    return inflight;
}

function collect(map: Map<string, string>, ids: Iterable<string>): EncryptedNotebookHit {
    const notebookIDs: string[] = [];
    const names: string[] = [];
    for (const id of ids) {
        if (!id || !map.has(id) || notebookIDs.includes(id)) continue;
        notebookIDs.push(id);
        names.push(map.get(id) || id);
    }
    return { notebookIDs, names };
}

/** 单个/批量笔记本准入（建文档落点、剪藏导入目标）。 */
export async function checkEncryptedNotebooks(notebookIDs: readonly string[]): Promise<EncryptedNotebookHit> {
    const ids = [...new Set((notebookIDs ?? []).map((id) => String(id ?? "").trim()).filter(Boolean))];
    if (!ids.length) return { notebookIDs: [], names: [] };
    return collect(await encryptedNotebookMap(), ids);
}

/** 文档 / 块 ID → 所属笔记本 ID（`blocks.box` 不可变，命中后进程内复用）。 */
export async function notebookOfIDs(ids: readonly string[]): Promise<Map<string, string>> {
    const out = new Map<string, string>();
    const missing: string[] = [];
    for (const raw of ids) {
        const id = String(raw ?? "").trim();
        if (!id) continue;
        const cached = docBoxCache.get(id);
        if (cached) out.set(id, cached);
        else if (!missing.includes(id)) missing.push(id);
    }
    if (!missing.length) return out;
    const quoted = missing.map((id) => `'${id.replace(/'/g, "''")}'`).join(",");
    const rows = await querySql<{ id?: string; box?: string }>(`SELECT id, box FROM blocks WHERE id IN (${quoted})`);
    for (const row of Array.isArray(rows) ? rows : []) {
        const id = String(row?.id ?? "").trim();
        const box = String(row?.box ?? "").trim();
        if (!id || !box) continue;
        out.set(id, box);
        if (docBoxCache.size >= DOC_BOX_CACHE_LIMIT) docBoxCache.clear();
        docBoxCache.set(id, box);
    }
    return out;
}

/** 文档/块级准入：命中加密本时返回命中信息，读失败放行。 */
export async function checkEncryptedOwners(ids: readonly string[]): Promise<EncryptedNotebookHit> {
    const encrypted = await encryptedNotebookMap();
    if (!encrypted.size) return { notebookIDs: [], names: [] };
    let owners: Map<string, string>;
    try {
        owners = await notebookOfIDs(ids);
    } catch {
        return { notebookIDs: [], names: [] };
    }
    return collect(encrypted, new Set(owners.values()));
}

/** 写入口卫兵：目标笔记本是加密本时抛 EncryptedNotebookError。 */
export async function assertNotebookWritable(notebookID: string): Promise<void> {
    const hit = await checkEncryptedNotebooks([notebookID]);
    if (hit.notebookIDs.length) throw new EncryptedNotebookError(hit.names[0] || hit.notebookIDs[0]);
}

/** 写入口卫兵：文档/块落在加密本内时抛 EncryptedNotebookError。 */
export async function assertOwnersWritable(ids: readonly string[]): Promise<void> {
    const hit = await checkEncryptedOwners(ids);
    if (hit.notebookIDs.length) throw new EncryptedNotebookError(hit.names[0] || hit.notebookIDs[0]);
}

/** 资源写入路径（`/<box>/assets/...`）→ 笔记本 ID；非 assets 路径返回空串。 */
export function notebookOfAssetPath(path: string): string {
    const match = /^\/(\d{14}-[0-9a-z]{7})\/assets\//.exec(String(path ?? "").trim());
    return match ? match[1] : "";
}

/** 资源写入卫兵：assets 路径归属加密本时抛错；无法从路径判定时放行。 */
export async function assertAssetPathWritable(path: string): Promise<void> {
    const box = notebookOfAssetPath(path);
    if (!box) return;
    await assertNotebookWritable(box);
}
