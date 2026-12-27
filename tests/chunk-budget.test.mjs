import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import zlib from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..");
const SCRIPT = join(ROOT, "scripts", "check-chunk-budget.mjs");

function sizes(bytes) {
    return { raw: bytes.length, gzip: zlib.gzipSync(bytes, { level: 6 }).length };
}

function fixture() {
    const dir = mkdtempSync(join(tmpdir(), "glean-chunk-budget-"));
    const dist = join(dir, "dist");
    mkdirSync(join(dist, "chunks"), { recursive: true });
    const files = {
        "index.css": Buffer.from(".glean-panel{display:block}\n"),
        "chunks/a.js": Buffer.from("console.log('a');\n"),
        "chunks/a.css": Buffer.from(".glean-a{display:flex}\n"),
        "chunks/dock-panel.css": Buffer.from(".glean-dock{display:grid}\n"),
    };
    for (const [rel, content] of Object.entries(files)) writeFileSync(join(dist, rel), content);
    const config = join(dir, "chunk-budget.json");
    const baseline = { files: Object.fromEntries(Object.entries(files).map(([rel, content]) => [rel, sizes(content)])) };
    writeFileSync(config, `${JSON.stringify(baseline, null, 2)}\n`, "utf8");
    return { dir, dist, config, files, baseline };
}

function run(dir, config, extra = []) {
    return spawnSync(process.execPath, [SCRIPT, "--dist", join(dir, "dist"), "--config", config, ...extra], {
        encoding: "utf8",
    });
}

test("分包预算门禁：命中基线通过，增长/未登记/缺失均拒绝", () => {
    const { dir, dist, config } = fixture();
    try {
        const pass = run(dir, config);
        assert.equal(pass.status, 0, pass.stderr);
        assert.match(pass.stdout, /PASS — 4 files/);

        writeFileSync(join(dist, "chunks/a.js"), Buffer.from("console.log('a much longer chunk');\n"));
        const grown = run(dir, config);
        assert.equal(grown.status, 1);
        assert.match(grown.stderr, /chunks\/a\.js/);
        assert.match(grown.stderr, /gzip/);

        // 增长时 --update-baseline 拒绝上调且不改写配置
        const before = readFileSync(config, "utf8");
        const raise = run(dir, config, ["--update-baseline"]);
        assert.equal(raise.status, 1);
        assert.match(raise.stderr, /refusing to raise baseline/);
        assert.equal(readFileSync(config, "utf8"), before);

        writeFileSync(join(dist, "chunks/a.js"), Buffer.from("a\n"));
        writeFileSync(join(dist, "chunks/b.js"), Buffer.from("console.log('b');\n"));
        const untracked = run(dir, config);
        assert.equal(untracked.status, 1);
        assert.match(untracked.stderr, /chunks\/b\.js is not registered/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test("分包预算门禁：chunks/*.css 纳入同一只降不升棘轮", () => {
    const { dir, dist, config } = fixture();
    try {
        // 基线内的 CSS 分包通过
        assert.equal(run(dir, config).status, 0);

        // CSS 分包增长被拒绝
        writeFileSync(join(dist, "chunks/dock-panel.css"), Buffer.from(".glean-dock{display:grid;gap:8px;padding:12px}\n"));
        const grown = run(dir, config);
        assert.equal(grown.status, 1);
        assert.match(grown.stderr, /chunks\/dock-panel\.css/);
        assert.match(grown.stderr, /gzip/);

        // 新增未登记 CSS 分包被拒绝
        writeFileSync(join(dist, "chunks/dock-panel.css"), Buffer.from(".glean-dock{display:grid}\n"));
        writeFileSync(join(dist, "chunks/extra.css"), Buffer.from(".glean-extra{color:red}\n"));
        const untracked = run(dir, config);
        assert.equal(untracked.status, 1);
        assert.match(untracked.stderr, /chunks\/extra\.css is not registered/);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});

test("分包预算门禁：--update-baseline 只下调并登记新分包，清理已删分包", () => {
    const { dir, dist, config } = fixture();
    try {
        const smaller = Buffer.from("a\n");
        writeFileSync(join(dist, "chunks/a.js"), smaller);
        writeFileSync(join(dist, "chunks/new.js"), Buffer.from("console.log('new');\n"));
        const updated = run(dir, config, ["--update-baseline"]);
        assert.equal(updated.status, 0, updated.stderr);
        const next = JSON.parse(readFileSync(config, "utf8"));
        assert.deepEqual(next.files["chunks/new.js"], sizes(Buffer.from("console.log('new');\n")));
        assert.deepEqual(next.files["chunks/a.js"], sizes(smaller));
        assert.ok(next.updatedAt);

        // 清理已删除分包
        rmSync(join(dist, "chunks/new.js"));
        const pruned = run(dir, config, ["--update-baseline"]);
        assert.equal(pruned.status, 0, pruned.stderr);
        assert.equal(Object.hasOwn(JSON.parse(readFileSync(config, "utf8")).files, "chunks/new.js"), false);
        assert.equal(run(dir, config).status, 0);
    } finally {
        rmSync(dir, { recursive: true, force: true });
    }
});
