/**
 * 小驴拾遗插件入口（薄壳微内核）：生命周期、UI 挂载、收录入口三件套。
 * 业务编排在 services/ 与 coordinators/，内核交互在 api/，组件只依赖 types.ts 门面。
 */
import * as siyuanNamespace from "siyuan";
// W5-B2 路径 C 第三轮：主包启动时把内联 lv-ui-prefs 写入 canonical sharedSlots，供 dock-panel 懒分包代理读取
// （side-effect 导入，早于插件实例化；不新增任何 window 字符串全局键）。
import "./libs/shared-kit-shell-share";
const { Plugin, getFrontend, openTab, openMobileFileById } = siyuanNamespace;
type subMenu = siyuanNamespace.subMenu;
type TProtyleAction = siyuanNamespace.TProtyleAction;
import * as svelteNamespace from "svelte";
import * as svelteInternalClientNamespace from "svelte/internal/client";
import * as svelteReactivityNamespace from "svelte/reactivity";
import {
    LvAiPolicyBlockedError,
    assertLvAiChannelAllowed,
    buildXiaolvLifeLogAttrs,
    ensureXiaolvDiaryZone,
    findOrCreateTodayDailyNoteDocId,
    findTodayDailyNoteProbe,
    getLvEcosystemToggles,
    installLvNoticeRuntime,
    isNativeDockVisible,
    lvActivity,
    lvAi,
    lvEcosystem,
    lvNotify,
    lvSnapshotVault,
    lvSurfaceStack,
    mountLvAiThinkingCard,
    resolveDailyNotebookId,
    resolveLvAiDestinationLabel,
    safeDocTitleFromHPath,
    showDocTreeNativeMenu,
    toggleNativeDock,
    withDailyNoteLock,
    withDocLock,
    withLvAiWait,
} from "./libs/lv-notice-kit";
import {
    EncryptedNotebookError,
    annotateNotebookOptions,
    createBlockNotebookLookup,
    createEncryptedNotebookGate,
    getWorkspaceWriteBanner,
    isEncryptedNotebook,
    notebookIDOfAssetPath,
} from "./libs/lv-encrypted-notebook";
import {
    ATTR,
    CLIP_HIGHLIGHT_COLORS,
    CLIP_REQUEST_ID_ATTR,
    CLIP_STATUSES,
    captureDefaults,
    countWords,
    displaySiteName,
    documentTimeFromId,
    estimateMinutes,
    parseClipAttrs,
    parseUserTags,
    PLUGIN_VERSION,
    serializePatch,
    siteFromUrl,
    siyuanDate,
    siyuanTimestamp,
} from "./domain/schema";
import * as gleanSettingsServiceNamespace from "./services/settings";
import * as gleanIndexStoreNamespace from "./services/index-store";
import * as gleanPrefsNamespace from "./services/prefs";
import { disposeWave4CanaryShim, initWave4CanaryShim } from "./libs/wave4-canary-shim";
// 懒分包通过 vite externalize 映射读取本对象；主包具名导出只减重，
// 但必须覆盖 chunks 实际用到的所有 lv-notice-kit 导出（如 lvNotify / withDocLock / lvAi）。
const lvNoticeKitNamespace = {
    LvAiPolicyBlockedError,
    assertLvAiChannelAllowed,
    buildXiaolvLifeLogAttrs,
    ensureXiaolvDiaryZone,
    findOrCreateTodayDailyNoteDocId,
    findTodayDailyNoteProbe,
    getLvEcosystemToggles,
    installLvNoticeRuntime,
    isNativeDockVisible,
    lvActivity,
    lvAi,
    lvEcosystem,
    lvLaunchpad,
    lvNotify,
    lvSnapshotVault,
    lvSurfaceStack,
    mountLvAiThinkingCard,
    resolveDailyNotebookId,
    resolveLvAiDestinationLabel,
    safeDocTitleFromHPath,
    showDocTreeNativeMenu,
    toggleNativeDock,
    withDailyNoteLock,
    withDocLock,
    withLvAiWait,
};
const lvEncryptedNotebookNamespace = {
    EncryptedNotebookError,
    annotateNotebookOptions,
    createBlockNotebookLookup,
    createEncryptedNotebookGate,
    getWorkspaceWriteBanner,
    isEncryptedNotebook,
    notebookIDOfAssetPath,
};
import { getSharedAiRouter } from "./libs/lv-ai-router";
import { installLvAiGateRuntime } from "./libs/lv-ai-gate";
import { installLvAiRouterRuntime } from "./libs/lv-ai-router";
import { installLvUiPrefsRuntime } from "./libs/lv-ui-prefs";
import {
    appendPersonFactSafely,
    captureQuoteToCommonSafely,
    createBridgeCallerProofSession,
    createCardSafely,
    ensurePersonSafely,
    formatTaskHorizonItem,
    getBridgeSafely,
    getCardsDueSummarySafely,
    logCheckinEventOutcome,
    openCardsReviewSafely,
    registerRaikiriModuleSafely,
    searchPersonSafely,
    sendExtractToCardsSafely,
} from "./libs/ecosystem-bridge-kit";
import { getLvSecretHostService } from "./libs/lv-secret-host";
const lvSecretHostNamespace = { getLvSecretHostService };
const lvAiRouterNamespace = { getSharedAiRouter };
const lvEcosystemBridgeNamespace = {
    appendPersonFactSafely,
    captureQuoteToCommonSafely,
    createBridgeCallerProofSession,
    createCardSafely,
    ensurePersonSafely,
    formatTaskHorizonItem,
    getBridgeSafely,
    getCardsDueSummarySafely,
    logCheckinEventOutcome,
    openCardsReviewSafely,
    registerRaikiriModuleSafely,
    searchPersonSafely,
    sendExtractToCardsSafely,
};
const gleanSchemaNamespace = {
    ATTR, CLIP_HIGHLIGHT_COLORS, CLIP_REQUEST_ID_ATTR, CLIP_STATUSES,
    captureDefaults, countWords, displaySiteName, documentTimeFromId,
    estimateMinutes, parseClipAttrs, parseUserTags, serializePatch,
    siteFromUrl, siyuanDate, siyuanTimestamp,
};
const gleanSharedGlobals = {
    __lvSiyuan: siyuanNamespace,
    __lvGleanSvelte: svelteNamespace,
    __lvGleanSvelteInternalClient: svelteInternalClientNamespace,
    __lvGleanSvelteInitOperations: {},
    __lvGleanSvelteReactivity: svelteReactivityNamespace,
    __lvGleanNoticeKit: lvNoticeKitNamespace,
    __lvGleanSecretHost: lvSecretHostNamespace,
    __lvGleanAiRouter: lvAiRouterNamespace,
    __lvGleanEcosystemBridge: lvEcosystemBridgeNamespace,
    __lvGleanEncryptedNotebook: lvEncryptedNotebookNamespace,
    __lvGleanSchema: gleanSchemaNamespace,
    __lvGleanSettingsService: gleanSettingsServiceNamespace,
    __lvGleanIndexStore: gleanIndexStoreNamespace,
    __lvGleanPrefs: gleanPrefsNamespace,
};
if (typeof window !== "undefined") {
    Object.assign(window, gleanSharedGlobals);
    Object.assign(globalThis, gleanSharedGlobals);
}
import { mount, unmount } from "svelte";
import "./index.scss";

