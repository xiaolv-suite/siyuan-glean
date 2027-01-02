/**
 * URL 链接剪藏编排服务（T-P1-13 Phase 1）：
 * - 仅在用户显式点击「抓取预览」/「确认收录」时出站（forwardProxy 非阻塞 fetch）；
 * - 抓取 → 解析（通用网页 / 微信公众号 / B 站公开视频元信息与专栏）→ 预览卡片 → 用户确认 →
 *   加密本准入 → 图片本地化（forwardProxy + /api/asset/upload）→ createDocWithMd → captureDocument；
 * - 去重复用 canonicalUrlKey / canonicalWechatUrlKey（findClipUrlConflict），绝不静默联网。
 */
import type { Plugin } from "siyuan";
import {
    buildLinkClipDocumentPath,
    buildLinkClipMarkdown,
    classifyLinkPlatform,
    LinkClipError,
    parseBilibiliColumnHtml,
    parseBilibiliVideoPayload,
    parseGenericHtml,
    parseWechatArticleHtml,
    validateExternalClipUrl,
    type LinkClipImage,
    type LinkClipPreview,
    type LinkClipPreviewResult,
} from "../domain/link-clip-v2";
import { forwardProxy } from "../api/forward-proxy";
import { uploadAssetBytes, type UploadedAsset } from "../api/asset-upload";
import { captureDocument, findClipUrlConflict, writeClip } from "./clip-store";
import { createDocWithMd, isValidBlockId, newClipRequestId } from "../api/client";
import { assertAssetPathWritable, assertNotebookWritable, EncryptedNotebookError } from "./encrypted-notebook";

export const LINK_CLIP_MAX_IMAGES = 12;
export const LINK_CLIP_MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const PAGE_TIMEOUT_MS = 12000;
const IMAGE_TIMEOUT_MS = 9000;
const DESKTOP_UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36";

export interface LinkClipServiceDeps {
    fetchImpl?: typeof fetch;
    signal?: AbortSignal;
    findConflict?: typeof findClipUrlConflict;
    createDoc?: typeof createDocWithMd;
    capture?: typeof captureDocument;
    uploadAsset?: typeof uploadAssetBytes;
    assertNotebook?: (notebookId: string) => Promise<void>;
    assertAssetPath?: (path: string) => Promise<void>;
}

export interface SaveLinkClipOptions {
    notebookId: string;
    folder?: string;
    includeImages?: boolean;
}

export interface SaveLinkClipResult {
    docId: string;
    title: string;
    hPath: string;
    imagesUploaded: number;
    imagesFailed: number;
}

