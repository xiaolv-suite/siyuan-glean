/**
 * 加密笔记本准入（SiYuan 3.9 适配 · 拾遗薄适配器）。
 *
 * 内部检测、缓存与块归属 SQL 统一委托给共享唯一事实源
 * `src/libs/lv-encrypted-notebook.ts`（doc#139 v2 契约 A），本文件只保留：
 * - 拾遗既有的导出名（assertNotebookWritable / assertOwnersWritable 等）100% 兼容；
 * - 拾遗专属的中文拒绝文案与 EncryptedNotebookError 子类。
 *
 * 契约：
 * - 只拦「已确认属于加密笔记本」的目标；取不到清单/归属时放行，交给内核兜底，
 *   并且不缓存坏结果（下一次入口仍会重试）。
 * - 读/搜索不受影响：本模块只提供写入口卫兵。
 * - 加密本即使已解锁也一律拒绝写入（跨接口读写与 `?box=` 资源语义不稳定）。
 */
import { listAllNotebookAccess, querySql, registerDocWriteGuard, type NotebookMeta } from "../api/client";
import {
    EncryptedNotebookError as SharedEncryptedNotebookError,
    createBlockNotebookLookup,
    createEncryptedNotebookGate,
    getWorkspaceWriteBanner,
    isEncryptedNotebook,
    notebookIDOfAssetPath,
    type BlockNotebookLookup,
    type EncryptedNotebookGate,
    type WorkspaceWriteBanner,
    type WorkspaceWriteBannerInput,
} from "../libs/lv-encrypted-notebook";

export { isEncryptedNotebook };

/* ---------- GH6：3.8 宿主能力受限提示 ---------- */

/**
 * GH6：3.8 内核的 `lsNotebooks` 不带 `encrypted` / `unlocked` / `state`，
 * 写入口按契约 A fail-open 放行，加密本识别与只读判断都不可用。
 * 只读宿主版本，不发起任何内核调用；3.9 及以上返回 false。
 */
export function isKernel38Host(): boolean {
    const version = (globalThis as unknown as {siyuan?: {config?: {system?: {kernelVersion?: unknown}}}})
        .siyuan?.config?.system?.kernelVersion;
    return typeof version === "string" && /^3\.8(?:\.|$)/.test(version.trim());
}

/**
 * GH6：工作区写入横幅 + 3.8 降级提示。
 * `degradedText` 由调用方从 i18n 取；只在「降级」是唯一原因时替换共享实现的中文兜底文案，
 * 其余原因原样返回，3.9 及以上不显示。
 */
export function kernel38WriteBanner(
    input: Omit<WorkspaceWriteBannerInput, "degraded38">,
    degradedText: string,
): WorkspaceWriteBanner {
    const banner = getWorkspaceWriteBanner({...input, degraded38: isKernel38Host()});
    return banner.reasons.length === 1 && banner.reasons[0] === "degraded_3_8" ? {...banner, text: degradedText} : banner;
}

/** 命中的加密笔记本（按发现顺序去重）。 */
export interface EncryptedNotebookHit {
    notebookIDs: string[];
    names: string[];
}

/** 加密本写入口拒绝异常：message 为可直接展示的中文兜底文案，UI 可用 notebookName 走 i18n 模板。 */
export class EncryptedNotebookError extends SharedEncryptedNotebookError {
    constructor(notebookName: string, message?: string) {
        super(
            notebookName,
            message ?? `「${notebookName}」是加密笔记本，暂不支持剪藏写入、制卡与资源落盘。请改用普通笔记本。`,
        );
    }
}

/** gate 没有「列出全部」的公开方法；用一个不会真实存在的合法块 ID 触发一次列表加载。 */
const GATE_LOAD_SENTINEL = "00000000000000-probe00";

let gate: EncryptedNotebookGate | null = null;
let blockLookup: BlockNotebookLookup | null = null;

function notebookGate(): EncryptedNotebookGate {
    gate ??= createEncryptedNotebookGate({
        listNotebooks: () => listAllNotebookAccess(),
        blockNotebooks: (ids) => notebookLookup().lookup(ids),
    });
    return gate;
}

