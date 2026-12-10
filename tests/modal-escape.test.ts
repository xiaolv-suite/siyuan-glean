import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { consumeModalEscape, installEscapeHandler, installModalFocus } from "../src/libs/modal-focus.ts";
import { createDialogSingleton } from "../src/libs/dialog-singleton.ts";

const root = resolve(import.meta.dirname, "..");
const read = (file: string) => readFileSync(resolve(root, file), "utf8");

class FakeElement {
    isConnected = true;
    tabIndex = 0;
    popoverOpen = false;
    attributes = new Map<string, string>();
    parent: FakeElement | null;
    constructor(parent: FakeElement | null = null) { this.parent = parent; }
    contains(node: FakeElement | null): boolean { return Boolean(node && (node === this || this.contains(node.parent))); }
    closest() { return null; }
    getClientRects() { return [1]; }
    getAttribute(name: string) { return this.attributes.get(name) ?? null; }
    setAttribute(name: string, value: string) { this.attributes.set(name, value); }
    removeAttribute(name: string) { this.attributes.delete(name); }
    matches() { return false; }
    querySelector(selector: string) { return selector === ":popover-open" && this.popoverOpen ? this : null; }
    querySelectorAll() { return []; }
    focus() { (globalThis.document as unknown as { activeElement: FakeElement }).activeElement = this; }
}

function harness() {
    const listeners = new Map<string, Array<(event: any) => void>>();
    const documentStub = {
        body: new FakeElement(), activeElement: new FakeElement(),
        addEventListener(name: string, handler: (event: any) => void) { listeners.set(name, [...listeners.get(name) ?? [], handler]); },
        removeEventListener(name: string, handler: (event: any) => void) { listeners.set(name, (listeners.get(name) ?? []).filter((current) => current !== handler)); },
    };
    Object.assign(globalThis, {
        document: documentStub, HTMLElement: FakeElement, SVGElement: FakeElement,
        getComputedStyle: () => ({ visibility: "visible" }),
        window: { siyuan: undefined, setTimeout: () => 1, clearTimeout: () => {} },
    });
    function press(target: FakeElement, patch: Record<string, unknown> = {}) {
        const event = {
            key: "Escape", target, defaultPrevented: false, isComposing: false, keyCode: 27, repeat: false, stopped: false,
            preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { this.stopped = true; },
            ...patch,
        };
        documentStub.activeElement = target;
        for (const handler of [...listeners.get("keydown") ?? []]) {
            handler(event);
            if (event.stopped) break;
        }
        return event;
    }
    return { press, listeners };
}

test("浮窗Esc：晚注册的预览先关闭，外层modal保留；卸载后恢复外层关闭", () => {
    const current = harness();
    const modal = new FakeElement();
    const preview = new FakeElement(modal);
    let modalClosed = 0;
    let previewClosed = 0;
    const disposeModal = installModalFocus(modal as unknown as HTMLElement, { onClose: () => { modalClosed += 1; } });
    const disposePreview = installEscapeHandler(preview as unknown as HTMLElement, () => { previewClosed += 1; return true; });
    const event = current.press(preview);
    assert.equal(previewClosed, 1);
    assert.equal(modalClosed, 0);
    assert.equal(event.defaultPrevented, true);
    disposePreview();
    disposePreview();
    current.press(preview);
    assert.equal(modalClosed, 1);
    disposeModal();
    assert.equal(current.listeners.get("keydown")?.length, 0);
});

test("Esc边界：已处理、IME、重复和外部焦点不关闭预览，独立工作台也可关闭", () => {
    const current = harness();
    const preview = new FakeElement();
    let closed = 0;
    const dispose = installEscapeHandler(preview as unknown as HTMLElement, () => { closed += 1; return true; });
    for (const patch of [{ defaultPrevented: true }, { isComposing: true }, { keyCode: 229 }, { repeat: true }, { key: "Enter" }]) current.press(preview, patch);
    current.press(new FakeElement());
    assert.equal(closed, 0);
    current.press(preview);
    assert.equal(closed, 1);
    dispose();
});

