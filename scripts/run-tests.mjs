#!/usr/bin/env node
/**
 * Dynamically discover `tests/*.test.{ts,mjs,cjs}` and hand them to `node --test`.
 * Keeps `pnpm test` from drifting into a hardcoded file list; new test files are picked up
 * automatically. The lv-kit generated reliability suite stays on its dedicated script
 * (`pnpm test:ecosystem:reliability`) so the main suite remains fast.
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const STANDALONE_TEST_FILES = new Set(["ecosystem-reliability.test.cjs"]);

const testFiles = readdirSync(resolve(root, "tests"))
    .filter((name) => /\.test\.(?:ts|mjs|cjs)$/.test(name) && !STANDALONE_TEST_FILES.has(name))
    .sort()
    .map((name) => `tests/${name}`);

if (testFiles.length === 0) {
    console.error("[run-tests] no test files discovered under tests/");
    process.exit(1);
}

const args = [
    "--import",
    "./tests/ts-extensionless-resolve.mjs",
    "--import",
    "./tests/setup-kit-chunks.mjs",
    "--test",
    ...process.argv.slice(2),
    ...testFiles,
];
const child = spawnSync(process.execPath, args, { cwd: root, stdio: "inherit" });
if (child.error) {
    console.error(`[run-tests] failed to launch node --test: ${child.error.message}`);
    process.exit(1);
}
process.exit(child.status ?? 1);
