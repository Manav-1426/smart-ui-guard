# Smart UI Regression Guard (`smart-ui-guard`)

Cross-browser WebExtension (Manifest V3) that runs deterministic DOM checks inside a side panel / sidebar, highlights exact offending elements on the page, and exports 1-click Markdown fix context for teammates, GitHub Issues, or AI coding assistants.

## Features (Phase 1)

- **Zero fake AI — 5 deterministic rules** (`src/core/rules/`):
  1. **Collision / Overlap** — unintended overlapping text/interactive boxes while ignoring modals, dialogs, menus, sticky/fixed bars, and high `z-index` overlays.
  2. **Overflow & Clipping** — horizontal page overflow (`scrollWidth > innerWidth`) plus horizontally/vertically clipped text and controls (respecting intentional `text-overflow: ellipsis`).
  3. **Contrast Regression** — WCAG 2.1 AA/AAA checks walking ancestor backgrounds with Porter-Duff alpha compositing.
  4. **Touch / Click Targets** — `< 44×44px` mobile and `< 24×24px` desktop (WCAG 2.2 AA) checks, exempting inline paragraph links.
  5. **Media & Basic A11y** — broken/empty images, aspect-ratio distortion (respecting `object-fit`), and missing `alt` attributes on meaningful images.
- **Honest Non-DOM Surface Detection** — flags PDF viewers, large `<canvas>` apps (e.g., PowerPoint Online, Google Slides, Figma), and cross-origin iframes instead of silently pretending they were scanned.
- **Shadow DOM Highlighter** — hover any issue to highlight the element; click to scroll and inspect metrics, selector, snippet, and fix direction.
- **1-Click Markdown Export** — copy structured fix context for a single issue or the entire scan report.
- **Dual Browser Build** — single codebase targeting **Zen Browser / Firefox** (`dist/firefox/`) and **Chrome / Chromium** (`dist/chrome/`).

## Project Structure

```text
src/
├── core/          # Pure TypeScript rule engine (zero browser extension API coupling)
├── shared/        # Typed browser/chrome adapter & message contracts
├── content/       # Content script runner & Shadow DOM highlight overlay
├── background/    # Toolbar action handler & tab-change broadcaster
└── sidepanel/     # React sidebar UI (light/dark aware, accessible)
tests/core/        # Vitest unit tests (color math, 5 rules, Markdown exporter)
```

## Development & Verification

```bash
npm install
npm run typecheck   # tsc --noEmit
npm test            # vitest run
npm run build       # builds dist/chrome/ and dist/firefox/
```

## Load in Zen Browser / Firefox

1. Open `about:debugging#/runtime/this-firefox` in the address bar.
2. Click **Load Temporary Add-on…**.
3. Select `F:\dev\projects\smart-ui-guard\dist\firefox\manifest.json`.
4. Open the browser sidebar (`Smart UI Guard`) or click the extension toolbar icon on any `http://` / `https://` page.

> For local `file://` `.html` files, enable file URL access in the extension settings page. Internal pages (`about:*`, `chrome://*`, `moz-extension://*`) block extension scripts by browser security policy.

## Load in Chrome / Chromium

1. Open `chrome://extensions`.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked**.
4. Select `F:\dev\projects\smart-ui-guard\dist\chrome`.
5. Click the extension icon to open the side panel.

## Roadmap

- **Phase 2:** Local baseline storage (`Save Baseline → Compare`) to report only *new* regressions + multi-viewport checks.
- **Phase 3:** Curated benchmark fixture suite (~15 real bugs + ~10 harmless changes) measuring precision and false-positive rate vs. pixel diffing.