function notebookLookup(): BlockNotebookLookup {
    blockLookup ??= createBlockNotebookLookup((stmt) => querySql<{ id?: string; box?: string }>(stmt));
    return blockLookup;
}

/** 丢弃笔记本缓存（同步/切换工作空间/用户解锁加密本后调用）。 */
export function clearEncryptedNotebookCache(): void {
    notebookGate().invalidate();
    notebookLookup().clear();
}

/** 已缓存的加密笔记本 ID（无缓存返回空数组）。 */
export function cachedEncryptedNotebookIDs(): string[] {
    return notebookGate().encryptedNotebookIDs();
}

function hitOf(result: { notebookIDs: string[]; names: string[] }): EncryptedNotebookHit {
    return { notebookIDs: result.notebookIDs, names: result.names };
}

/**
 * 加密笔记本 ID → 名称。读取失败时返回空表并放行（不缓存坏结果）。
 * 无任何加密本时是最常见的快路径，此时块级判定不会产生额外 SQL。
 */
export async function encryptedNotebookMap(_now = Date.now()): Promise<Map<string, string>> {
    const activeGate = notebookGate();
    await activeGate.checkNotebooks([GATE_LOAD_SENTINEL]);
    const map = new Map<string, string>();
    for (const id of activeGate.encryptedNotebookIDs()) {
        map.set(id, activeGate.encryptedNotebookName(id) || id);
    }
    return map;
}

/** 单个/批量笔记本准入（建文档落点、剪藏导入目标）。 */
export async function checkEncryptedNotebooks(notebookIDs: readonly string[]): Promise<EncryptedNotebookHit> {
    return hitOf(await notebookGate().checkNotebooks(notebookIDs));
}

/** 文档 / 块 ID → 所属笔记本 ID（共享查询器带缓存上限与分片）。 */
export async function notebookOfIDs(ids: readonly string[]): Promise<Map<string, string>> {
    return notebookLookup().lookup(ids);
}

/** 文档/块级准入：命中加密本时返回命中信息，读失败放行。 */
export async function checkEncryptedOwners(ids: readonly string[]): Promise<EncryptedNotebookHit> {
    return hitOf(await notebookGate().checkBlocks(ids));
}

/** 写入口卫兵：目标笔记本是加密本时抛 EncryptedNotebookError。 */
export async function assertNotebookWritable(notebookID: string): Promise<void> {
    const hit = await checkEncryptedNotebooks([notebookID]);
    if (hit.notebookIDs.length) throw new EncryptedNotebookError(hit.names[0] || hit.notebookIDs[0]);
}

// 中央兜底：建文档统一走 api/client.createDocWithMd，把本仓唯一的加密本判定注册进去，
// 漏加前置守卫的调用方也会在写第一个文档前被拦住（错误类型与文案和其它入口一致）。
registerDocWriteGuard((notebookID) => notebookID ? assertNotebookWritable(notebookID) : undefined);

/** 写入口卫兵：文档/块落在加密本内时抛 EncryptedNotebookError。 */
export async function assertOwnersWritable(ids: readonly string[]): Promise<void> {
    const hit = await checkEncryptedOwners(ids);
    if (hit.notebookIDs.length) throw new EncryptedNotebookError(hit.names[0] || hit.notebookIDs[0]);
}

/** 资源写入路径（`?box=` 或 `/<box>/assets/...`）→ 笔记本 ID；无法判定返回空串。 */
export function notebookOfAssetPath(path: string): string {
    return notebookIDOfAssetPath(path);
}

/** 资源写入卫兵：assets 路径归属加密本时抛错；无法从路径判定时放行。 */
export async function assertAssetPathWritable(path: string): Promise<void> {
    const box = notebookOfAssetPath(path);
    if (!box) return;
    await assertNotebookWritable(box);
}

/** 兼容旧引用：保留 NotebookMeta 类型出口，避免调用方改 import 路径。 */
export type { NotebookMeta };
