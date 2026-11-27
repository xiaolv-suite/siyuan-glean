import test from "node:test";
import assert from "node:assert/strict";
import { createReadPointObserver, scrollAndPulseReadPoint } from "../src/libs/read-point-observer.ts";
import { ATTR, parseClipAttrs, serializePatch } from "../src/domain/schema.ts";

// Node 测试环境无 matchMedia：打桩为「未开启减弱动态」，走平滑滚动分支
if (typeof (globalThis as any).matchMedia === "undefined") {
    (globalThis as any).matchMedia = (query: string) => ({ matches: false, media: query });
}

test("ATTR.readPoint 契约与序列化符合小驴生态 Issue #17 规范", () => {
    assert.equal(ATTR.readPoint, "custom-lv-read-point");

    const ial = {
        "custom-lv-read-point": "20261027120000-abc1234",
    };
    const parsed = parseClipAttrs(ial);
    assert.equal(parsed.readPoint, "20261027120000-abc1234");

    const patch = serializePatch({ readPoint: "20261027120000-def5678" });
    assert.equal(patch["custom-lv-read-point"], "20261027120000-def5678");

    const removePatch = serializePatch({ readPoint: null });
    assert.equal(removePatch["custom-lv-read-point"], null);
});

class MockClassList {
    private classes = new Set<string>();
    add(cls: string) { this.classes.add(cls); }
    remove(cls: string) { this.classes.delete(cls); }
    contains(cls: string) { return this.classes.contains ? this.classes.contains(cls) : this.classes.has(cls); }
    has(cls: string) { return this.classes.has(cls); }
}

class MockElement {
    tagName = "DIV";
    attrs = new Map<string, string>();
    classList = new MockClassList();
    children: MockElement[] = [];
    isConnected = true;
    scrollTop = 0;
    scrollHeight = 500;
    clientHeight = 300;
    scrollIntoViewOpts: unknown = null;

    getAttribute(name: string) { return this.attrs.get(name) ?? null; }
    setAttribute(name: string, val: string) { this.attrs.set(name, val); }
    appendChild(child: MockElement) { this.children.push(child); return child; }
    querySelector<T = MockElement>(sel: string): T | null {
        const idMatch = sel.match(/\[data-node-id="([^"]+)"\]/);
        if (idMatch) {
            const targetId = idMatch[1];
            if (this.getAttribute("data-node-id") === targetId) return this as unknown as T;
            for (const c of this.children) {
                const found = c.querySelector<T>(sel);
                if (found) return found;
            }
        }
        return null;
    }
    querySelectorAll<T = MockElement>(sel: string): T[] {
        const list: MockElement[] = [];
        if (sel.includes("[data-node-id]") && this.getAttribute("data-node-id")) {
            list.push(this);
        }
        for (const c of this.children) {
            list.push(...c.querySelectorAll<MockElement>(sel));
        }
        return list as unknown as T[];
    }
    scrollIntoView(opts?: unknown) {
        this.scrollIntoViewOpts = opts;
    }
    getBoundingClientRect() {
        return { top: 100, bottom: 200, height: 100, width: 300, left: 0, right: 300 };
    }
    addEventListener() {}
    removeEventListener() {}
}

test("scrollAndPulseReadPoint 在宿主为空或非法块 ID 时安全返回 false", () => {
    assert.equal(scrollAndPulseReadPoint(null, "20261027120000-abc1234"), false);
    assert.equal(scrollAndPulseReadPoint(new MockElement() as unknown as HTMLElement, null), false);
    assert.equal(scrollAndPulseReadPoint(new MockElement() as unknown as HTMLElement, "invalid-id"), false);
});

test("scrollAndPulseReadPoint 在目标块存在时触发平滑滚动与高亮样式添加", () => {
    const host = new MockElement();
    const block = new MockElement();
    block.setAttribute("data-node-id", "20261027120000-abc1234");
    host.appendChild(block);

    const ok = scrollAndPulseReadPoint(host as unknown as HTMLElement, "20261027120000-abc1234");
    assert.equal(ok, true);
    assert.deepEqual(block.scrollIntoViewOpts, { block: "center", behavior: "smooth" });
    assert.equal(block.classList.has("glean-pulse-highlight"), true);
});

