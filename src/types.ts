/** 组件与插件壳之间的门面接口（组件只依赖这里，不反向 import index.ts，避免循环）。 */
import type { Plugin } from "siyuan";
import type { GleanSettings } from "./services/settings";
import type { I18nBundle } from "./libs/i18n";
import type { RecentReadingEntry } from "./domain/recent-reading";

export type { IGleanContext, GleanContextOptions } from "./core/context";
export { createGleanContext } from "./core/context";
export type { IDisposerRegistry, DisposerFunction, DisposerLike } from "./core/disposer";
export { DisposerRegistry } from "./core/disposer";

export interface GleanFacade {
    /** 插件实例（saveData / openTab 需要）；组件不得反向 import 壳文件 */
    readonly pluginInstance: Plugin;
    readonly i18n: I18nBundle;
    settings: GleanSettings;
    isMobile: boolean;
    /** 保存设置并广播（面板读 facade.settings 渲染） */
    updateSettings(patch: Partial<GleanSettings>, options?: { expected?: GleanSettings }): Promise<void>;
    /** 打开迁移器弹窗 */
    openMigrate(): void;
    /** 打开设置弹窗 */
    openSettings(): void;
    /** 打开首启引导（可由空态或设置页重复查看） */
    openOnboarding(): void;
    /** 打开迁移导入弹窗 */
    openImport(): void;
    /** 打开 URL 链接剪藏对话框（T-P1-13 Phase 1）。 */
    openLinkClip?(): void;
    notifyImportDone?(imported: number, skipped: number): void;
    /** Phase 2：小红书降级/字幕增强/只读信任角标与 SESSDATA 设置入口。 */
    linkClipExtPreview?(raw: string, options?: { signal?: AbortSignal }): Promise<any>;
    linkClipEnrichPreview?(preview: any, options?: { signal?: AbortSignal }): Promise<any>;
    linkClipTrustBadge?(site: string, author: string, url: string, accountId?: string): Promise<any>;
    openBiliSubtitleSettings?(): void;
    /** Phase 2 性能：原生 FTS 快路径（仅在用户显式检索时调用）。 */
    searchLibraryBodyBlocksFts?(docIds: readonly string[], terms: readonly string[], limit?: number, options?: { signal?: AbortSignal; fetchImpl?: typeof fetch }): Promise<any[]>;
    /** 归档后处理对话框（保留原位、移入归档、移入回收或彻底删除） */
    openArchiveDialog(docId: string): void;
    /** 从归档/回收宿主恢复文章的策略对话框 */
    openRestoreDialog(docId: string): void;
    /** 安全移出拾遗库确认对话框（保留思源原文档、高亮与闪卡） */
    openUnregisterDialog?(docId: string): void;
    /** 打开已移出拾遗库的文档列表与一键重新入库对话框 */
    openUnregisteredDocsDialog?(): void;
    /** 将当前活动文档手动收录到读库；复用既有命令收录链路。 */
    addCurrentDocToLibrary(): Promise<void>;
    /** 打开工作台面板（移动端全屏/桌面端页签） */
    openPanel(targetView?: string): void;
    /** 打开工作台（openPanel 门面别名） */
    openWorkbench?(targetView?: string): void;
    /** 切换 Dock 窄侧栏 */
    toggleDockSidebar?(): void;
    /** 工作台弹出为独立浮窗 */
    openWorkbenchPopup(initialPreviewId?: string): void;
    /** 全局漫游盲盒（随机抽选一篇文章重温） */
    triggerRoamingPick?(): Promise<void>;
    /** 面板数据变更后的回调（如迁移完成后刷新） */
    notifyDataChanged(): void;
    /** 当前活动文档（右键/命令收录目标、高亮侧栏来源），无则空串 */
    currentDocId(): string;
    /** 查询文档是否为已知剪藏文章（内存 Set O(1) 快路径） */
    hasClipDocId?(docId: string): boolean;
    /** 用思源原生编辑器打开一篇文章，并记录会话内最近阅读文档；支持指定具体锚点块。 */
    openReadingDocument(docId: string, focusBlockId?: string): void;
    /** 读取会话内最近阅读列表；不落 saveData。 */
    recentReadingDocuments(): readonly RecentReadingEntry[];
    /** 在上下文读回标题后补充最近阅读列表的显示投影。 */
    recordRecentReading(docId: string, title?: string): void;
    /** 显式打开内嵌阅读页签（D-0029）；移动端回退原生查看器。 */
    openReader(docId: string): void;
    /** 只有 openTab 返回的确切阅读页签可消费打开请求（会话内存，不落 saveData）。 */
    consumeReaderFocus(tabId: string): string;
    /** 懒分包阅读页签挂载晚于 focus 事件时补取定位块（没有则空串） */
    consumeReaderFocusBlock?(tabId: string): string;
    /** 登记阅读页签上下文（当前阅读文档、根容器、Protyle 实例）；命令路径与自定义页签 editors 暴露复用。 */
    setReaderTabContext?(tabId: string, context: { docId: string; element?: Element | null; protyle?: unknown }): void;
    /** 移除阅读页签上下文（切换/卸载/清空时）。 */
    clearReaderTabContext?(tabId: string): void;
    /** 从原生正文返回读库并定位到同一篇文章。 */
    openLibraryArticle(docId: string): Promise<void>;
    /** 只有 openTab 返回的确切工作台可消费返回请求；Dock/浮窗不消费。 */
    consumeLibraryFocus(tabId: string): string;
    /** 全生态联合灾备数据导出切面 */
    dumpData?(): Promise<Record<string, unknown>>;
    /** 全生态联合灾备数据导入恢复切面 */
    restoreData?(data: Record<string, unknown>): Promise<boolean>;
    /** T-P1-09：是否处于 30 秒体验沙盒（默认关闭）。 */
    isSandboxActive?(): Promise<boolean>;
    /** T-P1-09：一键进入 30 秒体验沙盒（只创建带沙盒标记的示范文章，幂等）。 */
    enterExperienceSandbox?(notebookId?: string): Promise<import("./services/sandbox-service").SandboxEnterResult>;
    /** T-P1-09：一键彻底清空体验沙盒（零残留，不触碰真实读库数据）。 */
    clearExperienceSandbox?(): Promise<import("./services/sandbox-service").SandboxClearResult>;
    /** 打开未读文章收件箱（工作台读库） */
    openInbox?(): void;
    /** 获取未读文章数量（用于小驴罗盘等生态角标） */
    getUnreadCount?(): number;
    /** 处理小驴罗盘二级快捷行动 */
    handleQuickAction?(action: string): Promise<void>;
    /** 检索剪藏文章（全生态穿透搜索） */
    searchClips?(keyword: string): Promise<Array<{ id: string; docId: string; title: string; summary?: string; category?: string }>>;
    /** 打开剪藏文档 */
    openClipDoc?(docId: string): void;
}
