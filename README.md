# Smart UI Regression Guard (`smart-ui-guard`)

Cross-browser WebExtension (Manifest V3) that runs deterministic DOM checks inside a side panel / sidebar, highlights exact offending elements on the page, tracks regressions against a saved local baseline, and exports 1-click Markdown fix context.

## Features

- **5 Deterministic Rules (Zero Fake AI)** (`src/core/rules/`):
  1. **Collision / Overlap** — unintended overlapping layout boxes using ancestor-clipped visible rects (`getClippedVisibleRect()`), ignoring intentional modals/dialogs/sticky bars and static inline-flow spans.
  2. **Overflow & Clipping** — horizontal page overflow (`scrollWidth > innerWidth`) plus horizontally/vertically clipped text and controls (respecting intentional `text-overflow: ellipsis` and multi-line `-webkit-line-clamp`).
  3. **Contrast Regression** — WCAG 2.1 AA/AAA checks walking ancestor backgrounds with Porter-Duff alpha compositing; display ratios are floored on failure so a failing `4.496:1` never displays as `4.5:1`.
  4. **Touch / Click Targets** — `< 44×44px` mobile and `< 24×24px` desktop (WCAG 2.2 AA) checks, skipping visually hidden (`sr-only`) elements and traversing open Shadow DOM custom elements for inline wrappers.
  5. **Media & Basic A11y** — broken/empty images, aspect-ratio distortion (respecting `object-fit`), and missing `alt` attributes on meaningful images.
- **Full-Page Scan** — scrolls down in `85%`-viewport steps (up to 20 steps) to hydrate lazy-loaded SPA images/avatars before scanning, then restores your exact scroll position. Records `scrollY` in every report.
- **Baseline Regression Diffing (`Save Baseline → Compare`)** — stores per-path baselines locally (`browser.storage.local` / `chrome.storage.local` with `localStorage` fallback), fingerprints issues across shifting numbers and list indices, and shows **`+X new · −Y fixed · Z same`** with an **Only New** filter and **NEW** badges.
- **Honest Non-DOM Surface Detection** — flags PDF embeds, large `<canvas>` apps (e.g., PowerPoint Online, Google Slides, Figma), and cross-origin iframes instead of pretending they were inspected.
- **Shadow DOM Highlighter** — hover any issue to highlight the element without host CSS leakage; click to scroll and inspect metrics, selector, HTML snippet, and fix direction.
- **1-Click Markdown Export** — copy structured fix context for a single issue or the full report.
- **Dual Browser Build** — single codebase targeting **Zen Browser / Firefox** (`dist/firefox/`) and **Chrome / Chromium** (`dist/chrome/`).

## Verified Results

| Evaluation | Scope | Result |
| --- | --- | --- |
| Curated Fixture Benchmark (`tests/fixtures/benchmark.test.ts`) | 15 real bugs + 10 harmless intentional patterns (jsdom) | **15 TP · 0 FP · 10 TN · 0 FN** (100% precision, 100% recall, 0% FPR) |
| Live YouTube Search SPA (Zen Browser, `originos 7 vivo t4 5g`) | Before vs. after fixing inline-span, line-clamp, clipping-box, and `sr-only` rules | **70 → 15 issues** (79% noise reduction; 0 collision/overflow/`sr-only` false positives; ~510ms scan) |
| Unit Tests (`npm test`) | Color math, 5 rules, arithmetic invariants, diff engine, exporter, benchmark | **5/5 test files · 22/22 tests passing** |

*Note:* Synthetic jsdom benchmarks measure deterministic rule logic; real-world sites still vary due to lazy loading, closed shadow roots, and legacy markup (which is why **Save Baseline → Only New** is built in).

## 30-Second Live Demo Script (Placement Interviews)

1. Open any webpage (or `localhost` app) and open the **Smart UI Guard** sidebar.
2. Click **Scan Page** (or **Full Scan** for lazy-loaded SPAs) and hover any issue to show the live Shadow DOM overlay.
3. Click **Save Baseline**.
4. In DevTools, break one element (e.g. shrink a button to `12×12px` or set faint gray text).
5. Click **Scan Page** again → toggle **Only New** → only the **1 new regression** appears with a **NEW** badge.
6. Click **Copy Fix** and paste the structured Markdown (URL, viewport, `scrollY`, selector, metrics, snippet, fix direction).

## Interview Talking Points

- **Why DOM rules instead of pixel diffing?** Pixel diffs break on timestamps, animations, anti-aliasing, and font hinting. Structural DOM checks emit deterministic, actionable selectors and exact WCAG/px measurements with zero GPU cost.
- **Real-world false-positive engineering:** Scanning live YouTube initially produced 70 findings (mostly noise). Fixing 4 root causes—ancestor `overflow` clipping, multi-line inline span bounding boxes, `-webkit-line-clamp` detection, and `sr-only` elements—eliminated 55 false positives and cut scan time from 600ms to 510ms.
- **Clean architecture:** `src/core/` has zero browser extension API coupling, making the scanner and diff engine directly reusable in a future CLI or GitHub Action.

## Project Structure

```text
src/
├── core/          # Pure TS engine: rules, color math, diffing, Markdown exporter
├── shared/        # Typed browser/chrome adapter, message contracts, local storage
├── content/       # Scanner runner, full-page hydration, Shadow DOM highlight overlay
├── background/    # Toolbar action handler & tab-change broadcaster
└── sidepanel/     # React sidebar UI (light/dark aware, accessible)
tests/
├── core/          # Unit tests (color, rules, arithmetic invariants, diff, exporter)
└── fixtures/      # 25-case benchmark fixture suite (15 real bugs + 10 harmless)
```

## Development & Verification

```bash
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest run (includes 25-case benchmark)
npm run build       # builds dist/chrome/ and dist/firefox/
```

## Load in Zen Browser / Firefox

1. Open `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on…**.
3. Select `F:\dev\projects\smart-ui-guard\dist\firefox\manifest.json`.
4. Switch to any `http://` or `https://` tab and click the **Smart UI Guard** toolbar icon.

> For local `file://` `.html` files, enable file URL access in the extension settings page. Internal pages (`about:*`, `chrome://*`, `moz-extension://*`) block extension scripts by browser security policy.

## Load in Chrome / Chromium

1. Open `chrome://extensions` and enable **Developer mode**.
2. Click **Load unpacked** and select `F:\dev\projects\smart-ui-guard\dist\chrome`.
3. Click the extension icon to open the side panel.