test("原生Popover与宿主外部弹窗优先，不连带关闭预览或外层浮窗", () => {
    const current = harness();
    const modal = new FakeElement();
    const preview = new FakeElement(modal);
    let closed = 0;
    const disposeModal = installModalFocus(modal as unknown as HTMLElement, { onClose: () => { closed += 1; } });
    const disposePreview = installEscapeHandler(preview as unknown as HTMLElement, () => { closed += 1; return true; });
    modal.popoverOpen = true;
    preview.popoverOpen = true;
    assert.equal(current.press(preview).defaultPrevented, false);
    assert.equal(closed, 0);
    modal.popoverOpen = false;
    preview.popoverOpen = false;
    (globalThis.window as unknown as { siyuan: unknown }).siyuan = { dialogs: [{ element: new FakeElement() }] };
    assert.equal(current.press(preview).defaultPrevented, false);
    assert.equal(closed, 0);
    disposePreview();
    disposeModal();
});

test("嵌套Esc栈：内层子面板有局部状态时优先拦截，空闲返回false后逐层回退至外层弹窗", () => {
    const current = harness();
    const modal = new FakeElement();
    const outerPanel = new FakeElement(modal);
    const innerPanel = new FakeElement(outerPanel);
    let modalClosed = 0;
    let outerHandled = 0;
    let innerActive = true;
    let outerActive = true;
    const disposeModal = installModalFocus(modal as unknown as HTMLElement, { onClose: () => { modalClosed += 1; } });
    const disposeOuter = installEscapeHandler(outerPanel as unknown as HTMLElement, () => {
        if (!outerActive) return false;
        outerActive = false;
        outerHandled += 1;
        return true;
    });
    const disposeInner = installEscapeHandler(innerPanel as unknown as HTMLElement, () => {
        if (!innerActive) return false;
        innerActive = false;
        return true;
    });
    current.press(innerPanel);
    assert.equal(innerActive, false);
    assert.equal(outerHandled, 0);
    assert.equal(modalClosed, 0);

    current.press(innerPanel);
    assert.equal(outerHandled, 1);
    assert.equal(modalClosed, 0);

    current.press(innerPanel);
    assert.equal(modalClosed, 1);
    disposeInner();
    disposeOuter();
    disposeModal();
});

test("工作台弹窗只复用仍连接的实例，并且旧实例关闭回调不释放新实例", () => {
    type Handle = { dialog: { element: HTMLElement }; id: number };
    const elements: Array<{ isConnected: boolean; focusCount: number }> = [];
    const closeCallbacks: Array<() => void> = [];
    let creates = 0;
    const open = createDialogSingleton<string, Handle>((_args, onClose) => {
        const container = { focus() { elements.at(-1)!.focusCount += 1; } };
        const element = {
            isConnected: true,
            focusCount: 0,
            querySelector(selector: string) { return selector === ".b3-dialog__container" ? container : null; },
        };
        elements.push(element);
        closeCallbacks.push(onClose);
        return { dialog: { element: element as unknown as HTMLElement }, id: ++creates };
    });

    const first = open("first");
    assert.equal(open("duplicate"), first);
    assert.equal(creates, 1);
    assert.equal(elements[0].focusCount, 1);

    elements[0].isConnected = false;
    const second = open("second");
    assert.notEqual(second, first);
    assert.equal(creates, 2);
    closeCallbacks[0]();
    assert.equal(open("still-second"), second);
    assert.equal(creates, 2);

    closeCallbacks[1]();
    const third = open("after-close");
    assert.notEqual(third, second);
    assert.equal(creates, 3);
});

