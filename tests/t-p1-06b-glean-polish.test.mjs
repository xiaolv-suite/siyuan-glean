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
    assert.match(settings, /snapshotOnCapture:\s*false/, "默认仍为 false，由引导/首屏一键开启");
    assert.match(dock, /data-glean-snapshot-prompt/, "读库首屏快照开启提示");
    assert.match(dock, /enableSnapshotOnCapture/, "一键开启调用 updateSettings(snapshotOnCapture:true)");
    assert.match(dock, /snapshot\.enableOneClick/, "提示使用一键开启双语键");
    assert.match(dock, /data-glean-snapshot-badge/, "读库卡片显示离线快照角标");
    assert.match(reader, /context\.snapshot[\s\S]{0,200}snapshot\.badge/, "阅读器抬头显示离线快照角标");
    assert.equal(/snapshotOnCapture:\s*true/.test(settings.split("export const DEFAULT_SETTINGS")[1]?.split("ai:")[0] ?? ""), false, "不擅自把默认值改成 true");
});

test("T-P1-06b: URL 去参/微信规范化查重提示 + 三区确认弹窗", () => {
    const dock = read("src", "ui", "DockPanel.svelte");
    const store = read("src", "services", "clip-store.ts");
    assert.match(dock, /canonicalUrlKey/, "复用 canonicalUrlKey");
    assert.match(dock, /canonicalWechatUrlKey/, "复用 canonicalWechatUrlKey");
    assert.match(dock, /capture\.duplicateFound/, "重复提示文案");
    assert.match(dock, /capture\.openExisting/, "已收录直接打开按钮");
    assert.match(dock, /data-capture-section="source"/, "标题与来源区");
    assert.match(dock, /data-capture-section="meta"/, "标签与状态区");
    assert.match(dock, /data-capture-section="target"/, "目标路径与快照开关区");
    assert.match(dock, /captureTagsInput/, "标签输入");
    assert.match(dock, /captureStatusInput/, "状态选择");
    assert.match(dock, /defaultCaptureTargetPath/, "目标目录展示");
    assert.match(dock, /captureSnapshotInput/, "快照开关");
    assert.match(dock, /writeClipUserTags\(res\.docId, tags\)/, "标签经 clip-store 统一封装写入");
    assert.doesNotMatch(dock, /\b(?:setBlockAttrs|batchSetBlockAttrs)\b/, "DockPanel 不直触属性写端点");
    assert.match(dock, /data-glean-capture-target-path/, "目标路径展示区");
    assert.match(dock, /snapshotClip\(facade\.pluginInstance, res\.docId\)/, "收录后按开关生成快照");
    assert.match(dock, /captureUrlToTriage\(facade\.pluginInstance, facade\.settings, url, captureTitleInput\.trim\(\), capturePasteInput\)/, "保留原有收录主调用契约");
});

test("T-P1-06b: 今日拾遗视图按状态/主题分组渲染 + 双语键齐全", () => {
    const view = read("src", "ui", "ResurfaceView.svelte");
    const service = read("src", "services", "resurface-service.ts");
    assert.match(service, /export function groupSurfacePicks/, "服务导出分组纯函数");
    assert.match(view, /groupSurfacePicks\(picks, "status"\)/, "视图消费分组结果");
    assert.match(view, /data-glean-surf-group=\{group\.key\}/, "分组标题/容器");
    assert.match(view, /resurface\.groupCount/, "分组数量显示");
    const zh = JSON.parse(read("public", "i18n", "zh_CN.json"));
    const en = JSON.parse(read("public", "i18n", "en_US.json"));
    const keys = ["snapshot.badge", "snapshot.badgeTitle", "snapshot.enablePrompt", "snapshot.enableHint", "snapshot.enableOneClick", "snapshot.enabled", "snapshot.skip", "capture.sectionSource", "capture.sectionMeta", "capture.sectionTarget", "capture.titlePlaceholder", "capture.tagsPlaceholder", "capture.statusLabel", "capture.targetPathLabel", "capture.targetPathPlaceholder", "capture.targetSummary", "capture.snapshotToggle", "capture.duplicateFound", "capture.openExisting", "resurface.groupBy", "resurface.groupStatus", "resurface.groupTopic", "resurface.groupCount", "resurface.groupOther", "resurface.groupAria"];
    for (const key of keys) {
        assert.ok(Object.prototype.hasOwnProperty.call(zh, key), `zh_CN missing ${key}`);
        assert.ok(Object.prototype.hasOwnProperty.call(en, key), `en_US missing ${key}`);
    }
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort(), "双语键集严格一致");
});
