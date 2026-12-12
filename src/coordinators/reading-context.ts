/**
 * 原生阅读上下文协调器（S7 切片）：
 * 将原生思源编辑器的阅读上下文挂载、编辑器事件监听与弱引用自愈清理逻辑统一收拢。
 * 支持传入 DisposerRegistry 统一级联卸载，杜绝多窗口事件冲突与 DOM 悬挂。
 */
import { getAllEditor, type IProtyle } from "siyuan";
import { mount, unmount } from "svelte";
import type { GleanFacade } from "../types.ts";
import type { IDisposerRegistry } from "../core/disposer.ts";
import { t } from "../libs/i18n.ts";
import ChunkHostMount from "../ui/ChunkHostMount.svelte";

export interface MountedContext {
    docId: string;
    target: HTMLElement;
    instance: ReturnType<typeof mount>;
}

export interface ReadingContextCoordinatorOptions {
    facade: GleanFacade;
    disposer?: IDisposerRegistry;
}

export class ReadingContextCoordinator {
    private readonly facade: GleanFacade;
    private readonly mounted = new Map<HTMLElement, MountedContext>();
    private activeElement: HTMLElement | null = null;
    private activeDocId = "";
    private isDisposed = false;
    private mobileModalObserver: MutationObserver | null = null;
    private mobileModalRefresh: (() => void) | null = null;
    private mobileModalTimer: number | null = null;
    private mobileModalOpen = false;

    private readonly onLoaded = (event: CustomEvent<{ protyle: IProtyle }>) => {
        if (!this.isDisposed && event?.detail?.protyle) this.attach(event.detail.protyle);
    };

    private readonly onSwitched = (event: CustomEvent<{ protyle: IProtyle }>) => {
        if (this.isDisposed) return;
        const protyle = event?.detail?.protyle;
        if (!protyle) return;
        const element = protyle?.element;
        const previous = element instanceof HTMLElement ? this.mounted.get(element) : undefined;
        // 手机端同一时刻只有一个原生阅读页签：切换页面时释放其他 protyle 的上下文，
        // 避免 body 级 portal 的五态横条滞留在新页面上（桌面分屏保留多实例）。
        if (this.facade.isMobile && element instanceof HTMLElement) {
            for (const mountedEl of Array.from(this.mounted.keys())) {
                if (mountedEl !== element) this.detach(mountedEl);
            }
        }
        this.attach(protyle);
        if (!(element instanceof HTMLElement)) return;
        const current = this.mounted.get(element);
        if (!current) {
            this.activeElement = null;
            this.activeDocId = "";
            return;
        }
        const changed = this.activeElement !== element || this.activeDocId !== current.docId;
        this.activeElement = element;
        this.activeDocId = current.docId;
        if (changed && previous === current) {
            document.dispatchEvent(new CustomEvent("glean:reading-context-refresh", { detail: { id: current.docId } }));
        }
    };

    private readonly onDestroyed = (event: CustomEvent<{ protyle: IProtyle }>) => {
        const element = event.detail?.protyle?.element;
        if (element instanceof HTMLElement) this.detach(element);
    };

    private readonly onDataChanged = () => {
        if (this.isDisposed) return;
        for (const editor of getAllEditor()) {
            if (editor?.protyle) this.attach(editor.protyle);
        }
    };

    constructor(options: ReadingContextCoordinatorOptions) {
        this.facade = options.facade;
        this.install();

        if (options.disposer) {
            options.disposer.add(() => this.dispose());
        }
    }

    private install(): void {
        const bus = this.facade.pluginInstance.eventBus;
        bus.on("loaded-protyle-static", this.onLoaded);
        bus.on("loaded-protyle-dynamic", this.onLoaded);
        bus.on("switch-protyle", this.onSwitched);
        bus.on("destroy-protyle", this.onDestroyed);

        if (typeof document !== "undefined" && typeof document.addEventListener === "function") {
            document.addEventListener("glean:data-changed", this.onDataChanged);
        }

        for (const editor of getAllEditor()) {
            if (editor?.protyle) this.attach(editor.protyle);
        }
        if (this.facade.isMobile) this.installMobileModalWatch();
    }

