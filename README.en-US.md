<div align="center">

<img src="icon.png" width="88" alt="Lv Glean Logo" />

# Lv Glean (小驴拾遗)

[![Quality gates](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml)
[![CodeQL](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/codeql.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/codeql.yml)
[![Docs](https://img.shields.io/badge/Docs-docs.68298100.xyz-5e59cb)](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇)
[![Latest release](https://img.shields.io/github/v/release/xiaolv-suite/siyuan-glean?label=latest%20release)](https://github.com/xiaolv-suite/siyuan-glean/releases/latest)
[![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

**A local-first clip-to-library workflow for reading management, triage, read-later queues, and a deep-reading hub**

100% data sovereignty · structured reading lifecycle · eye-level margin notes · quote-card posters · four academic citation formats

**Current version: v2027.1.0**

[📖 Official Docs](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [中文说明](README.md) · [Latest Release](https://github.com/xiaolv-suite/siyuan-glean/releases/latest) · [Capability Matrix](docs/CAPABILITY-MATRIX.md) · [Feedback](https://github.com/xiaolv-suite/siyuan-glean/issues/new/choose)

🔌 [Xiaolv Suite MCP Integration & Unified Spec Guide](https://github.com/xiaolv-suite/xiaolv-ecosystem-workspace/blob/master/docs/MCP-GUIDE.md)

<br/>

<img src="preview.png" alt="Lv Glean Preview" width="880" />

</div>

---

## 📝 Recent Updates · 2027.1.0 Unified Release: O6 SQL Cleanup + Host Read-Only & Bounded-Log Primitives + Kit #99/#100/#102 Sync

**v2027.1.0 (2027-01-01)**

> This 2027.1.0 unified release for Lv Glean clears 9 SQL-without-LIMIT queries and joins the root O6 default-strict gate; integrates the first four-primitives batch (host read-only via `isHostReadOnly(window)`, ai-log / diagnostic ring / backup rotation / inbox recovery via `trimBoundedLogEntries`); syncs root kit #99/#100 (four primitives hardening + B8 bridge unknown fail-closed) and kit #102 host-readonly projections; and syncs the `!important` baseline to 6,697/138. User Markdown and budget thresholds stay unchanged; tracked `package.zip.sha256` has been written back from the actual Release assets.

- **O6 SQL-without-LIMIT cleanup (PR #132)**: 9 queries in `av.ts`, `client.ts`, `dead-link-audit-service.ts`, `enrich-service.ts`, `excerpt-service.ts`, `highlights.ts`, `library-paged-reader.ts` and `lifecycle-service.ts` now use ≤64 sharding / paging or explicit `LIMIT`, with a new `tests/o6-sql-limit-202710.test.mjs`; the root O6 gate defaults to strict and all 8 repos scan with 0 hits.
- **Four primitives batch 1 (PR #134)**: `clip-store.ts` and `ReaderTab.svelte` host read-only checks now use `isHostReadOnly(window)` (preserving document IAL / Protyle disabled semantics); `enrich-service.ts` ai-log (50), `diagnostic-ring.ts` (capacity 1..200), `backup-service.ts` (daily backup 7-copy rotation) and `inbox-recovery.ts` (50 slots, current item protected) use `trimBoundedLogEntries`.
- **Kit projection sync (PR #132 / #133)**: syncs `lv-boundary-schema` / `lv-bounded-log` / `lv-host-readonly` / `lv-window-bus`, B8 `ecosystem-bridge-kit` unknown fail-closed and `lv-ai-router` / `lv-secret-host` host-readonly projections; `.lv-kit.lock.json` refreshed (`generated=54` unchanged).
- **Redlines baseline (PR #131)**: syncs `scripts/important-baseline.json` to `!important` 6,697/138.
- **Ecosystem release (2027.1.0)**: SQL-without-LIMIT cleanup + O6 default strict, B8 unknown fail-closed, four-primitives hardening and 8-repo batch-1 integration, speed JS→TS 70/70, T-W4-07 PR4 shared kernel contract fixture and speed first integration, `!important` 6,697/138 and lv-cards kernel timeout cleanup.
- **Measured sizes & verification**: `dist/index.js` 784,913 raw / 260,064 gzip; `dist/index.css` 569,422 B; `dist/kernel.js` 37,442 B; `dist/plugin.json` 3,597 B (version 2027.1.0); `package.zip` 2,234,635 B / SHA-256 `b8672ef910c8f52c6cfef1387a859f487a64cb37961539cbc6875bbad0098817` (local Windows TZ=UTC snapshot; final size and SHA-256 follow the actual `v2027.1.0` tag CI Release, tracked `package.zip.sha256` has been written back from the actual Release assets); chunk-budget 33 files PASS (raw 3,518,566 / gzip 901,602); `pnpm check`, full `pnpm test`, `build`, `check:bundle`, `check:release`, `repro:audit`, `test:ui` (axe 0 critical/serious), `check-redlines`, `bazaar-release-preflight` and `bazaar-check` are recorded in `docs/CURRENT-STATUS.md`.

<details>
<summary>📜 Historical Release Notes Summary (click to expand / collapse)</summary>

- **v2026.12.75 (2027-01-01)**: Stage B sync-kit (kit #94) shared base projections and lock sync (PR #128), no business-source changes.

- **v2026.12.74 (2027-01-01)**: WP2 shared-kit closeout — lv-ui light muted contrast `#26262ea3 → #26262eb0`, seven notice-kit sub-12px sizes unified to 12px and Stage B sync-kit (PR #125).

- **v2026.12.72 (2027-01-01)**: Shared primitives closeout, 39 unkeyed `{#each}` cleared, WP2 hit-targets and deterministic audit.

- **v2026.12.71 (2026-12-31)**: P3 shared base and 12.71 Stage B sync.

- **v2026.12.70 (2026-12-31)**: Daily chunk, sharedSlots round-3 dedupe and 12.70 Stage B base sync.

- **v2026.12.69 (2026-12-31)**: Path C main-bundle slimming and 12.69 Stage B base sync.

- **v2026.12.68 (2026-12-31)**: Chunk export isolation, Doctor result card contrast and Stage B base sync.

- **v2026.12.67 (2026-12-31)**: Settings accessibility, real version injection and runtime injection dedupe.
- **v2026.12.66 (2026-12-30)**: Accessibility gate, microkernel canary and Stage B base sync.
- **v2026.12.65 (2026-12-30)**: README MCP guide interlink, read-only dead-link audit, Playwright UI Regression and Stage B base sync.
- **v2026.12.64 (2026-12-30)**: Wave 4 mobile 44px audit tuning, chunk namespace and Stage B base sync.
- **v2026.12.62 (2026-12-30)**: Wave 4 lv-doctor diagnostics, Stage B base and dependency convergence.
- **v2026.12.61 (2026-12-30)**: Wave 3 shared-base sync, deterministic packaging and monolith refactor.
- **v2026.12.60 (2026-12-29)**: URL conflict lookup moved to a single SQL join over `blocks`+`attributes` with normalized/WeChat inverted index O(1) lookup; bare "dry-run" migration copy and 3 residual Chinese strings in DockPanel cleared; Wave 2 Stage B shared lv-kit (36 lock entries, 6 new core primitives) plus CI/metadata slice.
- **v2026.12.57 (2026-12-29)**: diagnostic ring and temporary import progress moved out of the `petal/` sync directory (localStorage ≤50KB + independent IndexedDB LRU, zero sync-disk writes); shared Svelte runtime bridge lazy chunk and Svelte 5.63 with CSS budget unlock; Wave 1b shared lv-kit/`check-redlines.mjs`/CI alignment.
- **v2026.12.56 (2026-12-29)**: P0-3 fixes — official clip template header no longer counted as body, paired-bracket/`%28/%29` encoded URL source evidence, and `stripMarkdown` preserving code while stripping HTML tags/attributes.
- **v2026.12.54 (2026-12-28)**: Settings global search, SiYuan 1.3.0 compatibility and dependency maintenance — settings header search focuses with `/` or `Ctrl/Cmd+K` across 43 main settings in 8 categories with keyboard navigation and ~1.8s highlight (read-only, no settings writes); nullable `openTab()` guards (reader tab falls back to the native doc, workspace tab returns null with a prompt); five minor/patch devDependencies upgraded while Svelte stays OPEN; stale status pointers fixed; user Markdown, budget JSON and test baselines untouched.
- **v2026.12.53 (2026-12-28)**: Justified reader body and freely resizable reading width (hotfix) — only body paragraphs in reading mode enable justification while headings/quotes/lists/code blocks/tables and edit mode stay unaffected; drag handles on the paper edges plus a free-width slider (640–1600px), px readout, reset to default and persistence in preferences, with mobile staying full width and hiding handles/slider; user Markdown, budget JSON and test baselines untouched.
- **v2026.12.52 (2026-12-28)**: Highlight/underline direct-to-in-place flashcards (G-07) and maintenance closeout — when Lv Cards is installed and the source doc/block is valid, highlights turn into in-place attribute flashcards without a standalone card document, keeping fallbacks when Lv Cards is missing or the source changes; cleans stale CURRENT-STATUS pointers and bumps 6 GitHub Actions dependency updates; user Markdown, budget JSON and test baselines untouched.
- **v2026.12.51 (2026-12-28)**: mobile/coarse-pointer auto-focus guard and mobile reader bar/search/topbar spacing polish, A3 audit follow-up with global CSS slimming and chunk CSS brought into the read-only budget ratchet, plus lv-kernel-mcp and lv-kit hardening sync; user Markdown, budget JSON and shared kit untouched.
- **v2026.12.50 (2026-12-27)**: zeroed remaining bare Chinese literals (20→0), fixed the real 44×44 mobile outline copy touch target, and added the read-only kernel MCP `lv_glean` (`stats` / `list_inbox` / `search_items` / `get_item`; 60/60 isolated SiYuan 3.9.1 `/mcp` E2E passed); user Markdown, budget JSON and shared kit untouched.
- **v2026.12.48 (2026-12-27)**: UI modernization pilot (equivalent cascade cleanup, warm-paper tokenization and raw-amber close-out, safe linear icon split with outline hit areas, non-shell heavy-blur reduction), mobile 390 real-shot fixes (settings switches/focus rings and reading sync floating button), and shared lv-kit T0 sync (real-time `getDoc()` slimming for document plus kernel MCP wrapper); user Markdown, budget JSON and shared kit untouched.
- **v2026.12.43 (2026-12-25)**: Wave 1 core UX for Lv Glean — read/edit mode-switch re-entry guards with cancel tokens, paste-full-text capture fallback plus pending-review export/batch retry, and explicit truncation hints with queued clip-sync fallback; user Markdown, budget JSON and shared kit untouched.
- **v2026.12.42 (2026-12-25)**: maintenance patch (unified 8-plugin version sync, no functional changes); version fields and release docs only, user Markdown and budget values untouched.
- **v2026.12.41 (2026-12-25)**: Glean 2.0 and reliability root-cause fixes — warm paper reading theme (light/dark), auto-hiding reader toolbar with dynamic height, crash-breadcrumb diagnostic ring (cross-chunk singleton/bounded 60/redaction/export-clear/immediate flush on error), and unified candidate key order eliminating periodic full index rewrites; user Markdown, budget JSON and shared kit untouched.
- **v2026.12.40 (2026-12-24)**: Reader modernization, index write coalescing and mobile adaptation — four-tier desktop/mobile typography with appearance pill, more-menu roving/focus return/Alt blocking, fluid readable heatmap with horizontal scroll and year-switch roving/54 leap-year columns, skip-unchanged and same-tick index write coalescing, merged mark-done attribute/index writes, backup diff cards and container-query compact AI batch layout, plus review fixes; no shared-base changes, user Markdown, budget JSON and shared kit untouched.
- **v2026.12.39 (2026-12-24)**: Excerpt card keyboard safety, dark contrast and dirty-draft protection — excerpt cards no longer hijack keyboard events, dark read-later/change-date contrast reaches AA, the companion tab gains a one-click AI companion entry and five-tier layering, and dirty drafts in annotation/flashcard/author editors close via a three-way choice intercepting outer X/overlay/Esc; no shared-base changes, user Markdown, budget JSON and shared kit untouched.
- **v2026.12.38 (2026-12-24)**: Companion tab persistence, review removal safety and copy feedback — switching articles keeps the companion tab choice and refreshes fold nodes for the fold tab, review-queue removal requires a second confirmation with 8-second undo, and excerpt-copy failures report the real error; no shared-base changes, user Markdown, budget JSON and shared kit untouched.
- **v2026.12.37 (2026-12-23)**: Shared base AI security hardening, legacy zero-out and release workflow close-out — explicit/shared API keys must pass the authorized source allowlist, errors are redacted, AI wait overlays use unique per-instance ids, clean only their own stack layer and support initial focus and focus-trap restore; all 8 former legacy chunks are rebuilt from TypeScript (`legacyPatches: []`), `lv-kit-compass` aligns B-02 (hide only, no click-through) and fixes 51 stray C-08 parentheses, `lv-kit-capture` escapes title/data-doc-id and whitelists upload extensions; all 8 `release.yml` files switch to the org `reusable-plugin-release` template with dry-run validation; user Markdown, budget JSON and shared kit unchanged.
- **v2026.12.36 (2026-12-22)**: Shared base batch 0 security hotfix and release-gate close-out — vault cross-year combined backups/quarantine/fail-closed, reconcile empty-shell batching and SQL fail-closed, Block Assistant 3.9 encrypted-notebook fail-closed/read-only/attribute preservation/formatting rollback, AI official-ID whitelist/cache source isolation/fail-closed secret writes/Tier2 allowedHosts/URL private-network redirect path validation/public-pool expectedOrigin egress binding, native/third-party `#message` snackbars stay visible while the notice center archives silently, and release-gate files-schema budget rules; user Markdown, budget JSON and shared kit unchanged.
- **v2026.12.34 (2026-12-21)**: Accessibility & style hygiene close-out — five WP2 contrast fixes reach AA 4.5, reduced-motion is unified with `transition: all` cleanup, unused `--glean-gm-faint` is removed, and pending-review titles use `--glean-ink-2` with fallback; user Markdown, budget JSON and shared kit are unchanged; `pnpm check`, full `pnpm test` (2181 tests), `pnpm build`, `check:bundle`, `check:chunks` and `check:release` all green.
- **v2026.12.33.1 (2026-12-21)**: Single-repo release: Whale Quick Comment v3.1.0 deep integration — use Whale only when installed, activated/trial valid, not version-blocked, and exposing `handleAddComment`; otherwise fall back seamlessly with a built-in annotation hint. Read-mode primary annotation routes to a single 🐋 button and restores the anchor; public methods preferred with 3 controlled IAL/block fallbacks; 22-check real SiYuan 3.9.0 Electron pilot passed.
- **v2026.12.33 (2026-12-20)**: Mobile Space & Density Spec v1 batch 2: topbar 53→48px, filter summary 46→40px, filter trigger 34px visual + 44px real hit area, cards 109px, first-screen visible cards 3→5, three bottom buttons on one row; 320px and 130% font no horizontal overflow.
- **v2026.12.32 (2026-12-20)**: KIT P1 and follow-up batch (KIT-09/10/11/04/05): streaming reader release with 404/405-only fallback, explicit owner lifecycle for router/gate/ui-prefs, notice listeners tied to owners, snackbar/external-popup convergence; shared kits externalized and regressions aligned.
- **v2026.12.28 (2026-12-18)**: Synced shared K-01/K-02: notice-kit zero-behavior slimming, Compass lazy chunk `lv-kit-capture.js`, backup/restore moved into `lv-kit-vault.js`; release whitelist and equal-length `dock-panel`/`highlight-view` copy stay within budget.
- **v2026.12.22 (2026-12-17)**: GL-B1 mobile touch targets ≥44px; GL-B2 library empty-state CTA opens triage confirmation; GL-B3 desktop toolbar sort icon fix; GL-B5 preview mock with 9 views reporting zero errors.
- **v2026.12.21 (2026-12-17)**: Shared base sync (safe confirm keyboard, honest pending-tasks copy, notice/search/settings/recovery/AI/block-assistant/governance gates); Glean sync churn fixes (backup scheduling, stable export ordering, prefs equality short-circuit, orphan cleanup and compact daily backup) and mobile home UI fixes.
- **v2026.12.19 (2026-12-16)**: Desktop opens Lv Glean reader by default (`reader.nativeTab` default `false`); `DockPanel` moved into a lazy chunk, main gzip 277,604→197,493 B; clip conflict returns `conflict`/`already`; Compass D4 sync.
- **v2026.12.18 (2026-12-15)**: SY2 library AV pagination completeness proof; SY3 in-place flashcard recovery and V2 source-block reuse; SY4 200-row paged library loading and return position; GH2 release provenance, GH6 3.8 degraded notice and lv-kit sync.
- **v2026.12.17.1 (2026-12-14)**: SY1 clipping creation timeout safety: pre-generated `requestId` persisted before creation; timeout only trusts this credential, zero writes/deletes for same-name old documents; self-proving delete, legacy queue to review, four-entry isolation, full-body readback verification.
- **v2026.12.17 (2026-12-17)**: Unified stable release: EN-wire hooks, >50-row AV pagination root fix, encrypted-notebook/data safety, ReaderTab moved into `reader-dialogs` chunk (-255,959 B), OPT-11a mobile interaction and OPT-11b i18n compatibility.
- **v2026.12.14 (2026-12-11)**: Wave 1: main bundle 1,134,280 B, new `reader-dialogs` and `workbench-preview` chunks, 3.9 flashcard V2 wiring, shared encrypted-notebook guard delegation, Host `$state.raw`.
- **v2026.12.13 (2026-12-11)**: Unified 8-plugin version number; no business behavior changes, carries over the previous release and syncs docs/changelog.
- **v2026.12.12 (2026-12-11)**: Encrypted-notebook admission covers every write path, import progress returns real reasons, tier-5 "offline rule draft" label, reading anchor excludes encrypted notebooks, data contract D-0426 and lv-kit router protocol v2.
- **v2026.12.3 ~ v2026.12.0 (2026-12-02 ~ 12-01)**: Cross-version style isolation and Compass self-healing; Wave 1B monthly sharding, `clip-sync-queue` recovery, library body Q&A and `doc#59` notifications; Wave 1A unforgeable bridge credentials/cross-window safety; safety hemostasis, fail-closed daily note and strict notebook closure.
- **v2026.11.1 (2026-11-30)**: v4.1 unified calendar release: isolated AI usage errors, tag SQL/on-demand notebook/reading-position debounce fixes, in-place attribute flashcards.
- **v1.4.18 (2026-11-30)**: v4.0.1 toggles persisted to disk, block-assistant `make-superblock-card`, stacked triage list layout polish.
- **v1.4.17 (2026-11-30)**: v4.0 main bundle slimmed by 431.0 KB (12 deterministic IIFE chunks), grounded local library Q&A, kit upgrade.
- **v1.4.16 (2026-11-30)**: v3.1 cross-plugin closure, icon compliance, unified AI router, block-assistant Plan B, Android/narrow desktop fixes.
- **v1.4.15 (2026-11-29)**: Reference/archive zero-debt model, read-only TTS and back-to-top, mobile bottom-bar avoidance, native `memo` protection, v210 third-round cleanup.
- **v1.4.14 (2026-11-28)**: v200 kit slimming, native Compass icon, cross-device snapshot vault, AI privacy gate, R9 deep fixes.
- **v1.4.13 (2026-11-27)**: Graphite-Mist 4-entry navigation and reader/highlights redesign, safe unregister without deleting bodies, blindspot closeout and zero Protyle DOM residue.
- **v1.4.12 (2026-11-26)**: Ecosystem refactor milestone: preview-mode selection excerpts and Ghostreader, 15 `.lv-ai-thinking` wait cards, four-level folded daily-note zone, three shared hubs and 60fps rebuild.
- **v1.4.11 ~ v1.4.5 (2026-11-23 ~ 11-04)**: Deferred rolling backups and index generation guard; SiYuan 3.8.10+ native doc-tree menu/focus-mode dock collapse, tag alias Esc; topbar context menu and layer governance; mobile dual entry/fullscreen panel/five-state bar loop.

> 📌 Full version history: [CHANGELOG.md](CHANGELOG.md).

</details>

![Live Demo](assets/demo-siyuan-glean.webp)

> 📺 Full interactive guides & HD video walkthroughs: [Lv Glean Official Docs](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [Ecosystem Integration Guide](https://docs.68298100.xyz/40-插件联动指南)

---

## 🐴 XiaoLv SiYuan Plugin Ecosystem

Lv Glean is one of the 8 official marketplace plugins in the XiaoLv ecosystem. All plugins share Lv Compass (persistent topbar hub), workspace-wide penetration search, and unified backup/restore:

| Plugin | Core Purpose | Marketplace / Repository |
| :--- | :--- | :--- |
| **Lv Check-in** | Local-first habit tracking, schedule reminders, and multi-dimensional yearly heatmaps | [`siyuan-checkin`](https://github.com/xiaolv-suite/siyuan-checkin) |
| **Lv Home** | 1-to-1 household archive, license/policy expiry alerts, and LifeLog sync | [`siyuan-home`](https://github.com/xiaolv-suite/siyuan-home) |
| **Lv Contacts** | One-person-one-doc relationship management, offline China map, and pre-meeting briefs | [`siyuan-contacts`](https://github.com/xiaolv-suite/siyuan-contacts) |
| **Lv Glean** | Deep reading of clippings, grounded library Q&A, and four academic citation formats | [`siyuan-glean`](https://github.com/xiaolv-suite/siyuan-glean) |
| **Lv Cards** | Native FSRS scheduling, SiYuan 3.9 V2 dual compatibility, and fast card authoring | [`siyuan-lv-cards`](https://github.com/xiaolv-suite/siyuan-lv-cards) |
| **Lv Exam** | Full mock exam environment, targeted wrongbook drills, and A4 two-column paper printing | [`siyuan-exam`](https://github.com/xiaolv-suite/siyuan-exam) |
| **Lv Common** | Native block snippets, dynamic variable templates, snippet nesting, and safe clipboard history | [`xiaolv-common`](https://github.com/xiaolv-suite/xiaolv-common) |
| **Lv Speed Switch** | Instant tab switching, snippet stack, Snippet Studio, and smart Floating Ball | [`siyuan-speed-switch`](https://github.com/xiaolv-suite/siyuan-speed-switch) |

💬 **Official community & feedback QQ group**: **871707735** (developers online; bug reports, usage feedback, and feature ideas welcome).

---

## 🎯 Positioning & Core Philosophy

Lv Glean is a **local-first read-it-later and deep-reading hub** inside SiYuan Note, built to end the "clip once, pile up forever" problem:

| Pain Point | Traditional Clipping Extensions / Read-Later Apps | Lv Glean Solution |
| :--- | :--- | :--- |
| **Data silos & service shutdowns** | Clipped articles live on third-party servers; formatting breaks, images disappear, and notes cannot be linked. | **100% data sovereignty**: content lives in native SiYuan document attributes (`custom-clip-*`) inside local notebooks; uninstalling the plugin loses no data. |
| **Collected but never read** | Hundreds of saved articles are never opened, and the inbox grows into overwhelming debt. | **Structured 6-Stage Reading Lifecycle**: **Triage/Inbox → Later → Reading → Reference / Done → Archived**. |
| **No output after reading** | Highlights are forgotten after a few days and never become structured knowledge. | **Deep companion-reading loop**: eye-level margin notes, selection capsule quote cards, and one-click transfer to Lv Cards (FSRS flashcards). |
| **Academic citations are tedious** | Citing papers or reports produces inconsistent formats requiring manual author/date typing. | **Four international citation formats**: one-click GB/T 7714, BibTeX, APA, and MLA 9th citations with block-reference backlinks. |

---

## ✨ Core Capabilities

- **📚 Library Workbench & Grounded Body Q&A**: Table, Kanban, and Card views with adaptive rail width (180–420px); grounded body-text Q&A (`library-qa.ts`), async `clip-sync-queue` cross-window inbox sync recovery, multi-token AND search, rail context menu, and full-keyboard 2D navigation.
- **📖 Companion Reader & In-Place Flashcards**: Balanced 3-zone topbar and 5 dedicated companion tabs; preview selection capsule supports "Excerpt as Quote", 4-color highlights, annotations, **Ghostreader** inline Q&A, translation, quote cards, and **in-place non-intrusive attribute flashcards**; includes formatting dialog, Zen fullscreen (`F11`), 5-tier semantic folded reading (`Alt+Z`), and read-aloud highlight tracking.
- **🐴 Shared Ecosystem Hub & Privacy Gate**: Integrates **Lv Compass & Quick Action Dock** (20 actions / 3 scenes / short aliases / custom workshop), minimalist notice center, `Alt+B` Block Assistant, and `lvAiGate` privacy gate; interoperates with Lv Cards (one-click flashcard creation), Lv Contacts (author profile recognition), Lv Common (one-click phrase capture), and Lv Check-in (reading-duration reconciliation).
- **📱 Mobile & Full-Screen Touch Optimization**: 100vw/100dvh full-screen reading host, five-state bottom quick bar, Aa typography slider for font size/line height, pull-to-close gesture, and soft-keyboard avoidance.

---

## 📦 Installation

1. **SiYuan Marketplace (Recommended)**: Open SiYuan `Settings → Marketplace → Plugins`, search for **"Lv Glean"** (`小驴拾遗` or `siyuan-glean`), click Install and Enable;
2. **Manual release archive installation**:
   - Download `package.zip` from [GitHub Releases](https://github.com/xiaolv-suite/siyuan-glean/releases/latest);
   - Extract it into `<workspace>/data/plugins/siyuan-glean`;
   - Enable **Lv Glean** in SiYuan `Settings → Plugins`.

---

## 🚀 Quickstart: 3 Steps to Run Your First Scenario

1. **Step 1: Confirm a clipping or add an existing article**: click the Lv Glean tile in the topbar Lv Compass (or press `Ctrl + Alt + G` / macOS `⌥⌘G`) to open the library, switch to **Triage**, choose an article clipped into SiYuan, and click **Add to Library** on the card;
2. **Step 2: Companion read, annotate, and Ghostreader**: enter the Companion Reader (**Start / Continue Reading** opens it by default; the preview pane or native reading bar also offers **Open in Lv Glean Reader**; enabling "Use SiYuan native tab when reading" in settings opens the native SiYuan tab instead). In preview mode, select a passage to use "Excerpt as Quote", 4-color highlights, **Annotate**, or **Ghostreader** inline Q&A;
3. **Step 3: Mark done and consolidate knowledge**: click **⋯ → ✓ Done and next** in the top right to move the article to Done and record it in the daily note `#### 🐴 小驴记录` folded zone; click **Quote Card** to export a high-resolution image, or **Convert to Flashcard** to create spaced-repetition cards.

---

## 🖥️ Core Panels & Interface Guide

| Panel Name | Access / Entry | Core Role & Scenario |
| :--- | :--- | :--- |
| **Triage** | Left rail "Triage" | Clipping buffer: merges candidate clippings and newly captured `Inbox` articles; verify source URLs and admit to the reading list, move to Reference, or unregister. |
| **Reading List** | Left rail "Reading List" | Main reading workspace: top segmented views (**All Unread / Reading / Later / Done**), Table & Kanban, full-text search, faceted filters, and right preview pane. |
| **Highlights** | Left rail "Highlights" | Cross-library inspiration wall: review highlights and annotations, filter by color/carded state, export reading notes, or batch-convert to flashcards. |
| **Reference & Archive** | Left rail "Reference & Archive" | Dual-mode archive: **Reference** (read-only reference shelf) and **Archived** (knowledge archive), both restorable to the Reading List. |
| **Unregistered Docs** | Left rail bottom "Unregistered Docs" | Safe withdrawal log: tracks documents removed from Glean management while keeping the original SiYuan note intact; supports one-click recapture. |
| **Reading Stats & Tools** | Left rail bottom "Reading Stats & Tools" | Personal data and toolbox: **Reading Stats** (365-day heatmap, completion funnel) and **Daily Picks / Resurface** (daily light reading, roaming blind box, older-clipping migration, batch import). |
| **Companion Reader** | "Start / Continue Reading" in the library opens it by default; "Open in Lv Glean Reader" in preview/native reading bar; `reader.nativeTab` switches to the native SiYuan tab | Immersive reading hub: 3-zone topbar and collapsible companion panel (Highlights, Outline, Companion & Tools), selection capsule, and Ghostreader. |
| **Roaming Blind-Box Drawer** | Workbench menu / `Shift+B` / `B` (no cursor) | Serendipitous discovery: picks an unread or reference article by time budget and tags to break the filter bubble. |
| **WeRead Guide** | WeRead badge in preview / reader | Generates clean WeRead share links and opens distraction-free reading in SiYuan. |

---

## ⚙️ Settings Reference (Category / Option / Default / Business Impact)

| Category | Setting | Key | Default | Business Impact & Recommendation |
| :--- | :--- | :--- | :---: | :--- |
| **Workspace & Storage** | Library anchor notebooks | `anchorNotebooks` | `[] (empty)` | Only clippings in checked notebooks are scanned for evidence; other private notes are not touched. |
| **Daily Picks** | Daily recommended count | `resurface.dailyCount` | `3` | Number of pending articles recommended in Daily Glean (3–5 recommended). |
| **Reading Experience** | Use SiYuan native tab when reading | `reader.nativeTab` | `false` | Off (default): Start/Continue Reading opens the in-plugin Companion Reader tab (article left, companion panel right, auto-resume). On: uses SiYuan's native tab; the Companion Reader remains available via "Open in Lv Glean Reader"; mobile always uses native. |
| **Reading Experience** | Default reader mode | `reader.defaultMode` | `"read"` | `"read"` is companion preview mode (supports selection excerpts/Ghostreader); `"edit"` is native Protyle editing. |
| **AI Enhancements** | AI enrichment mode | `ai.enrichMode` | `"manual"` | Manual trigger by default (`"off"` / `"manual"` / `"auto"`); strictly zero silent outbound requests. |
| **AI Enhancements** | Reader AI / article selection Q&A | `ai.readerAiEnabled` / `ai.articleQuestionEnabled` | `true` / `false` | The first controls Companion tab summaries, translation, and Ghostreader (on by default, subject to AI channel and daily quota); the second separately controls asking about selected text in "Ask Article". |
| **AI Channel** | AI service channel | `ai.channel` | `"siyuan"` | `"siyuan"` connects to SiYuan built-in AI; `"custom"` supports an OpenAI-compatible endpoint (API key stored in SiYuan's secret vault). |

---

## ⌨️ Keyboard-First Workflow & Hotkey Cheat-Sheet

| Shortcut | Action | Context |
| :--- | :--- | :--- |
| `Ctrl + Alt + G` / `⌥⌘G` | Open / switch the Lv Glean Library Workbench | Global in SiYuan |
| `Ctrl + Alt + R` / `⌥⌘R` | Continue reading the most recent or currently reading article | Global in SiYuan |
| `/` or `Ctrl + F` | Focus the search box (multi-token AND search in the workbench; body search in the reader) | Workbench / Companion Reader |
| `J` / `K` or `↑` / `↓` | Move the list/board keyboard cursor (`J`/`K` scrolls body text in the reader) | Library list / Companion Reader |
| `P` / `1` ~ `5` | Cycle or directly set the focused article's priority (`P1`–`P5`) | Library list (active cursor) |
| `M` | Cycle `1★–5★` rating in the library list; mark the current article as done in the reader | Library list / Companion Reader |
| `D` | Mark the focused article as Done | Library list (active cursor) |
| `Alt + E` / `Alt + X` | Toggle read/edit mode (`Alt + E`); send the selected excerpt to Lv Cards (`Alt + X`) | Companion Reader |
| `Alt + P` | Cycle reading themes (Follow SiYuan / Paper / Eye-care) | Companion Reader |
| `Alt + Z` | Toggle 5-tier semantic outline folded reading mode | Companion Reader |
| `F11` | Enter / exit Zen fullscreen reading mode | Companion Reader |
| `Esc` | Close body search, Ghostreader, selection excerpt, Zen mode, or clear list cursor in order | Overlays / Library / Reader |

---

## 🔒 Data Storage, Lifecycle & Local-First Privacy

- **Local storage location**: `data/storage/petal/siyuan-glean/`
  - `settings.json`: workspace anchors, reader and AI channel preferences (never stores plaintext API keys);
  - `ui-prefs.json`: workbench view, tag aliases, and mobile/desktop reading typography preferences;
  - `glean-index.json`: reading queue, archive state, candidate list, and reading positions (rebuildable from document attributes);
  - `daily-backup-index.json`: daily rolling snapshot index;
  - `ai-usage.json` / `ai-batch.json`: AI usage claims and batch job logs.
- **Cross-device recovery base (`lvSnapshotVault`)**: integrated with the shared vault; debounced and compressed backups of reading queue, carded state, reading positions and preferences go to `/data/storage/petal/xiaolv-suite/vault/devices/<deviceId>/` (`manifest.json` + `siyuan-glean.lvsnap.gz`), synced with the workspace; exports automatically strip all API keys/tokens and protect non-empty snapshots from empty overwrites.
- **Annotations are not a separate index**: margin notes and highlights are native SiYuan blocks saved with the document; there is no cross-document `annotations.json`.
- **Bodies stay local**: every managed article is a native SiYuan document with metadata in standard block attributes; the plugin never modifies body Markdown, and data moves with the workspace.
- **Transparent AI & privacy control**: zero telemetry. AI summaries, translation and companion reading run only on explicit request and prefer SiYuan built-in AI; external endpoints receive requests only when you explicitly configure them or authorize a shared ecosystem key. Lv Compass offers one-click "SiYuan Built-in AI Only" (`aiSiyuanOnly`), and shared-key permission can be revoked per plugin.

---

## ❓ FAQ & Troubleshooting

- **Q1: Will Glean automatically turn all my notes into articles?**
  **A: Never.** Glean follows explicit confirmation: each article requires a user click on "Capture" or a user-defined clipping rule. Ordinary notes are never polluted.
- **Q2: Will my articles and annotations be lost if I disable or uninstall the plugin?**
  **A: No.** Article bodies are standard SiYuan notes, and highlights/annotations are native SiYuan blocks. They remain intact with zero loss even after uninstalling the plugin.
- **Q3: Will the workbench block the article on mobile?**
  **A: No.** The mobile full-screen workbench gracefully dismisses when opening an article, revealing the underlying note without a second manual close.

---

## Community Feedback & Development

Please submit bug reports and feature suggestions via [GitHub Issues](https://github.com/xiaolv-suite/siyuan-glean/issues/new/choose). Include your SiYuan version, plugin version, frontend type, and reproduction steps. Remove sensitive information (titles, body text, URLs, keys) from screenshots or logs first.

- Development & testing rules: read [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md)
- Capability boundary & environment matrix: [docs/CAPABILITY-MATRIX.md](docs/CAPABILITY-MATRIX.md)
- Real-environment acceptance and known blockers: [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) and [docs/BLOCKERS.md](docs/BLOCKERS.md)
- Engineering build & delivery: requires Node.js `>=24` and pnpm; common commands `pnpm check`, `pnpm test`, `pnpm build`

---

## License

[MIT](LICENSE)
