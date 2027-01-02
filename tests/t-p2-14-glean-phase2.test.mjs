import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { registerHooks } from "node:module";

const ROOT = resolve(import.meta.dirname, "..");
const read = (...parts) => readFileSync(resolve(ROOT, ...parts), "utf8");

registerHooks({
    resolve(specifier, context, nextResolve) {
        if (specifier.startsWith(".") && !/\.[cm]?[jt]s$/.test(specifier)) return nextResolve(`${specifier}.ts`, context);
        return nextResolve(specifier, context);
    },
});

const bili = await import("../src/domain/bili-subtitle.ts");
const xhs = await import("../src/domain/xhs-link.ts");
const trust = await import("../src/domain/creator-trust-badge.ts");
const ext = await import("../src/services/link-clip-ext.ts");

const envelope = (data) => ({ json: async () => ({ code: 0, msg: "", data }) });
const proxyOk = (body, contentType = "application/json") => envelope({ status: 200, body, contentType, header: {} });
const fakeSecretService = (initial = "") => {
    const items = initial ? [{ name: ext.BILI_SESSDATA_SLOT, value: initial }] : [];
    const calls = [];
    const service = {
        protocol: "lv-secret-host/v1",
        installSession(owner, allowedSlots) {
            const memory = new Map();
            let active = true;
            const session = {
                owner, slots: Object.freeze([...allowedSlots]),
                readSlot(slot) { return items.find((it) => it.name === slot)?.value || memory.get(slot) || ""; },
                status(slots) {
                    return slots.map((slot) => ({ slot, configured: Boolean(session.readSlot(slot)), source: session.readSlot(slot) ? "host" : "none" }));
                },
                async saveSlots(updates, opts) {
                    calls.push({ updates, opts });
                    for (const [slot, value] of Object.entries(updates)) {
                        const idx = items.findIndex((it) => it.name === slot);
                        if (value === "") { if (idx >= 0) items.splice(idx, 1); memory.delete(slot); }
                        else if (idx >= 0) { items[idx] = { name: slot, value }; memory.set(slot, value); }
                        else { items.push({ name: slot, value }); memory.set(slot, value); }
                    }
                    return { ok: true, persisted: true, verified: true, slots: Object.keys(updates) };
                },
                rememberSessionSecret() { return true; }, forgetSessionSecret() {}, dispose() { active = false; },
            };
            return session;
        },
        getHostSecretStatus() { return []; }, hasHostSecret() { return false; },
        getRecentDiagnostics() { return []; }, saveHostSecrets() { return { ok: false, persisted: false }; },
        activeSessionCount() { return 1; },
    };
    return { service, calls, items };
};