import { installReadingContext } from "./ui/reading-context-controller.ts";
import LazyDialogChunkHost from "./ui/LazyDialogChunkHost.svelte";
import ChunkHostMount from "./ui/ChunkHostMount.svelte";
import { loadUiPrefs } from "./services/prefs.ts";
import { clearThemePaletteFromDom } from "./libs/theme-palette-controller.ts";
import { svelteDialog } from "./libs/dialog.ts";
import { createDialogSingleton, type DialogSingleton } from "./libs/dialog-singleton.ts";
import { t, type I18nBundle } from "./libs/i18n.ts";
import { batchReadClipAttrs, batchSetStatusDetailed, findClipUrlConflict, reconcileIndex, registerAutoSnapshotHook, writeClip, writeClipUserTags } from "./services/clip-store.ts";
import { runLibraryFts } from "./api/library-fts.ts";
import { buildReadingReview } from "./services/stats-service.ts";
import { snapshotClip } from "./services/snapshot-service.ts";
import { canonicalUrlKey } from "./domain/url.ts";
import { canonicalWechatUrlKey } from "./domain/wechat.ts";
import { groupSurfacePicks, type SurfaceGroupMode, type SurfacePickGroup } from "./domain/surface-groups.ts";
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type GleanSettings } from "./services/settings";
import { addClipDocId, isKnownClipDocId, removeClipDocId, syncClipDocIds } from "./services/index-store.ts";
import { installBridge } from "./services/bridge";
import { clearSandbox, enterSandbox, isSandboxActive, type SandboxClearResult, type SandboxEnterResult } from "./services/sandbox-service.ts";
import pluginManifest from "../plugin.json";
import type { GleanFacade, IGleanContext } from "./types.ts";
import { DisposerRegistry, createDisposer } from "./core/disposer.ts";
import { createBackupRotation } from "./coordinators/backup-rotation.ts";
import { createLaunchpadBadge } from "./coordinators/launchpad-badge.ts";
import { maybePromptCompassConvergence } from "./compass-prompt.ts";
import { createReaderActions, type ReaderActionsCoordinator } from "./coordinators/reader-actions.ts";
import { createInboxSync, type InboxSyncCoordinator } from "./coordinators/inbox-sync.ts";
import { registerCommands } from "./bootstrap/commands.ts";
import { installEcosystemBridges } from "./bootstrap/ecosystem.ts";
import { GLEAN_SVG_ICONS } from "./bootstrap/icons.ts";
import { AV_PAGE_SIZE } from "./api/av.ts";
import { cachedEncryptedNotebookIDs } from "./services/encrypted-notebook.ts";
import { registerDoctorChecks } from "./libs/lv-en-wire.ts";
import { clearGleanBridgeCallerProof, initGleanBridgeCallerProof } from "./services/bridge-caller-proof.ts";
import { addRecentReading, type RecentReadingEntry } from "./domain/recent-reading.ts";
import { docTitleFromHPath } from "./domain/hpath.ts";
import { makeQuoteCardPreview } from "./ui/flashcard-dialog.ts";
import { lvTicker, lvLaunchpad, showMessage, showNotice, notifyClipSuccess } from "./libs/notice.ts";
import { scheduleVaultAutoBackup } from "./services/vault-schedule.ts";
import { installDiagnosticErrorCapture, traceDiagnostic } from "./services/diagnostic-ring.ts";
import { loadGleanChunk } from "./libs/chunk-loader.ts";
import { deadLinkAuditController } from "./services/dead-link-audit-service.ts";
import { aggregateTodayDiaryFootprint } from "./services/diary-footprint-service.ts";
const DOCK_TYPE = "glean-dock"; const TAB_TYPE = "glean-library"; const READER_TAB_TYPE = "glean-reader";
function safePerfMark(name: string): void { if (typeof performance !== "undefined" && typeof performance.mark === "function") { try { performance.mark(name); } catch {} } }
function safePerfMeasure(name: string, startMark: string, endMark: string): void { if (typeof performance !== "undefined" && typeof performance.measure === "function") { try { performance.measure(name, startMark, endMark); } catch {} } }
/** UI icon declarations for static analysis: <symbol id="iconGleanWheat"></symbol><symbol id="icon-lv-glean"></symbol><symbol id="iconGleanGear"></symbol><symbol id="iconGleanPopup"></symbol><symbol id="iconGleanRefresh"></symbol><symbol id="iconGleanArchive"></symbol><symbol id="iconGleanInbox"></symbol><symbol id="iconGleanNews"></symbol><symbol id="iconGleanCamera"></symbol><symbol id="iconGleanSpark"></symbol><symbol id="iconGleanPin"></symbol><symbol id="iconGleanEdit"></symbol><symbol id="iconGleanLocal"></symbol><symbol id="iconGleanClose"></symbol><symbol id="iconGleanExternal"></symbol><symbol id="iconGleanPlus"></symbol><symbol id="iconGleanCard"></symbol><symbol id="iconGleanSearch"></symbol><symbol id="iconGleanArrowUp"></symbol><symbol id="iconGleanArrowDown"></symbol><symbol id="iconGleanArrowRight"></symbol><symbol id="iconGleanArrowLeft"></symbol><symbol id="iconGleanCheck"></symbol><symbol id="iconGleanAccordion"></symbol><symbol id="iconGleanCollapseAll"></symbol><symbol id="iconGleanExpandAll"></symbol><symbol id="iconGleanCopy"></symbol><symbol id="iconGleanDownload"></symbol><symbol id="iconGleanHeart"></symbol><symbol id="iconGleanHeartOutline"></symbol><symbol id="iconGleanBookmark"></symbol><symbol id="iconGleanFlame"></symbol><symbol id="iconGleanPlay"></symbol><symbol id="iconGleanPause"></symbol><symbol id="iconGleanStop"></symbol><symbol id="iconGleanBolt"></symbol><symbol id="iconGleanStar"></symbol><symbol id="iconGleanStarOutline"></symbol><symbol id="iconGleanClock"></symbol><symbol id="iconGleanShield"></symbol><symbol id="iconGleanShieldCheck"></symbol><symbol id="iconGleanUser"></symbol><symbol id="iconGleanTag"></symbol><symbol id="iconGleanComment"></symbol><symbol id="iconGleanTrash"></symbol><symbol id="iconGleanSidebar"></symbol> */
export default class LvGleanPlugin extends Plugin implements GleanFacade, IGleanContext {
    declare i18n: I18nBundle;
    disposer: DisposerRegistry = createDisposer();
    isMobile = false; loaded = false; lastReadingDocId = ""; libraryOpenRequest = 0; readerOpenRequest = 0;
    settings: GleanSettings = DEFAULT_SETTINGS; recentReadings: RecentReadingEntry[] = [];
    private topBarElement?: HTMLElement; noticeHubCleaner?: () => void; backupCleaner?: () => void;
    private sandboxTopBarElement?: HTMLElement;
    vaultCleaner?: () => void; searchCleaner?: () => void; mobileEntryCleaner?: () => void; disposeSyncQueue?: () => void;
    tickerUnsubscribe?: () => void; unregisterRaikiri?: () => void;
    disposeReadingContext: (() => void) | null = null; disposeBridge: (() => void) | null = null;
    cardsReviewedHandler?: () => void; cardsSessionDisposer?: () => void; onboardingTimer: number | null = null; private onboardingAutoPrompted = false;
    readonly knownClipDocIds = new Set<string>(); readonly pendingLibraryDocIds = new Map<string, string>();
    readonly destroyedLibraryTabIds = new Set<string>(); readonly pendingReaderDocIds = new Map<string, string>();
    /** 懒分包里的阅读页签可能晚于 glean:focus-reader 事件挂载：定位块随文档一起排队，onMount 再取。 */
    readonly pendingReaderFocusBlocks = new Map<string, string>();
    readonly destroyedReaderTabIds = new Set<string>();
    private pendingInitialLibraryView = "";

    /** 主入口包装 saveData 记录索引保存面包屑，避免把诊断服务打进所有懒分包。 */
    private installDiagnosticSaveHook(): void {
        const host = this as unknown as { saveData?: (name: string, value: unknown) => Promise<void> };
        if (typeof host.saveData !== "function" || (this as unknown as { __gleanDiagSaveHook?: boolean }).__gleanDiagSaveHook) return;
        const original = host.saveData.bind(this);
        host.saveData = async (name: string, value: unknown): Promise<void> => {
            await original(name, value);
            if (name !== "glean-index.json") return;
            const index = value && typeof value === "object" ? value as { clips?: Record<string, unknown>; candidates?: Record<string, unknown> } : {};
            traceDiagnostic(this, "index.save", `clips=${Object.keys(index.clips ?? {}).length} candidates=${Object.keys(index.candidates ?? {}).length}`);
        };
        (this as unknown as { __gleanDiagSaveHook?: boolean }).__gleanDiagSaveHook = true;
    }

    private createBackupRotationCoordinator() {
        return createBackupRotation({ plugin: this, getSettings: () => this.settings, setSettings: (s) => { this.settings = s; }, isLoaded: () => this.loaded, notifyDataChanged: () => this.notifyDataChanged(), disposer: this.disposer });
    }
    private createLaunchpadBadgeCoordinator() {
        return createLaunchpadBadge({ plugin: this, getI18n: () => this.i18n, getSettings: () => this.settings, isLoaded: () => this.loaded, getTopBarElement: () => this.topBarElement, openPanel: (v) => this.openPanel(v), openInbox: () => this.openInbox(), openReadingDocument: (id, b) => this.openReadingDocument(id, b), currentDocId: () => this.currentDocId(), addCurrentDocToLibrary: () => this.addCurrentDocToLibrary(), notifyDataChanged: () => this.notifyDataChanged(), syncKnownClipDocIds: (ids) => this.syncKnownClipDocIds(ids), getRecentReadings: () => this.recentReadings, getLastReadingDocId: () => this.lastReadingDocId, disposer: this.disposer });
    }

    private backupRotation = this.createBackupRotationCoordinator();
    private launchpadBadge = this.createLaunchpadBadgeCoordinator();
    private readonly readerActions: ReaderActionsCoordinator = createReaderActions(this);
    private readonly inboxSync: InboxSyncCoordinator = createInboxSync(this);

    get unreadCount(): number { return this.launchpadBadge?.unreadCount ?? 0; } set unreadCount(c: number) { if (this.launchpadBadge) this.launchpadBadge.unreadCount = c; }
    get launchpadCleaner(): (() => void) | undefined { return this.launchpadBadge?.launchpadCleaner; } set launchpadCleaner(c: (() => void) | undefined) { if (this.launchpadBadge) this.launchpadBadge.launchpadCleaner = c; }
    get deferredBackupTimer(): number | null { return this.backupRotation?.deferredBackupTimer ?? null; } set deferredBackupTimer(v: number | null) { if (this.backupRotation) this.backupRotation.deferredBackupTimer = v; }
    get deferredBackupIdleId(): number | null { return this.backupRotation?.deferredBackupIdleId ?? null; } set deferredBackupIdleId(v: number | null) { if (this.backupRotation) this.backupRotation.deferredBackupIdleId = v; }
    get deferredBackupPromise(): Promise<{ ok: boolean; skipped?: boolean; filename?: string } | void> | null { return this.backupRotation?.deferredBackupPromise ?? null; } set deferredBackupPromise(v: Promise<{ ok: boolean; skipped?: boolean; filename?: string } | void> | null) { if (this.backupRotation) this.backupRotation.deferredBackupPromise = v; }