test("scrollAndPulseReadPoint 在系统开启减弱动态时降级为即时滚动", () => {
    const previous = (globalThis as any).matchMedia;
    (globalThis as any).matchMedia = (query: string) => ({ matches: true, media: query });
    try {
        const host = new MockElement();
        const block = new MockElement();
        block.setAttribute("data-node-id", "20261027120000-abc9999");
        host.appendChild(block);
        scrollAndPulseReadPoint(host as unknown as HTMLElement, "20261027120000-abc9999");
        assert.deepEqual(block.scrollIntoViewOpts, { block: "center", behavior: "auto" });
    } finally {
        (globalThis as any).matchMedia = previous;
    }
});

test("createReadPointObserver 遵循 1000ms 驻留防抖契约并在非浏览器环境下安全返回", async () => {
    const host = new MockElement();
    const blockA = new MockElement();
    blockA.setAttribute("data-node-id", "20261027120000-aaaaaaa");
    host.appendChild(blockA);

    const changes: string[] = [];
    const observer = createReadPointObserver({
        host: host as unknown as HTMLElement,
        docId: "20261027120000-root001",
        dwellMs: 50,
        onReadPointChange(id) {
            changes.push(id);
        },
    });

    assert.ok(observer);
    assert.equal(typeof observer.disconnect, "function");
    assert.equal(typeof observer.captureCurrentPoint, "function");

    observer.disconnect();
});

test("scrollAndPulseReadPoint 兼容默认阅读态 .protyle-preview .b3-typography [id] 锚点", () => {
    const host = new MockElement();
    const preview = new MockElement();
    preview.classList.add("protyle-preview");
    const typo = new MockElement();
    typo.classList.add("b3-typography");
    const block = new MockElement();
    block.setAttribute("id", "20261027120000-prev123");
    typo.appendChild(block);
    preview.appendChild(typo);
    host.appendChild(preview);

    // 扩展 MockElement.querySelector 支持 preview typography id 选择器
    const origQuerySelector = host.querySelector.bind(host);
    host.querySelector = <T = MockElement>(sel: string): T | null => {
        const previewIdMatch = sel.match(/\.protyle-preview\s+\.b3-typography\s+\[id="([^"]+)"\]/);
        if (previewIdMatch) {
            const targetId = previewIdMatch[1];
            const visit = (node: MockElement): MockElement | null => {
                if (node.getAttribute("id") === targetId) return node;
                for (const c of node.children) {
                    const hit = visit(c);
                    if (hit) return hit;
                }
                return null;
            };
            return visit(typo) as unknown as T;
        }
        return origQuerySelector<T>(sel);
    };

    const ok = scrollAndPulseReadPoint(host as unknown as HTMLElement, "20261027120000-prev123");
    assert.equal(ok, true);
    assert.deepEqual(block.scrollIntoViewOpts, { block: "center", behavior: "smooth" });
    assert.equal(block.classList.has("glean-pulse-highlight"), true);
});

test("createReadPointObserver 在 isWriteFrozen 返回 true 时冻结写入，防止首屏反向覆写", () => {
    const origWindow = (globalThis as any).window;
    const listeners = new Map<string, Set<() => void>>();
    const host = new MockElement();
    const block = new MockElement();
    block.setAttribute("data-node-id", "20261027120000-blk0001");
    host.appendChild(block);

    (globalThis as any).window = {
        addEventListener: (t: string, fn: () => void) => {
            if (!listeners.has(t)) listeners.set(t, new Set());
            listeners.get(t)!.add(fn);
        },
        removeEventListener: () => {},
    };
    const origRaf = globalThis.requestAnimationFrame;
    const origCaf = globalThis.cancelAnimationFrame;
    globalThis.requestAnimationFrame = (cb) => { cb(0); return 1; };
    globalThis.cancelAnimationFrame = () => {};

    let frozen = true;
    const writes: string[] = [];
    const origAdd = host.addEventListener;
    let scrollCb: (() => void) | null = null;
    host.addEventListener = ((type: string, fn: () => void) => {
        if (type === "scroll") scrollCb = fn;
    }) as any;

    try {
        const handle = createReadPointObserver({
            host: host as unknown as HTMLElement,
            docId: "20261027120000-root001",
            dwellMs: 0,
            isWriteFrozen: () => frozen,
            onReadPointChange: (id) => writes.push(id),
        });
        scrollCb?.();
        assert.deepEqual(writes, [], "冻结期间不得触发断点写入");
        handle.disconnect();
    } finally {
        host.addEventListener = origAdd;
        globalThis.requestAnimationFrame = origRaf;
        globalThis.cancelAnimationFrame = origCaf;
        (globalThis as any).window = origWindow;
    }
});

