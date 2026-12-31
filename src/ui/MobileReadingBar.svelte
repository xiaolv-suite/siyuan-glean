<script lang="ts">
  import { isImeComposing } from "../libs/core/lv-ime";
    /**
     * 手机阅读五态快捷悬浮条（Mobile Spec v1）。
     * 单手流转状态（稍后/进行/读完/归档），触控目标 ≥44px，毛玻璃，safe-area 适配，
     * 内置 Aa 排版字号/行距调节弹层（偏好持久化），对接 mobile-viewport 键盘避让。
     */
    import { onDestroy, tick } from "svelte";
    import type { GleanFacade } from "../types";
    import type { ClipStatus } from "../domain/schema";
    import { t } from "../libs/i18n";
    import { installModalFocus } from "../libs/modal-focus";
    import { lvLaunchpad } from "../libs/notice";
    import {
        loadUiPrefs,
        saveUiPrefs,
        type MobileReaderAppearance,
        DEFAULT_MOBILE_READER_APPEARANCE,
    } from "../services/prefs";
    import { MOBILE_READER_FONT_SIZES, MOBILE_READER_LINE_HEIGHTS } from "../domain/ui-prefs";
    import { isMobileKeyboardOpen } from "../domain/mobile-viewport";
    import { parseReadingPosition, resolveLatestReadingPosition, resolveResumePosition, estimateReadingPercentage, type ReadingPosition } from "../domain/reading-position";
    import { captureReadingPosition, restoreReadingPosition, readingViewport } from "../libs/reading-position";
    import { readClipContext, writeClip } from "../services/clip-store";
    import "../styles/components/mobile-reader.scss";

    interface Props {
        facade: GleanFacade;
        docId: string;
        status: ClipStatus;
        disabled?: boolean;
        syncingCallout?: boolean;
        onSetStatus: (status: ClipStatus) => Promise<boolean | void>;
        onArchive?: () => void;
        onSyncMetaCallout?: () => Promise<void> | void;
        onUnregister?: () => void;
        protyleElement?: HTMLElement | null;
    }

    let {
        facade,
        docId,
        status,
        disabled = false,
        syncingCallout = false,
        onSetStatus,
        onArchive,
        onSyncMetaCallout,
        onUnregister,
        protyleElement = null,
    }: Props = $props();

    const i18n = $derived(facade.i18n);

    // 核心单手流转状态列表
    const flowStates: Array<{ key: ClipStatus; labelKey: string; shortLabelKey: string; icon: string }> = [
        { key: "later", labelKey: "status.later", shortLabelKey: "mobile.readingBar.later", icon: "iconGleanClock" },
        { key: "reading", labelKey: "status.reading", shortLabelKey: "mobile.readingBar.reading", icon: "iconGleanFlame" },
        { key: "reference", labelKey: "status.reference", shortLabelKey: "mobile.readingBar.reference", icon: "iconGleanPin" },
        { key: "done", labelKey: "status.done", shortLabelKey: "mobile.readingBar.done", icon: "iconGleanCheck" },
    ];

    let busyKey = $state<string | null>(null);
    let typographyOpen = $state(false);
    let typographySheetEl = $state<HTMLElement | null>(null);
    let moreOpen = $state(false);
    let moreSheetEl = $state<HTMLElement | null>(null);
    let barEl = $state<HTMLElement | null>(null);
    let keyboardHidden = $state(false);
    let nativeBarOffset = $state(0);
    // 原生底栏首次挂载会从临时高度（如 86px）落到实际高度（58px）；稳定前不接点击，避免首点丢失。
    let nativeBarReady = $state(false);
    let baselineViewportHeight = typeof window !== "undefined" ? Math.max(window.innerHeight || 0, window.visualViewport?.height ?? 0) : 0;
    let lastViewportWidth = typeof window !== "undefined" ? (window.innerWidth || 0) : 0;
    let pointerActive = false;
    // 一次点击从 pointerdown 到 click 完成期间冻结位置；释放后再留 300ms 冷却，避免 down/up 间位移吃掉首点。
    let pointerFreezeUntil = 0;
    let syncNotice = $state("");
    let syncNoticeTimer: number | null = null;
    let activeBubble = $state<{ state: string; label: string; desc: string; x: number; y: number } | null>(null);
    let longPressTimer: number | null = null;
    let bubbleTimer: number | null = null;
    let longPressed = false;

    // 彻底关闭只对本次挂载的阅读会话生效；重进阅读页会重新以收起胶囊出现。
    let dismissed = $state(false);
    let ownerVisible = $state(true);

    // 手机阅读页动作条默认收起为紧凑胶囊；只有用户主动展开时才显示整行。
    let expanded = $state(false);
    let capsuleEl = $state<HTMLButtonElement | null>(null);
    let collapseHandleEl = $state<HTMLButtonElement | null>(null);

    // 下滑阅读时隐藏交互胶囊，上滑/停止/回顶恢复；展开态与浮层打开时不隐藏。
    let scrollHidden = $state(false);
    let scrollRaf = 0;
    let scrollIdleTimer: number | null = null;
    let pendingScrollTop = 0;
    let lastScrollTop = 0;
    let scrollAccum = 0;

    // 重新进入阅读页（docId 变化/组件重挂载）默认收起且清除关闭态；
    // ✕ 只在本次阅读会话内彻底关闭，重进后胶囊应重新出现。
    $effect(() => {
        void docId;
        dismissed = false;
        expanded = false;
        scrollAccum = 0;
        scrollHidden = false;
        closeOverlays();
    });

    // 阅读区滚动：下滑隐藏胶囊，上滑/回到顶部/停止 450ms 恢复。
    // 绑定实际滚动容器 + window（protyle 可能是滚动容器本身，也可能是其内部 .protyle-content），rAF 节流。
    $effect(() => {
        void protyleElement;
        if (typeof window === "undefined" || typeof document === "undefined") return;
        lastScrollTop = initialReaderScrollTop();
        pendingScrollTop = lastScrollTop;
        scrollAccum = 0;
        scrollHidden = false;
        const scroller = resolveReaderScrollElement();
        scroller?.addEventListener("scroll", handleReaderScroll, { passive: true });
        // 兜底：protyle 内部若还有别的滚动容器，捕获阶段仍能收到 scroll（scroll 不冒泡，但会走捕获）。
        protyleElement?.addEventListener("scroll", handleReaderScroll, { capture: true, passive: true });
        window.addEventListener("scroll", handleReaderScroll, { passive: true });
        return () => {
            scroller?.removeEventListener("scroll", handleReaderScroll);
            protyleElement?.removeEventListener("scroll", handleReaderScroll, { capture: true });
            window.removeEventListener("scroll", handleReaderScroll);
            if (scrollRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(scrollRaf);
            scrollRaf = 0;
            if (scrollIdleTimer !== null) window.clearTimeout(scrollIdleTimer);
            scrollIdleTimer = null;
        };
    });

    // 横条宿主的 protyle 若被隐藏（切到其他原生页签），整个 portal 主动退场，
    // 避免固定定位的横条滞留在非阅读页面上。
    $effect(() => {
        const target = protyleElement;
        if (!target || typeof window === "undefined") {
            ownerVisible = true;
            return;
        }
        const update = () => {
            try {
                syncOwnerVisible(Boolean(target.isConnected && target.getClientRects().length > 0));
            } catch {
                syncOwnerVisible(true);
            }
        };
        update();
        let observer: IntersectionObserver | null = null;
        if (typeof IntersectionObserver !== "undefined") {
            observer = new IntersectionObserver((entries) => {
                const entry = entries[entries.length - 1];
                if (entry) syncOwnerVisible(entry.isIntersecting || entry.intersectionRatio > 0);
            }, { threshold: 0 });
            observer.observe(target);
        }
        window.addEventListener("resize", update);
        document.addEventListener("focusin", update);
        return () => {
            observer?.disconnect();
            window.removeEventListener("resize", update);
            document.removeEventListener("focusin", update);
        };
    });

    // 其他页面（如雷切切片库）以全屏弹窗覆盖时，关闭本地浮层，避免焦点陷阱与视觉串页。
    $effect(() => {
        if (typeof document === "undefined") return;
        const onModalPresence = (event: Event) => {
            if (!(event as CustomEvent<{ open?: boolean }>).detail?.open) return;
            typographyOpen = false;
            moreOpen = false;
            activeBubble = null;
        };
        document.addEventListener("glean:mobile-modal-presence", onModalPresence);
        return () => document.removeEventListener("glean:mobile-modal-presence", onModalPresence);
    });

    $effect(() => {
        const open = typographyOpen;
        const el = typographySheetEl;
        if (!open || !el) return;
        const dispose = installModalFocus(el, {
            onClose: () => { typographyOpen = false; },
        });
        return () => {
            dispose();
        };
    });

    $effect(() => {
        const open = moreOpen;
        const el = moreSheetEl;
        if (!open || !el) return;
        const dispose = installModalFocus(el, {
            onClose: () => { moreOpen = false; },
        });
        return () => {
            dispose();
        };
    });

    // 跨端阅读进度双向取较晚时间戳恢复与微提示
    $effect(() => {
        const targetDocId = docId;
        const targetProtyle = protyleElement;
        if (!targetDocId || typeof window === "undefined") return;
        let cancelled = false;

        void (async () => {
            try {
                const ctx = await readClipContext(targetDocId);
                if (cancelled || docId !== targetDocId) return;
                const remotePos = resolveResumePosition(ctx);
                let localPos: ReadingPosition | null = null;
                try {
                    const localRaw = localStorage.getItem(`glean_pos_${targetDocId}`);
                    if (localRaw) localPos = parseReadingPosition(JSON.parse(localRaw));
                } catch {}

                // 双向取较晚时间戳
                const latestPos = resolveLatestReadingPosition(remotePos, localPos);
                const activeEl = targetProtyle ?? protyleElement;
                if (latestPos && activeEl && !cancelled && docId === targetDocId) {
                    const restored = restoreReadingPosition(activeEl, latestPos, targetDocId);
                    if (restored && !cancelled && docId === targetDocId) {
                        const viewport = readingViewport(activeEl);
                        if (viewport) {
                            const pct = estimateReadingPercentage(viewport.scrollTop, viewport.scrollHeight, viewport.clientHeight);
                            if (pct !== null && pct > 0) {
                                syncNotice = t(i18n, "reading.syncedProgress", { pct: `${pct}%` });
                                if (syncNoticeTimer !== null) clearTimeout(syncNoticeTimer);
                                syncNoticeTimer = window.setTimeout(() => {
                                    if (!cancelled) syncNotice = "";
                                }, 3200);
                            }
                        }
                    }
                }
            } catch (err) {
                if (!cancelled) console.debug("[glean] 跨端断点读取跳过:", err);
            }
        })();

        return () => {
            cancelled = true;
        };
    });

    // 退出或卸载时自动保存最新进度断点
    onDestroy(() => {
        if (syncNoticeTimer !== null) clearTimeout(syncNoticeTimer);
        if (longPressTimer !== null) clearTimeout(longPressTimer);
        if (bubbleTimer !== null) clearTimeout(bubbleTimer);
        if (saveTimer !== null) clearTimeout(saveTimer);
        if (!docId || !protyleElement || typeof window === "undefined") return;
        try {
            const currentPos = captureReadingPosition(protyleElement, new Date(), docId);
            if (currentPos) {
                try {
                    localStorage.setItem(`glean_pos_${docId}`, JSON.stringify(currentPos));
                } catch {}
                void writeClip(facade.pluginInstance, docId, { readingPosition: currentPos, readPoint: currentPos.blockId }).catch(() => undefined);
            }
        } catch {}
    });

    // 字号与行距排版偏好
    let appearance = $state<MobileReaderAppearance>({ ...DEFAULT_MOBILE_READER_APPEARANCE });
    let saveTimer: number | null = null;

    // 应用排版样式到思源正文容器（严格优先绑定传入 protyleElement，防止多实例串扰）
    function resolveTargetProtyle(): HTMLElement | null {
        if (protyleElement && protyleElement.isConnected) return protyleElement;
        if (protyleElement) return protyleElement;
        if (typeof document === "undefined") return null;
        return (
            document.querySelector(".protyle:not(.fn__none):not(.glean-protyle-host)")
            ?? document.querySelector(".protyle:not(.glean-protyle-host)")
        ) as HTMLElement | null;
    }

    function applyAppearanceToDom(app: MobileReaderAppearance) {
        const target = resolveTargetProtyle();
        if (target) {
            target.style.setProperty("--glean-reader-font-size", `${app.fontSize}px`);
            target.style.setProperty("--glean-reader-line-height", `${app.lineHeight}`);
            target.style.setProperty("--glean-mobile-reader-side-pad", "20px");
        }
    }

    const mobileLineHeightLabelKeys: Record<string, string> = {
        "1.55": "reader.appearanceCompact",
        "1.78": "reader.appearanceNormal",
        "1.95": "reader.appearanceRelaxed",
    };

    function mobileLineHeightLabel(value: number): string {
        const matched = MOBILE_READER_LINE_HEIGHTS.find((tier) => Math.abs(tier - value) < 0.02);
        return t(i18n, matched !== undefined ? mobileLineHeightLabelKeys[String(matched)] : "reader.appearanceLineHeight");
    }

    function nearestTier(value: number, tiers: readonly number[]): number {
        return tiers.reduce((best, tier) => Math.abs(tier - value) < Math.abs(best - value) ? tier : best, tiers[0] ?? value);
    }

    // 脱离 .protyle 层叠上下文，挂载至 document.body，确保不被思源原生 #mobileBottomBar 拦截点击或遮挡 Aa 浮层
    function portalToBody(node: HTMLElement) {
        if (typeof document === "undefined" || !document.body) return {};
        document.body.appendChild(node);
        return {
            destroy() {
                node.remove();
            },
        };
    }

    // Svelte 5 事件委托绑定在组件挂载根节点上；节点随 portalToBody 移入 document.body 后需直接绑定原生 DOM 监听器
    function domEvents(node: HTMLElement, handlers: Record<string, (e: any) => void>) {
        const listeners = new Map<string, (e: Event) => void>();
        const sync = (next: Record<string, (e: any) => void>) => {
            for (const [ev, fn] of listeners) {
                node.removeEventListener(ev, fn);
            }
            listeners.clear();
            for (const [ev, fn] of Object.entries(next)) {
                const wrapped = (e: Event) => fn(e);
                listeners.set(ev, wrapped);
                node.addEventListener(ev, wrapped);
            }
        };
        sync(handlers);
        return {
            update: sync,
            destroy() {
                for (const [ev, fn] of listeners) {
                    node.removeEventListener(ev, fn);
                }
                listeners.clear();
            },
        };
    }

    function computeNativeBottomBarOffset(): number {
        if (typeof document === "undefined" || typeof window === "undefined") return 0;
        const bar = document.getElementById("mobileBottomBar") ?? document.querySelector<HTMLElement>(".mobile-bottom-bar");
        if (!bar || bar.classList.contains("fn__none") || bar.getClientRects().length === 0) return 0;
        const rect = bar.getBoundingClientRect();
        if (rect.height <= 0 || rect.top >= window.innerHeight) return 0;
        return Math.max(0, Math.ceil(window.innerHeight - rect.top) + 6);
    }

    // 显式在所属 .protyle 切换状态类，替代 CSS :has(.glean-mobile-reading-bar)
    $effect(() => {
        const target = resolveTargetProtyle();
        // ✕ 彻底关闭后正文恢复原样：不保留胶囊留白，也不挂阅读条状态类。
        if (!target || dismissed) return;
        target.classList.add("glean-protyle--has-mobile-bar");
        // 收起态只留 40px 胶囊，正文底部留白同步回收；展开态按整行实际高度计算。
        const measuredBarH = expanded ? (barEl?.offsetHeight || 68) : 0;
        const bottomPad = expanded
            ? Math.max(108, measuredBarH + 36, nativeBarOffset > 0 ? nativeBarOffset + 88 : 108)
            : (nativeBarOffset > 0 ? nativeBarOffset + 56 : 64);
        target.style.setProperty("--glean-protyle-mobile-bottom-pad", `${bottomPad}px`);
        return () => {
            target.classList.remove("glean-protyle--has-mobile-bar");
            target.style.removeProperty("--glean-protyle-mobile-bottom-pad");
        };
    });

    $effect(() => {
        void (async () => {
            try {
                const prefs = await loadUiPrefs(facade.pluginInstance);
                if (prefs?.mobileReaderAppearance) {
                    appearance = { ...prefs.mobileReaderAppearance };
                    applyAppearanceToDom(appearance);
                }
            } catch {
                applyAppearanceToDom(appearance);
            }
        })();
    });

    function updateAppearance(patch: Partial<MobileReaderAppearance>) {
        appearance = { ...appearance, ...patch };
        applyAppearanceToDom(appearance);

        if (saveTimer !== null) clearTimeout(saveTimer);
        saveTimer = window.setTimeout(() => {
            void saveUiPrefs(facade.pluginInstance, { mobileReaderAppearance: { ...appearance } });
        }, 300);
    }

    const isDefaultAppearance = $derived(
        appearance.fontSize === DEFAULT_MOBILE_READER_APPEARANCE.fontSize
        && appearance.lineHeight === DEFAULT_MOBILE_READER_APPEARANCE.lineHeight
    );

    function resetAppearance(): void {
        lvLaunchpad.haptic(10);
        updateAppearance({ ...DEFAULT_MOBILE_READER_APPEARANCE });
    }

    let lastRemotePosSyncAt = 0;

    function persistLocalReadingPosition(syncRemote = false): void {
        if (!docId || typeof window === "undefined") return;
        const target = resolveTargetProtyle();
        if (!target) return;
        try {
            const currentPos = captureReadingPosition(target, new Date(), docId);
            if (currentPos) {
                localStorage.setItem(`glean_pos_${docId}`, JSON.stringify(currentPos));
                const now = Date.now();
                if (syncRemote || now - lastRemotePosSyncAt >= 5000) {
                    lastRemotePosSyncAt = now;
                    void writeClip(facade.pluginInstance, docId, { readingPosition: currentPos, readPoint: currentPos.blockId }).catch(() => undefined);
                }
            }
        } catch {}
    }

    $effect(() => {
        const targetDocId = docId;
        const target = resolveTargetProtyle();
        if (!targetDocId || !target || typeof window === "undefined") return;
        let posTimer: number | null = null;
        const onScroll = () => {
            if (posTimer !== null) clearTimeout(posTimer);
            posTimer = window.setTimeout(() => {
                posTimer = null;
                persistLocalReadingPosition(true);
            }, 1200);
        };
        const onVisChange = () => {
            if (typeof document !== "undefined" && document.visibilityState === "hidden") {
                persistLocalReadingPosition(true);
            }
        };
        target.addEventListener("scroll", onScroll, { passive: true, capture: true });
        document.addEventListener("visibilitychange", onVisChange);
        return () => {
            target.removeEventListener("scroll", onScroll, true);
            document.removeEventListener("visibilitychange", onVisChange);
            if (posTimer !== null) clearTimeout(posTimer);
        };
    });

    function startLongPress(item: { key: ClipStatus; labelKey: string }, e: PointerEvent) {
        longPressed = false;
        if (longPressTimer !== null) clearTimeout(longPressTimer);
        if (bubbleTimer !== null) {
            clearTimeout(bubbleTimer);
            bubbleTimer = null;
        }
        const target = e.currentTarget as HTMLElement;
        const rect = target.getBoundingClientRect();
        longPressTimer = window.setTimeout(() => {
            longPressTimer = null;
            longPressed = true;
            lvLaunchpad.haptic(15);
            const vw = typeof window !== "undefined" ? window.innerWidth : 390;
            const halfMargin = Math.min(116, Math.max(64, vw * 0.3));
            const rawCenter = rect.left + rect.width / 2;
            const clampedX = Math.max(halfMargin, Math.min(rawCenter, Math.max(halfMargin, vw - halfMargin)));
            activeBubble = {
                state: item.key,
                label: t(i18n, item.labelKey),
                desc: t(i18n, `status.desc.${item.key}`),
                x: clampedX,
                y: rect.top,
            };
            bubbleTimer = window.setTimeout(() => {
                bubbleTimer = null;
                activeBubble = null;
            }, 2600);
        }, 400);
    }

    function cancelLongPress() {
        if (longPressTimer !== null) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
        }
    }

    // 状态切换处理
    async function handleStateClick(targetStatus: ClipStatus) {
        if (longPressed) {
            longPressed = false;
            return;
        }
        if (disabled || busyKey !== null) return;
        if (targetStatus === status) {
            // 已在当前状态，提供轻微震动感知
            lvLaunchpad.haptic(10);
            return;
        }

        busyKey = targetStatus;
        try {
            await onSetStatus(targetStatus);
            lvLaunchpad.haptic(10);
            // 动作执行后回到紧凑胶囊，避免整行持续占用阅读空间。
            void collapseBar(true);
        } catch (err) {
            console.warn("[glean] 流转状态失败:", err);
        } finally {
            busyKey = null;
        }
    }

    function handleArchiveClick() {
        if (longPressed) {
            longPressed = false;
            return;
        }
        if (disabled || busyKey !== null) return;
        if (onArchive) {
            lvLaunchpad.haptic(10);
            onArchive();
            void collapseBar(true);
        } else {
            void handleStateClick("archived");
        }
    }

    function toggleTypography() {
        lvLaunchpad.haptic(10);
        setScrollHidden(false);
        moreOpen = false;
        typographyOpen = !typographyOpen;
    }

    function toggleMore() {
        lvLaunchpad.haptic(10);
        setScrollHidden(false);
        typographyOpen = false;
        moreOpen = !moreOpen;
    }

    function closeOverlays() {
        typographyOpen = false;
        moreOpen = false;
        activeBubble = null;
    }

    function setScrollHidden(value: boolean): void {
        if (scrollHidden === value) return;
        scrollHidden = value;
        if (value && capsuleEl && document.activeElement === capsuleEl) capsuleEl.blur();
    }

    function scheduleScrollIdleShow(): void {
        if (typeof window === "undefined") return;
        if (scrollIdleTimer !== null) window.clearTimeout(scrollIdleTimer);
        scrollIdleTimer = window.setTimeout(() => {
            scrollIdleTimer = null;
            setScrollHidden(false);
        }, 450);
    }

    function initialReaderScrollTop(): number {
        const scroller = resolveReaderScrollElement();
        if (scroller) return scroller.scrollTop;
        return typeof window !== "undefined" ? window.scrollY : 0;
    }

    function resolveReaderScrollElement(): HTMLElement | null {
        const root = protyleElement;
        if (!root) return null;
        const candidates = [root, ...root.querySelectorAll<HTMLElement>(".protyle-content, .protyle-wysiwyg")];
        for (const node of candidates) {
            const style = getComputedStyle(node);
            if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight + 1) return node;
        }
        return root;
    }

    function isReaderScrollTarget(target: EventTarget | null): boolean {
        if (!protyleElement || target === document) return true;
        if (!(target instanceof Node)) return false;
        return target === protyleElement || protyleElement.contains(target);
    }

    function processReaderScroll(): void {
        scrollRaf = 0;
        const top = pendingScrollTop;
        const delta = top - lastScrollTop;
        lastScrollTop = top;
        // 展开动作条或 Aa/更多浮层打开时，任何滚动都不隐藏，避免操作中被藏。
        if (expanded || typographyOpen || moreOpen) {
            setScrollHidden(false);
            return;
        }
        if (top <= 2) {
            setScrollHidden(false);
            scrollAccum = 0;
            return;
        }
        if (delta > 0) {
            scrollAccum = Math.max(0, scrollAccum) + delta;
            if (scrollAccum >= 12) {
                setScrollHidden(true);
                scrollAccum = 0;
            }
        } else if (delta < 0) {
            scrollAccum = Math.min(0, scrollAccum) + delta;
            if (scrollAccum <= -8) {
                setScrollHidden(false);
                scrollAccum = 0;
            }
        }
        scheduleScrollIdleShow();
    }

    function handleReaderScroll(event: Event): void {
        if (!isReaderScrollTarget(event.target)) return;
        const target = event.target instanceof HTMLElement ? event.target : document.scrollingElement;
        pendingScrollTop = Math.max(0, target?.scrollTop ?? (typeof window !== "undefined" ? window.scrollY : 0));
        if (scrollRaf) return;
        if (typeof requestAnimationFrame !== "function") {
            processReaderScroll();
            return;
        }
        scrollRaf = requestAnimationFrame(() => processReaderScroll());
    }

    function currentStatusMeta() {
        const flow = flowStates.find((item) => item.key === status);
        if (flow) return flow;
        if (status === "archived") {
            return { key: "archived", labelKey: "status.archived", shortLabelKey: "mobile.readingBar.archived", icon: "iconGleanArchive" };
        }
        // 待分拣（inbox）沿用状态名与拾遗入口图标，避免胶囊显示成“在读/归档”。
        return { key: "inbox", labelKey: "status.inbox", shortLabelKey: "status.inbox", icon: "iconGleanWheat" };
    }

    async function expandBar(): Promise<void> {
        lvLaunchpad.haptic(10);
        pointerActive = false;
        pointerFreezeUntil = 0;
        if (!keyboardHidden) nativeBarOffset = computeNativeBottomBarOffset();
        setScrollHidden(false);
        expanded = true;
        await tick();
        collapseHandleEl?.focus();
    }

    async function collapseBar(restoreFocus = true): Promise<void> {
        if (!expanded) return;
        setScrollHidden(false);
        expanded = false;
        closeOverlays();
        await tick();
        if (restoreFocus) capsuleEl?.focus();
    }

    // 展开时 Esc 收起动作条；若 Aa/更多 浮层正在使用，先让浮层自己处理 Esc。
    $effect(() => {
        if (!expanded || typeof window === "undefined") return;
        const onKey = (event: KeyboardEvent) => {
            if (isImeComposing(event)) return;
            if (event.key !== "Escape" || typographyOpen || moreOpen) return;
            event.preventDefault();
            event.stopPropagation();
            void collapseBar(true);
        };
        window.addEventListener("keydown", onKey, true);
        return () => window.removeEventListener("keydown", onKey, true);
    });

    function syncOwnerVisible(value: boolean) {
        ownerVisible = value;
        if (!value) {
            closeOverlays();
            expanded = false;
        }
    }

    function dismissBar() {
        lvLaunchpad.haptic(10);
        closeOverlays();
        expanded = false;
        // 彻底关闭本次阅读会话的阅读条：不保留胶囊/恢复入口，重进阅读页才重新出现。
        dismissed = true;
    }

    async function handleMoreSyncMetaCallout() {
        if (disabled || syncingCallout || !onSyncMetaCallout) return;
        lvLaunchpad.haptic(10);
        moreOpen = false;
        await onSyncMetaCallout();
    }

    function handleMoreUnregister() {
        if (disabled || !onUnregister) return;
        lvLaunchpad.haptic(10);
        moreOpen = false;
        onUnregister();
    }

    function handleBackToLibrary() {
        lvLaunchpad.haptic(10);
        if (docId) {
            void facade.openLibraryArticle(docId);
        } else {
            facade.openPanel();
        }
    }

    function isInputElement(el: Element | null): boolean {
        if (!el || !(el instanceof HTMLElement)) return false;
        if (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable) {
            return !el.classList.contains("glean-mobile-slider");
        }
        return false;
    }

    function isPointerFrozen(): boolean {
        return pointerActive || (typeof performance !== "undefined" && performance.now() < pointerFreezeUntil);
    }

    function releasePointer(): void {
        pointerActive = false;
        const now = typeof performance !== "undefined" ? performance.now() : Date.now();
        pointerFreezeUntil = now + 300;
    }

    // 真机教训审计：改实时读取 document.activeElement 重算，不依赖焦点移除时缺失的 focusout；并覆盖 Android WebView adjustResize
    function recomputeKeyboardState() {
        if (typeof window === "undefined" || typeof document === "undefined") return;
        const curW = window.innerWidth || 0;
        const curH = window.innerHeight || 0;
        const visualViewport = window.visualViewport;
        const vvH = visualViewport?.height ?? curH;
        if (Math.abs(curW - lastViewportWidth) > 80) {
            lastViewportWidth = curW;
            baselineViewportHeight = Math.max(curH, vvH);
        } else if (Math.max(curH, vvH) > baselineViewportHeight) {
            baselineViewportHeight = Math.max(curH, vvH);
        }
        const metrics = {
            innerHeight: curH,
            viewportHeight: vvH,
            viewportOffsetTop: visualViewport?.offsetTop ?? 0,
        };
        const effH = Math.min(curH || baselineViewportHeight, vvH || baselineViewportHeight);
        const shrunkVsBase = baselineViewportHeight > 400 && effH > 0 && (baselineViewportHeight - effH > 110 || effH < baselineViewportHeight * 0.78);
        const viewportKeyboardOpen = isMobileKeyboardOpen(metrics) || shrunkVsBase;
        const hasInputFocus = isInputElement(document.activeElement);

        const shouldHide = viewportKeyboardOpen || hasInputFocus;
        keyboardHidden = shouldHide;
        if (!isPointerFrozen()) {
            nativeBarOffset = shouldHide ? 0 : computeNativeBottomBarOffset();
        }
    }

    // 键盘检测与输入框聚焦避让（visualViewport + focusin / focusout 轻量监听，无全局 DOM 观察器）
    $effect(() => {
        if (typeof window === "undefined") return;

        recomputeKeyboardState();
        let mountRafId: number | null = typeof requestAnimationFrame === "function"
            ? requestAnimationFrame(() => { mountRafId = null; recomputeKeyboardState(); })
            : null;

        let interactionTimer: number | null = null;
        let focusOutTimer: number | null = null;

        const handleFocusIn = () => recomputeKeyboardState();
        const handleFocusOut = () => {
            if (focusOutTimer !== null) clearTimeout(focusOutTimer);
            focusOutTimer = window.setTimeout(() => {
                focusOutTimer = null;
                recomputeKeyboardState();
            }, 0);
        };
        const handleInteraction = () => {
            // 在点击、轻触等动作后短延迟复查焦点状态
            if (interactionTimer !== null) clearTimeout(interactionTimer);
            interactionTimer = window.setTimeout(() => {
                interactionTimer = null;
                recomputeKeyboardState();
            }, 80);
        };

        window.addEventListener("resize", recomputeKeyboardState);
        window.visualViewport?.addEventListener("resize", recomputeKeyboardState);
        window.visualViewport?.addEventListener("scroll", recomputeKeyboardState, { passive: true });
        document.addEventListener("focusin", handleFocusIn);
        document.addEventListener("focusout", handleFocusOut);
        document.addEventListener("pointerdown", handleInteraction, { passive: true });

        return () => {
            if (mountRafId !== null && typeof cancelAnimationFrame === "function") cancelAnimationFrame(mountRafId);
            window.removeEventListener("resize", recomputeKeyboardState);
            window.visualViewport?.removeEventListener("resize", recomputeKeyboardState);
            window.visualViewport?.removeEventListener("scroll", recomputeKeyboardState);
            document.removeEventListener("focusin", handleFocusIn);
            document.removeEventListener("focusout", handleFocusOut);
            document.removeEventListener("pointerdown", handleInteraction);
            if (interactionTimer !== null) clearTimeout(interactionTimer);
            if (focusOutTimer !== null) clearTimeout(focusOutTimer);
            if (saveTimer !== null) clearTimeout(saveTimer);
        };
    });
    // 原生底栏落位时序：首次测量可能读到 86px 临时高度，随后回落到 58px。
    // ResizeObserver + 100/400ms 两次延迟重测，稳定后（最后变更 180ms）才允许胶囊接收点击。
    $effect(() => {
        if (typeof window === "undefined" || typeof document === "undefined") return;
        let cancelled = false;
        let readyTimer: number | null = null;
        let observer: ResizeObserver | null = null;
        let observedBar: HTMLElement | null = null;
        let samplerRaf = 0;
        let lastBarKey = "";

        const settle = () => {
            if (cancelled || isPointerFrozen()) return;
            nativeBarReady = false;
            if (readyTimer !== null) window.clearTimeout(readyTimer);
            readyTimer = window.setTimeout(() => {
                readyTimer = null;
                if (cancelled) return;
                recomputeKeyboardState();
                nativeBarReady = true;
            }, 180);
        };

        const barRectKey = (bar: HTMLElement | null): string => {
            if (!bar || bar.getClientRects().length === 0) return "none";
            const rect = bar.getBoundingClientRect();
            return `${Math.round(rect.top)}:${Math.round(rect.height)}`;
        };

        // 底栏除了改尺寸，还会在 400ms 后再做位移（scroll / auto-hide）。尺寸观察器看不到，
        // 因此挂载后 2.5s 内逐帧比对 top/height，并常驻监听滚动/visualViewport 位移。
        const sampleBarPosition = () => {
            if (cancelled) return;
            const bar = observedBar ?? document.getElementById("mobileBottomBar") ?? document.querySelector<HTMLElement>(".mobile-bottom-bar");
            const key = barRectKey(bar);
            if (key === lastBarKey) return;
            lastBarKey = key;
            if (isPointerFrozen()) return;
            recomputeKeyboardState();
            settle();
        };

        const startSampler = () => {
            if (typeof requestAnimationFrame !== "function") return;
            const startedAt = performance.now();
            const loop = () => {
                samplerRaf = 0;
                if (cancelled) return;
                sampleBarPosition();
                if (performance.now() - startedAt < 2500) samplerRaf = requestAnimationFrame(loop);
            };
            samplerRaf = requestAnimationFrame(loop);
        };

        const attachObserver = () => {
            const bar = document.getElementById("mobileBottomBar") ?? document.querySelector<HTMLElement>(".mobile-bottom-bar");
            if (bar === observedBar) return;
            observer?.disconnect();
            observedBar = bar;
            lastBarKey = barRectKey(bar);
            if (bar && typeof ResizeObserver !== "undefined") {
                observer = new ResizeObserver(() => {
                    recomputeKeyboardState();
                    settle();
                });
                observer.observe(bar);
            }
        };

        recomputeKeyboardState();
        attachObserver();
        settle();
        startSampler();
        const timer100 = window.setTimeout(() => {
            recomputeKeyboardState();
            attachObserver();
            settle();
        }, 100);
        const timer400 = window.setTimeout(() => {
            recomputeKeyboardState();
            attachObserver();
            settle();
        }, 400);
        window.addEventListener("scroll", sampleBarPosition, { capture: true, passive: true });
        window.visualViewport?.addEventListener("scroll", sampleBarPosition, { passive: true });

        return () => {
            cancelled = true;
            observer?.disconnect();
            window.clearTimeout(timer100);
            window.clearTimeout(timer400);
            if (readyTimer !== null) window.clearTimeout(readyTimer);
            if (samplerRaf && typeof cancelAnimationFrame === "function") cancelAnimationFrame(samplerRaf);
            window.removeEventListener("scroll", sampleBarPosition, { capture: true });
            window.visualViewport?.removeEventListener("scroll", sampleBarPosition);
        };
    });