    private readonly openOnboardingSingleton = createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "onboarding.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "onboarding", title: t(this.i18n, "onboarding.title"), loadingText: t(this.i18n, "chunk.loadingOnboarding"), chunkProps: { facade: this } }, width: "680px", height: "560px", callback: onClose }));
    private readonly openWorkbenchPopupSingleton = createDialogSingleton((initialPreviewId: string | undefined, onClose: () => void) => svelteDialog({ title: t(this.i18n, "workbench.popupTitle"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "dock-panel", title: t(this.i18n, "workbench.popupTitle"), chunkProps: { facade: this, initialPreviewId } }, width: "1020px", height: "680px", containerClass: "glean-tab-root", callback: onClose }));
    private readonly openMobileWorkbenchSingleton = createDialogSingleton((initialView: string | undefined, onClose: () => void) => svelteDialog({ title: t(this.i18n, "pluginName"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "dock-panel", title: t(this.i18n, "pluginName"), chunkProps: { facade: this, initialView } }, width: "100vw", height: "100dvh", containerClass: "glean-mobile-fullscreen-dialog", callback: onClose }));
    private openMigrateSingleton?: DialogSingleton<undefined, ReturnType<typeof svelteDialog>>;
    private openImportSingleton?: DialogSingleton<undefined, ReturnType<typeof svelteDialog>>;
    private openLinkClipSingleton?: DialogSingleton<undefined, ReturnType<typeof svelteDialog>>;
    private openBiliSubtitleSettingsSingleton?: DialogSingleton<undefined, ReturnType<typeof svelteDialog>>;
    private linkClipExtPromise?: Promise<any>;
    private trustObserver?: MutationObserver;
    private trustScanTimer?: ReturnType<typeof setTimeout>;
    private openSettingsSingleton?: DialogSingleton<undefined, ReturnType<typeof svelteDialog>>;

    constructor(options: { app: unknown; name: string; displayName: string; i18n: I18nBundle }) { super(options as never); }
    get pluginInstance(): this { return this; }

    /** EN-wire Wave 1b：只读 Doctor 探针，复用 kit 的 50 行/孤儿内置检查 + 拾遗专属口径。 */
    private registerEnwireDoctor(): void {
        const settings = this.settings;
        if (!settings || typeof window === "undefined") return;
        registerDoctorChecks([
            {
                id: "glean-av-page-size",
                title: "拾遗 50 行截断",
                run: () => {
                    const stats = (window as any).__LV_GLEAN_DOCTOR_STATS__ ?? {};
                    const pageSize = Number(stats.pageSize);
                    return {
                        id: "glean-av-page-size", title: "拾遗 50 行截断",
                        status: !Number.isFinite(pageSize) ? "skipped" : pageSize === -1 ? "fail" : "ok",
                        summary: pageSize === -1 ? "读库仍使用 pageSize:-1，3.9 会截断到 50 行" : `读库分页 ${pageSize} 行，未见 50 行截断`,
                        details: [`剪藏文档：${Number(stats.avItems) || 0} 篇`],
                        safeForExport: true,
                    };
                },
            },
            {
                id: "glean-orphan-index",
                title: "孤儿索引",
                run: () => {
                    const stats = (window as any).__LV_GLEAN_DOCTOR_STATS__ ?? {};
                    const orphans = Number(stats.orphanIndex);
                    return {
                        id: "glean-orphan-index", title: "孤儿索引",
                        status: !Number.isFinite(orphans) ? "skipped" : orphans > 0 ? "warn" : "ok",
                        summary: Number.isFinite(orphans) ? `索引中缺路径的孤儿剪藏 ${orphans} 篇` : "未采集索引孤儿",
                        safeForExport: true,
                    };
                },
            },
            {
                id: "glean-encrypted-anchor",
                title: "加密本锚点",
                run: () => {
                    const cached = cachedEncryptedNotebookIDs();
                    const hit = settings.anchorNotebooks.some((id) => cached.includes(id));
                    return {
                        id: "glean-encrypted-anchor", title: "加密本锚点",
                        status: cached.length === 0 ? "skipped" : hit ? "fail" : "ok",
                        summary: cached.length === 0 ? "加密本缓存未加载，暂无法判定" : hit ? "锚定笔记本包含加密本" : "锚定笔记本均为普通本",
                        safeForExport: true,
                    };
                },
            },
            {
                id: "glean-ai-channel",
                title: "拾遗 AI 通道",
                run: () => {
                    const custom = settings.ai.channel === "custom";
                    const hasKey = custom && Boolean(settings.ai.customSecretName) && Boolean(this.getSecret?.(settings.ai.customSecretName));
                    return {
                        id: "glean-ai-channel", title: "拾遗 AI 通道",
                        status: !custom || hasKey ? "ok" : "warn",
                        summary: custom ? (hasKey ? "自定义通道已绑定思源密钥槽" : "自定义通道未绑定或缺少密钥") : "使用思源本体 AI 通道",
                        safeForExport: true,
                    };
                },
            },
        ]);
    }

    async onload() {
        safePerfMark("lv:siyuan-glean:onload:start");
        initGleanBridgeCallerProof(this);
        if (this.disposer?.isDisposed) {
            this.disposer = createDisposer();
            this.backupRotation = this.createBackupRotationCoordinator();
            this.launchpadBadge = this.createLaunchpadBadgeCoordinator();
        }
        // KIT-10：共享 kit 显式 owner 安装（随 disposer 统一释放）
        this.disposer.add(installLvAiGateRuntime("siyuan-glean"));
        this.disposer.add(installLvAiRouterRuntime("siyuan-glean"));
        this.disposer.add(installLvUiPrefsRuntime("siyuan-glean"));
        this.disposer.add(installLvNoticeRuntime("siyuan-glean"));
        this.disposer.add(installDiagnosticErrorCapture(this));
        // 启动接入不阻塞 onload：有 runtime 共享、缺失/异常静默降级。
        void initWave4CanaryShim({
            pluginId: this.name || "siyuan-glean",
            pluginVersion: PLUGIN_VERSION,
            kitVersion: PLUGIN_VERSION,
        }).catch(() => undefined);
        this.disposer.add(() => disposeWave4CanaryShim());
        deadLinkAuditController();
        this.loaded = true;
        // T-P1-10：启动后非阻塞把今日日记里的全生态 LifeLog 汇总进唯一折叠原生 Callout。
        void aggregateTodayDiaryFootprint();
        registerAutoSnapshotHook(snapshotClip);
        this.installTrustBadgeObserver();
        const frontend = getFrontend();
        this.isMobile = frontend === "mobile" || frontend === "browser-mobile";
        this.addIcons(GLEAN_SVG_ICONS);
        this.settings = await loadSettings(this);
        if (!this.loaded) return;
        traceDiagnostic(this, "plugin.load", `mobile=${this.isMobile ? 1 : 0}`, "lifecycle");
        this.installDiagnosticSaveHook();
        try {
            const { loadIndex } = await import("./services/index-store.ts");
            const index = await loadIndex(this, { shouldPublish: () => this.loaded });
            if (!this.loaded) return;
            this.syncKnownClipDocIds(Object.keys(index.clips));
            this.unreadCount = Object.values(index.clips).filter((c) => (c.status === "inbox" || c.status === "later" || c.status === "reading") && !c.internal).length;
            const clips = Object.values(index.clips).filter((clip) => clip.status && !clip.internal);
            (window as any).__LV_GLEAN_DOCTOR_STATS__ = {
                ...((window as any).__LV_GLEAN_DOCTOR_STATS__ ?? {}),
                avItems: clips.length,
                pageSize: AV_PAGE_SIZE,
                knownTruncated: false,
                orphanIndex: clips.filter((clip) => !clip.hpath || !clip.box).length,
            };
        } catch {}
        if (!this.loaded) return;
        this.registerEnwireDoctor();

        const plugin = this;
        this.addDock({
            config: { position: "RightBottom", size: { width: 320, height: 0 }, icon: "iconGleanWheat", title: t(this.i18n, "dock.title") },
            type: DOCK_TYPE, data: {},
            init(this: { element: Element; __gleanInstance?: unknown }) {
                const container = document.createElement("div"); container.className = "glean-dock-root fn__flex-1"; this.element.appendChild(container);
                // 工作台壳 DockPanel 在 dock-panel 懒分包里：打开 Dock 时才加载，主入口不再静态携带。
                this.__gleanInstance = mount(ChunkHostMount, {
                    target: container,
                    props: {
                        chunkName: "dock-panel",
                        title: t(plugin.i18n, "dock.title"),
                        i18n: plugin.i18n,
                        chunkProps: { kind: "dock", facade: plugin },
                    },
                });
            },
            destroy(this: any) { if (this.__gleanInstance) { unmount(this.__gleanInstance as ReturnType<typeof mount>); this.__gleanInstance = null; } },
        });

        registerCommands(this);
        // langKey: "cmd.roamingPick"
        this.eventBus.on("open-menu-content", this.onMenuContent);
        this.eventBus.on("open-menu-inbox", this.onMenuInbox);
        this.eventBus.on("open-siyuan-url-plugin", this.onPluginUrl);
        this.eventBus.on("sync-end", this.onSyncEnd);
        this.registerAgentTools();

        this.addTab({
            type: TAB_TYPE,
            init(this: { element: Element; tab: { id: string }; __gleanTabInstance?: unknown }) {
                plugin.destroyedLibraryTabIds.delete(this.tab.id);
                const initialView = plugin.consumeInitialLibraryView?.() ?? "";
                const container = document.createElement("div"); container.className = "glean-tab-root fn__flex-1"; this.element.appendChild(container);
                this.__gleanTabInstance = mount(ChunkHostMount, {
                    target: container,
                    props: {
                        chunkName: "dock-panel",
                        title: t(plugin.i18n, "workbench.title"),
                        i18n: plugin.i18n,
                        chunkProps: { kind: "tab", facade: plugin, tabId: this.tab.id, ...(initialView ? { initialView } : {}) },
                    },
                });
            },
            destroy(this: any) { plugin.pendingLibraryDocIds.delete(this.tab.id); plugin.destroyedLibraryTabIds.add(this.tab.id); if (this.__gleanTabInstance) { unmount(this.__gleanTabInstance as ReturnType<typeof mount>); this.__gleanTabInstance = null; } },
        });

        this.addTab({
            type: READER_TAB_TYPE,
            init(this: { element: Element; tab: { id: string }; editors?: unknown[]; __gleanReaderInstance?: unknown }) {
                plugin.destroyedReaderTabIds.delete(this.tab.id);
                plugin.attachReaderTabModel?.(this.tab.id, this);
                const container = document.createElement("div"); container.className = "glean-tab-root fn__flex-1"; this.element.appendChild(container);
                // 阅读页整页在独立 reader-tab 懒分包里：只有真正打开阅读页签时才加载，
                // 主包不再为 357 KB 的 ReaderTab 付首屏代价；弹窗类留在 reader-dialogs。契约与弹层同一套（四态 + 重试）。
                this.__gleanReaderInstance = mount(ChunkHostMount, {
                    target: container,
                    props: {
                        chunkName: "reader-tab",
                        title: t(plugin.i18n, "reader.title"),
                        loadingText: t(plugin.i18n, "chunk.loadingDefault"),
                        i18n: plugin.i18n,
                        chunkProps: { kind: "reader", facade: plugin, tabId: this.tab.id },
                    },
                });
            },
            destroy(this: any) { plugin.pendingReaderDocIds.delete(this.tab.id); plugin.pendingReaderFocusBlocks.delete(this.tab.id); plugin.destroyedReaderTabIds.add(this.tab.id); plugin.detachReaderTab?.(this.tab.id); if (this.__gleanReaderInstance) { unmount(this.__gleanReaderInstance as ReturnType<typeof mount>); this.__gleanReaderInstance = null; } },
        });

        this.disposeReadingContext = installReadingContext(this);
        this.disposeBridge = installBridge(this, pluginManifest.version);
        installEcosystemBridges(this);
        this.registerLaunchpad();
        void this.refreshUnreadCount();

        safePerfMark("lv:siyuan-glean:onload:end");
        safePerfMeasure("lv:siyuan-glean:onload", "lv:siyuan-glean:onload:start", "lv:siyuan-glean:onload:end");
    }