test("T-P2-14: B 站 WBI 签名、字幕段解析与分段 Markdown", () => {
    assert.equal(bili.md5Hex("abc"), "900150983cd24fb0d6963f7d28e17f72");
    const keys = bili.parseWbiKeys({ code: 0, data: { wbi_img: { img_url: "https://i0.hdslb.com/bfs/wbi/abcdef123456.png", sub_url: "https://i0.hdslb.com/bfs/wbi/7890abcd1234.png" } } });
    assert.deepEqual(keys, { imgKey: "abcdef123456", subKey: "7890abcd1234" });
    const signed = bili.signWbiQuery({ bvid: "BV1xx411c7mD", cid: "12345" }, keys, 1700000000);
    assert.match(signed, /^bvid=BV1xx411c7mD&cid=12345&wts=1700000000&w_rid=[0-9a-f]{32}$/);
    const tracks = bili.parseSubtitleTrackList({ code: 0, data: { subtitle: { subtitles: [{ lan: "ai-zh", subtitle_url: "//aisubtitle.hdslb.com/ai.json" }, { lan: "zh-CN", subtitle_url: "https://aisubtitle.hdslb.com/manual.json" }] } } });
    assert.equal(bili.pickSubtitleTrack(tracks)?.lan, "zh-CN");
    const segments = bili.parseSubtitleJson({ body: [{ from: 0, to: 2, content: "第一段\u0000" }, { from: 2.2, to: 4, content: "接着说" }, { from: 305, to: 307, content: "五分钟后的字\u0007幕" }] });
    assert.equal(segments.length, 3);
    assert.equal(segments[0].text, "第一段");
    const paragraphs = bili.groupSubtitleParagraphs(segments);
    assert.ok(paragraphs.length >= 2);
    assert.equal(paragraphs[0].text.includes("接着说"), true);
    const md = bili.renderSubtitleMarkdown(segments, "BV1xx411c7mD");
    assert.match(md, /## 字幕全文/);
    assert.match(md, /### 5:05/);
    assert.match(md, /\[0:00\]\(https:\/\/www\.bilibili\.com\/video\/BV1xx411c7mD\?t=0\)/);
    assert.equal(bili.renderSubtitleMarkdown(segments, "invalid"), "");
});

test("T-P2-14: SESSDATA 仅存 lv-secret-host，规范化/清除/失败无明文兜底", async () => {
    assert.deepEqual(ext.normalizeSessdataInput("  SESSDATA=abc%2C123  "), { ok: true, value: "abc%2C123" });
    assert.equal(ext.normalizeSessdataInput("a b").ok, false);
    assert.equal(ext.normalizeSessdataInput("a;b").ok, false);
    assert.equal(ext.normalizeSessdataInput("").ok, false);
    const { service, calls, items } = fakeSecretService();
    const deps = { secretService: service };
    assert.equal(ext.readSessdata(deps), "");
    assert.equal(ext.sessdataStatus(deps).configured, false);
    const saved = await ext.saveSessdata("SESSDATA=token%2Cvalue", deps);
    assert.deepEqual(saved, { ok: true, configured: true });
    assert.equal(calls[0].updates[ext.BILI_SESSDATA_SLOT], "token%2Cvalue");
    assert.equal(calls[0].opts.purpose, "Bilibili subtitle fetch");
    assert.equal(ext.readSessdata(deps), "token%2Cvalue");
    assert.equal(ext.sessdataStatus(deps).configured, true);
    assert.equal(items.some((it) => it.value.includes("token")), true);
    assert.equal((await ext.clearSessdata(deps)).ok, true);
    assert.equal(ext.readSessdata(deps), "");
    const failing = { ...service, installSession(owner, slots) { const s = service.installSession(owner, slots); return { ...s, async saveSlots() { return { ok: false, persisted: false, reason: "readonly_or_non_admin" }; } }; } };
    const res = await ext.saveSessdata("abc", { secretService: failing });
    assert.equal(res.ok, false);
    assert.equal(res.reason, "readonly_or_non_admin");
    const src = read("src", "services", "link-clip-ext.ts");
    assert.equal(src.includes("localStorage"), false, "禁止明文 localStorage 兜底");
    assert.equal(src.includes("saveData("), false, "禁止写入插件配置明文");
    assert.equal(/console\.(log|debug|warn)/.test(src), false, "禁止记录凭据/调试日志");
    assert.match(src, /saveSlots/);
    assert.equal(src.includes("fetchSyncPost"), false, "AIWAIT-012 严禁同步请求");
});

test("T-P2-14: B 站字幕获取走非阻塞 forwardProxy，无 Cookie/过期/风控优雅降级", async () => {
    const calls = [];
    const navBody = JSON.stringify({ code: 0, data: { wbi_img: { img_url: "https://i0.hdslb.com/bfs/wbi/abcdef123456.png", sub_url: "https://i0.hdslb.com/bfs/wbi/7890abcd1234.png" } } });
    const playerBody = JSON.stringify({ code: 0, data: { subtitle: { subtitles: [{ lan: "ai-zh", subtitle_url: "//aisubtitle.hdslb.com/bfs/ai.json" }, { lan: "zh-CN", subtitle_url: "https://aisubtitle.hdslb.com/bfs/manual.json" }] } } });
    const subBody = JSON.stringify({ body: [{ from: 0, to: 2, content: "你好" }, { from: 2.1, to: 3, content: "世界" }] });
    const fetchImpl = async (url, init) => {
        const body = JSON.parse(init.body);
        calls.push(body);
        assert.equal(url, "/api/network/forwardProxy");
        if (body.url.endsWith("/x/web-interface/nav")) return proxyOk(navBody);
        if (body.url.includes("/x/player/wbi/v2")) return proxyOk(playerBody);
        if (body.url.includes("/manual.json")) return proxyOk(subBody);
        return proxyOk("{}");
    };
    const noCred = await ext.fetchBiliSubtitles("BV1xx411c7mD", 12345, "", { fetchImpl });
    assert.deepEqual(noCred.reason, "no-cred");
    assert.equal(calls.length, 0, "无凭据零网络请求");
    const ok = await ext.fetchBiliSubtitles("BV1xx411c7mD", 12345, "sess-token", { fetchImpl, now: () => 1700000000000 });
    assert.equal(ok.ok, true);
    assert.equal(ok.segments.length, 2);
    assert.equal(calls.length, 3);
    assert.equal(calls[0].method, "GET");
    assert.deepEqual(calls[0].headers[0], { Cookie: "SESSDATA=sess-token" });
    assert.match(calls[1].url, /w_rid=[0-9a-f]{32}/);
    const expired = await ext.fetchBiliSubtitles("BV1xx411c7mD", 12345, "sess", { fetchImpl: async () => proxyOk(JSON.stringify({ code: -101 })) });
    assert.equal(expired.reason, "expired");
    const risk = await ext.fetchBiliSubtitles("BV1xx411c7mD", 12345, "sess", { fetchImpl: async (url, init) => proxyOk(JSON.parse(init.body).url.includes("wbi/v2") ? JSON.stringify({ code: -412 }) : navBody) });
    assert.equal(risk.reason, "risk");
    const empty = await ext.fetchBiliSubtitles("BV1xx411c7mD", 12345, "sess", { fetchImpl: async (url, init) => proxyOk(JSON.parse(init.body).url.includes("wbi/v2") ? JSON.stringify({ code: 0, data: { subtitle: { subtitles: [] } } }) : navBody) });
    assert.equal(empty.reason, "no-subtitle");
    const { service } = fakeSecretService("sess-token");
    const preview = { platform: "bilibili-video", url: "https://www.bilibili.com/video/BV1xx411c7mD", bvid: "BV1xx411c7mD", cid: 12345, markdown: "简介" };
    const enriched = await ext.enrichPreview(preview, { secretService: service, fetchImpl });
    assert.equal(enriched.subtitle.state, "ok");
    assert.match(enriched.preview.markdown, /## 字幕全文/);
    assert.match(enriched.preview.markdown, /你好/);
    const degraded = await ext.enrichPreview(preview, { fetchImpl: async () => { throw new Error("should not fetch"); } });
    assert.equal(degraded.subtitle.state, "no-cred");
    assert.equal(degraded.preview.markdown, "简介");
});

test("T-P2-14: 小红书公开页尽力提取 + 分享文案降级，零风控绕过", async () => {
    assert.equal(xhs.isXhsInput("看看这篇 https://www.xiaohongshu.com/explore/abc?utm_source=share&xsec_token=t123 #AI"), true);
    assert.equal(xhs.isXhsInput("https://example.com/a"), false);
    assert.equal(xhs.extractXhsUrl("标题 https://www.xiaohongshu.com/explore/abc?utm_source=share&xsec_token=t123"), "https://www.xiaohongshu.com/explore/abc?xsec_token=t123");
    const share = xhs.parseXhsShareText("分享一个好用的笔记 #AI #效率 作者：小明 https://xhslink.com/a/bc 复制本条信息，打开【小红书】App查看精彩内容！");
    assert.equal(share.url, "https://xhslink.com/a/bc");
    assert.equal(share.author, "小明");
    assert.deepEqual(share.tags, ["AI", "效率"]);
    assert.match(share.description, /分享一个好用的笔记/);
    assert.equal(share.description.includes("复制本条信息"), false);
    const og = xhs.parseXhsPublicHtml('<html><head><meta property="og:title" content="公开笔记"><meta property="og:description" content="公开简介"><meta property="og:image" content="https://sns-webpic-qc.xhscdn.com/a.jpg"></head></html>', "https://www.xiaohongshu.com/explore/abc");
    assert.equal(og.ok, true);
    assert.equal(og.page.title, "公开笔记");
    assert.equal(xhs.parseXhsPublicHtml("<html><body>安全验证 请完成验证</body></html>", "https://www.xiaohongshu.com/explore/abc").ok, false);
    const built = xhs.buildXhsPreview({ url: share.url, title: share.title, description: share.description, author: share.author, tags: share.tags, degraded: true, source: "share-text" });
    assert.equal(built.platform, "xiaohongshu");
    assert.equal(built.site, "小红书");
    assert.match(built.markdown, /降级收录/);
    const fetchImpl = async (url, init) => {
        const target = JSON.parse(init.body).url;
        if (target.includes("/explore/public")) return proxyOk('<html><meta property="og:title" content="公开标题"><meta property="og:description" content="公开简介"></html>', "text/html");
        return proxyOk("<html><body>请完成安全验证</body></html>", "text/html");
    };
    const pub = await ext.xhsPreview("https://www.xiaohongshu.com/explore/public", { fetchImpl });
    assert.equal(pub.ok, true);
    assert.equal(pub.degraded, false);
    assert.equal(pub.preview.title, "公开标题");
    const fallback = await ext.xhsPreview("我的小红书笔记 #AI https://xhslink.com/a/bc 复制本条信息", { fetchImpl });
    assert.equal(fallback.ok, true);
    assert.equal(fallback.degraded, true);
    assert.equal(fallback.source, "share-text");
    const blocked = await ext.xhsPreview("https://www.xiaohongshu.com/explore/blocked", { fetchImpl });
    assert.deepEqual(blocked.code, "xhs-degraded");
    assert.equal(await ext.xhsPreview("https://example.com/a", { fetchImpl }), null);
    const src = read("src", "domain", "xhs-link.ts") + read("src", "services", "link-clip-ext.ts");
    assert.equal(/x-s|x-t|sign\(|第三方代理/i.test(src), false, "禁止反爬签名/第三方代理");
});

test("T-P2-14: 人脉信任角标只读、无匹配静默、缓存去重、无副作用", async () => {
    assert.equal(trust.platformForClip("微信公众号", "https://mp.weixin.qq.com/s/x"), "wechat");
    assert.equal(trust.platformForClip("哔哩哔哩", "https://www.bilibili.com/video/BV1xx411c7mD"), "bilibili");
    assert.equal(trust.platformForClip("小红书", "https://www.xiaohongshu.com/explore/x"), "xiaohongshu");
    assert.equal(trust.platformForClip("未知站点", "https://example.com"), null);
    assert.deepEqual(trust.buildCreatorTrustQuery("哔哩哔哩", "某UP", "https://www.bilibili.com/video/BV1xx411c7mD", "12345"), { platform: "bilibili", accountId: "12345", name: "某UP" });
    assert.equal(trust.badgeFromTrustRecord({ trustLevel: "core", domains: ["AI", "科技"], docId: "doc1" }).text, "🛡️ 核心信任 · AI / 科技");
    assert.equal(trust.badgeFromTrustRecord({ trustLevel: "avoid", domains: [] }).text, "⛔ 避雷拉黑");
    assert.equal(trust.badgeFromTrustRecord({ trustLevel: "recommended", domains: ["AI"] }), null);
    assert.equal(trust.badgeFromTrustRecord({ trustLevel: "watch", domains: [] }), null);
    ext.clearTrustCache();
    const queries = [];
    const win = { siyuanContacts: { lookupCreatorTrust: async (q) => { queries.push(q); return { trustLevel: "core", domains: ["AI"], docId: "20260101120000-creat00" }; } } };
    const deps = { getWindow: () => win };
    const a = await ext.lookupTrust("微信公众号", "作者A", "https://mp.weixin.qq.com/s/x", "", deps);
    const b = await ext.lookupTrust("微信公众号", "作者A", "https://mp.weixin.qq.com/s/x", "", deps);
    assert.equal(a?.text, "🛡️ 核心信任 · AI");
    assert.equal(b?.text, a?.text);
    assert.equal(queries.length, 1, "内存缓存避免 N+1");
    assert.deepEqual(queries[0], { platform: "wechat", name: "作者A" });
    assert.equal(await ext.lookupTrust("未知站点", "作者", "https://example.com", "", deps), null);
    assert.equal(await ext.lookupTrust("哔哩哔哩", "UP", "https://www.bilibili.com/video/BV1xx411c7mD", "", { getWindow: () => ({}) }), null);
    const failing = { getWindow: () => ({ siyuanContacts: { lookupCreatorTrust: async () => { throw new Error("unavailable"); } } }) };
    assert.equal(await ext.lookupTrust("小红书", "博主", "https://www.xiaohongshu.com/explore/x", "", failing), null);
    const src = read("src", "domain", "creator-trust-badge.ts") + read("src", "services", "link-clip-ext.ts") + read("src", "index.ts");
    assert.match(src, /lookupCreatorTrust/);
    assert.equal(/ensurePerson\(|recordInteraction\(|appendFact\(|setBlockAttrs\(/u.test(read("src", "services", "link-clip-ext.ts")), false, "信任角标绝不写入人脉或属性");
});

test("T-P2-14: 入口/懒分包/预算/双语接线", () => {
    const main = read("src", "index.ts");
    const v2 = read("src", "ui", "LinkClipDialogV2.svelte");
    const extUi = read("src", "ui", "LinkClipExtHost.svelte");
    const idx = read("src", "index.ts");
    const loader = read("src", "libs", "chunk-loader.ts");
    const vite = read("vite.config.ts");
    const pkg = JSON.parse(read("package.json"));
    const plugin = JSON.parse(read("plugin.json"));
    const release = read("scripts", "check-release.mjs");
    const budget = JSON.parse(read("chunk-budget.json"));
    const zh = JSON.parse(read("public", "i18n", "zh_CN.json"));
    const en = JSON.parse(read("public", "i18n", "en_US.json"));
    assert.match(main, /link-clip-v2/, "主入口打开 Phase 2 新分包");
    assert.match(main, /installTrustBadgeObserver/);
    assert.match(main, /data-glean-trust-host/);
    assert.match(main, /batchReadClipAttrs/);
    assert.match(v2, /linkClipExtPreview|linkClipEnrichPreview|linkClipTrustBadge/);
    assert.match(v2, /data-link-clip-trust/);
    assert.match(v2, /data-link-clip-xhs-degraded/);
    assert.match(v2, /data-link-clip-subtitle-settings/);
    assert.match(extUi, /type="password"/);
    assert.match(extUi, /autocomplete="off"/);
    assert.match(extUi, /min-height: 44px/);
    assert.match(idx, /authorId/);
    assert.equal(plugin.name, "siyuan-glean");
    assert.equal(plugin.version, "2027.1.1");
    assert.equal(plugin.displayName["zh-CN"], "小驴拾遗");
    assert.equal(plugin.publish.resources.includes("chunks/link-clip-v2.js"), true);
    assert.equal(plugin.publish.resources.includes("chunks/link-clip-ext.js"), true);
    assert.equal(plugin.publish.resources.includes("chunks/link-clip.js"), true, "保留 Phase 1 分包与既有测试契约");
    assert.match(loader, /"link-clip-v2"/);
    assert.match(vite, /"link-clip-v2"/);
    assert.equal(pkg.scripts["build:chunks"].includes("VITE_CHUNK=link-clip-v2 vite build"), true);
    assert.match(release, /chunks\/link-clip-v2\.js/);
    assert.equal(budget.files["chunks/link-clip.js"].gzip, 28138, "Phase 1 分包基线不升");
    assert.ok(budget.files["chunks/link-clip-v2.js"]);
    assert.ok(budget.files["chunks/link-clip-ext.js"]);
    assert.equal(budget.budgetExceptions.length, 1, "未新增 budgetExceptions");
    for (const key of ["biliSub.title", "biliSub.configureAction", "biliSub.error.generic", "linkClip.platform.xiaohongshu", "linkClip.error.xhs-degraded", "linkClip.xhsDegradedHint", "linkClip.trustHint", "linkClip.subtitle.no-cred", "linkClip.subtitle.ok"]) {
        assert.ok(Object.prototype.hasOwnProperty.call(zh, key), `zh missing ${key}`);
        assert.ok(Object.prototype.hasOwnProperty.call(en, key), `en missing ${key}`);
    }
    assert.deepEqual(Object.keys(zh).sort(), Object.keys(en).sort());
});
