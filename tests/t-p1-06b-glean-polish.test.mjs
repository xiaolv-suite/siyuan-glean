import assert from "node:assert/strict";
import test from "node:test";
import { registerHooks } from "node:module";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier === "./index-store" && context.parentURL?.endsWith("/src/services/resurface-service.ts")) {
            return { url: "glean-tp106b:index-store", shortCircuit: true };
        }
        if (specifier === "./clip-store" && context.parentURL?.endsWith("/src/services/resurface-service.ts")) {
            return { url: "glean-tp106b:clip-store", shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-tp106b:index-store") return { format: "module", source: "export const loadIndex = async () => ({ clips: {}, candidates: {} });", shortCircuit: true };
        if (url === "glean-tp106b:clip-store") return { format: "module", source: "export const withClipEditQueue = (_p, _id, fn) => fn(async () => ({ indexSyncFailed: false })); export const readClip = async () => ({}); export const writeClip = async () => ({ indexSyncFailed: false });", shortCircuit: true };
        return nextLoad(url, context);
    },
});

const { groupSurfacePicks } = await import("../src/services/resurface-service.ts");
const read = (...parts) => readFileSync(resolve(import.meta.dirname, "..", ...parts), "utf8");

function pick(id, status, aiTags = []) {
    return {
        item: {id, title: id, status, priority: 3, time: "", aiTags, lastSurfaced: "", pinned: "", summary: "", contentType: "local", url: "", site: "", author: "", minutes: 0},
        reasons: [],
    };
}

test("T-P1-06b: 每日返场多篇支持按状态与主题轻量分组", () => {
    const picks = [pick("a", "later", ["效率"]), pick("b", "inbox", ["效率"]), pick("c", "inbox", [])];
    const byStatus = groupSurfacePicks(picks, "status");
    assert.deepEqual(byStatus.map((g) => g.key), ["status:inbox", "status:later"]);
    assert.deepEqual(byStatus[0].picks.map((p) => p.item.id), ["b", "c"]);
    assert.deepEqual(byStatus[1].picks.map((p) => p.item.id), ["a"]);
    const byTopic = groupSurfacePicks(picks, "topic");
    assert.equal(byTopic[0].key, "topic:效率");
    assert.equal(byTopic[0].picks.length, 2);
    assert.equal(byTopic.some((g) => g.key === "topic:__other"), true);
    assert.deepEqual(groupSurfacePicks([], "status"), []);
});

test("T-P1-06b: 离线快照引导 + 读库/阅读器角标接线守门", () => {
    const dock = read("src", "ui", "DockPanel.svelte");
    const reader = read("src", "ui", "ReaderTab.svelte");
    const settings = read("src", "services", "settings.ts");
    const indexSrc = read("src", "index.ts");
    assert.match(settings, /snapshotOnCapture:\s*false/, "默认仍为 false，由读库首屏一键开启");
    assert.match(dock, /du/, "读库首屏快照提示挂载");
    assert.match(indexSrc, /gleanSnapshotPrompt/, "读库首屏快照开启提示");
    assert.match(indexSrc, /enableSnapshotOnCapture/, "一键开启设置");
    assert.match(indexSrc, /sn\.p/, "提示使用双语键");
    assert.match(indexSrc, /sn\.b/, "角标文案使用双语键");
    assert.match(dock, /data-glean-snapshot-badge/, "读库卡片显示离线快照角标");
    assert.match(reader, /context\.snapshot[\s\S]{0,200}sn\.b/, "阅读器抬头显示离线快照角标");
    assert.match(indexSrc, /enableSnapshotOnCapture\(\)/, "主包提供一键开启夹具");
    assert.equal(/snapshotOnCapture:\s*true/.test(settings.split("export const DEFAULT_SETTINGS")[1]?.split("ai:")[0] ?? ""), false, "不擅自把默认值改成 true");
});