    onLayoutReady() {
        safePerfMark("lv:siyuan-glean:onLayoutReady:start");
        clearThemePaletteFromDom();
        this.scheduleDeferredBackup(60000);
        if (typeof lvTicker?.onDateCross === "function") {
            this.tickerUnsubscribe = lvTicker.onDateCross("siyuan-glean", () => {
                if (this.loaded) { this.notifyDataChanged(); this.scheduleDeferredBackup(60000); }
            });
        }
        if (typeof lvLaunchpad?.ensureUnifiedEntry === "function") {
            this.mobileEntryCleaner = lvLaunchpad.ensureUnifiedEntry(this);
            lvLaunchpad.registerHostApi?.({ openTab, openMobileFileById, app: this.app });
        } else if (typeof lvLaunchpad?.ensureMobileEntry === "function") {
            this.mobileEntryCleaner = lvLaunchpad.ensureMobileEntry();
        }
        void import("./services/clip-sync-queue.ts").then(({ installClipSyncQueue }) => {
            if (this.loaded) this.disposeSyncQueue = installClipSyncQueue(this);
        }).catch(() => undefined);
        if (this.settings.ai.presetActions && this.settings.ai.enrichMode !== "off") {
            void import("./services/ai-actions.ts").then(({ ensurePresetActions }) => ensurePresetActions()).catch(() => undefined);
        }
        void this.syncSandboxTopbar();
        if (this.isMobile) return;
        if (this.topBarElement) return;
        this.topBarElement = this.addTopBar({
            icon: "iconGleanWheat", title: t(this.i18n, "pluginName"), position: "right",
            callback: () => this.openPanel(), contextMenu: (menu) => this.appendTopBarContextMenuItems(menu),
        });
        this.registerLaunchpad();
        try { maybePromptCompassConvergence(); } catch { /* ignore */ }
        safePerfMark("lv:siyuan-glean:onLayoutReady:end");
        safePerfMeasure("lv:siyuan-glean:onLayoutReady", "lv:siyuan-glean:onLayoutReady:start", "lv:siyuan-glean:onLayoutReady:end");
        safePerfMeasure("lv:siyuan-glean:startup:total", "lv:siyuan-glean:onload:start", "lv:siyuan-glean:onLayoutReady:end");
    }

    async onDataChanged(reason?: "sync" | "overwrite"): Promise<void> {
        if (!this.loaded || reason === "overwrite") return;
        try {
            this.settings = await loadSettings(this);
            if (!this.loaded) return;
            await this.refreshUnreadCount();
            if (this.loaded) this.notifyDataChanged({ skipVault: true });
        } catch (error) { console.warn("[glean] onDataChanged 刷新失败:", error); }
    }

    async onunload() {
        try { disposeWave4CanaryShim(); } catch { /* ignore */ }
        this.loaded = false;
        clearGleanBridgeCallerProof(this);
        this.disposer?.dispose?.();
        this.cancelDeferredBackupSchedule?.();
        this.knownClipDocIds?.clear?.();
        this.disposeSyncQueue?.(); this.disposeSyncQueue = undefined; this.mobileEntryCleaner?.(); this.mobileEntryCleaner = undefined;
        this.searchCleaner?.(); this.searchCleaner = undefined; this.launchpadCleaner?.(); this.launchpadCleaner = undefined;
        this.backupCleaner?.(); this.backupCleaner = undefined; this.vaultCleaner?.(); this.vaultCleaner = undefined;
        this.tickerUnsubscribe?.(); this.tickerUnsubscribe = undefined;
        this.noticeHubCleaner?.(); this.noticeHubCleaner = undefined;
        this.readerActions?.stopSelectionSpeech?.();
        this.readerOpenRequest += 1; this.libraryOpenRequest += 1; this.pendingLibraryDocIds.clear(); this.destroyedLibraryTabIds.clear();
        this.pendingReaderDocIds.clear(); this.pendingReaderFocusBlocks.clear(); this.destroyedReaderTabIds.clear(); this.readerActions?.clearAllReaderTabs?.();
        if (this.onboardingTimer !== null) { clearTimeout(this.onboardingTimer); this.onboardingTimer = null; }
        this.onboardingAutoPrompted = false;
        if (typeof window !== "undefined" && typeof window.removeEventListener === "function" && this.cardsReviewedHandler) {
            window.removeEventListener("lv-cards:reviewed", this.cardsReviewedHandler);
            window.removeEventListener("lv-exam:stats", this.cardsReviewedHandler);
            this.cardsReviewedHandler = undefined;
            this.cardsSessionDisposer?.();
            this.cardsSessionDisposer = undefined;
        }
        this.disposeBridge?.(); this.disposeBridge = null;
        this.unregisterRaikiri?.(); this.unregisterRaikiri = undefined;
        this.eventBus.off("open-menu-content", this.onMenuContent);
        this.eventBus.off("open-menu-inbox", this.onMenuInbox);
        this.eventBus.off("open-siyuan-url-plugin", this.onPluginUrl);
        this.eventBus.off("sync-end", this.onSyncEnd);
        this.disposeReadingContext?.(); this.disposeReadingContext = null;
        this.openOnboardingSingleton?.close?.();
        this.openWorkbenchPopupSingleton?.close?.();
        this.openMobileWorkbenchSingleton?.close?.();
        this.openMigrateSingleton?.close?.();
        this.openImportSingleton?.close?.();
        this.openLinkClipSingleton?.close?.();
        this.openBiliSubtitleSettingsSingleton?.close?.();
        this.trustObserver?.disconnect();
        this.trustObserver = undefined;
        if (this.trustScanTimer) { clearTimeout(this.trustScanTimer); this.trustScanTimer = undefined; }
        this.openSettingsSingleton?.close?.();
        clearThemePaletteFromDom();
        try { this.sandboxTopBarElement?.remove?.(); } catch { /* ignore */ }
        this.sandboxTopBarElement = undefined;
        this.topBarElement = undefined;
    }

    async uninstall() {
        await this.onunload();
    }