test("工作台各入口共用插件级单例且Dock不再用固定延迟解锁", () => {
    const index = read("src/index.ts");
    const dock = read("src/ui/DockPanel.svelte");
    assert.match(index, /createDialogSingleton\([\s\S]*?callback: onClose/);
    assert.match(index, /openWorkbenchPopup\(initialPreviewId\?: string\): void\s*\{\s*this\.openWorkbenchPopupSingleton\(initialPreviewId\)/);
    assert.doesNotMatch(dock, /popupOpen|setTimeout\(\(\) => \(popupOpen = false\)/);
});

test("FormattingDialog支持window级别Escape关闭与快捷键支持（T-3390）", () => {
    const src = read("src/ui/FormattingDialog.svelte");
    assert.match(src, /<svelte:window\s+onkeydown=\{handleKeydown\}\s*\/>/);
    assert.match(src, /event\.key === "Escape" && !busy/);
    assert.match(src, /event\.ctrlKey \|\| event\.metaKey/);
});

test("OnboardingDialog与MigrateDialog支持window级别Escape与状态守卫闭环（T-3408）", () => {
    const onboarding = read("src/ui/OnboardingDialog.svelte");
    assert.match(onboarding, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(onboarding, /if \(event\.key === "Escape"\) \{[\s\S]*?if \(actionBusy \|\| scanning\) return;[\s\S]*?event\.preventDefault\(\);[\s\S]*?continueLater\(\);/);

    const migrate = read("src/ui/MigrateDialog.svelte");
    assert.match(migrate, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(migrate, /if \(event\.key === "Escape"\) \{[\s\S]*?if \(phase === "running" \|\| discardBusy \|\| Boolean\(rowBusyId\)\) return;/);
    assert.match(migrate, /if \(editingRowId\) \{[\s\S]*?editingRowId = "";[\s\S]*?return;[\s\S]*?\}/);
    assert.match(migrate, /if \(confirmingDiscard\) \{[\s\S]*?void cancelDiscardConfirmation\(\);[\s\S]*?return;[\s\S]*?\}/);
    assert.match(migrate, /onClose\(\);/);
    assert.match(migrate, /else if \(event\.key === "Escape"\) \{ event\.preventDefault\(\); event\.stopPropagation\(\); editingRowId = ""; \}/);
});

test("ImportDialog支持window级别Escape分级拦截与状态守卫闭环（T-3409）", () => {
    const importDialog = read("src/ui/ImportDialog.svelte");
    assert.match(importDialog, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(importDialog, /if \(event\.key === "Escape"\) \{[\s\S]*?if \(phase === "importing" \|\| busy \|\| stopping \|\| progressLoading\) return;/);
    assert.match(importDialog, /if \(discardConfirmed \|\| forceResetConfirmed \|\| resumeConfirmed \|\| importConfirmed\) \{[\s\S]*?discardConfirmed = false;[\s\S]*?return;[\s\S]*?\}/);
    assert.match(importDialog, /onClose\(\);/);
});

test("BackupPanel与FlashcardRecoveryPanel支持window级别Escape分级撤销与忙碌守卫（T-3410）", () => {
    const backup = read("src/ui/BackupPanel.svelte");
    assert.match(backup, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(backup, /if \(busy === "export" \|\| busy === "restore" \|\| busy === "file"\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?return;/);
    assert.match(backup, /if \(busy === "preview"\) \{[\s\S]*?controller\?\.abort\(\);[\s\S]*?return;/);
    assert.match(backup, /if \(session\) \{[\s\S]*?reset\(\);[\s\S]*?return;/);

    const flashcardRecovery = read("src/ui/FlashcardRecoveryPanel.svelte");
    assert.match(flashcardRecovery, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(flashcardRecovery, /if \(event\.key === "Escape" && panelState === "busy"\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);/);
});

test("AiBatchPanel支持window级别Escape分级拦截与状态守卫（T-3411）", () => {
    const aiBatch = read("src/ui/AiBatchPanel.svelte");
    assert.match(aiBatch, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(aiBatch, /if \(event\.key === "Escape" && open\) \{[\s\S]*?if \(busy\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?return;/);
    assert.match(aiBatch, /if \(confirmed \|\| discardConfirmed\) \{[\s\S]*?confirmed = false;[\s\S]*?discardConfirmed = false;[\s\S]*?return;/);
    assert.match(aiBatch, /if \(preview\) \{[\s\S]*?preview = null;[\s\S]*?confirmed = false;[\s\S]*?return;/);
    assert.match(aiBatch, /close\(\);/);
});

test("SnapshotGovernance支持window级别Escape忙碌守卫（T-3412）", () => {
    const snapshot = read("src/ui/SnapshotGovernance.svelte");
    assert.match(snapshot, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(snapshot, /if \(event\.key === "Escape" && \(busy \|\| loading\)\) \{[\s\S]*?event\.preventDefault\(\);[\s\S]*?event\.stopPropagation\(\);/);
});

test("LibraryBatchBar支持批量条内部获焦时Escape快捷取消选择（T-3367）", () => {
    const batchBar = read("src/ui/LibraryBatchBar.svelte");
    assert.match(batchBar, /<svelte:window onkeydown=\{handleWindowKeydown\} \/>/);
    assert.match(batchBar, /if \(event\.key === "Escape" && !busy && selectedCount > 0\) \{/);
    assert.match(batchBar, /if \(barEl && document\.activeElement && barEl\.contains\(document\.activeElement\)\) \{/);
    assert.match(batchBar, /onClear\(\);/);
});

test("workbenchPopup consumeModalEscape：输入框/行内编辑优先消费 Esc，空闲时允许外层关闭", () => {
    const current = harness();
    const modal = new FakeElement();
    const panel = new FakeElement(modal);
    const searchInput = new FakeElement(panel);
    let searchValue = "query";
    let panelBlurCount = 0;

    const disposeHandler = installEscapeHandler(panel as unknown as HTMLElement, () => {
        if (searchValue) {
            searchValue = "";
            return true;
        }
        if ((globalThis.document as unknown as { activeElement: FakeElement }).activeElement === searchInput) {
            panelBlurCount += 1;
            (globalThis.document as unknown as { activeElement: FakeElement }).activeElement = modal;
            return true;
        }
        return false;
    });

    // 1. 搜索框有内容且获焦：consumeModalEscape 返回 "consume" 并清空搜索词
    (globalThis.document as unknown as { activeElement: FakeElement }).activeElement = searchInput;
    assert.equal(consumeModalEscape(modal as unknown as HTMLElement), "consume");
    assert.equal(searchValue, "");

    // 2. 搜索框已清空但仍获焦：consumeModalEscape 返回 "consume" 并退出聚焦
    assert.equal(consumeModalEscape(modal as unknown as HTMLElement), "consume");
    assert.equal(panelBlurCount, 1);

    // 3. 焦点已回到外层弹窗且无局部可撤销状态：返回 false 允许外层关闭
    assert.equal(consumeModalEscape(modal as unknown as HTMLElement), false);

    // 4. 外部宿主弹窗存在时返回 "external"，避免误关或阻断宿主
    (globalThis.window as unknown as { siyuan: unknown }).siyuan = { dialogs: [{ element: new FakeElement() }] };
    assert.equal(consumeModalEscape(modal as unknown as HTMLElement), "external");

    disposeHandler();
    assert.equal(current.listeners.get("keydown")?.length, 0);
});

test("跨 chunk Esc：共享注册表让 index 的 consumeModalEscape 看到 chunk 里的处理器（设置确认条回归）", async () => {
    const current = harness();
    const chunkCopy = await import("../src/libs/modal-focus.ts?copy=glean-chunk-regression");
    const indexCopy = await import("../src/libs/modal-focus.ts?copy=glean-index-regression");
    const rootEl = new FakeElement();
    let closed = 0;
    const registry = (globalThis as unknown as { __lvGleanEsc: unknown[] }).__lvGleanEsc;
    const before = registry.length;
    const dispose = chunkCopy.installEscapeHandler(rootEl as unknown as HTMLElement, () => { closed += 1; return true; });
    try {
        assert.equal(registry.length, before + 1, "chunk 注册的处理器必须写入共享注册表");
        assert.equal(indexCopy.consumeModalEscape(rootEl as unknown as HTMLElement), "consume", "index 侧的弹窗必须能消费 chunk 注册的局部 Esc");
        assert.equal(closed, 1);
    } finally {
        dispose();
        assert.equal(registry.length, before, "卸载后注册表必须回到安装前长度");
    }
    assert.equal(current.listeners.get("keydown")?.length, 0);
});
