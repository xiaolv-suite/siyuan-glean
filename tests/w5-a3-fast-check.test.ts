import test from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { canonicalUrlKey, isSimilarUrl, normalizeUrl, trimUrlPunctuation } from "../src/domain/url.ts";
import { inspectClipMarkdown } from "../src/domain/content.ts";
import { CLIP_STATUSES, canTransition, countWords, estimateMinutes, parseUserTags } from "../src/domain/schema.ts";

/**
 * W5-A3 fast-check 属性回归（固定 seed，可复现）：
 * - URL 归一化 / 权威查重键：幂等、默认端口/大小写/hash/尾斜杠收敛、跟踪参数剥离
 * - 剪藏正文元数据：模板头 URL 提取、字数与预计时长不变量
 */
const FC_SEED = 20261231;
const FC_RUNS = 150;
const FC_OPTS = { seed: FC_SEED, numRuns: FC_RUNS };

const urlArb = fc
    .record({
        scheme: fc.constantFrom("http", "https", "HTTP", "HTTPS"),
        host: fc.constantFrom("example.com", "Example.COM", "sub.example.com", "www.Example.com"),
        port: fc.option(fc.integer({ min: 1, max: 65535 }), { nil: null }),
        path: fc.array(fc.stringMatching(/^[a-z0-9_-]{1,8}$/), { maxLength: 4 }),
        query: fc.array(
            fc.tuple(fc.stringMatching(/^p[a-z0-9]{0,6}$/), fc.stringMatching(/^[a-z0-9]{0,8}$/)),
            { maxLength: 3 },
        ),
        hash: fc.option(fc.stringMatching(/^[a-z0-9]{0,8}$/), { nil: null }),
    })
    .map(({ scheme, host, port, path, query, hash }) => {
        let value = `${scheme}://${host}${port === null ? "" : `:${port}`}/${path.join("/")}`;
        if (path.length > 0) value += "/";
        if (query.length > 0) value += `?${query.map(([k, v]) => `${k}=${v}`).join("&")}`;
        if (hash !== null) value += `#${hash}`;
        return value;
    });

test("W5-A3 glean URL 归一化：幂等、默认端口/hash/尾斜杠收敛且查重键一致（seed=20261231）", () => {
    fc.assert(
        fc.property(urlArb, (raw) => {
            const norm = normalizeUrl(raw);
            assert.ok(norm.length > 0, `normalizeUrl dropped valid URL: ${raw}`);
            assert.equal(normalizeUrl(norm), norm);
            assert.equal(norm.includes("#"), false);
            const key = canonicalUrlKey(raw);
            assert.ok(key.length > 0);
            assert.equal(canonicalUrlKey(norm), key);
            assert.equal(isSimilarUrl(raw, norm), true);
            const withTracking = `${raw}${raw.includes("?") ? "&" : "?"}utm_source=test&chksm=abc&spm_id_from=1#x`;
            assert.equal(canonicalUrlKey(withTracking), key);
        }),
        FC_OPTS,
    );
});

test("W5-A3 glean trimUrlPunctuation：URL 尾标点剥离稳定（seed=20261231）", () => {
    fc.assert(
        fc.property(
            fc.stringMatching(/^[a-z0-9/_-]{1,20}$/),
            fc.array(fc.constantFrom(".", ",", ";", "!", "?", "'", '"', "]"), { maxLength: 4 }),
            (slug, punct) => {
                const base = `https://example.com/${slug}`;
                assert.equal(trimUrlPunctuation(`${base}${punct.join("")}   `), base);
            },
        ),
        FC_OPTS,
    );
});

test("W5-A3 glean 剪藏正文：模板头 URL 提取与字数/时长不变量（seed=20261231）", () => {
    fc.assert(
        fc.property(
            fc.stringMatching(/^[a-z0-9/_-]{1,20}$/),
            fc.array(fc.stringMatching(/^[A-Za-z][A-Za-z0-9]{0,7}$/), { minLength: 1, maxLength: 12 }),
            (slug, words) => {
                const url = `https://example.com/${slug}`;
                const markdown = `# 标题\n\n- [${url}](${url})\n- 2026-12-30 10:00:00\n\n---\n\n${words.join(" ")}`;
                const meta = inspectClipMarkdown(markdown);
                assert.equal(meta.url, url);
                assert.equal(meta.contentType, "fulltext");
                assert.equal(meta.site, "example.com");
                assert.equal(meta.words, words.length);
                assert.equal(meta.minutes, estimateMinutes(words.length));
            },
        ),
        FC_OPTS,
    );
});

test("W5-A3 glean 标签/字数/状态机：去重、非负与自反不变量（seed=20261231）", () => {
    fc.assert(
        fc.property(
            fc.array(fc.stringMatching(/^[A-Za-z][A-Za-z0-9_]{0,6}$/), { maxLength: 12 }),
            fc.string({ maxLength: 120 }),
            (tokens, text) => {
                const raw = tokens.map((token) => ` ${token} `).join(",");
                const parsed = parseUserTags(raw);
                const seen = new Set<string>();
                const expected: string[] = [];
                for (const token of tokens) {
                    const lower = token.toLowerCase();
                    if (seen.has(lower)) continue;
                    seen.add(lower);
                    expected.push(token);
                }
                assert.deepEqual(parsed, expected);
                assert.equal(parsed.some((tag) => tag.startsWith("#") || tag.endsWith("#")), false);
                assert.ok(countWords(text) >= 0);
                assert.ok(estimateMinutes(countWords(text)) >= 0);
            },
        ),
        FC_OPTS,
    );
    for (const from of CLIP_STATUSES) {
        assert.equal(canTransition(from, from), true);
        for (const to of CLIP_STATUSES) assert.equal(typeof canTransition(from, to), "boolean");
    }
});