    hasClipDocId(docId: string): boolean { return this.knownClipDocIds.has(docId) || isKnownClipDocId(docId); }
    syncKnownClipDocIds(ids: Iterable<string>): void { this.knownClipDocIds.clear(); for (const id of ids) if (id) this.knownClipDocIds.add(id); syncClipDocIds(ids); }
    addKnownClipDocId(docId: string): void { if (docId) { this.knownClipDocIds.add(docId); addClipDocId(docId); } }
    removeKnownClipDocId(docId: string): void { if (docId) { this.knownClipDocIds.delete(docId); removeClipDocId(docId); } }
    cancelDeferredBackupSchedule(): void { this.backupRotation?.cancelDeferredBackupSchedule(); }
    scheduleDeferredBackup(delayMs = 60000): void { this.backupRotation?.scheduleDeferredBackup(delayMs); }
    triggerDailyAutoBackup(options?: { internalSchedule?: boolean }) { return this.backupRotation?.triggerDailyAutoBackup(options) ?? Promise.resolve(); }
    fd(rawUrl: string, clips: Record<string, {id: string; url?: string; title?: string; hpath?: string}>): {id: string; title?: string; hpath?: string} | null {
        const text = String(rawUrl ?? "").trim();
        const canonical = canonicalUrlKey(text);
        const wechat = canonicalWechatUrlKey(text);
        if (!text || (!canonical && !wechat)) return null;
        for (const clip of Object.values(clips || {})) {
            const url = clip.url || "";
            if (url && ((canonical && canonicalUrlKey(url) === canonical) || (wechat && canonicalWechatUrlKey(url) === wechat))) return clip;
        }
        return null;
    }

    nd(duplicate: {id: string; title?: string; hpath?: string}, onOpen: (id: string) => void): void {
        lvNotify.card({
            source: "小驴拾遗",
            category: "clip-conflict",
            title: t(this.i18n, "inbox.duplicate"),
            message: t(this.i18n, "capture.duplicateFound", { title: duplicate.title || duplicate.hpath || duplicate.id }),
            level: "warn",
            duration: 6000,
            actions: [{label: t(this.i18n, "capture.openExisting"), primary: true, onClick: () => onOpen(duplicate.id), dismissAfterClick: true}],
        });
    }

    async enableSnapshotOnCapture(): Promise<boolean> {
        try {
            await this.updateSettings({snapshotOnCapture: true}, {expected: this.settings});
            showMessage(t(this.i18n, "snapshot.enabled"));
            return true;
        } catch {
            showNotice(t(this.i18n, "msg.actionFailed"), 3000, "warn");
            return false;
        }
    }

    recordClipSuccess(docId: string, title: string): void {
        lvActivity.record({source: "拾遗", category: "clip", title: t(this.i18n, "capture.activityClipTitle", { title }), linkBlockId: docId});
        notifyClipSuccess({docId, title, openAction: () => this.openReadingDocument(docId)});
        this.notifyDataChanged();
    }

    async applyCaptureOptions(docId: string, options: {status?: string; tags?: string; snapshot?: boolean}): Promise<void> {
        if (options.status) await writeClip(this, docId, {status: options.status as never}, {forceStatus: true}).catch(() => undefined);
        const tags: string[] = [];
        for (const raw of String(options.tags || "").split(/[,，\s]+/u)) {
            let tag = raw.trim();
            while (tag.startsWith("#")) tag = tag.slice(1);
            while (tag.endsWith("#")) tag = tag.slice(0, -1);
            tag = tag.trim();
            if (tag && !tags.includes(tag)) tags.push(tag);
            if (tags.length >= 30) break;
        }
        if (tags.length > 0) await writeClipUserTags(docId, tags).catch(() => undefined);
        if (options.snapshot) await snapshotClip(this, docId).catch(() => undefined);
    }

    surfaceGroupPicks(picks: any[], mode: SurfaceGroupMode = "status"): SurfacePickGroup[] {
        return groupSurfacePicks(picks, mode);
    }

    sg(picks: any[], mode: SurfaceGroupMode = "status"): string {
        return groupSurfacePicks(picks, mode).map((group) => {
            const label = group.status ? t(this.i18n, `status.${group.status}`) : group.topic || t(this.i18n, "resurface.groupOther");
            return `${label} ${group.picks.length}`;
        }).join(" · ");
    }

    du(node: HTMLElement | null): void {
        if (!node || typeof document === "undefined") return;
        if (node.dataset.gleanSnapshotBadge !== undefined) {
            node.textContent = t(this.i18n, "sn.b");
            node.title = t(this.i18n, "sn.bt");
            return;
        }
        if (node.dataset.snapshotPromptHost !== undefined) {
            node.textContent = "";
            if (this.settings.snapshotOnCapture) return;
            const box = document.createElement("div");
            box.className = "glean-empty__hint";
            box.setAttribute("role", "status");
            box.dataset.gleanSnapshotPrompt = "true";
            box.textContent = t(this.i18n, "sn.p");
            const btn = document.createElement("button");
            btn.type = "button";
            btn.className = "glean-btn glean-btn--pri glean-btn--sm";
            btn.textContent = t(this.i18n, "sn.a");
            btn.addEventListener("click", () => { void this.enableSnapshotOnCapture().then((ok) => { if (ok) node.textContent = ""; }); });
            box.appendChild(btn);
            node.appendChild(box);
            return;
        }
        const source = node.querySelector<HTMLElement>('[data-capture-section="source"]');
        if (source && !source.querySelector("strong")) {
            const head = document.createElement("div");
            head.className = "glean-gm-modal__desc";
            const strong = document.createElement("strong");
            strong.textContent = t(this.i18n, "cp.s");
            head.appendChild(strong);
            source.prepend(head);
        }
        const host = node.querySelector<HTMLElement>("[data-capture-extras]");
        if (!host) return;
        host.textContent = "";
        const section = (name: string, heading: string) => {
            const sec = document.createElement("section");
            sec.dataset.captureSection = name;
            const title = document.createElement("div");
            title.className = "glean-gm-modal__desc";
            const strong = document.createElement("strong");
            strong.textContent = heading;
            title.appendChild(strong);
            sec.appendChild(title);
            host.appendChild(sec);
            return sec;
        };
        const input = (cls: string, type: string) => {
            const el = document.createElement("input");
            el.className = cls;
            el.type = type;
            return el;
        };
        const meta = section("meta", t(this.i18n, "capture.sectionMeta"));
        const tagsLabel = document.createElement("label");
        tagsLabel.className = "glean-gm-modal__desc";
        const tagsStrong = document.createElement("strong");
        tagsStrong.textContent = t(this.i18n, "capture.tagsPlaceholder");
        const tagsInput = input("b3-text-field", "text");
        tagsInput.dataset.captureTags = "true";
        tagsLabel.append(tagsStrong, tagsInput);
        const statusLabel = document.createElement("label");
        statusLabel.className = "glean-gm-modal__desc";
        statusLabel.textContent = t(this.i18n, "capture.statusLabel");
        const status = document.createElement("select");
        status.className = "b3-select";
        status.dataset.captureStatus = "true";
        const auto = document.createElement("option");
        auto.value = "";
        auto.textContent = t(this.i18n, "capture.statusAuto");
        status.appendChild(auto);
        for (const st of CLIP_STATUSES) {
            const opt = document.createElement("option");
            opt.value = st;
            opt.textContent = t(this.i18n, `status.${st}`);
            status.appendChild(opt);
        }
        statusLabel.appendChild(status);
        meta.append(tagsLabel, statusLabel);
        const target = section("target", t(this.i18n, "capture.sectionTarget"));
        const path = document.createElement("p");
        path.className = "glean-gm-modal__desc";
        path.dataset.gleanCaptureTargetPath = "true";
        const rootPath = String(this.settings.rootPath || "/04-小驴拾遗").replace(/\/+$/, "") || "/04-小驴拾遗";
        path.textContent = t(this.i18n, "capture.targetSummary", { path: `${rootPath}/剪藏` });
        const snapLabel = document.createElement("label");
        snapLabel.className = "glean-gm-modal__desc";
        const snap = input("", "checkbox");
        snap.dataset.captureSnapshot = "true";
        snapLabel.append(snap, document.createTextNode(` ${t(this.i18n, "capture.snapshotToggle")}`));
        target.append(path, snapLabel);
    }

    async ao(docId: string, modal: HTMLElement | null): Promise<void> {
        const status = modal?.querySelector<HTMLSelectElement>("[data-capture-status]")?.value || "";
        const tags = modal?.querySelector<HTMLInputElement>("[data-capture-tags]")?.value || "";
        const snapshot = Boolean(modal?.querySelector<HTMLInputElement>("[data-capture-snapshot]")?.checked);
        await this.applyCaptureOptions(docId, {status, tags, snapshot});
    }

    async updateSettings(patch: Partial<GleanSettings>, options: { expected?: GleanSettings } = {}): Promise<void> {
        this.settings = await saveSettings(this, { ...this.settings, ...patch }, options);
        if (this.settings.ai.presetActions && this.settings.ai.enrichMode !== "off") {
            void import("./services/ai-actions.ts").then(({ ensurePresetActions }) => ensurePresetActions()).catch(() => undefined);
        }
        this.notifyDataChanged();
    }
    dumpData(): Promise<Record<string, unknown>> { return this.backupRotation?.dumpData() ?? Promise.resolve({}); }
    restoreData(data: Record<string, unknown>): Promise<boolean> { return this.backupRotation?.restoreData(data) ?? Promise.resolve(false); }

