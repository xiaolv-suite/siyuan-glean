import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

/* GH6：3.8 宿主降级提示守门（导入剪藏 / 锚定写入横幅）。
   1. 3.8.x → 显示限制提示，文案取调用方 i18n；
   2. 3.9.0 → 不显示，行为与旧版本一致；
   3. 相邻版本（3.80 / 4.0）不误命中。 */
registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "siyuan") return { url: "glean-gh6-degraded38:siyuan", shortCircuit: true };
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-gh6-degraded38:siyuan") {
            return {
                format: "module",
                source: "export const fetchSyncPost = (...args) => globalThis.__gleanEncPost(...args); export const getFrontend = () => 'desktop';",
                shortCircuit: true,
            };
        }
        return nextLoad(url, context);
    },
});

const { isKernel38Host, kernel38WriteBanner } = await import("../src/services/encrypted-notebook.ts");

const LOCALIZED = "本仓 i18n 的 3.8 提示文案";

test("GH6 3.8 host: banner shows degraded_3_8 with i18n text", () => {
    globalThis.siyuan = { config: { system: { kernelVersion: "3.8.5" } } };
    try {
        assert.equal(isKernel38Host(), true);
        const banner = kernel38WriteBanner({ action: "导入剪藏" }, LOCALIZED);
        assert.equal(banner.show, true);
        assert.deepEqual(banner.reasons, ["degraded_3_8"]);
        assert.equal(banner.text, LOCALIZED);
    } finally {
        delete globalThis.siyuan;
    }
});

test("GH6 3.9 host: banner hidden and behaviour unchanged", () => {
    globalThis.siyuan = { config: { system: { kernelVersion: "3.9.0" } } };
    try {
        assert.equal(isKernel38Host(), false);
        const banner = kernel38WriteBanner({ action: "导入剪藏" }, LOCALIZED);
        assert.equal(banner.show, false);
        assert.equal(banner.text, "");
        assert.deepEqual(banner.reasons, []);
    } finally {
        delete globalThis.siyuan;
    }
});

test("GH6 adjacent versions are not treated as 3.8", () => {
    for (const version of ["3.80.1", "4.0.0", "", "12.8.0"]) {
        globalThis.siyuan = { config: { system: { kernelVersion: version } } };
        try {
            assert.equal(isKernel38Host(), false, version);
        } finally {
            delete globalThis.siyuan;
        }
    }
});
