/**
 * B 站可选字幕（Phase 2）：纯函数 WBI 签名 / 字幕解析 / 分段 Markdown。
 * 不发起网络、不读写凭据；SESSDATA 只由 services/link-clip-ext 注入本次请求头。
 */
export const BILI_API_BASE = "https://api.bilibili.com";
export const BILI_SUBTITLE_MAX_SEGMENTS = 6000;
export const BILI_SUBTITLE_MAX_CHARS = 60000;
export interface BiliWbiKeys { imgKey: string; subKey: string; }
export interface BiliSubtitleSegment { from: number; to: number; text: string; }

const WBI_MIXIN = [
    46, 47, 18, 2, 53, 8, 23, 32, 5, 62, 29, 18, 59, 51, 48, 9,
    31, 9, 25, 43, 32, 4, 33, 51, 55, 40, 27, 8, 35, 28, 25, 13,
    35, 9, 46, 34, 52, 15, 18, 49, 24, 34, 12, 30, 3, 21, 17, 31,
    47, 20, 38, 6, 53, 47, 36, 9, 21, 28, 10, 24, 35, 55, 11, 30,
];
const MD5_S = [
    7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
    5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
    4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
    6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
];
const MD5_K = new Uint32Array(64);
for (let i = 0; i < 64; i += 1) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0;

function rotl(x: number, n: number): number { return ((x << n) | (x >>> (32 - n))) >>> 0; }
function add32(a: number, b: number): number { return (a + b) >>> 0; }