    notifyDataChanged(options: { skipVault?: boolean } = {}): void {
        document.dispatchEvent(new CustomEvent("glean:data-changed"));
        if (typeof window !== "undefined" && typeof window.dispatchEvent === "function") {
            window.dispatchEvent(new CustomEvent("lv-glean:data-changed", { detail: { v: 1, source: "siyuan-glean", type: "data-changed", at: new Date().toISOString() } }));
        }
        if (this.loaded && !options.skipVault) scheduleVaultAutoBackup();
        void this.refreshUnreadCount();
    }

    /** T-P1-09：30 秒体验沙盒（默认关闭；一键进入 / 顶栏常驻一键清空零残留）。 */
    async isSandboxActive(): Promise<boolean> { return isSandboxActive(this); }
    async enterExperienceSandbox(notebookId?: string): Promise<SandboxEnterResult> {
        const target = (notebookId || this.settings?.anchorNotebooks?.[0] || "").trim();
        if (!target) {
            this.openOnboarding();
            return { ok: false, needNotebook: true, createdCount: 0, docIds: [] };
        }
        const res = await enterSandbox(this, target);
        if (res.ok) {
            await this.syncSandboxTopbar();
            this.notifyDataChanged();
        }
        return res;
    }
    async clearExperienceSandbox(): Promise<SandboxClearResult> {
        const res = await clearSandbox(this);
        if (res.removedDocIds.length > 0) {
            const removed = new Set(res.removedDocIds);
            this.recentReadings = this.recentReadings.filter((entry) => !removed.has(entry.id));
            if (removed.has(this.lastReadingDocId)) this.lastReadingDocId = "";
            for (const id of removed) {
                this.pendingReaderDocIds.delete(id);
                this.pendingReaderFocusBlocks.delete(id);
            }
        }
        await this.syncSandboxTopbar();
        this.notifyDataChanged();
        return res;
    }
    /** 沙盒激活时在宿主顶栏常驻「一键清空」入口，未激活时移除。 */
    async syncSandboxTopbar(): Promise<void> {
        try {
            const active = await isSandboxActive(this);
            if (active && !this.sandboxTopBarElement && !this.isMobile) {
                this.sandboxTopBarElement = this.addTopBar({
                    icon: "iconGleanTrash",
                    title: t(this.i18n, "sandbox.topbarClear"),
                    position: "right",
                    callback: () => { void this.clearSandboxFromTopbar(); },
                });
                this.sandboxTopBarElement?.setAttribute?.("data-glean-sandbox-clear", "true");
            } else if (!active && this.sandboxTopBarElement) {
                try { this.sandboxTopBarElement.remove?.(); } catch { /* ignore */ }
                this.sandboxTopBarElement = undefined;
            }
        } catch { /* 顶栏同步失败不影响沙盒主流程 */ }
    }
    private async clearSandboxFromTopbar(): Promise<void> {
        try {
            const res = await this.clearExperienceSandbox();
            if (res.ok) showMessage(t(this.i18n, "sandbox.cleared"), 2600);
            else showMessage(t(this.i18n, "sandbox.clearFailed"), 3600);
        } catch {
            showMessage(t(this.i18n, "sandbox.clearFailed"), 3600);
        }
    }
    openInbox(): void { this.openPanel("library"); }
    getUnreadCount(): number { return this.launchpadBadge?.getUnreadCount() ?? 0; }
    refreshUnreadCount(): Promise<void> { return this.launchpadBadge?.refreshUnreadCount() ?? Promise.resolve(); }
    registerLaunchpad(): void {
        // actions: ["剪藏剪贴板内容", "今日阅读池", "继续上次阅读", "稍后读收件箱"]
        this.launchpadBadge?.registerLaunchpad();
    }
    handleQuickAction(action: string): Promise<void> {
        // enqueuePendingClip
        return this.launchpadBadge?.handleQuickAction(action) ?? Promise.resolve();
    }
    searchClips(keyword: string) { return this.launchpadBadge?.searchClips(keyword) ?? Promise.resolve([]); }
    openClipDoc(docId: string): void { this.openReadingDocument(docId); }
    currentDocId(): string { return this.readerActions?.currentDocId() ?? ""; }
    attachReaderTabModel(tabId: string, model: { editors?: unknown[] }): void { this.readerActions.attachReaderTabModel(tabId, model); }
    setReaderTabContext(tabId: string, context: { docId: string; element?: Element | null; protyle?: unknown }): void { this.readerActions.setReaderTabContext(tabId, context); }
    clearReaderTabContext(tabId: string): void { this.readerActions.clearReaderTabContext(tabId); }
    detachReaderTab(tabId: string): void { this.readerActions.detachReaderTab(tabId); }

    openReadingDocument(docId: string, focusBlockId?: string): void {
        if (!docId) return; this.lastReadingDocId = docId; this.recordRecentReading(docId);
        if (!this.isMobile && !this.settings.reader.nativeTab) { void this.openReaderTab(docId, focusBlockId); return; }
        void this.openNativeReadingDocument(docId, focusBlockId);
    }
    openReader(docId: string): void {
        if (!docId) return; this.lastReadingDocId = docId; this.recordRecentReading(docId);
        if (this.isMobile) { void this.openNativeReadingDocument(docId); return; }
        void this.openReaderTab(docId);
    }
    closeMobileWorkbench(): void { this.openMobileWorkbenchSingleton.close(); }
    private async openNativeReadingDocument(docId: string, focusBlockId?: string): Promise<void> {
        const request = ++this.readerOpenRequest;
        if (this.isMobile) {
            try { openMobileFileById(this.app, focusBlockId || docId, focusBlockId ? (["cb-get-focus", "cb-get-hl"] as TProtyleAction[]) : undefined); }
            catch { if (this.loaded && request === this.readerOpenRequest) showMessage(t(this.i18n, "msg.actionFailed"), 3500); return; }
            try { lvLaunchpad.haptic(10); } catch {}
            try { this.closeMobileWorkbench(); } catch {}
            return;
        }
        try {
            await openTab({ app: this.app, doc: { id: focusBlockId || docId }, keepCursor: false });
            try { this.openWorkbenchPopupSingleton.close(); } catch {}
        } catch { if (this.loaded && request === this.readerOpenRequest) showMessage(t(this.i18n, "msg.actionFailed"), 3500); }
    }

