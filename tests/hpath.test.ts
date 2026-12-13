import test from "node:test";
import assert from "node:assert/strict";

const { docTitleFromHPath, joinHPath, parentHPath, splitHPath } = await import("../src/domain/hpath.ts");
const { sanitizeRootPrefix } = await import("../src/domain/path-sanitize.ts");
const { isInternalDocument } = await import("../src/domain/candidate-policy.ts");

test("hpath 切分：标题内的 `\\/` 是字面斜杠，不是目录分隔符", () => {
    assert.deepEqual(splitHPath("/阅读/技术/A\\/B 入门"), ["阅读", "技术", "A/B 入门"]);
    assert.deepEqual(splitHPath("/阅读/A\\/B/子页"), ["阅读", "A/B", "子页"]);
    // 未转义的历史数据保持原行为
    assert.deepEqual(splitHPath("/阅读/技术/普通标题"), ["阅读", "技术", "普通标题"]);
    assert.deepEqual(splitHPath(""), []);
    assert.deepEqual(splitHPath("/"), []);
});

test("hpath 标题与父目录：3.9 含 `/` 的标题不被劈断", () => {
    assert.equal(docTitleFromHPath("/阅读/技术/A\\/B 入门"), "A/B 入门");
    assert.equal(docTitleFromHPath("/阅读/A\\/B/子页"), "子页");
    assert.equal(docTitleFromHPath(undefined, "兜底"), "兜底");
    // 父目录取整段回退：`A/B 入门` 的父目录是 `/阅读/技术`，不是 `/阅读/技术/A`
    assert.equal(parentHPath("/阅读/技术/A\\/B 入门"), "/阅读/技术");
    assert.equal(parentHPath("/顶层文档"), "");
    // 父目录里的 `/` 也按转义还原后再编码
    assert.equal(parentHPath("/阅读/A\\/B/子页"), "/阅读/A\\/B");
    assert.equal(joinHPath(["阅读", "A/B"]), "/阅读/A\\/B");
    assert.equal(joinHPath([]), "/");
});

test("根前缀清洗复用同一套 hpath 语义：不把标题内的斜杠当目录", () => {
    assert.equal(sanitizeRootPrefix("/阅读/技术/A\\/B 入门"), "/阅读/技术/A\\/B 入门");
    assert.equal(sanitizeRootPrefix("/阅读/../技术"), "/阅读/技术");
});

test("内部文档识别：含 `/` 的标题不会被误判为内部目录", () => {
    assert.equal(isInternalDocument({ title: "A/B 入门", hpath: "/阅读/技术/A\\/B 入门" }), false);
    assert.equal(isInternalDocument({ title: "拾遗卡片", hpath: "/拾遗卡片" }), true);
    assert.equal(isInternalDocument({ title: "普通标题", hpath: "/阅读/读库周报/普通标题" }), true);
});
