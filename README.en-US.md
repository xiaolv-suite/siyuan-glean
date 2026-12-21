<div align="center">

<img src="icon.png" width="88" alt="Lv Glean Logo" />

# Lv Glean (小驴拾遗)

[![Quality gates](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/ci.yml) [![CodeQL](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/codeql.yml/badge.svg)](https://github.com/xiaolv-suite/siyuan-glean/actions/workflows/codeql.yml) [![Docs](https://img.shields.io/badge/Docs-docs.68298100.xyz-5e59cb)](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) [![Latest release](https://img.shields.io/github/v/release/xiaolv-suite/siyuan-glean?label=latest%20release)](https://github.com/xiaolv-suite/siyuan-glean/releases/latest) [![License](https://img.shields.io/badge/license-MIT-green.svg)](LICENSE)

> Organize SiYuan clippings into a library for confirmation, read-later queues, reading management, and review; eligible SiYuan inbox items can also be imported when prerequisites are met.

Lv Glean organizes clippings and articles already in SiYuan. It does not crawl the web, and ordinary notes are never captured just because they sit in a selected notebook. You review the source evidence and confirm each candidate before it enters the library.

**Current version: v2026.12.34**

[📖 Official Docs](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [中文说明](README.md) · [Latest Release](https://github.com/xiaolv-suite/siyuan-glean/releases/latest) · [Capability matrix](docs/CAPABILITY-MATRIX.md) · [Feedback](https://github.com/xiaolv-suite/siyuan-glean/issues/new/choose)

<br/>

<img src="preview.png" alt="Lv Glean Preview" width="880" />

</div>

---

![Live Demo](assets/demo-siyuan-glean.webp)

> 📺 Full interactive guides & HD video walkthroughs: [Lv Glean Official Docs](https://docs.68298100.xyz/21-拾遗/21.1-拾遗-介绍篇) · [Ecosystem Integration Guide](https://docs.68298100.xyz/40-插件联动指南)

## 📝 Recent Updates · 2026.12.34 Accessibility & Style Hygiene Close-out: WP2 AA Contrast, Unified reduced-motion and Dead Token Cleanup

**v2026.12.34 (2026-12-21)**

> Follows `v2026.12.33.1`. This release focuses on accessibility and style hygiene: five WP2 contrast fixes now meet AA 4.5, reduced-motion disables animations while keeping opacity fades, dead token `--glean-gm-faint` is removed, and pending-review titles use the defined `--glean-ink-2` token (fallback preserved). User Markdown, budget values (`chunk-budget.json`/`bundle-budget.json`), shared kit and ecosystem test counts are unchanged.

- **WP2 contrast AA 4.5**: teal brand accent `#5B6AD0→#5564CE`; new `--glean-color-wechat-ink` (light `#0B7A3E` / dark `#34D399`) replaces WeChat-green text; status text switches to `--glean-st-inbox-text` / `--glean-st-done-text` / `--glean-gm-muted`; adds the `tests/a11y-glean-styles.test.ts` contrast matrix and updates theme-palette tests.
- **Unified reduced-motion**: the `prefers-reduced-motion` block uses `animation: none !important` while keeping opacity fades, and `transition: all` is replaced with explicit property transitions; guarded by `tests/accessibility.test.ts`.
- **Dead token & title fallback**: removes the unused `--glean-gm-faint`; pending-review titles use `--glean-ink-2` while keeping the `var(--glean-ink-1, var(--glean-ink-2))` fallback.
- **Verification**: `pnpm check`, full `pnpm test` (2181 tests / 2180 pass / 0 fail / 1 skipped), `pnpm build`, `pnpm check:bundle`, `pnpm check:chunks`, `pnpm check:release` all green with no budget JSON changes; local build measurements are filled in the build commit, see `docs/CURRENT-STATUS.md` and `docs/RELEASE-CANDIDATE.md`.

## 📝 Previous Release · 2026.12.33.1 Whale Quick Comment v3.1.0 Deep Integration: Usability Gate, Primary Annotation Routing & Converged Write-back

**v2026.12.33.1 (2026-12-21)**

> Single-repo patch release following `v2026.12.33` (Lv Glean only; the other 7 plugins stay at `2026.12.33`). It upgrades the HaoCeans/siyuan-comment (Whale Quick Comment) v3.1.0 integration from "clickable when installed" to "use Whale only when usable, otherwise fall back seamlessly". User Markdown is untouched; release budgets (`chunk-budget.json`/`bundle-budget.json`), shared kit and ecosystem test counts are unchanged.

- **Usability gate & fallback hint**: a Whale plugin is usable only when installed + `isActivated()` (trial/permanent/timed license not expired) + not `siyuanVersionBlocked` + exposes `handleAddComment` (exceptions count as unavailable). When unavailable, 🐋 comment, AI explain, slide annotation, margin notes and editor entries are all disabled without errors; the companion sidebar shows "Whale Quick Comment is not activated or is incompatible with this SiYuan version; using Glean's built-in annotation" and native annotations keep working.
- **Read-mode primary annotation routing**: when Whale is usable the selection toolbar shows a single `🐋 批注` button (no parallel native button) and native entry is hidden; otherwise the native Glean annotation input/save path is used. Clicking 🐋 in read mode routes to edit mode and restores the reading anchor (v3.1.0 requires `data-node-id` on preview blocks; locate failures show a hint and return without looping).
- **Converged write-back & safety**: tags/replies/reply deletion/opening Whale editor prefer public methods (`setCommentTag`/`addReply`/`deleteReply`/`openCommentEditorForBlock`, etc.); only three write paths without a public API keep controlled IAL/block fallbacks (`updateHighlightMemo` body, `deleteAnnotation` block+refs, `setAnnotationColor` highlight-style) guarded by `usable`/try-catch; no direct writes to Whale's private `currentDocId` (uses `refreshCurrentDocId?.()` safely); color mapping is unified (default/cyan/red→pink) without touching Glean-native annotations; deleted source shows "source deleted" in margin notes and sidebar; `AnnotationEditorDialog` now receives callbacks wired by both parent views.
- **Known boundaries**: read-mode 🐋 still switches to edit and restores the anchor; three direct-IAL paths remain controlled fallbacks; group deletion only handles the target block; legacy Glean annotations are not listed in Whale's sidebar; the 3.9.0 edit→read crash hardening is NOT part of this release (not reproduced after restart; candidate hardening remains a follow-up); acceptance verifies edit routing + anchor visibility + `handleAddComment` invocation (the Promise stays pending until the comment editor is completed).
- **Verification**: `pnpm check`, full `pnpm test` (unit 2175 + ecosystem 81), `pnpm build`, `pnpm check:bundle`, `pnpm check:chunks`, `pnpm check:release` all green with no budget JSON changes; a real SiYuan 3.9.0 Electron automated pilot (`glean-whale` scenario) passed — native annotations work when Whale is absent, fallback hint when inactive, single 🐋 button + edit routing under trial/activated, 3 rounds of edit↔read without crashes (22 checks, 7 screenshots); see `docs/CURRENT-STATUS.md` and `docs/RELEASE-CANDIDATE.md`.

## 📝 Previous Release · 2026.12.33 Mobile Space & Density Spec v1 Batch 2: Tighter Topbar/Filters/Cards and Real 44px Hit Targets

**v2026.12.33 (2026-12-20)**

> Builds on `v2026.12.32`. This release lands Lv Glean's mobile space & density spec v1 batch 2: the mobile Triage/Library topbar drops 53→48px, filter summary 46→40px, filter trigger visual 34px with a real 44px hit area, cards 126.4/147.1→109px, first-screen visible cards 3→5, and the three footer actions stay on one row; 320px and 130% font overflow is fixed, light/dark regressions pass, and desktop 1440×900 remains pixel-identical. New rules ship only in the lazy `dist/chunks/dock-panel.css` (+4,484 B raw, not tracked by chunk-budget.json); user Markdown and budget values are unchanged.

- **Tighter cards & topbar**: mobile topbar 48px, filter summary 40px, trigger/footer buttons visually 34px, cards 109px, two-line clamped 44px title; first-screen visible cards 3→5 across light, dark, and library views.
- **44px hits & narrow screens**: trigger, footer actions, and list-more button keep 44px hit areas via real `::after` pseudo-elements; 390×844 hit matrix 20 controls × 9 points bad=0; 320px and 130% font have no horizontal overflow; desktop 1440×900 Before/After screenshots are byte-identical.
- **Gates & verification**: adds `tests/topic151-mobile-density.test.ts`; results for `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:bundle`, `pnpm check:release` per release record.

## 📝 Previous Release · 2026.12.32 Shared Lifecycle & Security Close-out: KIT P1 + KIT-09/10/11/04/05

**v2026.12.32 (2026-12-20)**

> Builds on `v2026.12.31`. This release completes the KIT P1 shared-layer/CI close-out and includes the KIT-09/10/11/04/05 follow-up batch: streaming reader release and 404/405-only fallback, explicit owner lifecycle for router/gate/ui-prefs, notice listeners bound to owners, snackbar post-then-hide, and external modal harmonization off by default with hide-only/no auto-click behavior; Lv Glean also externalizes shared kits for chunk builds and aligns regressions. User Markdown and budget values are unchanged.

- **KIT P1 shared base**: KIT-01 topbar convergence and last-owner restore; KIT-06 AI route-policy denial fallback without interruption; KIT-13 bridge cycle/re-entry protection and caller-proof; KIT-07/08 unified secret-host write path, gate default-deny, router/notice integration, and 12px alignment.
- **KIT-09/10/11 lifecycle**: streaming reader cancels/releases in finally and falls back only on 404/405; router/gate/ui-prefs install explicitly and restore globals across bundles; notice listeners and side effects clean up with owners and support reload.
- **KIT-04/05 safety**: native snackbar posts first and hides only when a visible replacement exists; external modal harmonization is off by default and explicit opt-in, with the compressed chunk removing auto-click and keeping recoverable hiding.
- **Lv Glean chunks & regressions**: shared kits externalized to main-entry globals; r9 `hasSecret` semantics and bridge stub aligned with KIT-10 multi-import; results for `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:bundle`, `pnpm check:release` per release record.

## 📝 Previous Release · 2026.12.28 Shared Base K-01/K-02 Chunk Sync & Release Gate Whitelist Alignment
**v2026.12.28 (2026-12-18)**

> Builds on `v2026.12.22`. No new features: syncs the shared lv-kit K-01 notice-kit zero-behavior slimming and the K-02 Compass `lv-kit-capture.js` lazy chunk (backup/restore moved into `lv-kit-vault.js`), and registers the new chunk in the release gate whitelist; equal-length log copy replacement keeps `dock-panel`/`highlight-view` chunks within budget; user Markdown and budget baselines are unchanged.

- **Shared base (K-01/K-02)**: zero-behavior slimming of `lv-notice-kit`; Compass splits out `lv-kit-capture.js` with backup/restore in `lv-kit-vault.js`; `publish.resources` and `scripts/check-release.mjs` whitelist updated.
- **Chunk budget guard**: equal-length log copy replacement in `dock-panel`/`highlight-view` restores gzip/raw budgets with no behavior change.
- **Verification**: `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:bundle`, `pnpm check:release` results per release record.

## 📝 Previous Release · 2026.12.22 Mobile Touch & Empty-State Close-out, Library Primary CTA and Preview Fixture Fixes

**v2026.12.22 (2026-12-17)**

> Builds on `v2026.12.21`. This release closes out mobile touch targets/empty states and fixes preview fixture debt (GL-B1/B2/B3/B5): mobile empty-state actions, eight Settings tabs, restore-defaults/hide-hint targets are at least 44px; the empty Library primary CTA goes straight to triage confirmation when triage items exist; the desktop toolbar sort icon is fixed; the stale `scripts/visual` preview mock is repaired; user Markdown is unchanged and main/chunk budgets do not increase.

- **GL-B1 touch targets ≥44px**: mobile empty-state guide buttons, eight Settings tabs, bottom restore-defaults/cancel/save, full guide link and hide hint are all 44px high; 390px measurements show 44px empty actions, eight 44px tabs, three 44px bottom keys and a 68×44 hide hint with no horizontal overflow.
- **GL-B2 Library empty-state CTA**: when `triageCount>0` (inbox + candidates), the desktop/mobile empty-state primary button shows "Review N triage items" and opens `openBucket("triage")`; without triage items it falls back to the guide; adds zh/en `library.triage`.
- **GL-B3 blank desktop sort button**: the root cause was the preview script extracting an empty SVG symbol from a comment; it now extracts complete symbols from `src/bootstrap/icons.ts`, so the 1440px desktop library asc/desc arrow renders.
- **GL-B5 preview mock fix**: adds the `Menu` export, updates `initialView` passing, serves lazy chunks from `dist/chunks`, injects `__lvSiyuan/__lvGleanNoticeKit` and a data favicon; nine preview views report 0 pageerror / 0 console.error / 0 HTTP≥400.
- **Verification**: `pnpm check`, `pnpm test`, `pnpm build`, `pnpm check:bundle`, `pnpm check:release` results per release record.

## 📝 Previous Release · 2026.12.21 Shared Base Sync: Safe Confirm Keyboard, Notice/Search/Settings/Recovery/AI Honest Copy & Block Assistant Fixes

**v2026.12.21 (2026-12-17)**

> Builds on `v2026.12.19`. This release includes the shared lv-kit base sync; it also includes Lv Glean sync churn fixes (sync-end/onDataChanged no longer schedule vault backups, export drops volatile exportedAt and sorts stably, prefs skip equal writes, daily backup enumerates real files to prune orphans and writes compact JSON) and mobile home UI fixes (single-row scrollable segmented filters, 16px mobile bottom safe area, CSS budget net decrease); user Markdown is unchanged. Other per-repo business UX refinements are deferred to the next release.

- **Safe confirm keyboard (P0)**: danger confirmations focus Cancel first; Enter on Cancel/Close/outside the dialog does not confirm and Esc cancels.
- **Honest "complete all today's tasks" copy/receipt**: the badge count (which may include make-up chances) is no longer presented as the number to complete; zero pending skips the continue confirmation; success offers a real "open check-in" action, failures give an error receipt and no batch undo is promised.
- **Notices/search/quick actions/settings/recovery**: dynamic notice source filters and clear-read (keeping unread), action button font/touch sizes; clickable search relay with query restore; renamed and routed quick actions keeping legacy aliases; 9 settings sections with deduped mobile entry; M-23 restore checksum fix, export failure list entry and restore result panel.
- **AI & block assistant & governance**: honest AI copy on key storage/clear-key, public-pool masking scope and custom-channel masking limits; contacts multi-candidate/conflict status dispatch, de-gleaned read-only AI companion and Alt+B rebind yielding to native backlinks; release-gate truth fixes, real dist-chunk smoke in check-kit, down-only artifact baselines and artifact-meta version checks.

- **Lv Glean sync churn fixes**: `onSyncEnd`/`onDataChanged` refresh no longer schedules vault backups while real writes still do; vault export drops volatile `exportedAt` and sorts `cardedBlockIds`/`highlightIndex`/`readingPositions`; `saveUiPrefs`/view prefs skip equal writes (`saveIndex` keeps its original behavior); daily auto backup enumerates real files to keep the newest 7 and prune orphans (including untracked old files), writing compact JSON (cross-device filename suffix deferred per assignment).
- **Lv Glean mobile home UI fixes**: mobile segmented filter bar scrolls in one nowrap row (no wrapping for 4 items at 360/390); mobile nav/panel bottom spacing gains a `max(..., 16px)` safe-area floor with matching max-height; redundant CSS cleanup nets about -546 B raw / -43 B gzip in the same pipeline.
- **Verification**: `pnpm check` (0 errors / 0 warnings), `pnpm build`, `pnpm check:bundle` (main bundle + 16 chunks/styles all PASS), `pnpm check:release`, and `pnpm test` all pass; see `CHANGELOG.md` and `docs/CURRENT-STATUS.md` for local artifact bytes/SHA-256 (official release hashes come from tag CI rebuild).

## 📝 Previous Release · 2026.12.19 Direct-to-Reader Default, Main Bundle Slimming & Chunk Budget

**v2026.12.19 (2026-12-16)**

> Builds on `v2026.12.18`. This release opens the Lv Glean reader by default from Start/Continue Reading, cuts main gzip by ~80 KB with a no-increase chunk budget gate, fixes clip conflict semantics and syncs Compass D4.

- **Direct-to-reader default (D-0427)**: on desktop, Start/Continue Reading opens the Lv Glean reader tab and restores the last position; mobile keeps native document + `MobileReadingBar`, link-only carriers still open externally; settings switch to `reader.nativeTab` (default `false`, legacy `openInTab` ignored with zero migration).
- **Main bundle slimming & chunk budget (GL-07)**: DockPanel moves into the lazy `dock-panel` chunk (load/failure retry); main gzip drops from 277,604 to 197,493 B (-80,111 B / -28.9%); a ratchet-only chunk budget gate is wired into `check:bundle`.
- **Clip conflict semantics (M-11)**: external `ingestClip` conflicts no longer write attributes and return structured `conflict` / `already`.
- **Base sync**: syncs Lv Compass D4 (quick-bar confirmation, notice-count clear confirmation, search-scope truncation notes).

## 📝 Previous Release · 2026.12.18 Pagination Integrity, In-Place Recovery & Paged Library Loading

**v2026.12.18 (2026-12-15)**

> Builds on the released `v2026.12.17.1` (SY1 hotfix, kept below). This version completes SY2, SY3 and SY4 plus GH2/GH6 and syncs lv-kit; LP5 remains blocked and is not part of this release.

- **SY2 pagination integrity**: the library AV is read at 200 rows per page with self-proved completeness; ignored paging, overlapping pages, or a full 25-page read with data still present marks the read incomplete, keeps existing bindings, performs zero binding/status writes, and reports the rows read in Settings.
- **SY3 in-place flashcard recovery**: recovery checkpoints record mode/source document/source block/deck (never body text or excerpts); attribute write, grouping and readback failures resume from the checkpoint, reuse an existing active V2 card for the source block instead of creating a duplicate, and stop with a notice when the source block moved or was deleted.
- **SY4 paged large library and return position**: the main list cold-starts with incremental 200-row pages, cancels stale readers on filter/sort/reload and drops late pages; `listDocsByIds` adds an explicit `LIMIT` to avoid SQL's default 64-row truncation; returning from details preserves filters/sort/selection/scroll position on desktop tab return and mobile rebuild.
- **GH2/GH6 and base**: release provenance verification is wired into CI/release; 3.8 hosts show the encrypted-notebook degraded notice in import/anchor write banners; lv-kit 2026-12-14 and LP3 back/dialog/focus fixes are synced.

## 📝 Previous Hotfix · 2026.12.17.1 SY1 Hotfix

**v2026.12.17.1 (2026-12-14)**

> SY1 only: when document creation times out, Lv Glean no longer guesses a "new document" from the largest same-path ID. Same-name older articles are never written to or deleted.

- **Creation credential**: a unique `requestId` is generated before creation, passed as the explicit document ID, and written to `custom-lv-clip-request-id`; queue items persist `requestId / notebook / hPath / URL` before the create request.
- **Credential-only recovery**: after a timeout, only the exact `requestId` (document ID or attribute) counts. If only same-name older documents exist, the queue is retained with **zero writes and zero deletes** and the user gets candidate prompts.
- **Self-proving deletion**: conflict cleanup uses `removeDocByID` after verifying the request credential and the absence of a clip status; duplicate URLs can no longer remove an older article through a path-based `removeDoc`.
- **Automatic triggers**: the ~3s startup pass, network recovery, and foreground return all use the same credential check. Legacy queue items without a credential are moved to review and are only read back, never written or deleted; "View candidate / Create copy" recovery is offered.
- **Four-entry isolation**: manual URL, clipboard, web full-text, and offline queue only share a create flight when the `requestId` matches. Ownership is checked before any attribute write, and the full body is verified before dequeue; unverifiable items stay in review.
- **Full-body integrity**: success requires an exact full-body readback. Truncated, missing-tail, empty, or foreign-ID documents get zero writes, zero deletes, and remain in the persistent review bar.
- **Verification**: 32 behavior-level regressions cover both same-name timeout variants, duplicate URLs, legacy queues, all three automatic triggers, four-entry concurrency, truncation injection, and persistent review recovery; full test and isolated-kernel E2E results are in the CHANGELOG.

Full version history: [CHANGELOG.md](CHANGELOG.md)

## 🎯 Positioning & Core Philosophy

1. 🛡️ **100% Data Sovereignty (Local-First)**: Article states, ratings, priorities, and tags live directly in SiYuan document attributes (`custom-clip-*`). Never sent to private cloud servers. User-modified fields are sacred and never overwritten.
2. 🔄 **Structured 6-Stage Reading Lifecycle**: Progressive lifecycle triage—**Inbox (Triage)** ➔ **Later** ➔ **Reading** ➔ **Reference** / **Done** ➔ **Archived**.
3. 💡 **Deep Digestion & Knowledge Ingestion**: Companion reading, eye-level Margin Notes, 1-click Quote Card generation (Canvas 2x retina export, watermark toggle), 4 academic citation formats (GB/T 7714, BibTeX, APA, MLA 9th), and SiYuan Attribute View (AV Collection) automation.
4. ⚡ **Keyboard-First Workflow**: Universal `/` and `Ctrl+F` search focus, direct priority keys (`1-5` / `P`), rating cycle (`M`), block-ref copying (`Y`), citation export (`C` / `Shift+C`), and blind-box roaming (`Shift+B` / `B`).

## ✨ Core Capabilities

- **📚 Library Workbench & Grounded Body Q&A**: Table, Kanban, and Card views with adaptive rail width (180-420px); grounded library Q&A over article body text (`library-qa.ts`), async `clip-sync-queue` with cross-window inbox sync recovery, native DropZone capture, multi-token AND search, 2D keyboard navigation (`←/→/↑/↓` and `h/j/k`), and batch diff estimations.
- **📖 Companion Reader & In-Place Attribute Flashcards**: Balanced 3-zone header & 5 dedicated companion tabs (Outline, Notes, Fold, AI, Tools); selection capsule supports Quote Cards, 4-color highlights, margin notes, **Ghostreader** inline Q&A, translation, and **in-place conversion to non-intrusive attribute flashcards**; Zen Fullscreen (`F11`), TTS speech, and 5-Tier Semantic Folded Reader (`Alt+Z`).
- **🐴 Shared `lv-kit` Ecosystem Hub & Privacy Gate**: Integrated **Lv Compass & Quick Action Dock** (20 built-in actions / 3 scene presets / short-alias direct trigger / no-code Custom Action Workshop), minimalist `lvNotify` center, `Alt+B` Block Assistant, unforgeable `callerProof` bridges (`siyuan-lv-cards`, `siyuan-contacts`, `xiaolv-common`, `siyuan-checkin`), and unified `lvAiGate` ("SiYuan Built-in AI Only" toggle & preflight destination confirmation).
- **🎨 SiYuan Native 24×24 Vector Icon Unification**: 100% aligned with SiYuan Note's native `litheness/icon.js` vector path standards (1.7px stroke width, rounded caps and joins, unified `#iconGlean*` symbol registry).
- **🎲 Daily Resurface & Blind-Box Roaming**: Ebbinghaus-driven resurfacing with high-rating priority boost (`BL-36`); 1-click Daily Note plan block insertion (`BL-37`); Command Palette roaming command (`cmd.roamingPick`, `BL-26`); topbar context menu (`BL-27`); and onboarding active doc capture (`BL-45`).
- **🛠️ Slicing, Safety & Portable Config**: Custom heading level progressive slicing (`BL-40`); promotional link stripping (`BL-41`); Omnivore highlight extraction (`BL-42`); automated 7-day rolling local backups (`BL-43`); and portable JSON settings export/import (`BL-44`).
- **📊 Reading Stats & Review**: 365-day reading heatmap, streak tracking, reading conversion funnel, instant search on completed articles (`/`), and periodic Markdown/CSV review reports.
- **⚡ Keyboard-First Workflow**: Universal `/` and `Ctrl+F` search focus across all main views, single-key ratings (`1-5`), cyclic priority adjustments (`P`), block-ref copying (`Y`), citation export (`C` / `Shift+C`), and blind-box roaming (`B`).

## 📦 Installation

1. **Marketplace Installation (Recommended)**:
   - Open SiYuan's **Settings ➔ Marketplace ➔ Plugins**;
   - Search for `Lv Glean` or `小驴拾遗` or `glean`;
   - Click **Install** and **Enable**.
2. **Manual Installation**:
   - Download `package.zip` from [GitHub Latest Releases](https://github.com/xiaolv-suite/siyuan-glean/releases/latest);
   - Extract the archive into your workspace plugins directory: `[SiYuan Workspace]/data/plugins/siyuan-glean`;
   - In SiYuan **Settings ➔ Plugins**, click **Reload** or restart SiYuan.

## 🚀 Quickstart: 3 Steps to Your First Reading Flow

In just 3 minutes, transform scattered clippings into structured knowledge assets:

1. **Step 1: Set Your Clipping Notebooks**
   - Click **Settings** in the left rail (or wheat icon in the top bar ➔ Settings) to open plugin **Settings**;
   - In **Workspace**, check the notebook(s) holding your web clippings or imported articles, then click Save.
2. **Step 2: Scan and Confirm Clippings**
   - Press `Ctrl+Alt+G` (macOS: `⌥⌘G`) to open the **Library Workbench**;
   - Click **Organize clippings** in the top bar to inspect candidates detected from source URLs;
   - Click **Confirm capture** to admit articles into the library lifecycle (stored purely in document attributes without modifying note content).
3. **Step 3: Read, Highlight, and Mark Done**
   - Click **Start reading / Continue reading** in the library to open the Companion Reader directly by default (or click **Open Reader** in the preview pane / native reading bar; enable **Use SiYuan's native tab when reading** in Settings to keep SiYuan's native tab instead);
   - Select text to generate 2x retina **Quote Cards** (`Alt+Q`) or extract to Lv Cards (`Alt+X`);
   - When finished, press `M` in the Companion Reader (or `D` in the Library Workbench list) to move it to **Done**, updating your annual heatmap and streak records!

## 🖥️ Core Panels & Interface Guide

| Panel Name | Access Shortcut | Purpose & Capabilities |
| --- | --- | --- |
| **Triage** | Left rail "Triage" | Staging queue combining candidate clippings and newly captured `Inbox` items for quick confirmation, routing to Reading List / Reference, or unregistering. |
| **Reading List** | Left rail "Reading List" | Main workspace with segmented views (**All Unread / Reading / Later / Done**), Table & Kanban layouts, full-text search, faceted filters, and right-side preview pane. |
| **Highlights** | Left rail "Highlights" | Cross-library highlight & margin-note wall with color/carded filters, 1-click study-note export, and batch flashcard conversion. |
| **Reference & Archive** | Left rail "Reference & Archive" | Dual-mode long-term shelf separating zero-debt **Reference** items from **Archived** articles, with instant restore to Reading List. |
| **Unregistered Docs** | Left rail bottom "Unregistered Docs" | Safe withdrawal log listing documents removed from Glean management (original SiYuan notes remain intact) with 1-click re-capture. |
| **Reading Stats & Tools** | Left rail bottom "Reading Stats & Tools" | Hub combining **Reading Stats** (365-day heatmap, conversion funnel) and **Daily Picks (Resurface)** alongside Roaming, Migration, and Batch Import tools. |
| **Companion Reader** | "Start reading / Continue reading" in the library by default, or "Open Reader" in preview / native reading bar (enable **Use SiYuan's native tab when reading** in Settings to use SiYuan's native tab) | 3-zone topbar & collapsible Companion Panel (Highlights, Outline, AI & Tools: Properties & Tools / AI Companion / 5-Level Fold), selection capsule, Ghostreader, and Zen mode (`F11`). |
| **Roaming Blind-Box Drawer** | `Shift+B` (or `B` without list cursor) | Serendipitous reading drawer filtered by reading-time budget or tags. |
| **WeRead Guide** | WeRead badge in preview or reader | WeChat ecosystem bridge generating clean WeRead web links and distraction-free SiYuan reading. |
| **Settings Modal** | Left rail "Settings" or SiYuan Settings ➔ Plugins | Global configuration hub with Workspace, Resurface, Reader, AI Features, AI Channel, Integration, Data & Recovery, and Maintenance. |

## ⚙️ Settings Reference (Category / Option / Default / Business Impact)

| Category | Option Key | Default Value | Business Impact & Advice |
| --- | --- | --- | --- |
| **Workspace** | `anchorNotebooks` | `[]` (None) | Defines notebooks containing clippings. Only selected notebooks are scanned, preserving the privacy of other personal notes. |
| **Workspace** | `snapshotOnCapture` | `false` (Off) | Automatically downloads and archives HTML/text web snapshots when articles are captured. |
| **Resurface** | `resurface.dailyCount` | `3` | Number of daily resurfaced articles. Recommended: 3 to 5 articles to keep a lightweight, sustainable pace. |
| **Resurface** | `resurface.includeDoneHighlights` | `false` (Off) | Allows completed articles with highlights to resurface for review and spaced repetition. |
| **Reader** | `reader.nativeTab` | `false` (Off) | When off (default), **Start reading / Continue reading** opens the embedded-editor Companion Reader tab (article on the left, companion panel on the right, with automatic resume); when on, it uses SiYuan's native tab, and the Companion Reader remains available via **Open Reader**. Mobile always uses the native tab. |
| **Reader** | `reader.defaultMode` | `"read"` (Reader) | Initial mode when opening articles: `"read"` for companion reading with margin notes; `"edit"` for native Protyle editing. |
| **AI Features** | `ai.enrichMode` | `"manual"` (Manual) | AI processing strategy. `"off"` disables AI; `"manual"` only runs when explicitly requested; `"auto"` triggers on capture. |
| **AI Features** | `ai.enrichDailyCap` | `20` | Daily safety limit for AI API calls to prevent unintended token consumption. |
| **AI Features** | `ai.dedupOnEnrich` | `true` (On) | Identifies duplicate or similar articles during enrichment. |
| **AI Features** | `ai.relatedWhileReading` | `false` (Off) | Recommends semantically related notes in the companion sidebar while reading. |
| **AI Features** | `ai.formattingEnabled` | `false` (Off) | Provides formatting suggestions for messy web clippings. |
| **AI Features** | `ai.authorSuggestionEnabled` | `false` (Off) | Scans and standardizes author metadata and WeChat official account names. |
| **AI Features** | `ai.questionCardEnabled` | `false` (Off) | Generates reflective reading questions for deep comprehension. |
| **AI Features** | `ai.articleQuestionEnabled` | `false` (Off) | Enables in-context Q&A for selected text passages. |
| **AI Channel** | `ai.channel` | `"siyuan"` (Built-in) | `"siyuan"` uses SiYuan's native AI provider; `"custom"` allows any OpenAI-compatible API endpoint. |
| **AI Channel** | `ai.customBaseUrl` | `""` | Base URL for custom endpoint (e.g. `https://api.deepseek.com/v1`). |
| **AI Channel** | `ai.customModel` | `""` | Model identifier (e.g. `deepseek-chat`). |
| **AI Channel** | `ai.customSecretName` | `""` | Name of secret key in SiYuan's secure vault (plain keys are never stored by the plugin). |
| **Integration** | `integration.checkinEnabled` | `false` (Off) | Records a reading check-in event to the Lv Checkin plugin whenever an article is marked done. |
| **Integration** | `integration.bridgeWriteEnabled` | `false` (Off) | Allows sibling plugins in the Lv ecosystem to execute write operations via public bridges. |

## ⌨️ Keyboard-First Workflow & Hotkey Cheat-Sheet

| Scope | Shortcut | Action & Business Behavior |
| --- | --- | --- |
| **Global** | `Ctrl+Alt+G` / `⌥⌘G` | Open or focus the Library Workbench (customizable in SiYuan settings) |
| **Global** | `Ctrl+Alt+R` / `⌥⌘R` | Continue reading the most recent or active `Reading` article |
| **Library / Companion Reader** | `/` or `Ctrl+F` / `Cmd+F` | Focus library search (multi-token AND) or in-article search |
| **Library Workbench** | `J` / `K` or `↓` / `↑` | Move active keyboard focus between articles or cards |
| **Library Workbench** | `Enter` / `O` | Open preview / open original source URL |
| **Library Workbench** | `X` / `S` | Toggle item selection / select all displayed items |
| **Library Workbench** | `P` / `1` - `5` | **Priority**: Cycle priority (`P`) or directly assign `P1` - `P5` (`1` - `5`) |
| **Library Workbench** | `M` | **Cycle Rating**: Cycle through 1★ ➔ 2★ ➔ 3★ ➔ 4★ ➔ 5★ ➔ 0★ |
| **Library Workbench** | `F` | **Toggle Favorite**: Flip favorite star status on active item (or filter when selection active) |
| **Library Workbench** | `D` / `A` (`L`) / `B` / `E` | Mark **Done** (`D`), **Later** (`A`/`L`), **Reference** (`B` with cursor), or **Archive** (`E`) |
| **Library Workbench** | `Y` / `C` / `Shift+C` | Copy block reference (`Y`), GB/T 7714 citation (`C`), or BibTeX (`Shift+C`) |
| **Library Workbench** | `Shift+B` (or `B` without cursor) | Open the Roaming Blind-Box Drawer for serendipitous discovery |
| **Companion Reader** | `M` | Mark current article as **Done** |
| **Companion Reader** | `Alt+E` / `Alt+X` | Toggle Read/Edit mode (`Alt+E`) / Extract selection to Lv Cards (`Alt+X`) |
| **Companion Reader** | `Alt+P` / `Alt+Z` / `F11` | Cycle reading theme (`Alt+P`), 5-level semantic fold (`Alt+Z`), or Zen mode (`F11`) |
| **Companion Reader** | `Alt+Q` / `Space` / `Shift+Space` | Make Quote Card (`Alt+Q`), smooth page down/up (`Space` / `Shift+Space`) |
| **Modals / Reader / Workbench** | `Escape` | Dismiss search, Ghostreader, selection excerpt, Zen mode, or clear cursor |

## ❓ FAQ & Troubleshooting

### Q1: Why are my clippings not showing up in the library?
1. Open **Settings ➔ Workspace** and verify that the notebook holding the clipping is checked;
2. In the workbench top bar, click **Organize clippings** to review candidates and confirm them;
3. Alternatively, open the note in SiYuan, click the top-bar wheat icon, and select **Capture current doc**.

### Q2: Batch priority or rating change does not respond?
- Check items using checkboxes (`Space` or click). The batch bar will slide up from the bottom;
- In the dialog, enter an integer between `0` and `5`. Values outside this range will show a validation notice.

### Q3: AI summaries or translations report configuration errors?
- The plugin defaults to `"manual"` mode and contains no bundled commercial API keys;
- For built-in AI, ensure your provider is configured and tested in SiYuan's **Settings ➔ AI**;
- For custom endpoints, configure your base URL and model in plugin **Settings ➔ AI Channel**, storing the API Key in SiYuan's secure vault.

### Q4: Why doesn't scrolling to the bottom automatically mark an article as done?
- We adhere strictly to **Data Sovereignty**. Scrolling or opening a note does not equate to comprehension;
- To keep reading metrics authentic, completing an article requires an explicit click on **Mark as done** or pressing `D`.

### Q5: Will my reading data be lost during plugin updates or synchronization?
- **No data is lost**. All reading states, ratings, priorities, authors, and notes reside directly in SiYuan document attributes (`custom-clip-*`) and sync automatically across devices;
- The local index is purely a derived cache. If you switch devices or experience sync delay, simply click **Rebuild index** under **Settings ➔ Maintenance Tools** to restore your library in seconds.

## 🛡️ Data Storage, Lifecycle & Local-First Privacy

- **100% Data Sovereignty (D-0001 Protocol)**:
  - All article state facts are stored as standard SiYuan document attributes (IAL): `custom-clip-status`, `custom-clip-priority`, `custom-clip-rating`, `custom-clip-author`, `custom-clip-readpoint`, `custom-clip-aitags`, etc.;
  - User-edited fields are never overwritten: manually adjusted URLs, authors, ratings, and statuses take absolute precedence;
  - Clean note bodies: The plugin makes zero modifications to note markdown content beyond user-created annotations. Uninstalling the plugin leaves all document attributes intact in SiYuan.
- **Local Storage & Cross-Device Recovery**:
  - Runtime configurations (without plaintext keys), UI preferences, and the derived index live in your local workspace under `data/storage/petal/siyuan-glean`;
  - Cross-device disaster recovery (`lvSnapshotVault`) writes per-device isolated shards under `/data/storage/petal/xiaolv-suite/vault/devices/<deviceId>/` (`manifest.json` + `siyuan-glean.lvsnap.gz`), automatically stripping API keys/tokens and guarding against empty-store overwrites;
  - You can export full read-only backups or standard RFC 4180 CSV / Markdown archives at any time via **Settings ➔ Data & Recovery**.
- **Zero Telemetry & Unified AI Privacy Gate (`lvAiGate`)**:
  - The core library, reader, quote cards, heatmap stats, roaming drawer, and citations operate **100% offline** with zero telemetry or tracking;
  - AI features are strictly opt-in and triggered only by explicit user action, passing through `lvAiGate` with clear destination labels (`SiYuan Built-in AI` / custom domain / local Ollama). Enabling "SiYuan Built-in AI Only" (`aiSiyuanOnly`) or revoking shared-key permissions in Lv Compass hard-blocks external AI endpoints.

## 🔌 Compatibility, Host Environments & Acceptance Boundaries

- **Supported Host Environment**:
  - SiYuan kernel: `v3.8.4` and above (verified on `v3.8.5`+ and current kernels);
  - Platforms: Windows (x64/arm64), macOS (Intel/Apple Silicon), Linux, Android, and iPad tablets;
  - Form factors: Desktop app, Web browser frontend, and adaptive mobile layouts.
- **Real-Environment Acceptance**:
  - Automated tests and architectural gates pass 100%. Device-specific touch behaviors, external AI integrations, and real-environment acceptance boundaries are detailed in the [capability matrix](docs/CAPABILITY-MATRIX.md) and [known blockers](docs/BLOCKERS.md).

## 📝 Recent Updates

**v2026.12.17 (Ecosystem Stable: EN-wire, Library Pagination Fix & i18n Compatibility)**:
The unified 8-plugin stable release with a feature freeze: Wave 1b EN-wire (Doctor statistics/probes, pre-migration snapshots, import encrypted-notebook banner), a root-cause fix for the >50-item attribute-view truncation, plus the OPT-11a mobile interaction polish and OPT-11b i18n compatibility.
Full version history: [CHANGELOG.md](CHANGELOG.md)

- **EN-wire (EN-01/03/04)**: the Doctor reports 50-row paging/clipping/orphan-index statistics and adds encrypted-anchor and AI-channel probes; batch state repair and bulk clipping migration take a `withPreMigrationSnapshot` first (fail-closed, degrading when the adapter is missing); settings and the import dialog reuse `annotateNotebookOptions` + `getWorkspaceWriteBanner`.
- **Library AV pagination fix (OPT-06)**: `renderView` uses `pageSize:200` with explicit paging (row-ID de-duplication, at most 25 pages), so libraries with more than 50/200 clips are no longer truncated to the default 50 rows or rebound repeatedly; two new cases cover 120 clips with 0 rebinds and 205 rows of paging.
- **Encrypted notebooks and data safety**: `createDocWithMd` passes `assertNotebookWritable` before writing, the inbox-migration guard runs before the checkpoint, corrupt `JSON.parse` becomes `InboxRecoveryError("invalid")`, and hpath splitting is escape-aware so a `/` inside a title no longer writes into another folder.
- **Another main-bundle slim-down**: ReaderTab moves into the lazy `reader-dialogs` chunk, taking the main bundle from 1,135.6 KB to 879.6 KB (-255,959 B against a 1,140,000 B gate) with anchors preserved on lazy mount.
- **Mobile interaction polish (OPT-11a)**: 14 `vh` values gain a `dvh` fallback (4 style files, desktop unchanged); 390-wide primary touch targets reach 44×44; the mobile 16px anti-zoom rule is scoped to Lv Glean containers and no longer leaks into SiYuan itself.
- **i18n compatibility (OPT-11b)**: the build emits `zh-CN/zh_CN` and `en/en_US` locales (byte-identical aliases from a single source) and `plugin.json` gains `zh_CN`/`en_US`/`en` keys; gzip is 270,296 B against a 277,868 ratchet (7,572 B headroom).
- **Gates**: `pnpm test` 2067/2067 (`GLEAN_REQUIRE_DIST=1`); `check` / `build` / `check:bundle` / `check:release` / `visual:check` / `perf:check` all pass.

**v2026.12.14 (Main-Bundle Slimming, Reader Chunks & 3.9 Flashcard V2)**:
Wave 1 closes out with the main bundle below the 1.14 MB target, reader dialogs and workbench preview split into deterministic chunks, and the flashcard API wired to 3.9 V2.
Full version history: [CHANGELOG.md](CHANGELOG.md)

- **Main bundle -162.6 KB**: `index.js` drops from 1,296,921 to 1,134,280 B (-162,641 B), below the 1,140,000 B target and with 209,752 B of headroom against the 1,344,032 B hard gate (measured in an isolated build copy; the real `dist` is rebuilt by WO-09).
- **Two new chunks**: `reader-dialogs` and `workbench-preview`, both deterministic IIFEs with 0 require and 0 `:has(`; the six manifests (`plugin.json`, `vite.config.ts`, `check-release`, `chunk-loader`, `package.json`, slim QA test) stay in sync.
- **Lazy reader and workbench mounts**: ReaderTab's AiThinkingCard / ClipRankControls / ReadingPositionControls / FoldedReaderView / AuthorEditor / AiThinking and DockPanel's InboxSection / AuthorEditor / WorkbenchPreview now mount through chunks.
- **3.9 flashcard V2**: Active hosts use `listEntities` / `mutateEntities` / `createQuickSources` + `setReviewSetMemberships` (with `createdAt`); Preparing / Legacy / LegacyDiverged / 404 fall back to legacy riff, and the V2 cache is invalidated.
- **3.9 encrypted-notebook shared guard**: `src/services/encrypted-notebook.ts` delegates to `src/libs/lv-encrypted-notebook.ts` while keeping `assertNotebookWritable` / `assertOwnersWritable` and the local error subclasses.
- **Host state**: every Host component (including the existing eleven) uses `$state.raw`.
- **Verification**: real repo `pnpm run check` 0 errors / 0 warnings; targeted `flashcard-service` + `encrypted-notebook` 60/60 and 193/193 related tests; the isolated copy builds a 1,134,280 B main bundle, 292,462 B `reader-dialogs.js`, 403,162 B `workbench-preview.js`, a 2,191,368 B `package.zip`, and passes 2057/2057. The real `dist` and 6807 on-device checks remain with WO-09.

**v2026.12.13 (Unified Version & Ecosystem Sync Release)**:
This release is a unified version number and ecosystem sync; this plugin has no functional changes. Features carry over from 2026.12.12.
Full version history: [CHANGELOG.md](CHANGELOG.md)

- **Version alignment**: `package.json`, `plugin.json`, `PLUGIN_VERSION`, both READMEs and the changelog top entry are unified at `2026.12.13`.
- **No behavioral changes**: business behavior, user Markdown and data structures are unchanged from `2026.12.12`.

**v2026.12.12 (2026-12-11 Encrypted-Notebook Writes & Offline Draft Release)**:
Full version history: [CHANGELOG.md](CHANGELOG.md)

- **Encrypted-notebook admission covers every write path**: clipping, excerpts, the highlight pipeline, import, snapshot asset writes and highlight→Cards all stop with a readable prompt on a locked notebook.
- **Import progress shows the real reason**: hitting an encrypted notebook during a batch import is no longer "unknown error"; the progress panel groups by cause.
- **Tier-5 "offline draft" label**: Q&A and guided reading fall back to a local rule draft when AI is unavailable and label it "offline draft · not AI", so it is never mistaken for an AI answer.
- **Reading anchor excludes encrypted notebooks**: the anchor picker in settings filters out encrypted and locked notebooks.
- **Data contract update (D-0426)**: the import-progress reason gains an `encrypted` value; rolling back shows it as unknown, which is expected.
- **Ecosystem base (lv-kit)**: AI routing moves to protocol v2 with one shared router instance per page; the overall wait is now a real hard budget instead of open-ended waiting; a new read-only destination preflight shows each plugin's real first hop and whether data leaves the device; tier 5 is fixed to the "offline rule draft" label; tier copy drops over-promises (tier 4 documents ~45s per call and a 100/day cap).

<details>
<summary>View Historical Releases (v2026.12.3 and earlier)</summary>

**v2026.12.3 (2026-12-02 Ecosystem Hotfix & Style Isolation Release)**:
- Cross-version `lv-kit` style isolation (`<style id="lv-chunk-style-...">`), monotonic version guard, and Compass CSS self-healing.

**v2026.12.2 (2026-12-02 Wave 1B Sharding & Kit UX Release)**:
- Upgraded `clip-sync-queue.ts`, `inbox-recovery.ts`, `inbox-service.ts`, body-search Q&A, quote-card layout, `doc#59` notifications, and Compass fixes.

**v2026.12.1 (2026-12-02 Wave 1A Ecosystem Hardening & Kit Release)**:
- Enforced live `window.siyuan.ws.app.plugins` verification in `src/services/bridge.ts` with `callerProof` forwarding and Wave 1A shared `lv-kit` hardening.

**v2026.12.0 (2026-12-01 Ecosystem Safety Hemostasis & Kit Consistency Release)**:
- P0 daily-note fail-closed probing & timeout recovery, P1 `path-sanitize.ts` / managed-zone guards / chunk origin allowlist, and `listOpenNotebooksStrict` fail-closed notebook probe.

**v2026.11.1 (2026-11-30 Ecosystem v4.1 CalVer Milestone)**:
- Isolated `recordAiUsage` errors, fixed `listTaggedDocs` IAL `tags=` & `createDocWithMd` notebook handling, debounced `readPoint`, and added in-place excerpt-to-attribute flashcards.

**v1.4.18 (2026-11-30 v4.0.1 Release)**:
- Shared `lv-kit` disk persistence, `make-superblock-card` catalog entry, and stacked triage list layout.

**v1.4.17 (2026-11-30 v4.0 Release)**:
- Main bundle slimmed by 431.0 KB (12 deterministic IIFE chunks), grounded local library Q&A, and slimmed `lv-kit` upgrade.

**v1.4.16 (2026-11-30 v3.1 Release)**:
- Cross-plugin closure, `<=20KB` icon compliance, AI router unification, `lv-kit` Plan B Block Assistant, and Android/desktop-mirror fixes.

**v1.4.15 (2026-11-29 V3 Release)**:

**v1.4.14 (2026-11-28 V2 Release)**:

**v1.4.13 (2026-11-27 Maintenance Release)**:

- **Graphite-Mist 4-Entry Navigation & Reader Redesign**: Decluttered navigation to 4 core entries, redesigned Reader & Highlights views, purged `#0D9488` teal leaks, and aligned family pixels and `44px` mobile touch targets;
- **Safe Unregister & Walkthrough Polish**: Added safe unregister-from-library with persisted carded state; fixed Dock governance/subfilter, dark WYSIWYG contrast, `ReaderSearch` Escape focus return, and reactive highlight badge updates;
- **Ecosystem `lv-kit` Alignment**: Synced zero-Protyle-DOM-residue fixes and Batch 1 A1–A4 updates with zero `:has(` and zero heavy blur.

**v1.4.12 (2026-11-26 Milestone Release)**:

- **Preview-Mode Selection Excerpts & Ghostreader Companion**: Select body text directly inside `.protyle-preview` to create quote excerpts, 4-color highlights, block notes, inline **Ghostreader** Q&A, selection translation, Quote Cards, and flashcards; respects official `custom-sy-readonly` / `custom-siyuan-readonly` flags; fixed a reactive `AbortController` self-cancellation bug in `ReaderTab` and isolated reader overlays (`isolation: isolate`);
- **Unified `.lv-ai-thinking` Wait UX Across 15 AI & Semantic Search Entrypoints**: All 15 AI/embedding flows render the cancelable `.lv-ai-thinking` progress card with `AbortSignal` support and non-blocking browser fetch, plus non-clipping companion tab pills;
- **Four-Level Folded Daily Note Zone & Conflict Prevention**: Reading footprints and Today's Resurface daily plans write into the folded `#### 🐴 小驴记录` zone with unified LifeLog attributes, prioritizing existing daily notes across notebooks with double conflict copy exclusion;
- **Shared Ecosystem Hubs & Block Assistant**: Direct Launchpad entry to Glean home & secondary actions, unified AI Router, Block Assistant 1–8 native base + custom double-click, notification/activity bus, and cross-plugin backup/restore;
- **60fps Zero `:has()` / Zero Heavy-Blur Performance**: Strictly `0` `:has()` selectors, `0` `:root` leaks, and `0` `blur(>=15px)` in source and built CSS; removed global `MutationObserver` and deferred rolling backup scheduling post-startup;
- **Smart Formatting Modal & AI Batch Panel**: Added side-by-side Markdown cleanup preview (`FormattingDialog`) and batch AI enrichment workbench (`AiBatchPanel`).

- **v1.4.11 (2026-11-23)**: Deferred rolling backups post-startup, loadIndex generation guard, and cold-start regression hardening.

- **SiYuan 3.8.10+ Native Adaptations**: Immersive Zen reading mode (`F11`) automatically coordinates folding/restoring native docks; preview card titles and reader entry support native document tree context menus (`showDocTreeNativeMenu`).
- **Interaction & Shortcut Hardening**: Tag alias manager modal supports Escape key dismissal; ecosystem-wide clipboard error-handling contracts enforced.
- **Mobile & Style Polish**: Status group wraps with adaptive capsule shell; header actions avoid stretched scatter; sticky bottom bar gains iOS safe area inset; companion bar select standardized to 16px to prevent focus zoom.
- **Performance & Motion**: Scroll and touch listeners converted to passive; WeChat avatar list images lazy-loaded; desktop hover affordances added for card titles, rows, and toggles.

### Earlier Releases
- **v1.4.6 (2026-11-08)**: Topbar context menu now merges into SiYuan's native item menu; compass & popup layering governed by ecosystem Protocol v1.7.6.
- **v1.4.5 (2026-11-04)**: Complete mobile experience loop - dual compass entries, fullscreen panels, five-state reading action bar and smart keyboard avoidance.
- **v1.4.4 (2026-11-03)**: Decentralized ecosystem notification suite, three-zone companion reading toolbar, federated integration with sibling plugins.

</details>

👉 Full version history: [CHANGELOG.md](CHANGELOG.md).

## The Lv plugin family

| Plugin | One-line description | GitHub repository |
| --- | --- | --- |
| Lv Speed Switch / 小驴雷切 | Instant tab switcher, sequential snippet stack, snippet lab, and FAB. | [siyuan-speed-switch](https://github.com/xiaolv-suite/siyuan-speed-switch) |
| Lv Checkin / 小驴打卡 | Local-first habit tracking, countdowns, and yearly heatmaps. | [siyuan-checkin](https://github.com/xiaolv-suite/siyuan-checkin) |
| Lv Contacts / 小驴人脉 | One-person-one-doc PRM, offline China map, and pre-meeting briefs. | [siyuan-contacts](https://github.com/xiaolv-suite/siyuan-contacts) |
| Lv Glean / 小驴拾遗 | Deep reading library, grounded library Q&A, and 4 academic citations. | [siyuan-glean](https://github.com/xiaolv-suite/siyuan-glean) |
| Lv Exam / 小驴考试 | Timed mock exams, targeted wrongbook drills, and A4 dual-column printing. | [siyuan-exam](https://github.com/xiaolv-suite/siyuan-exam) |
| Lv Home / 小驴管家 | 1-to-1 `.sy` household archive, expiry alerts, and LifeLog sync. | [siyuan-home](https://github.com/xiaolv-suite/siyuan-home) |
| Lv Cards / 小驴闪卡 | Native FSRS flashcards, SiYuan 3.9 V2 compatibility, and authoring studio. | [siyuan-lv-cards](https://github.com/xiaolv-suite/siyuan-lv-cards) |
| Lv Common / 小驴常用 | Native block snippets, dynamic variable forms, and safe clipboard history. | [xiaolv-common](https://github.com/xiaolv-suite/xiaolv-common) |

QQ group: **871707735** for bug reports, feature requests, and discussion.

## Community Feedback & Development

Please submit bug reports and feature requests via [GitHub Issues](https://github.com/xiaolv-suite/siyuan-glean/issues/new/choose). Include your SiYuan version, plugin version, frontend type, and reproduction steps. Remove sensitive information (document titles, body text, URLs, API keys) from screenshots or logs before posting. Join the community QQ group: **871707735**.

- Development & Testing Protocol: see [AGENTS.md](AGENTS.md) and [CONTRIBUTING.md](CONTRIBUTING.md)
- Capability Boundaries & Environment Matrix: see [docs/CAPABILITY-MATRIX.md](docs/CAPABILITY-MATRIX.md)
- Real-Host Acceptance & Known Blockers: see [docs/ACCEPTANCE.md](docs/ACCEPTANCE.md) and [docs/BLOCKERS.md](docs/BLOCKERS.md)
- Build & Verification: Requires Node.js `>=24` and pnpm `12.14.0`. Common commands: `pnpm check`, `pnpm test`, and `pnpm build`.

## License

[MIT](LICENSE)
