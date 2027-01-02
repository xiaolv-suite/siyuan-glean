import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";

const ROOT = resolve(import.meta.dirname, "..");
const read = (...parts) => readFileSync(resolve(ROOT, ...parts), "utf8");

registerHooks({
    resolve(specifier, context, nextResolve) {
        const parent = context.parentURL || "";
        if (parent.endsWith("/src/services/link-clip-service.ts")) {
            if (specifier === "./clip-store") return { url: "glean-tp113:clip-store", shortCircuit: true };
            if (specifier === "../api/client") return { url: "glean-tp113:api-client", shortCircuit: true };
            if (specifier === "./encrypted-notebook") return { url: "glean-tp113:encrypted", shortCircuit: true };
        }
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
    load(url, context, nextLoad) {
        if (url === "glean-tp113:clip-store") return { format: "module", source: `
            export const findClipUrlConflict = async () => globalThis.__tp113Conflict || null;
            export const captureDocument = async (plugin, id, options) => {
                globalThis.__tp113CaptureCalls = globalThis.__tp113CaptureCalls || [];
                globalThis.__tp113CaptureCalls.push({ plugin, id, options });
                return globalThis.__tp113CaptureResult || { captured: true, attrs: {} };
            };
        `, shortCircuit: true };
        if (url === "glean-tp113:api-client") return { format: "module", source: `
            export const createDocWithMd = async (...args) => {
                globalThis.__tp113CreateCalls = globalThis.__tp113CreateCalls || [];
                globalThis.__tp113CreateCalls.push(args);
                return globalThis.__tp113DocId || "20260101120000-abcdefg";
            };
            export const isValidBlockId = (v) => typeof v === "string" && /^\\d{14}-[0-9a-z]{7}$/.test(v);
            export const newClipRequestId = () => "20260101120000-abcdefg";
        `, shortCircuit: true };
        if (url === "glean-tp113:encrypted") return { format: "module", source: `
            export class EncryptedNotebookError extends Error { constructor(name, message) { super(message || "encrypted"); this.name = "EncryptedNotebookError"; } }
            export const assertNotebookWritable = async () => { if (globalThis.__tp113Encrypted) throw new EncryptedNotebookError("加密本"); };
            export const assertAssetPathWritable = async () => { globalThis.__tp113AssetGates = (globalThis.__tp113AssetGates || 0) + 1; };
        `, shortCircuit: true };
        return nextLoad(url, context);
    },
});

const domain = await import("../src/domain/link-clip.ts");
const { validateExternalClipUrl, parseGenericHtml, parseWechatArticleHtml, parseBilibiliVideoPayload, parseBilibiliColumnHtml, htmlToMarkdown, buildLinkClipMarkdown, buildLinkClipDocumentPath, LinkClipError, previewExcerpt } = domain;
const { forwardProxy } = await import("../src/api/forward-proxy.ts");
const { uploadAssetBytes } = await import("../src/api/asset-upload.ts");
const { previewLinkClip, saveLinkClip } = await import("../src/services/link-clip-service.ts");

const envelope = (data) => ({ json: async () => ({ code: 0, msg: "", data }) });
const proxyOk = (body, extra = {}) => envelope({ status: 200, body: typeof body === "string" ? body : JSON.stringify(body), contentType: "text/html; charset=utf-8", header: {}, ...extra });
const resetGlobals = () => {
    for (const key of ["__tp113Conflict", "__tp113CaptureCalls", "__tp113CreateCalls", "__tp113Encrypted", "__tp113AssetGates", "__tp113DocId", "__tp113CaptureResult"]) delete globalThis[key];
};

test("T-P1-13: SSRF 出站守卫仅允许公网 http/https", () => {
    for (const raw of ["http://127.0.0.1/a", "http://localhost/x", "http://192.168.1.5", "http://10.0.0.1", "http://172.16.0.9", "http://169.254.169.254/latest", "http://[::1]/", "file:///etc/passwd", "javascript:alert(1)", "https://user:pass@example.com/"]) {
        const result = validateExternalClipUrl(raw);
        assert.equal(result.ok, false, raw);
    }
    const ok = validateExternalClipUrl("https://mp.weixin.qq.com/s/abc?utm_source=x");
    assert.equal(ok.ok, true);
    assert.match(ok.canonicalUrl, /mp\.weixin\.qq\.com/);
});

test("T-P1-13: 通用网页解析提取标题/作者/站点/正文与图片并剥离脚本", () => {
    const html = `<!doctype html><html><head>
      <title>页面标题 - 站点</title>
      <meta property="og:title" content="OG 标题" />
      <meta property="og:site_name" content="示例站点" />
      <meta name="author" content="张三" />
      <meta property="article:published_time" content="2027-01-01T08:00:00Z" />
      <meta property="og:description" content="文章摘要" />
      <meta property="og:image" content="https://cdn.example.com/cover.png" />
      </head><body><nav>导航</nav><article>
      <h1>正文大标题</h1><p>第一段 <strong>重点</strong> 内容，<a href="/rel">相对链接</a>。</p>
      <script>alert('xss')</script><div style="display:none">隐藏块</div>
      <p><img data-src="https://cdn.example.com/a.png" alt="图A" src="data:image/gif;base64,xx" /></p>
      <p>第二段内容，足够长以通过正文长度检测。</p></article><footer>页脚</footer></body></html>`;
    const preview = parseGenericHtml(html, "https://www.example.com/post/1");
    assert.equal(preview.title, "OG 标题");
    assert.equal(preview.author, "张三");
    assert.equal(preview.site, "示例站点");
    assert.equal(preview.platform, "generic");
    assert.equal(preview.publishedAt, "2027-01-01T08:00:00Z");
    assert.equal(preview.cover, "https://cdn.example.com/cover.png");
    assert.match(preview.markdown, /正文大标题/);
    assert.match(preview.markdown, /\*\*重点\*\*/);
    assert.match(preview.markdown, /\[相对链接\]\(https:\/\/www\.example\.com\/rel\)/);
    assert.match(preview.markdown, /!\[图A\]\(https:\/\/cdn\.example\.com\/a\.png\)/);
    assert.equal(preview.markdown.includes("alert('xss')"), false);
    assert.equal(preview.images.some((i) => i.url === "https://cdn.example.com/a.png"), true);
    assert.equal(preview.images.some((i) => i.url === "https://cdn.example.com/cover.png"), true);
    const md = htmlToMarkdown("<p>a</p><script>bad()</script><p>b</p>", "https://example.com");
    assert.equal(md.markdown.includes("bad()"), false);
    assert.match(previewExcerpt(preview), /文章摘要|正文/);
});

test("T-P1-13: 微信公众号解析（嵌套 #js_content / data-src / 作者 / 风控降级）", () => {
    const html = `<html><head><meta property="og:image" content="https://mmbiz.qpic.cn/cover.png" /></head><body>
      <h1 id="activity-name"> 公众号标题 </h1><a id="js_name"> 作者公众号 </a>
      <div id="js_content"><div><p>第一段正文内容用于测试。</p><div><p>嵌套第二段正文内容。</p></div><img data-src="https://mmbiz.qpic.cn/a.png" /></div></div>
      <em id="publish_time">2027-01-01</em><script>var ct = "1700000000";</script></body></html>`;
    const preview = parseWechatArticleHtml(html, "https://mp.weixin.qq.com/s/AbCdEf?utm_source=feed");
    assert.equal(preview.title, "公众号标题");
    assert.equal(preview.author, "作者公众号");
    assert.equal(preview.platform, "wechat");
    assert.equal(preview.site, "微信公众号");
    assert.match(preview.markdown, /第一段正文内容/);
    assert.match(preview.markdown, /嵌套第二段正文内容/);
    assert.match(preview.markdown, /!\[\]\(https:\/\/mmbiz\.qpic\.cn\/a\.png\)/);
    assert.equal(preview.images.some((i) => i.referer === "https://mp.weixin.qq.com/"), true);
    assert.equal(preview.url.includes("utm_source"), false);
    assert.throws(() => parseWechatArticleHtml("<html><body>环境异常 完成验证</body></html>", "https://mp.weixin.qq.com/s/x"), (err) => err instanceof LinkClipError && err.code === "challenge");
    assert.throws(() => parseWechatArticleHtml("<html><body><div id='js_content'></div></body></html>", "https://mp.weixin.qq.com/s/x"), (err) => err instanceof LinkClipError && err.code === "empty-content");
});

test("T-P1-13: B 站视频公开元信息与专栏解析", () => {
    const payload = {code: 0, data: {bvid: "BV1xx411c7mD", aid: 123, title: "测试视频", desc: "视频简介", duration: 125, pubdate: 1700000000, pic: "https://i0.hdslb.com/cover.jpg", owner: {name: "测试UP", mid: 42}, pages: [{page: 1, part: "P1 起", duration: 60}, {page: 2, part: "P2 承", duration: 65}]}};
    const video = parseBilibiliVideoPayload(payload, "https://www.bilibili.com/video/BV1xx411c7mD?p=2");
    assert.equal(video.title, "测试视频");
    assert.equal(video.author, "测试UP");
    assert.equal(video.platform, "bilibili-video");
    assert.equal(video.site, "哔哩哔哩");
    assert.match(video.markdown, /视频简介/);
    assert.match(video.markdown, /P2 承/);
    assert.match(video.markdown, /BV1xx411c7mD\?p=2/);
    assert.equal(video.images[0].url, "https://i0.hdslb.com/cover.jpg");
    assert.match(video.markdown, /2023-11-14/);
    assert.throws(() => parseBilibiliVideoPayload({code: -412, message: "risk"}, "https://www.bilibili.com/video/BV1xx411c7mD"), (err) => err instanceof LinkClipError && err.code === "challenge");
    const columnHtml = `<html><head><meta property="og:title" content="专栏标题"><meta name="author" content="专栏作者"><meta property="og:description" content="专栏摘要"></head><body><div class="opus-module-content"><p>专栏正文内容，足够长用于测试解析。</p><img src="https://i0.hdslb.com/col.png"></div></body></html>`;
    const column = parseBilibiliColumnHtml(columnHtml, "https://www.bilibili.com/read/cv123456");
    assert.equal(column.title, "专栏标题");
    assert.equal(column.author, "专栏作者");
    assert.equal(column.platform, "bilibili-column");
    assert.match(column.markdown, /专栏正文内容/);
    assert.equal(column.images.some((i) => i.url === "https://i0.hdslb.com/col.png"), true);
});

test("T-P1-13: forwardProxy 非阻塞 fetch + AbortSignal + base64 二进制 + 上游风控", async () => {
    const calls = [];
    const fetchImpl = async (url, init) => {
        calls.push({url, body: JSON.parse(init.body)});
        return envelope({status: 200, body: btoa("PNGDATA"), contentType: "image/png", header: {}});
    };
    const res = await forwardProxy("https://www.example.com/a", {fetchImpl, binary: true, headers: {Referer: "https://example.com/"}});
    assert.equal(calls[0].url, "/api/network/forwardProxy");
    assert.equal(calls[0].body.url, "https://www.example.com/a");
    assert.equal(calls[0].body.method, "GET");
    assert.equal(calls[0].body.responseEncoding, "base64");
    assert.deepEqual(Array.from(res.bytes), [80, 78, 71, 68, 65, 84, 65]);
    assert.equal(res.status, 200);
    await assert.rejects(() => forwardProxy("http://127.0.0.1/a", {fetchImpl}), (err) => err instanceof LinkClipError && err.code === "ssrf-blocked");
    assert.equal(calls.length, 1);
    await assert.rejects(() => forwardProxy("https://www.example.com/risk", {fetchImpl: async () => envelope({status: 412, body: "risk"})}), (err) => err instanceof LinkClipError && err.code === "challenge");
    const proxySrc = read("src", "api", "forward-proxy.ts");
    assert.equal(proxySrc.includes("fetchSyncPost"), false, "forwardProxy 严禁 fetchSyncPost");
    assert.match(proxySrc, /fetchImpl\(FORWARD_PROXY_ENDPOINT/);
});

test("T-P1-13: 资产上传 succMap 解析与失败透传", async () => {
    let capturedForm = null;
    const fetchImpl = async (url, init) => {
        assert.equal(url, "/api/asset/upload");
        capturedForm = init.body;
        return {json: async () => ({code: 0, data: {succMap: {"a.png": "assets/a.png"}}})};
    };
    const uploaded = await uploadAssetBytes(new Uint8Array([1, 2, 3]), "a.png", "image/png", {fetchImpl});
    assert.equal(uploaded.path, "assets/a.png");
    assert.equal(capturedForm.get("assetsPath"), "/assets/");
    await assert.rejects(() => uploadAssetBytes(new Uint8Array([1]), "b.png", "image/png", {fetchImpl: async () => ({json: async () => ({code: -1, msg: "denied"})})}), /denied/);
});

test("T-P1-13: 预览去重 / 短链解析 / 保存图片本地化 / 加密本拒绝 / 图片失败降级", async () => {
    resetGlobals();
    const wechatHtml = `<html><body><h1 id="activity-name">微信文章</h1><a id="js_name">作者</a><div id="js_content"><p>正文内容</p></div></body></html>`;
    const fetchImpl = async (url, init) => {
        if (url === "/api/network/forwardProxy") {
            const payload = JSON.parse(init.body);
            if (payload.url.startsWith("https://mp.weixin.qq.com/")) return proxyOk(wechatHtml);
            if (payload.url.startsWith("https://www.bilibili.com/")) return proxyOk(`<link rel="canonical" href="https://www.bilibili.com/video/BV1xx411c7mD">`);
            if (payload.url.startsWith("https://b23.tv/")) return proxyOk(`<link rel="canonical" href="https://www.bilibili.com/video/BV1xx411c7mD">`);
            if (payload.url.startsWith("https://api.bilibili.com/x/web-interface/view")) return proxyOk({code: 0, data: {bvid: "BV1xx411c7mD", title: "短链视频", owner: {name: "UP"}, pic: "https://i0.hdslb.com/c.jpg", pages: []}});
            if (payload.responseEncoding === "base64") return proxyOk(btoa("IMG"), {contentType: "image/png"});
        }
        if (url === "/api/asset/upload") {
            const file = init.body.get("file[]");
            return {json: async () => ({code: 0, data: {succMap: {[file.name]: `assets/${file.name}`}}})};
        }
        throw new Error(`unexpected ${url}`);
    };
    globalThis.__tp113Conflict = {id: "20260101120000-olddoc0", title: "旧文", hpath: "/旧文"};
    const previewRes = await previewLinkClip({}, "https://mp.weixin.qq.com/s/AbCdEf", {fetchImpl});
    assert.equal(previewRes.preview.title, "微信文章");
    assert.equal(previewRes.duplicate.id, "20260101120000-olddoc0");
    const shortRes = await previewLinkClip({}, "https://b23.tv/abc123", {fetchImpl});
    assert.equal(shortRes.preview.platform, "bilibili-video");
    assert.equal(shortRes.preview.title, "短链视频");

    resetGlobals();
    const preview = {...previewRes.preview, title: "测试标题", markdown: "<p>正文内容</p>", url: "https://mp.weixin.qq.com/s/AbCdEf", canonicalUrl: "https://mp.weixin.qq.com/s/AbCdEf", images: [{url: "https://mmbiz.qpic.cn/a.png", referer: "https://mp.weixin.qq.com/"}]};
    const result = await saveLinkClip({}, preview, {notebookId: "20260101120000-noteb00", folder: "/04-小驴拾遗/剪藏", includeImages: true}, {fetchImpl});
    assert.equal(result.docId, "20260101120000-abcdefg");
    assert.equal(result.imagesUploaded, 1);
    assert.equal(result.imagesFailed, 0);
    assert.equal(globalThis.__tp113AssetGates, 1);
    const createArgs = globalThis.__tp113CreateCalls[0];
    assert.equal(createArgs[0], "20260101120000-noteb00");
    assert.equal(createArgs[1], "/04-小驴拾遗/剪藏/测试标题");
    assert.match(createArgs[2], /assets\/link-clip-1\.png/);
    assert.match(createArgs[2], /原文链接/);
    const capture = globalThis.__tp113CaptureCalls[0];
    assert.equal(capture.id, "20260101120000-abcdefg");
    assert.equal(capture.options.url, preview.url);
    assert.equal(capture.options.contentType, "fulltext");
    assert.equal(capture.options.status, "inbox");

    resetGlobals();
    globalThis.__tp113Encrypted = true;
    await assert.rejects(() => saveLinkClip({}, preview, {notebookId: "enc", includeImages: true}, {fetchImpl}), (err) => err instanceof LinkClipError && err.code === "encrypted-notebook");
    assert.equal(globalThis.__tp113CreateCalls, undefined, "加密本拒绝后不得建文或上传");

    resetGlobals();
    const failingFetch = async (url, init) => {
        if (url === "/api/network/forwardProxy") {
            const payload = JSON.parse(init.body);
            if (payload.url === preview.url) return proxyOk(btoa("IMG"), {contentType: "image/png"});
            return envelope({status: 403, body: "blocked"});
        }
        if (url === "/api/asset/upload") return {json: async () => ({code: 0, data: {succMap: {"link-clip-1.png": "assets/link-clip-1.png"}}})};
        throw new Error("unexpected");
    };
    const degraded = await saveLinkClip({}, preview, {notebookId: "20260101120000-noteb00", includeImages: true}, {fetchImpl: failingFetch});
    assert.equal(degraded.imagesUploaded, 0);
    assert.equal(degraded.imagesFailed, 1);
    assert.match(globalThis.__tp113CreateCalls[0][2], /https:\/\/mmbiz\.qpic\.cn\/a\.png/);
});

test("T-P1-13: 文档组装路径/图片替换 + 入口/懒分包/双语文案接线", () => {
    const path = buildLinkClipDocumentPath("/04-小驴拾遗/剪藏", "标题/带非法:字符");
    assert.equal(path.hPath.startsWith("/04-小驴拾遗/剪藏/"), true);
    assert.equal(path.hPath.includes("/", 1 + "/04-小驴拾遗/剪藏/".length), false);
    const md = buildLinkClipMarkdown({url: "https://example.com/a", canonicalUrl: "https://example.com/a", platform: "generic", title: "T", author: "A", site: "S", publishedAt: "", description: "", markdown: "![x](https://img.example/x.png)", images: []}, new Map([["https://img.example/x.png", "assets/x.png"]]));
    assert.match(md, /!\[x\]\(assets\/x\.png\)/);
    assert.match(md, /> \[原文链接\]\(https:\/\/example\.com\/a\)/);

    const importDialog = read("src", "ui", "ImportDialog.svelte");
    const ui = read("src", "ui", "LinkClipDialog.svelte");
    const indexSrc = read("src", "index.ts");
    const service = read("src", "services", "link-clip-service.ts");
    const chunkLoader = read("src", "libs", "chunk-loader.ts");
    const vite = read("vite.config.ts");
    const pkg = JSON.parse(read("package.json"));
    const plugin = JSON.parse(read("plugin.json"));
    assert.match(importDialog, /openLinkClip\?\.\(\)/, "ImportDialog 提供链接剪藏入口");
    assert.match(importDialog, /data-glean-open-link-clip/, "ImportDialog 入口按钮带测试标记");
    assert.match(ui, /previewLinkClip\(facade\.pluginInstance, raw/, "仅按钮触发抓取");
    assert.match(ui, /oninput=\{resetPreview\}/, "输入变化只清空预览，不自动联网");
    assert.equal(/previewLinkClip\([^)]*\)/.test(ui.slice(ui.indexOf("onMount("))), false, "onMount 不得自动抓取");
    assert.match(ui, /data-link-clip-preview/, "预览卡片");
    assert.match(ui, /data-link-clip-duplicate/, "重复提示与直接打开");
    assert.match(ui, /linkClip\.imageCount/, "预览展示图片数量");
    assert.match(ui, /min-height: 44px/, "移动端 44px 触控");
    assert.match(ui, /errorText/, "错误降级提示");
    assert.match(service, /findClipUrlConflict/, "复用规范化查重");
    assert.match(service, /assertNotebookWritable/, "建文/上传前加密本准入");
    assert.match(service, /assertAssetPathWritable/, "图片落盘前资产准入");
    assert.match(service, /forwardProxy\(/, "经内核转发代理出站");
    assert.match(service, /uploadAssetBytes|uploadAsset/, "上传资产");
    assert.match(indexSrc, /openLinkClip\(\): void/, "主包打开链接剪藏懒分包");
    assert.match(chunkLoader, /"link-clip"/, "chunk-loader 白名单登记");
    assert.match(vite, /"link-clip"/, "vite chunk 配置登记");
    assert.equal(pkg.scripts["build:chunks"].includes("VITE_CHUNK=link-clip vite build"), true);
    assert.equal(plugin.publish.resources.includes("chunks/link-clip.js"), true);
    assert.equal(plugin.publish.resources.includes("chunks/link-clip.css"), true);
    const zh = JSON.parse(read("public", "i18n", "zh_CN.json"));
    const en = JSON.parse(read("public", "i18n", "en_US.json"));
    for (const key of ["\u006cc.o", "linkClip.title", "linkClip.intro", "linkClip.fetchPreview", "linkClip.save", "linkClip.duplicateFound", "linkClip.imageCount", "linkClip.platform.wechat", "linkClip.error.challenge", "linkClip.error.encrypted-notebook"]) {
        assert.ok(Object.prototype.hasOwnProperty.call(zh, key), `zh_CN missing ${key}`);
        assert.ok(Object.prototype.hasOwnProperty.call(en, key), `en_US missing ${key}`);
    }
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
});