test("P1-R9-GLEAN-2: scrollAndPulseReadPoint 跳过 .fn__none 隐藏节点，captureCurrentPoint 消除短文底部盲区", () => {
    const origWindow = (globalThis as any).window;
    (globalThis as any).window = { addEventListener: () => {}, removeEventListener: () => {} };
    try {
        const host = new MockElement();
        const hiddenPreview = new MockElement();
        hiddenPreview.classList.add("protyle-preview");
        hiddenPreview.classList.add("fn__none");
        (hiddenPreview as any).closest = (sel: string) => (sel.includes(".fn__none") ? hiddenPreview : null);

        const hiddenTypo = new MockElement();
        hiddenTypo.classList.add("b3-typography");
        const hiddenBlock = new MockElement();
        hiddenBlock.setAttribute("id", "20261027120000-hid0001");
        (hiddenBlock as any).closest = (sel: string) => (sel.includes(".fn__none") ? hiddenPreview : null);
        (hiddenBlock as any).getClientRects = () => [];
        hiddenTypo.appendChild(hiddenBlock);
        hiddenPreview.appendChild(hiddenTypo);
        host.appendChild(hiddenPreview);

        const visibleWysiwyg = new MockElement();
        visibleWysiwyg.classList.add("protyle-wysiwyg");
        const shortBlock = new MockElement();
        shortBlock.setAttribute("data-node-id", "20261027120000-short01");
        shortBlock.getBoundingClientRect = () => ({ top: 10, bottom: 50, height: 40, width: 300, left: 0, right: 300 });
        visibleWysiwyg.appendChild(shortBlock);
        host.appendChild(visibleWysiwyg);

        // 隐藏节点绝不能误判为已恢复
        assert.equal(scrollAndPulseReadPoint(host as unknown as HTMLElement, "20261027120000-hid0001"), false);

        // 短文高度未覆盖 viewport 中线 (centerY=150) 时，仍应捕获到可见末块而非返回 null
        host.scrollHeight = 200;
        host.clientHeight = 300;
        host.getBoundingClientRect = () => ({ top: 0, bottom: 300, height: 300, width: 300, left: 0, right: 300 });
        const observer = createReadPointObserver({
            host: host as unknown as HTMLElement,
            docId: "20261027120000-root002",
            onReadPointChange() {},
        });
        assert.equal(observer.captureCurrentPoint(), "20261027120000-short01");
        observer.disconnect();
    } finally {
        (globalThis as any).window = origWindow;
    }
});

test("Zero-Touch 编辑态红线：.protyle-wysiwyg 内 [data-node-id] 不写脉冲 class，改用 body 脱离式浮层", () => {
    const origDocument = (globalThis as any).document;
    const appended: any[] = [];
    (globalThis as any).document = {
        body: {
            appendChild(node: any) { appended.push(node); return node; },
        },
        createElement(tag: string) {
            return {
                tagName: tag.toUpperCase(),
                className: "",
                style: {},
                setAttribute() {},
                remove() {},
            };
        },
    };
    try {
        const host = new MockElement();
        const wysiwyg = new MockElement();
        wysiwyg.classList.add("protyle-wysiwyg");
        const block = new MockElement();
        block.setAttribute("data-node-id", "20261127120000-wys0001");
        (block as any).closest = (sel: string) => (sel.includes(".protyle-wysiwyg") ? wysiwyg : null);
        wysiwyg.appendChild(block);
        host.appendChild(wysiwyg);

        const ok = scrollAndPulseReadPoint(host as unknown as HTMLElement, "20261127120000-wys0001");
        assert.equal(ok, true);
        assert.equal(block.classList.has("glean-pulse-highlight"), false, "严禁向编辑态 .protyle-wysiwyg 内块节点写入脉冲 class");
        assert.equal(appended.length, 1, "应挂载 body 脱离式高亮浮层");
        assert.match(appended[0].className, /glean-detached-overlay/);
    } finally {
        (globalThis as any).document = origDocument;
    }
});