/** 纯 TS MD5（小写 hex），仅用于 WBI 签名参数。 */
export function md5Hex(input: string): string {
    const bytes = new TextEncoder().encode(input);
    const origLen = bytes.length;
    const bitLen = origLen * 8;
    const padded = ((origLen + 8) >> 6) * 64 + 64;
    const buf = new Uint8Array(padded);
    buf.set(bytes);
    buf[origLen] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(padded - 8, bitLen >>> 0, true);
    dv.setUint32(padded - 4, Math.floor(bitLen / 2 ** 32), true);
    let a0 = 0x67452301, b0 = 0xefcdab89, c0 = 0x98badcfe, d0 = 0x10325476;
    const m = new Uint32Array(16);
    for (let off = 0; off < padded; off += 64) {
        for (let i = 0; i < 16; i += 1) m[i] = dv.getUint32(off + i * 4, true);
        let a = a0, b = b0, c = c0, d = d0;
        for (let i = 0; i < 64; i += 1) {
            let f: number;
            let g: number;
            if (i < 16) { f = (b & c) | (~b & d); g = i; }
            else if (i < 32) { f = (d & b) | (~d & c); g = (5 * i + 1) % 16; }
            else if (i < 48) { f = b ^ c ^ d; g = (3 * i + 5) % 16; }
            else { f = c ^ (b | ~d); g = (7 * i) % 16; }
            f = add32(add32(f, a), add32(MD5_K[i]!, m[g]!));
            a = d; d = c; c = b; b = add32(b, rotl(f, MD5_S[i]!));
        }
        a0 = add32(a0, a); b0 = add32(b0, b); c0 = add32(c0, c); d0 = add32(d0, d);
    }
    const out = new Uint8Array(16);
    const odv = new DataView(out.buffer);
    odv.setUint32(0, a0, true); odv.setUint32(4, b0, true);
    odv.setUint32(8, c0, true); odv.setUint32(12, d0, true);
    return [...out].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function mixinKeyOf(keys: BiliWbiKeys): string {
    const combined = `${keys.imgKey}${keys.subKey}`;
    return WBI_MIXIN.filter((i) => i < combined.length).map((i) => combined[i]).join("").slice(0, 32);
}

export function parseWbiKeys(navPayload: unknown): BiliWbiKeys | null {
    if (!navPayload || typeof navPayload !== "object") return null;
    const root = navPayload as Record<string, unknown>;
    const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
    const wbi = data.wbi_img && typeof data.wbi_img === "object" ? data.wbi_img as Record<string, unknown> : null;
    if (!wbi) return null;
    const imgKey = String(wbi.img_url || "").split("/").pop()?.split(".")[0] || "";
    const subKey = String(wbi.sub_url || "").split("/").pop()?.split(".")[0] || "";
    return imgKey && subKey ? { imgKey, subKey } : null;
}

export function signWbiQuery(params: Record<string, string>, keys: BiliWbiKeys, nowSeconds: number = Math.floor(Date.now() / 1000)): string {
    const merged: Record<string, string> = { ...params, wts: String(Math.floor(nowSeconds)) };
    const query = Object.keys(merged).sort().map((key) => `${key}=${encodeURIComponent(merged[key]!).replace(/[!'()*]/g, "")}`).join("&");
    return `${query}&w_rid=${md5Hex(query + mixinKeyOf(keys))}`;
}

export function parseSubtitleTrackList(payload: unknown): Array<{ lan: string; url: string }> {
    if (!payload || typeof payload !== "object") return [];
    const root = payload as Record<string, unknown>;
    const data = (root.data && typeof root.data === "object" ? root.data : root) as Record<string, unknown>;
    const subtitle = data.subtitle && typeof data.subtitle === "object" ? data.subtitle as Record<string, unknown> : null;
    const list = Array.isArray(subtitle?.subtitles) ? subtitle!.subtitles as Array<Record<string, unknown>> : [];
    const out: Array<{ lan: string; url: string }> = [];
    for (const item of list) {
        if (!item || typeof item !== "object") continue;
        const raw = String(item.subtitle_url || "").trim();
        if (!raw) continue;
        const url = raw.startsWith("//") ? `https:${raw}` : raw;
        if (!/^https:\/\//i.test(url)) continue;
        out.push({ lan: String(item.lan || ""), url });
    }
    return out;
}

export function pickSubtitleTrack(tracks: readonly { lan: string; url: string }[]): { lan: string; url: string } | null {
    const manual = tracks.find((item) => !item.lan.toLowerCase().startsWith("ai"));
    return manual || tracks[0] || null;
}

export function parseSubtitleJson(payload: unknown): BiliSubtitleSegment[] {
    const root = payload as Record<string, unknown> | null;
    const body = Array.isArray(root?.body) ? root!.body as Array<Record<string, unknown>> : [];
    const out: BiliSubtitleSegment[] = [];
    for (const item of body) {
        if (!item || typeof item !== "object") continue;
        const text = String(item.content ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim();
        if (!text) continue;
        const from = Number(item.from ?? 0);
        const to = Number(item.to ?? 0);
        out.push({ from: Number.isFinite(from) ? Math.max(0, from) : 0, to: Number.isFinite(to) ? Math.max(0, to) : 0, text });
        if (out.length >= BILI_SUBTITLE_MAX_SEGMENTS) break;
    }
    return out;
}

/** 按停顿（>2.5s）或每段 >=120 字合并字幕段。 */
export function groupSubtitleParagraphs(segments: readonly BiliSubtitleSegment[]): Array<{ at: number; text: string }> {
    const paragraphs: Array<{ at: number; text: string }> = [];
    let lastTo: number | null = null;
    for (const seg of segments) {
        const gap = lastTo == null ? Infinity : seg.from - lastTo;
        const current = paragraphs[paragraphs.length - 1];
        if (!current || gap > 2.5 || current.text.length >= 120) paragraphs.push({ at: seg.from, text: seg.text });
        else current.text = `${current.text}${/[\u4e00-\u9fff]$/.test(current.text) && /^[\u4e00-\u9fff]/.test(seg.text) ? "" : " "}${seg.text}`;
        lastTo = seg.to > seg.from ? seg.to : (lastTo ?? seg.from);
    }
    return paragraphs;
}

export function positionLabel(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const mm = h > 0 ? String(m).padStart(2, "0") : String(m);
    return `${h > 0 ? `${h}:` : ""}${mm}:${String(s).padStart(2, "0")}`;
}

/** 生成追加到 B 站视频预览正文的字幕 Markdown（5 分钟章节 + 时间戳深链）。 */
export function renderSubtitleMarkdown(segments: readonly BiliSubtitleSegment[], bvid: string): string {
    if (!segments.length || !/^BV[0-9A-Za-z]{10}$/.test(bvid)) return "";
    const base = `https://www.bilibili.com/video/${bvid}`;
    const paragraphs = groupSubtitleParagraphs(segments);
    const lines: string[] = ["", "## 字幕全文", "", "> B 站字幕原文（AI 识别稿可能无标点）；已按停顿分段，点段首时间戳跳到视频对应位置。", ""];
    let chapter: number | null = null;
    for (const para of paragraphs) {
        if (chapter == null || para.at - chapter >= 300) {
            chapter = para.at;
            lines.push(`### ${positionLabel(chapter)}`, "");
        }
        lines.push(`**[${positionLabel(para.at)}](${base}?t=${Math.floor(para.at)})** ${para.text}`, "");
    }
    const text = lines.join("\n").trim();
    if (text.length <= BILI_SUBTITLE_MAX_CHARS) return text;
    return `${text.slice(0, BILI_SUBTITLE_MAX_CHARS)}\n\n> （字幕过长，已截断。）`;
}