test("T-P1-06b: URL 去参/微信规范化查重提示 + 三区确认弹窗", () => {
    const dock = read("src", "ui", "DockPanel.svelte");
    const indexSrc = read("src", "index.ts");
    assert.match(indexSrc, /canonicalUrlKey/, "复用 canonicalUrlKey");
    assert.match(indexSrc, /canonicalWechatUrlKey/, "复用 canonicalWechatUrlKey");
    assert.match(indexSrc, /capture\.duplicateFound/, "重复提示文案");
    assert.match(indexSrc, /capture\.openExisting/, "已收录直接打开按钮");
    assert.match(indexSrc, /nd/, "统一重复提示卡片");
    assert.match(dock, /notifyDuplicate/, "收录弹窗/候选复用查重提示");
    assert.match(dock, /fd/, "输入 URL 即时查重调用主包夹具");
    assert.match(dock, /data-capture-section="source"/, "标题与来源区");
    assert.match(dock, /data-capture-extras/, "扩展区挂载点");
    assert.match(dock, /du\?\.\(captureModalEl\)/, "打开弹窗时挂载三区扩展");
    assert.match(indexSrc, /du\(node/, "主包构建三区扩展");
    assert.match(indexSrc, /cp\.s/, "主包填充来源区标题");
    assert.match(indexSrc, /dataset\.captureSection = name/, "主包生成 capture-section 语义标记");
    assert.match(indexSrc, /section\("meta"/, "标签与状态区");
    assert.match(indexSrc, /section\("target"/, "目标路径与快照开关区");
    assert.match(indexSrc, /gleanCaptureTargetPath/, "目标路径展示区");
    assert.match(dock, /ao/, "收录选项统一交主包落地（状态/标签/快照）");
    assert.match(indexSrc, /writeClipUserTags/, "标签经 clip-store 统一封装写入");
    assert.match(indexSrc, /applyCaptureOptions/, "状态/标签/快照落地");
    assert.doesNotMatch(dock, /\b(?:setBlockAttrs|batchSetBlockAttrs)\b/, "DockPanel 不直触属性写端点");
    assert.match(dock, /captureUrlToTriage\(facade\.pluginInstance, facade\.settings, url, captureTitleInput\.trim\(\), capturePasteInput\)/, "保留原有收录主调用契约");
    assert.match(dock, /bind:value=\{capturePasteInput\}/, "保留粘贴全文兜底");
});

test("T-P1-06b: 今日拾遗视图按状态分组摘要展示 + 双语键齐全", () => {
    const view = read("src", "ui", "ResurfaceView.svelte");
    const service = read("src", "services", "resurface-service.ts");
    const indexSrc = read("src", "index.ts");
    assert.match(service, /export \{ groupSurfacePicks/, "服务再导出分组纯函数");
    assert.match(read("src", "domain", "surface-groups.ts"), /export function groupSurfacePicks/, "领域层分组纯函数");
    assert.match(indexSrc, /sg\(picks: any\[\]/, "主包提供分组摘要");
    assert.match(indexSrc, /groupSurfacePicks\(picks, mode\)\.map/, "分组摘要按状态/主题生成");
    assert.match(view, /sg\?\.\(picks, "status"\)/, "视图消费分组摘要");
    assert.match(view, /· \{\(facade\.pluginInstance as any\)\.sg\(picks, "status"\)\}/, "分组摘要展示");
    const zh = JSON.parse(read("public", "i18n", "zh_CN.json"));
    const en = JSON.parse(read("public", "i18n", "en_US.json"));
    const keys = ["sn.b", "sn.bt", "sn.p", "sn.a", "snapshot.enabled", "cp.s", "capture.sectionMeta", "capture.sectionTarget", "capture.statusLabel", "capture.statusAuto", "capture.targetSummary", "capture.snapshotToggle", "capture.duplicateFound", "capture.openExisting", "resurface.groupOther", "capture.tagsPlaceholder"];
    for (const key of keys) {
        assert.ok(Object.prototype.hasOwnProperty.call(zh, key), `zh_CN missing ${key}`);
        assert.ok(Object.prototype.hasOwnProperty.call(en, key), `en_US missing ${key}`);
    }
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), "双语键集严格一致");
});