    /**
     * 手机端横条挂在 body 级 portal 上，不会被 protyle 或弹窗层级自然遮蔽。
     * 思源 / 第三方插件（如小驴雷切的切片库）都用 `.b3-dialog` 打开全屏页面，
     * 这里只在 body 直接子节点增删时轻量复查，给 body 加显式类让横条随页面退场。
     * 不观察整棵子树，也不轮询 DOM。
     */
    private installMobileModalWatch(): void {
        if (typeof document === "undefined" || !document.body) return;
        const refresh = () => this.syncMobileModalState();
        this.mobileModalRefresh = refresh;
        refresh();
        if (typeof document.addEventListener === "function") {
            document.addEventListener("focusin", refresh, true);
            document.addEventListener("pointerdown", refresh, true);
        }
        if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
            window.addEventListener("resize", refresh, { passive: true });
        }
        if (typeof MutationObserver !== "undefined") {
            this.mobileModalObserver = new MutationObserver(() => {
                refresh();
                // 思源 Dialog 挂载后才补 b3-dialog--open，入场期间可能暂时 opacity:0；
                // 延迟复查一次，避免弹窗已盖住页面而横条仍然可见。
                if (typeof window !== "undefined" && typeof window.setTimeout === "function") {
                    if (this.mobileModalTimer !== null) window.clearTimeout(this.mobileModalTimer);
                    this.mobileModalTimer = window.setTimeout(() => {
                        this.mobileModalTimer = null;
                        refresh();
                    }, 120);
                }
            });
            this.mobileModalObserver.observe(document.body, { childList: true });
        }
    }

    private hasCoveringMobileDialog(): boolean {
        if (typeof document === "undefined" || typeof document.querySelectorAll !== "function") return false;
        const nodes = document.querySelectorAll<HTMLElement>('dialog[open], .b3-dialog, .b3-dialog__container, [role="dialog"][aria-modal="true"]');
        for (const node of nodes) {
            if (!node || node.closest?.(".glean-mobile-bar-portal, .glean-reading-context, .glean-reading-context-host")) continue;
            if (typeof node.getClientRects === "function" && node.getClientRects().length === 0) continue;
            if (typeof getComputedStyle === "function") {
                const style = getComputedStyle(node);
                if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") continue;
            }
            return true;
        }
        return false;
    }

    private syncMobileModalState(): void {
        if (typeof document === "undefined" || !document.body) return;
        const open = this.hasCoveringMobileDialog();
        if (open === this.mobileModalOpen) return;
        this.mobileModalOpen = open;
        document.body.classList?.toggle?.("glean-mobile-modal-open", open);
        if (typeof CustomEvent !== "undefined" && typeof document.dispatchEvent === "function") {
            document.dispatchEvent(new CustomEvent("glean:mobile-modal-presence", { detail: { open } }));
        }
    }

    detach(element: HTMLElement): void {
        if (!element) return;
        if (this.activeElement === element) {
            this.activeElement = null;
            this.activeDocId = "";
        }
        element.classList?.remove?.("glean-protyle--reader-context", "glean-protyle--has-context");
        const previous = this.mounted.get(element);
        if (!previous) return;
        this.mounted.delete(element);
        void unmount(previous.instance);
        previous.target?.remove?.();
    }

    attach(protyle: IProtyle): void {
        if (this.isDisposed) return;
        const element = protyle?.element;
        if (!(element instanceof HTMLElement)) return;
        if (element.closest(".glean-protyle-host")) {
            this.detach(element);
            return;
        }
        const docId = protyle.block?.rootID ?? "";
        const previous = this.mounted.get(element);
        if (previous?.docId === docId && previous.target.isConnected) {
            if (typeof this.facade.hasClipDocId === "function" && !this.facade.hasClipDocId(docId)) {
                this.detach(element);
                return;
            }
            return;
        }
        this.detach(element);
        if (!docId) return;

        if (typeof this.facade.hasClipDocId === "function" && !this.facade.hasClipDocId(docId)) {
            return;
        }

        element.classList?.add?.("glean-protyle--reader-context", "glean-protyle--has-context");
        const target = document.createElement("div");
        target.className = "glean-reading-context-host";
        element.prepend(target);
        // 3.9 阅读上下文随 workbench-preview 分包懒加载；主入口不再静态携带
        // ReadingContext / MobileReadingBar 及其依赖。
        const instance = mount(ChunkHostMount, {
            target,
            props: {
                chunkName: "workbench-preview",
                title: t(this.facade.i18n, "reading.contextLabel"),
                loadingText: t(this.facade.i18n, "chunk.loadingDefault"),
                i18n: this.facade.i18n,
                chunkProps: { kind: "reading-context", facade: this.facade, docId },
            },
        });
        this.mounted.set(element, { docId, target, instance });
    }

    dispose(): void {
        if (this.isDisposed) return;
        this.isDisposed = true;

        if (this.mobileModalObserver) {
            this.mobileModalObserver.disconnect();
            this.mobileModalObserver = null;
        }
        if (this.mobileModalTimer !== null && typeof window !== "undefined" && typeof window.clearTimeout === "function") {
            window.clearTimeout(this.mobileModalTimer);
        }
        this.mobileModalTimer = null;
        if (this.mobileModalRefresh && typeof document !== "undefined") {
            if (typeof document.removeEventListener === "function") {
                document.removeEventListener("focusin", this.mobileModalRefresh, true);
                document.removeEventListener("pointerdown", this.mobileModalRefresh, true);
            }
            if (typeof window !== "undefined" && typeof window.removeEventListener === "function") {
                window.removeEventListener("resize", this.mobileModalRefresh);
            }
            document.body?.classList?.remove?.("glean-mobile-modal-open");
        }
        this.mobileModalRefresh = null;
        this.mobileModalOpen = false;

        if (typeof document !== "undefined" && typeof document.removeEventListener === "function") {
            document.removeEventListener("glean:data-changed", this.onDataChanged);
        }
        const bus = this.facade.pluginInstance.eventBus;
        bus.off("loaded-protyle-static", this.onLoaded);
        bus.off("loaded-protyle-dynamic", this.onLoaded);
        bus.off("switch-protyle", this.onSwitched);
        bus.off("destroy-protyle", this.onDestroyed);

        for (const element of Array.from(this.mounted.keys())) {
            this.detach(element);
        }
        this.mounted.clear();
    }
}