</script>

<div
    class="glean-mobile-bar-portal glean-reading-context-host"
    class:glean-mobile-bar-portal--inactive={!ownerVisible}
    style:--glean-mobile-bar-bottom="{nativeBarOffset}px"
    use:portalToBody
>
{#if dismissed}
    <!-- 本次阅读会话已彻底关闭：不渲染整行、胶囊或恢复入口；重进阅读页由 docId/挂载重置。 -->
{:else}
<!-- Aa 排版调节浮层（毛玻璃底部弹层） -->
{#if typographyOpen}
    {@const typographyBackdrop = { down: false }}
    <div
        class="glean-mobile-sheet-backdrop"
        role="presentation"
        use:domEvents={{
            pointerdown: (e: PointerEvent) => { typographyBackdrop.down = e.target === e.currentTarget; },
            click: (e: MouseEvent) => {
                const upOnBackdrop = e.target === e.currentTarget;
                const startedOnBackdrop = typographyBackdrop.down;
                typographyBackdrop.down = false;
                if (startedOnBackdrop && upOnBackdrop) typographyOpen = false;
            },
            keydown: (e: KeyboardEvent) => {
                if (isImeComposing(e)) return;
                if (e.key === "Escape") typographyOpen = false;
            },
        }}
    >
        <div
            bind:this={typographySheetEl}
            class="glean-mobile-typography-sheet"
            role="dialog"
            tabindex="-1"
            aria-modal="true"
            aria-label={t(i18n, "mobile.readingBar.typography")}
        >
            <div class="glean-mobile-typography-sheet__handle" aria-hidden="true"></div>
            <div class="glean-mobile-typography-sheet__header">
                <span class="glean-mobile-typography-sheet__title">{t(i18n, "mobile.readingBar.typography")}</span>
                <div class="glean-mobile-typography-sheet__header-actions">
                    <button
                        type="button"
                        class="glean-mobile-typography-sheet__reset"
                        disabled={isDefaultAppearance}
                        use:domEvents={{ click: () => resetAppearance() }}
                    >
                        {t(i18n, "mobile.readingBar.resetDefault")}
                    </button>
                    <button
                        type="button"
                        class="glean-mobile-typography-sheet__close"
                        aria-label={t(i18n, "action.close")}
                        use:domEvents={{ click: () => { typographyOpen = false; } }}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanClose" /></svg>
                    </button>
                </div>
            </div>

            <!-- 字号四档 15/16/18/21（默认 16） -->
            <div class="glean-mobile-typography-row">
                <div class="glean-mobile-typography-row__label">
                    <span>{t(i18n, "mobile.readingBar.fontSize")}</span>
                    <strong>{appearance.fontSize}px</strong>
                </div>
                <div class="glean-mobile-typography-seg" role="group" aria-label={t(i18n, "reader.appearanceFontSize")}>
                    {#each MOBILE_READER_FONT_SIZES as size (size)}
                        <button
                            type="button"
                            class="glean-mobile-typography-seg__btn"
                            class:is-active={nearestTier(appearance.fontSize, MOBILE_READER_FONT_SIZES) === size}
                            aria-pressed={nearestTier(appearance.fontSize, MOBILE_READER_FONT_SIZES) === size}
                            aria-label={`${t(i18n, "reader.appearanceFontSize")} ${size}px`}
                            use:domEvents={{ click: () => updateAppearance({ fontSize: size }) }}
                        >{size}</button>
                    {/each}
                </div>
            </div>

            <!-- 行距三档 1.55/1.78/1.95（默认 1.78） -->
            <div class="glean-mobile-typography-row">
                <div class="glean-mobile-typography-row__label">
                    <span>{t(i18n, "mobile.readingBar.lineHeight")}</span>
                    <strong>{appearance.lineHeight}</strong>
                </div>
                <div class="glean-mobile-typography-seg" role="group" aria-label={t(i18n, "reader.appearanceLineHeight")}>
                    {#each MOBILE_READER_LINE_HEIGHTS as lineHeight (lineHeight)}
                        <button
                            type="button"
                            class="glean-mobile-typography-seg__btn"
                            class:is-active={nearestTier(appearance.lineHeight, MOBILE_READER_LINE_HEIGHTS) === lineHeight}
                            aria-pressed={nearestTier(appearance.lineHeight, MOBILE_READER_LINE_HEIGHTS) === lineHeight}
                            aria-label={`${t(i18n, "reader.appearanceLineHeight")} ${lineHeight}`}
                            use:domEvents={{ click: () => updateAppearance({ lineHeight }) }}
                        >{mobileLineHeightLabel(lineHeight)}</button>
                    {/each}
                </div>
            </div>
        </div>
    </div>
{/if}

<!-- 更多操作底部弹层（同步导读卡 / 移出拾遗库） -->
{#if moreOpen}
    {@const moreBackdrop = { down: false }}
    <div
        class="glean-mobile-sheet-backdrop"
        role="presentation"
        use:domEvents={{
            pointerdown: (e: PointerEvent) => { moreBackdrop.down = e.target === e.currentTarget; },
            click: (e: MouseEvent) => {
                const upOnBackdrop = e.target === e.currentTarget;
                const startedOnBackdrop = moreBackdrop.down;
                moreBackdrop.down = false;
                if (startedOnBackdrop && upOnBackdrop) moreOpen = false;
            },
            keydown: (e: KeyboardEvent) => {
                if (isImeComposing(e)) return;
                if (e.key === "Escape") moreOpen = false;
            },
        }}
    >
        <div
            bind:this={moreSheetEl}
            class="glean-mobile-typography-sheet glean-mobile-more-sheet"
            role="dialog"
            tabindex="-1"
            aria-modal="true"
            aria-label={t(i18n, "reader.moreActions")}
        >
            <div class="glean-mobile-typography-sheet__handle" aria-hidden="true"></div>
            <div class="glean-mobile-typography-sheet__header">
                <span class="glean-mobile-typography-sheet__title">{t(i18n, "reader.moreActions")}</span>
                <div class="glean-mobile-typography-sheet__header-actions">
                    <button
                        type="button"
                        class="glean-mobile-typography-sheet__close"
                        aria-label={t(i18n, "action.close")}
                        use:domEvents={{ click: () => { moreOpen = false; } }}
                    >
                        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanClose" /></svg>
                    </button>
                </div>
            </div>
            <div class="glean-mobile-more-sheet__list">
                <button
                    type="button"
                    class="glean-mobile-more-sheet__item"
                    disabled={disabled || syncingCallout || !onSyncMetaCallout}
                    aria-busy={syncingCallout}
                    use:domEvents={{ click: () => void handleMoreSyncMetaCallout() }}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanPin" /></svg>
                    <span class="glean-mobile-more-sheet__item-text">
                        <strong>{syncingCallout ? t(i18n, "reading.syncingMetaCallout") : t(i18n, "reading.syncMetaCallout")}</strong>
                        <span>{t(i18n, "reading.syncMetaCalloutHint")}</span>
                    </span>
                </button>
                <button
                    type="button"
                    class="glean-mobile-more-sheet__item glean-mobile-more-sheet__item--danger"
                    disabled={disabled || !onUnregister}
                    use:domEvents={{ click: () => handleMoreUnregister() }}
                >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanArrowUp" /></svg>
                    <span class="glean-mobile-more-sheet__item-text">
                        <strong>{t(i18n, "action.unregister")}</strong>
                        <span>{t(i18n, "unregister.promise")}</span>
                    </span>
                </button>
            </div>
        </div>
    </div>
{/if}

<!-- 跨端进度同步微提示 -->
{#if syncNotice}
    <div class="glean-mobile-reading-bar__sync-badge" role="status" aria-live="polite">
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanCheck" /></svg>
        <span>{syncNotice}</span>
    </div>
{/if}

<!-- 长按状态说明气泡 -->
{#if activeBubble}
    <div
        class="glean-mobile-reading-bar__bubble"
        style:left={`${activeBubble.x}px`}
        role="tooltip"
    >
        <strong>{activeBubble.label}</strong>
        <span>{activeBubble.desc}</span>
        <div class="glean-mobile-reading-bar__bubble-arrow" aria-hidden="true"></div>
    </div>
{/if}

<!-- 手机阅读五态快捷悬浮条（主条） -->
{#if expanded}
{#if !keyboardHidden}
<div
    class="glean-mobile-reading-bar-backdrop"
    role="presentation"
    aria-hidden="true"
    use:domEvents={{ click: () => void collapseBar(false) }}
></div>
{/if}
<aside
    bind:this={barEl}
    id="glean-mobile-reading-bar"
    class="glean-mobile-reading-bar"
    class:glean-mobile-reading-bar--hidden={keyboardHidden}
    class:glean-mobile-reading-bar--scroll-hidden={scrollHidden}
    class:glean-mobile-reading-bar--native-pending={!nativeBarReady}
    aria-hidden={scrollHidden || !nativeBarReady}
    inert={scrollHidden || !nativeBarReady}
    aria-label={t(i18n, "mobile.readingBar.title")}
    use:domEvents={{
        pointerdown: (e: Event) => { pointerActive = true; e.stopPropagation(); },
        pointerup: () => releasePointer(),
        pointercancel: () => releasePointer(),
        touchstart: (e: Event) => { e.stopPropagation(); },
        click: (e: Event) => { e.stopPropagation(); },
    }}
>
    <!-- 左侧返回读库入口 -->
    <button
        type="button"
        bind:this={collapseHandleEl}
        class="glean-mobile-reading-bar__collapse"
        aria-label={t(i18n, "mobile.readingBar.collapse")}
        aria-expanded="true"
        aria-controls="glean-mobile-reading-bar"
        title={t(i18n, "mobile.readingBar.collapse")}
        use:domEvents={{ click: () => void collapseBar(true) }}
    >
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
    <button
        type="button"
        class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--home"
        title={t(i18n, "reading.backToLibrary")}
        aria-label={t(i18n, "reading.backToLibrary")}
        use:domEvents={{ click: () => handleBackToLibrary() }}
    >
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanWheat" /></svg>
    </button>

    <div class="glean-mobile-reading-bar__divider" aria-hidden="true"></div>

    <!-- 稍后 / 在读 / 参考 / 已读 / 归档 核心单手流转按钮 -->
    <div class="glean-mobile-reading-bar__states">
        {#each flowStates as item (item.key)}
            <button
                type="button"
                class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--state"
                class:glean-mobile-reading-bar__btn--active={status === item.key}
                class:glean-mobile-reading-bar__btn--busy={busyKey === item.key}
                disabled={disabled || busyKey !== null}
                aria-pressed={status === item.key}
                aria-label={t(i18n, item.labelKey)}
                title={t(i18n, item.labelKey)}
                use:domEvents={{
                    pointerdown: (e: PointerEvent) => startLongPress(item, e),
                    pointerup: () => cancelLongPress(),
                    pointercancel: () => cancelLongPress(),
                    click: () => void handleStateClick(item.key),
                }}
            >
                <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`#${item.icon}`} /></svg>
                <span>{t(i18n, item.shortLabelKey)}</span>
            </button>
        {/each}

        <!-- 归档按钮 -->
        <button
            type="button"
            class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--state"
            class:glean-mobile-reading-bar__btn--active={status === "archived"}
            class:glean-mobile-reading-bar__btn--busy={busyKey === "archived"}
            disabled={disabled || busyKey !== null}
            aria-pressed={status === "archived"}
            aria-label={t(i18n, "status.archived")}
            title={t(i18n, "status.archived")}
            use:domEvents={{
                pointerdown: (e: PointerEvent) => startLongPress({ key: "archived", labelKey: "status.archived" }, e),
                pointerup: () => cancelLongPress(),
                pointercancel: () => cancelLongPress(),
                click: () => handleArchiveClick(),
            }}
        >
            <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanArchive" /></svg>
            <span>{t(i18n, "mobile.readingBar.archived")}</span>
        </button>
    </div>

    <div class="glean-mobile-reading-bar__divider" aria-hidden="true"></div>

    <!-- 右侧 Aa 排版调节按钮与更多操作 -->
    <button
        type="button"
        class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--aa"
        class:glean-mobile-reading-bar__btn--active={typographyOpen}
        title={t(i18n, "mobile.readingBar.typography")}
        aria-label={t(i18n, "mobile.readingBar.typography")}
        use:domEvents={{ click: () => toggleTypography() }}
    >
        <span class="glean-mobile-reading-bar__aa-text" aria-hidden="true">Aa</span>
    </button>
    <button
        type="button"
        class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--more"
        class:glean-mobile-reading-bar__btn--active={moreOpen}
        title={t(i18n, "reader.moreActions")}
        aria-label={t(i18n, "reader.moreActions")}
        aria-expanded={moreOpen}
        use:domEvents={{ click: () => toggleMore() }}
    >
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="fill:none!important;stroke:currentColor!important;" aria-hidden="true"><circle cx="5" cy="12" r="1.5" fill="none"/><circle cx="12" cy="12" r="1.5" fill="none"/><circle cx="19" cy="12" r="1.5" fill="none"/></svg>
        <span>{t(i18n, "mobile.readingBar.more")}</span>
    </button>
    <button
        type="button"
        class="glean-mobile-reading-bar__btn glean-mobile-reading-bar__btn--dismiss"
        title={t(i18n, "mobile.readingBar.dismiss")}
        aria-label={t(i18n, "mobile.readingBar.dismiss")}
        use:domEvents={{ click: () => dismissBar() }}
    >
        <svg viewBox="0 0 24 24" aria-hidden="true"><use href="#iconGleanClose" /></svg>
    </button>
</aside>
{:else if !keyboardHidden}
    {@const current = currentStatusMeta()}
    <button
        type="button"
        bind:this={capsuleEl}
        class="glean-mobile-reading-bar-capsule"
        class:glean-mobile-reading-bar-capsule--scroll-hidden={scrollHidden}
        class:glean-mobile-reading-bar-capsule--native-pending={!nativeBarReady}
        aria-hidden={scrollHidden || !nativeBarReady}
        inert={scrollHidden || !nativeBarReady}
        aria-expanded="false"
        aria-controls="glean-mobile-reading-bar"
        aria-label={`${t(i18n, "mobile.readingBar.expand")} · ${t(i18n, current.shortLabelKey)}`}
        title={t(i18n, "mobile.readingBar.expand")}
        use:domEvents={{
            pointerdown: () => { pointerActive = true; },
            pointerup: () => releasePointer(),
            pointercancel: () => releasePointer(),
            click: () => void expandBar(),
        }}
    >
        <span class="glean-mobile-reading-bar-capsule__state">
            <svg viewBox="0 0 24 24" aria-hidden="true"><use href={`#${current.icon}`} /></svg>
            <span>{t(i18n, current.shortLabelKey)}</span>
        </span>
        <svg class="glean-mobile-reading-bar-capsule__chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" /></svg>
    </button>
{/if}
{/if}
</div>
