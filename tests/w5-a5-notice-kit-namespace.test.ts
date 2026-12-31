/**
 * W5-A5 nightly 回归（12.70）：路径 C 把主包里的 lv-notice-kit 具名投影到 __lvGleanNoticeKit，
 * 懒分包通过 vite externalize 读取该对象。任何 chunks 实际使用的导出缺失都会在真实运行期抛
 * `Cannot read properties of undefined`（如 reader-tab 保存批注时 lvNotify.capsule）。
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const indexSrc = readFileSync(resolve(root, "src/index.ts"), "utf8");
const namespaceMatch = indexSrc.match(/const lvNoticeKitNamespace = \{([\s\S]*?)\n\};/);
assert.ok(namespaceMatch, "src/index.ts 必须声明 lvNoticeKitNamespace");

const REQUIRED_CHUNK_EXPORTS = [
    "LvAiPolicyBlockedError",
    "assertLvAiChannelAllowed",
    "buildXiaolvLifeLogAttrs",
    "ensureXiaolvDiaryZone",
    "findOrCreateTodayDailyNoteDocId",
    "findTodayDailyNoteProbe",
    "getLvEcosystemToggles",
    "installLvNoticeRuntime",
    "isNativeDockVisible",
    "lvActivity",
    "lvAi",
    "lvEcosystem",
    "lvLaunchpad",
    "lvNotify",
    "lvSnapshotVault",
    "lvSurfaceStack",
    "mountLvAiThinkingCard",
    "resolveDailyNotebookId",
    "resolveLvAiDestinationLabel",
    "safeDocTitleFromHPath",
    "showDocTreeNativeMenu",
    "toggleNativeDock",
    "withDailyNoteLock",
    "withDocLock",
    "withLvAiWait",
];

test("W5-A5 路径 C：__lvGleanNoticeKit 覆盖懒分包实际使用的全部 lv-notice-kit 导出", () => {
    const body = namespaceMatch[1];
    const keys = new Set(
        body
            .split(",")
            .map((part) => part.replace(/\/\/.*$/gm, "").trim())
            .filter((part) => /^[A-Za-z_$][\w$]*$/.test(part)),
    );
    for (const key of REQUIRED_CHUNK_EXPORTS) {
        assert.ok(keys.has(key), `lvNoticeKitNamespace 缺少懒分包 keys: ${key}`);
    }
});