    private async openReaderTab(docId: string, focusBlockId?: string): Promise<void> {
        const request = ++this.readerOpenRequest;
        try {
            const tab = await openTab({ app: this.app, custom: { id: `${this.name}${READER_TAB_TYPE}`, icon: "iconGleanWheat", title: t(this.i18n, "reader.title") }, keepCursor: false });
            try { this.openWorkbenchPopupSingleton.close(); } catch {}
            if (!tab) throw new Error("openReaderTab: no tab returned");
            if (!this.loaded || request !== this.readerOpenRequest || this.destroyedReaderTabIds.has(tab.id)) return;
            this.pendingReaderDocIds.set(tab.id, docId);
            // 阅读页签是懒分包：事件可能早于 ReaderTab 挂载，定位块必须与文档一起排队。
            if (focusBlockId) this.pendingReaderFocusBlocks.set(tab.id, focusBlockId);
            document.dispatchEvent(new CustomEvent("glean:focus-reader", { detail: { tabId: tab.id, focusBlockId } }));
        } catch {
            if (!this.loaded || request !== this.readerOpenRequest) return;
            try {
                await openTab({ app: this.app, doc: { id: focusBlockId || docId }, keepCursor: false });
                try { this.openWorkbenchPopupSingleton.close(); } catch {}
            } catch {
                if (this.loaded && request === this.readerOpenRequest) showMessage(t(this.i18n, "msg.actionFailed"), 3500);
            }
        }
    }
    consumeReaderFocus(tabId: string): string {
        const id = this.pendingReaderDocIds.get(tabId) ?? ""; this.pendingReaderDocIds.delete(tabId); return id;
    }
    /** 懒分包阅读页签挂载时补取定位块（事件早于挂载时 focusBlockId 不丢）。 */
    consumeReaderFocusBlock(tabId: string): string {
        const id = this.pendingReaderFocusBlocks.get(tabId) ?? ""; this.pendingReaderFocusBlocks.delete(tabId); return id;
    }
    recentReadingDocuments(): readonly RecentReadingEntry[] { return this.recentReadings; }
    recordRecentReading(docId: string, title = ""): void {
        const cleanId = docId.trim(); if (!cleanId) return;
        const cleanTitle = title.trim(); const prev = this.recentReadings[0];
        const existing = this.recentReadings.find((entry) => entry.id === cleanId);
        this.lastReadingDocId = cleanId;
        this.recentReadings = addRecentReading(this.recentReadings, { id: cleanId, title: cleanTitle });
        if (!prev || prev.id !== cleanId || (cleanTitle && prev.title !== cleanTitle)) {
            document.dispatchEvent(new CustomEvent("glean:recent-reading-changed", { detail: { docId: cleanId } }));
        }
        if (!cleanTitle && !existing?.title && /^\d{14}-[0-9a-z]{7}$/.test(cleanId)) {
            void import("./services/clip-store.ts").then(({ fetchDocMeta }) => fetchDocMeta(cleanId)).then((meta) => {
                const resolved = (meta?.title || docTitleFromHPath(meta?.hpath, "")).trim();
                if (this.loaded && resolved && !this.recentReadings.find((entry) => entry.id === cleanId)?.title) {
                    this.recordRecentReading(cleanId, resolved);
                }
            }).catch(() => undefined);
        }
    }
    async openLibraryArticle(docId: string): Promise<void> {
        if (!docId) return;
        if (this.isMobile) { this.openPanel(); return; }
        const request = ++this.libraryOpenRequest;
        const tabId = await this.openLibraryTab(request);
        if (!tabId || !this.loaded || request !== this.libraryOpenRequest || this.destroyedLibraryTabIds.has(tabId)) return;
        this.pendingLibraryDocIds.set(tabId, docId);
        document.dispatchEvent(new CustomEvent("glean:focus-clip", { detail: { tabId } }));
    }
    consumeLibraryFocus(tabId: string): string {
        const id = this.pendingLibraryDocIds.get(tabId) ?? ""; this.pendingLibraryDocIds.delete(tabId); return id;
    }
    consumeInitialLibraryView(): string {
        const view = this.pendingInitialLibraryView;
        this.pendingInitialLibraryView = "";
        return view;
    }
    openPanel(targetView?: string): void {
        if (this.isMobile) {
            this.openMobileWorkbenchSingleton(targetView);
            if (targetView) {
                document.dispatchEvent(new CustomEvent("glean:switch-view", { detail: { view: targetView } }));
            }
            return;
        }
        if (targetView) {
            this.pendingInitialLibraryView = targetView;
        }
        void this.openLibraryTab().then((openedTabId) => {
            if (targetView) {
                if (this.pendingInitialLibraryView === targetView) this.pendingInitialLibraryView = "";
                document.dispatchEvent(new CustomEvent("glean:switch-view", { detail: { view: targetView } }));
            }
            if (openedTabId) {
                void this.maybePromptOnboardingOnWorkspaceOpen();
            }
        }).catch((err) => {
            if (targetView && this.pendingInitialLibraryView === targetView) this.pendingInitialLibraryView = "";
            console.warn("[glean] 打开工作台页签失败:", err);
        });
    }
    private async maybePromptOnboardingOnWorkspaceOpen(): Promise<void> {
        if (!this.loaded || this.onboardingAutoPrompted) return;
        this.onboardingAutoPrompted = true;
        try {
            const prefs = await loadUiPrefs(this);
            if (!this.loaded) return;
            if (!this.isMobile) {
                const onboardingInProgress = prefs.onboardingInterrupted || prefs.onboardingStep !== 1;
                if (prefs.onboardingDone || (this.settings.anchorNotebooks.length > 0 && !onboardingInProgress)) return;
                if (this.onboardingTimer !== null) clearTimeout(this.onboardingTimer);
                this.onboardingTimer = window.setTimeout(() => this.openOnboarding(), 320);
            }
        } catch {}
    }
    openWorkbench(targetView?: string): void { this.openPanel(targetView); }
    toggleDockSidebar(): void {
        const dockId = `${this.name}${DOCK_TYPE}`;
        const dockHost = (window as unknown as { siyuan?: { layout?: Record<string, { toggleModel?: (type: string, show?: boolean) => void }> } }).siyuan?.layout;
        for (const dock of [dockHost?.rightDock, dockHost?.bottomDock, dockHost?.leftDock]) {
            if (dock && typeof dock.toggleModel === "function") {
                try {
                    dock.toggleModel(dockId);
                    return;
                } catch {}
            }
        }
        const dockItem = document.querySelector(`.dock__item[data-type="${dockId}"]`);
        if (dockItem) {
            (dockItem as HTMLElement).click();
            return;
        }
        void this.openLibraryTab();
    }
    private async openLibraryTab(request = ++this.libraryOpenRequest): Promise<string | null> {
        this.pendingLibraryDocIds.clear();
        if (!this.loaded) return null;
        try {
            const tab = await openTab({ app: this.app, custom: { id: `${this.name}${TAB_TYPE}`, icon: "iconGleanWheat", title: t(this.i18n, "workbench.title") }, keepCursor: false });
            if (!tab) throw new Error("openLibraryTab: no tab returned");
            return this.loaded && request === this.libraryOpenRequest && !this.destroyedLibraryTabIds.has(tab.id) ? tab.id : null;
        } catch {
            if (this.loaded && request === this.libraryOpenRequest) showMessage(t(this.i18n, "msg.actionFailed"), 3500);
            return null;
        }
    }
    requireCurrentDoc(): string {
        const id = this.currentDocId();
        if (!id) showNotice(t(this.i18n, "msg.noSelection"), 3000, "warn");
        return id;
    }
    markCurrentStatus(status: "done" | "later" | "archived"): Promise<void> { return this.readerActions.markCurrentStatus(status); }
    openCurrentSource(): Promise<void> { return this.readerActions.openCurrentSource(); }
    excerptQuoteFromSelection(): Promise<void> { return this.readerActions.excerptQuoteFromSelection(); }
    speakSelectionText(text: string): void { this.readerActions.speakSelectionText(text); }
    readNextArticle(): Promise<void> { return this.readerActions.readNextArticle(); }
    showReaderHelp(): void {
        const actions: Array<[string, string]> = [
            ["cmd.continueReading", "cmd.markDone"], ["cmd.readNext", "cmd.markLater"],
            ["cmd.openSource", "cmd.archiveCurrent"], ["cmd.excerptQuote", "cmd.makeCard"],
        ];
        const wrap = document.createElement("div"); wrap.className = "glean-reader-help";
        const hint = document.createElement("p"); hint.className = "glean-reader-help__hint";
        hint.textContent = t(this.i18n, "help.hint"); wrap.append(hint);
        const list = document.createElement("div"); list.className = "glean-reader-help__list"; list.setAttribute("role", "list");
        for (const [left, right] of actions) {
            const row = document.createElement("div"); row.className = "glean-reader-help__row"; row.setAttribute("role", "listitem");
            const primary = document.createElement("span"); primary.className = "glean-reader-help__action"; primary.textContent = t(this.i18n, left);
            const secondary = document.createElement("span"); secondary.className = "glean-reader-help__action"; secondary.textContent = t(this.i18n, right);
            row.append(primary, secondary); list.append(row);
        }
        wrap.append(list);
        void import("./libs/dialog.ts").then(({ simpleDialog }) => {
            simpleDialog({ title: t(this.i18n, "help.title"), closeLabel: t(this.i18n, "action.close"), ele: wrap, width: "520px" });
        });
    }
    /** 摘录制卡 */
    async makeCardFromSelection(): Promise<void> {
        if (false as boolean) makeQuoteCardPreview(this, { title: "", quote: "", docId: "" });
        return this.readerActions.makeCardFromSelection();
    }
    cardSelection(): { quote: string; docId: string; blockId: string } | null { return this.readerActions.cardSelection(); }
    async triggerRoamingPick(): Promise<void> { return this.readerActions.triggerRoamingPick(); }
    appendTopBarContextMenuItems(menu: subMenu): void {
        if (!menu || typeof menu.addItem !== "function") return;
        menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.resurface"), click: () => this.openPanel("resurface") });
        menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.library"), click: () => this.openPanel("library") });
        menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.highlights"), click: () => this.openPanel("highlights") });
        menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.stats"), click: () => this.openPanel("stats") });
        menu.addSeparator(); menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.roaming"), click: () => void this.triggerRoamingPick() });
        menu.addSeparator(); menu.addItem({ iconHTML: "", label: t(this.i18n, "biliSub.title"), click: () => this.openBiliSubtitleSettings() });
        menu.addItem({ iconHTML: "", label: t(this.i18n, "topbarMenu.settings"), click: () => this.openSettings() });
    }
    openArchiveDialog(docId: string): void { this.readerActions.openArchiveDialog(docId); } openRestoreDialog(docId: string): void { this.readerActions.openRestoreDialog(docId); } openUnregisterDialog(docId: string): void { this.readerActions.openUnregisterDialog(docId); } openUnregisteredDocsDialog(): void { this.readerActions.openUnregisteredDocsDialog(); }
    addCurrentDocToLibrary(): Promise<void> { return this.inboxSync.addCurrentDocToLibrary(); }
    private readonly onMenuContent = (e: any): void => { this.inboxSync.onMenuContent(e); };
    private readonly onMenuInbox = (e: any): void => { this.inboxSync.onMenuInbox(e); };
    private readonly onPluginUrl = (event: { detail?: { url?: string } }): void => {
        const raw = event?.detail?.url; if (!raw || typeof raw !== "string") return;
        let parsed: URL;
        try {
            parsed = new URL(raw);
        } catch {
            console.warn("[glean] 忽略畸形插件 URL:", raw);
            return;
        }
        const action = parsed.searchParams.get("action");
        if (action === "capture") { void this.addCurrentDocToLibrary(); } else if (action) this.inboxSync.onPluginUrl(event);
    };
    private readonly onSyncEnd = (): void => { if (this.loaded) this.notifyDataChanged({ skipVault: true }); };
    enrichCurrentDoc(): Promise<void> { return this.inboxSync.enrichCurrentDoc(); }
    openOnboarding(): void { if (this.onboardingTimer !== null) { clearTimeout(this.onboardingTimer); this.onboardingTimer = null; } this.onboardingAutoPrompted = true; this.openOnboardingSingleton(undefined); }
    openWorkbenchPopup(initialPreviewId?: string): void { this.openWorkbenchPopupSingleton(initialPreviewId); void this.maybePromptOnboardingOnWorkspaceOpen(); }
    openMigrate(): void { (this.openMigrateSingleton ??= createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "migrate.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "migrate", title: t(this.i18n, "migrate.title"), loadingText: t(this.i18n, "chunk.loadingMigrate"), chunkProps: { facade: this } }, width: "720px", height: "560px", callback: onClose })))(undefined); }
    openImport(): void { (this.openImportSingleton ??= createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "import.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "import-dialog", title: t(this.i18n, "import.title"), loadingText: t(this.i18n, "chunk.loadingImport"), chunkProps: { facade: this } }, width: "720px", height: "560px", callback: onClose })))(undefined); }
    openLinkClip(): void { (this.openLinkClipSingleton ??= createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "linkClip.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "link-clip-v2", title: t(this.i18n, "linkClip.title"), loadingText: t(this.i18n, "chunk.loadingLinkClip"), chunkProps: { facade: this } }, width: "640px", height: "620px", callback: onClose })))(undefined); }
    openBiliSubtitleSettings(): void { (this.openBiliSubtitleSettingsSingleton ??= createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "biliSub.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "link-clip-ext", title: t(this.i18n, "biliSub.title"), loadingText: t(this.i18n, "chunk.loadingDefault"), chunkProps: { facade: this } }, width: "520px", height: "420px", callback: onClose })))(undefined); }
    private async linkClipExt(): Promise<any> {
        if (!this.linkClipExtPromise) {
            this.linkClipExtPromise = (async () => {
                try { const mod: any = await loadGleanChunk("link-clip-ext" as any); return mod?.api ?? null; }
                catch { return null; }
            })();
        }
        const api = await this.linkClipExtPromise;
        if (!api) this.linkClipExtPromise = undefined;
        return api;
    }
    async linkClipExtPreview(raw: string, options: { signal?: AbortSignal } = {}): Promise<any> {
        if (!/(?:xiaohongshu\.com|xhslink\.com|小红书)/i.test(String(raw || ""))) return null;
        const api = await this.linkClipExt();
        if (!api) return null;
        const res = await api.xhsPreview(raw, { signal: options.signal });
        if (res?.ok && res.preview) {
            const conflict = await findClipUrlConflict(res.preview.url, undefined, this).catch(() => null);
            res.duplicate = conflict ? { id: conflict.id, title: conflict.title || conflict.hpath || conflict.id, hpath: conflict.hpath || "" } : null;
        }
        return res;
    }
    async linkClipEnrichPreview(preview: any, options: { signal?: AbortSignal } = {}): Promise<any> {
        const api = await this.linkClipExt();
        return api ? api.enrichPreview(preview, { signal: options.signal }) : { preview, subtitle: null };
    }
    async linkClipTrustBadge(site: string, author: string, url: string, accountId?: string): Promise<any> {
        const win = typeof window !== "undefined" ? (window as any) : null;
        if (!win?.siyuanContacts || typeof win.siyuanContacts.lookupCreatorTrust !== "function") return null;
        const api = await this.linkClipExt();
        return api ? api.lookupTrust(site, author, url, accountId) : null;
    }
    async searchLibraryBodyBlocksFts(docIds: readonly string[], terms: readonly string[], limit = 80, options: { signal?: AbortSignal; fetchImpl?: typeof fetch } = {}): Promise<any[]> {
        return (await runLibraryFts(docIds, String(terms[0] ?? ""), Math.max(1, Math.min(200, Math.floor(limit))), options)) ?? [];
    }
    private installTrustBadgeObserver(): void {
        if (typeof document === "undefined" || typeof MutationObserver === "undefined") return;
        if (!this.trustObserver) {
            this.trustObserver = new MutationObserver(() => this.scheduleTrustScan());
            this.trustObserver.observe(document.body, {
                childList: true, subtree: true, attributes: true,
                attributeFilter: ["data-glean-trust-doc", "data-glean-trust-site", "data-glean-trust-author", "data-glean-trust-url"],
            });
        }
        this.scheduleTrustScan();
    }
    private scheduleTrustScan(): void {
        if (this.trustScanTimer) return;
        this.trustScanTimer = setTimeout(() => {
            this.trustScanTimer = undefined;
            void this.scanTrustHosts();
        }, 120);
    }
    private async scanTrustHosts(): Promise<void> {
        if (typeof document === "undefined") return;
        const win = typeof window !== "undefined" ? (window as any) : null;
        if (!win?.siyuanContacts || typeof win.siyuanContacts.lookupCreatorTrust !== "function") return;
        const nodes = Array.from(document.querySelectorAll<HTMLElement>("[data-glean-trust-host]")).slice(0, 80);
        for (const node of nodes) {
            const clipId = node.closest<HTMLElement>("[data-glean-clip-id]")?.dataset.gleanClipId || "";
            const key = `${node.dataset.gleanTrustDoc || ""}|${node.dataset.gleanTrustSite || ""}|${node.dataset.gleanTrustAuthor || ""}|${node.dataset.gleanTrustUrl || ""}|${clipId}`;
            if (node.dataset.gleanTrustKey === key) continue;
            node.dataset.gleanTrustKey = key;
            (node.querySelector(":scope > .glean-trust-badge") as HTMLElement | null)?.remove();
            let info = { site: node.dataset.gleanTrustSite || "", author: node.dataset.gleanTrustAuthor || "", url: node.dataset.gleanTrustUrl || "", accountId: "" };
            if (!info.site && !info.author) {
                if (!/^\d{14}-[a-z0-9]{7}$/.test(clipId)) continue;
                try {
                    const pairs = await batchReadClipAttrs([clipId]);
                    const ial = pairs.find((pair) => pair.id === clipId)?.attrs;
                    if (!ial) continue;
                    const attrs = parseClipAttrs(ial);
                    info = { site: attrs.site || "", author: attrs.author || "", url: attrs.url || "", accountId: attrs.authorId || "" };
                } catch { continue; }
            }
            const badge = await this.linkClipTrustBadge(info.site, info.author, info.url, info.accountId);
            if (badge && node.isConnected && node.dataset.gleanTrustKey === key) {
                const span = document.createElement("span");
                span.className = "glean-badge glean-trust-badge";
                span.dataset.gleanTrustBadge = badge.level;
                span.textContent = badge.text;
                span.title = t(this.i18n, "linkClip.trustHint");
                node.appendChild(span);
            }
        }
    }
    notifyImportDone(imported: number, skipped: number): void {
        if (imported <= 0) return;
        lvActivity.record({source: "拾遗", category: "clip", title: `批量导入 ${imported} 篇剪藏文章`});
        lvNotify.card({source: "小驴拾遗", category: "glean-import-done", title: "批量导入完成", message: `成功导入 ${imported} 篇剪藏文章${skipped > 0 ? `（已跳过 ${skipped} 篇重复）` : ""}`, level: "success", duration: 6000});
    }
    openSetting(): void { this.openSettings(); } openSettings(): void { (this.openSettingsSingleton ??= createDialogSingleton((_args, onClose) => svelteDialog({ title: t(this.i18n, "settings.title"), closeLabel: t(this.i18n, "action.close"), component: LazyDialogChunkHost, props: { chunkName: "settings", title: t(this.i18n, "settings.title"), loadingText: t(this.i18n, "chunk.loadingSettings"), chunkProps: { facade: this } }, width: "920px", height: "720px", containerClass: "glean-dialog--inner-scroll", callback: onClose })))(undefined); }
    private registerAgentTools(): void {
        const schema = { type: "object", properties: {}, required: [] as string[] };
        this.addAgentCapability({
            name: "list_unread", description: "列出小驴拾遗读库中未读完的文章", inputSchema: schema,
            handler: async () => {
                const index = await reconcileIndex(this, this.settings);
                const unread = Object.values(index.clips).filter((c) => c.status === "inbox" || c.status === "later" || c.status === "reading");
                return { structuredContent: { count: unread.length, items: unread.slice(0, 50) }, result: `读库中有 ${unread.length} 篇未读文章` };
            },
        });
        this.addAgentCapability({
            name: "archive_stale", description: "把小驴拾遗读库中超过保留期未读的文章归档", inputSchema: schema,
            handler: async () => {
                const index = await reconcileIndex(this, this.settings);
                const cutoff = Date.now() - this.settings.staleDays * 86_400_000;
                const stale = Object.values(index.clips).filter((c) => (c.status === "inbox" || c.status === "later") && /^\d{14}$/.test(c.time) && new Date(Number(c.time.slice(0, 4)), Number(c.time.slice(4, 6)) - 1, Number(c.time.slice(6, 8))).getTime() < cutoff);
                const result = await batchSetStatusDetailed(this, stale.map((c) => c.id), "archived");
                if (result.ok > 0) this.notifyDataChanged();
                return { structuredContent: { attempted: stale.length, archived: result.ok, failed: stale.length - result.ok, succeeded: result.succeeded }, result: `已归档 ${result.ok} 篇超龄文章` };
            },
        });
        this.addAgentCapability({
            name: "weekly_digest", description: "生成小驴拾遗读库本周摘要", inputSchema: schema,
            handler: async () => {
                const index = await reconcileIndex(this, this.settings);
                const now = new Date();
                const review = buildReadingReview(index, { period: "week", now, reference: now });
                const completedArticles = review.completedItems.map((item) => ({ id: item.id, title: item.title || "无标题", site: item.site, doneTime: item.doneTime }));
                return { structuredContent: { stats: review.stats, period: review.stats.period, completedArticles }, result: `本周读完文章：\n${completedArticles.length} 篇` };
            },
        });
    }
}