function canonicalFromHtml(html: string): string {
    const link = /<link\b[^>]*rel\s*=\s*["']canonical["'][^>]*>/i.exec(html)?.[0] || /<link\b[^>]*href\s*=\s*["'][^"']+["'][^>]*rel\s*=\s*["']canonical["'][^>]*>/i.exec(html)?.[0] || "";
    const href = /href\s*=\s*["']([^"']+)["']/i.exec(link)?.[1] || "";
    const og = /<meta\b[^>]*property\s*=\s*["']og:url["'][^>]*>/i.exec(html)?.[0] || "";
    const ogContent = /content\s*=\s*["']([^"']+)["']/i.exec(og)?.[1] || "";
    return href || ogContent;
}

async function fetchHtml(url: string, deps: LinkClipServiceDeps, headers?: Record<string, string>): Promise<string> {
    const res = await forwardProxy(url, {
        fetchImpl: deps.fetchImpl,
        signal: deps.signal,
        timeoutMs: PAGE_TIMEOUT_MS,
        redirect: true,
        headers: { "User-Agent": DESKTOP_UA, ...(headers || {}) },
    });
    if (!res.body.trim()) throw new LinkClipError("empty-content", "抓取到的页面为空");
    return res.body;
}

function extractBvid(text: string): string {
    return /BV[0-9A-Za-z]{10}/.exec(text)?.[0] || "";
}

async function resolvePreview(preview: LinkClipPreview, plugin: Plugin, deps: LinkClipServiceDeps): Promise<LinkClipPreviewResult> {
    let duplicate: LinkClipPreviewResult["duplicate"] = null;
    const findConflict = deps.findConflict || findClipUrlConflict;
    try {
        const conflict = await findConflict(preview.url, undefined, plugin);
        if (conflict) duplicate = {id: conflict.id, title: conflict.title || conflict.hpath || conflict.id, hpath: conflict.hpath || ""};
    } catch {
        // 查重失败不阻断预览；确认落盘前仍会再次强查重
    }
    return {preview, duplicate};
}

export async function previewLinkClip(plugin: Plugin, rawUrl: string, deps: LinkClipServiceDeps = {}): Promise<LinkClipPreviewResult> {
    const valid = validateExternalClipUrl(rawUrl);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    let url = valid.url;
    let platform = classifyLinkPlatform(url);
    const headers: Record<string, string> = {};

    // b23.tv 短链：经内核转发（跟随重定向）解析到具体 BV 号
    if (platform === "bilibili-video" && /(^|\.)b23\.tv$/i.test(new URL(url).hostname)) {
        const page = await fetchHtml(url, deps);
        const candidate = canonicalFromHtml(page) || url;
        const bvid = extractBvid(candidate) || extractBvid(page) || /"bvid"\s*:\s*"(BV[0-9A-Za-z]{10})"/i.exec(page)?.[1] || "";
        if (!bvid) throw new LinkClipError("parse-failed", "无法解析 B 站短链");
        url = `https://www.bilibili.com/video/${bvid}`;
        platform = "bilibili-video";
    }

    if (platform === "bilibili-video") {
        const bvid = extractBvid(url);
        const aid = /\/av(\d+)/i.exec(url)?.[1] || "";
        if (!bvid && !aid) throw new LinkClipError("invalid-url", "不是有效的 B 站视频链接");
        const apiUrl = `https://api.bilibili.com/x/web-interface/view?${bvid ? `bvid=${encodeURIComponent(bvid)}` : `aid=${encodeURIComponent(aid)}`}`;
        const apiRes = await forwardProxy(apiUrl, {
            fetchImpl: deps.fetchImpl,
            signal: deps.signal,
            timeoutMs: PAGE_TIMEOUT_MS,
            headers: {"User-Agent": DESKTOP_UA, Referer: "https://www.bilibili.com/"},
        });
        let payload: unknown;
        try { payload = JSON.parse(apiRes.body); } catch { throw new LinkClipError("parse-failed", "B 站接口返回无法解析"); }
        const preview = parseBilibiliVideoPayload(payload, url);
        return resolvePreview(preview, plugin, deps);
    }

    if (platform === "wechat") headers.Referer = "https://mp.weixin.qq.com/";
    else if (platform === "bilibili-column") headers.Referer = "https://www.bilibili.com/";
    const html = await fetchHtml(url, deps, headers);
    let preview: LinkClipPreview;
    if (platform === "wechat") preview = parseWechatArticleHtml(html, url);
    else if (platform === "bilibili-column") preview = parseBilibiliColumnHtml(html, url);
    else preview = parseGenericHtml(html, url);
    return resolvePreview(preview, plugin, deps);
}

function extensionForImage(contentType: string, url: string): string {
    const ct = contentType.toLowerCase();
    if (ct.includes("png")) return "png";
    if (ct.includes("webp")) return "webp";
    if (ct.includes("gif")) return "gif";
    if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";
    const clean = url.split(/[?#]/)[0] || "";
    const m = /\.(png|jpe?g|webp|gif)$/i.exec(clean)?.[1];
    return (m || "jpg").toLowerCase().replace("jpeg", "jpg");
}

async function localizeImage(
    image: LinkClipImage,
    index: number,
    deps: LinkClipServiceDeps,
): Promise<string> {
    const valid = validateExternalClipUrl(image.url);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const referer = image.referer || (() => { try { return `${new URL(valid.url).origin}/`; } catch { return ""; } })();
    const res = await forwardProxy(valid.url, {
        fetchImpl: deps.fetchImpl,
        signal: deps.signal,
        timeoutMs: IMAGE_TIMEOUT_MS,
        binary: true,
        headers: {"User-Agent": DESKTOP_UA, ...(referer ? {Referer: referer} : {})},
    });
    const bytes = res.bytes || new Uint8Array();
    if (bytes.length === 0) throw new LinkClipError("upload-failed", "图片内容为空");
    if (bytes.length > LINK_CLIP_MAX_IMAGE_BYTES) throw new LinkClipError("upload-failed", "图片超过大小上限");
    const mime = res.contentType.startsWith("image/") ? res.contentType.split(";")[0]!.trim() : `image/${extensionForImage(res.contentType, valid.url) === "jpg" ? "jpeg" : extensionForImage(res.contentType, valid.url)}`;
    const filename = `link-clip-${index + 1}.${extensionForImage(mime, valid.url)}`;
    const upload = deps.uploadAsset || uploadAssetBytes;
    const uploaded: UploadedAsset = await upload(bytes, filename, mime, {
        assetsPath: "/assets/",
        fetchImpl: deps.fetchImpl,
        signal: deps.signal,
    });
    if (!uploaded.path) throw new LinkClipError("upload-failed", "资产上传未返回路径");
    return uploaded.path;
}

export async function saveLinkClip(
    plugin: Plugin,
    preview: LinkClipPreview,
    options: SaveLinkClipOptions,
    deps: LinkClipServiceDeps = {},
): Promise<SaveLinkClipResult> {
    const valid = validateExternalClipUrl(preview.url);
    if (!valid.ok) throw new LinkClipError(valid.code, valid.message);
    const notebookId = String(options.notebookId || "").trim();
    if (!notebookId) throw new LinkClipError("parse-failed", "请选择目标笔记本");
    const findConflict = deps.findConflict || findClipUrlConflict;
    const existing = await findConflict(preview.url, undefined, plugin).catch(() => null);
    if (existing) throw new LinkClipError("duplicate", existing.title || existing.hpath || existing.id);
    const assertNotebook = deps.assertNotebook || assertNotebookWritable;
    try {
        await assertNotebook(notebookId);
    } catch (error) {
        if (error instanceof EncryptedNotebookError) throw new LinkClipError("encrypted-notebook", error.message);
        throw error;
    }
    const assertAssetPath = deps.assertAssetPath || assertAssetPathWritable;
    await assertAssetPath("/assets/");

    const imageMap = new Map<string, string>();
    let imagesUploaded = 0;
    let imagesFailed = 0;
    if (options.includeImages !== false) {
        const images = preview.images.slice(0, LINK_CLIP_MAX_IMAGES);
        for (let i = 0; i < images.length; i += 1) {
            try {
                const localPath = await localizeImage(images[i]!, i, deps);
                imageMap.set(images[i]!.url, localPath);
                imagesUploaded += 1;
            } catch {
                imagesFailed += 1;
            }
        }
    }
    const markdown = buildLinkClipMarkdown(preview, imageMap);
    const path = buildLinkClipDocumentPath(options.folder, preview.title);
    const requestId = newClipRequestId();
    const createDoc = deps.createDoc || createDocWithMd;
    const docId = await createDoc(notebookId, path.hPath, markdown, undefined, {id: requestId});
    if (!isValidBlockId(docId)) throw new LinkClipError("parse-failed", "创建文档失败：未返回有效文档 ID");
    const capture = deps.capture || captureDocument;
    const captured = await capture(plugin, docId, {
        url: preview.url,
        title: path.title,
        site: preview.site,
        ...(preview.author ? {author: preview.author} : {}),
        ...(preview.accountId ? {authorId: preview.accountId} : {}),
        contentType: "fulltext",
        status: "inbox",
        src: "manual",
    });
    if (!captured.captured) {
        if (captured.conflict) throw new LinkClipError("duplicate", captured.conflict.title || captured.conflict.id);
        throw new LinkClipError("parse-failed", "文档已创建，但收录属性写入未完成");
    }
    if (preview.accountId) await writeClip(plugin, docId, { authorId: preview.accountId }).catch(() => undefined);
    return {
        docId,
        title: path.title,
        hPath: path.hPath,
        imagesUploaded,
        imagesFailed,
    };
}
