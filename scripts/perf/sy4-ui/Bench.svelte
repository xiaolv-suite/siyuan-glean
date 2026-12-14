<script lang="ts">
    import DockPanel from "../../../src/ui/DockPanel.svelte";
    import { DEFAULT_SETTINGS } from "../../../src/services/settings";
    import type { GleanFacade } from "../../../src/types";
    import type { Plugin } from "siyuan";

    const params = new URLSearchParams(location.search);
    const mode = params.get("mode") ?? "cold";
    const mobile = params.get("canvas") === "mobile";
    const dark = params.get("theme") === "dark";
    document.documentElement.dataset.themeMode = dark ? "dark" : "light";

    const i18n = { ...((globalThis as any).__GLEAN_I18N ?? {}) };
    const memory = new Map<string, unknown>();
    if (mode === "warm") memory.set("glean-index.json", (globalThis as any).__SY4_UI_INDEX__);
    const plugin = {
        app: {},
        loaded: true,
        async loadData(key: string) { return memory.get(key); },
        async saveData(key: string, value: unknown) { memory.set(key, value); },
    } as unknown as Plugin;
    const notify = (text: string) => window.dispatchEvent(new CustomEvent("glean:preview-message", { detail: text }));
    const facade: GleanFacade = {
        pluginInstance: plugin,
        i18n,
        settings: { ...DEFAULT_SETTINGS, anchorNotebooks: [(globalThis as any).__SY4_UI_NOTEBOOK__] },
        isMobile: mobile,
        updateSettings: async (patch) => { facade.settings = { ...facade.settings, ...patch } as typeof facade.settings; },
        openMigrate: () => notify("预览：打开迁移"),
        openSettings: () => notify("预览：打开设置"),
        openOnboarding: () => notify("预览：打开首启引导"),
        openImport: () => notify("预览：打开导入"),
        openArchiveDialog: () => notify("预览：打开归档"),
        openRestoreDialog: () => notify("预览：打开恢复"),
        addCurrentDocToLibrary: async () => notify("预览：已模拟收录当前文档"),
        openWorkbenchPopup: () => notify("预览：打开浮窗"),
        notifyDataChanged: () => {},
        currentDocId: () => "preview-article-1",
        openReadingDocument: () => notify("预览：打开阅读"),
        recentReadingDocuments: () => [],
        recordRecentReading: () => {},
        openReader: () => notify("预览：打开阅读页签"),
        consumeReaderFocus: () => "",
        openLibraryArticle: async () => {},
        consumeLibraryFocus: () => "",
    };
</script>

<div class="glean-preview-app">
    <div class:glean-tab-root={!mobile} class:glean-preview-frame--mobile={mobile} class="glean-preview-frame">
        <DockPanel {facade} initialView="library" />
    </div>
</div>
