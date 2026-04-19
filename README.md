# SAX ADV 2A Screener (Chrome Extension MVP)

Production-focused Manifest V3 Chrome extension to screen SEC/IAPD Form ADV Part 2A brochures for RIA acquisition fit against SAX Wealth Partners criteria.

## What this MVP does

- Runs from a **Chrome Side Panel** with a banker-friendly summary view.
- Works on:
  - SEC / IAPD adviser pages (auto-attempt brochure link discovery)
  - direct ADV PDF URLs opened in Chrome
  - any adviser site when manually triggered
- Extracts brochure text from:
  - current page text
  - linked brochure URL (PDF or HTML)
  - manual URL or pasted text input
- Produces structured screening output:
  - one-line conclusion
  - fit bullets
  - key extracted fields (AUM, fee model, custodians, conflicts)
  - red flags
  - confidence + missing information
  - copy-ready DealCloud notes block
- Preserves the **last 20 analyses** in `chrome.storage.local`.
- Supports copy actions + CSV export of saved analyses.

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Build extension:
   ```bash
   npm run build
   ```
3. Output folder will be `dist/`.

## Load unpacked extension in Chrome

1. Open `chrome://extensions`.
2. Enable **Developer mode**.
3. Click **Load unpacked**.
4. Select the `dist/` folder.
5. Pin extension and click icon to open the side panel.

## How to test quickly

1. Open an IAPD adviser page or ADV PDF in Chrome.
2. Open side panel, click **Analyze Current Page**.
3. Validate extracted fields + evidence snippets.
4. Use manual input section if no brochure link is auto-found.
5. Verify copy buttons and CSV export.

## Permissions explained

- `storage`: save/re-open recent analyses.
- `activeTab` + `tabs`: inspect current page and URL.
- `sidePanel`: host extension UI.
- `host_permissions: <all_urls>`: needed to fetch brochure/PDF text from varied sources.

## Architecture overview

- `src/background/index.ts`
  - service worker orchestration
  - resolves active tab context
  - selects text source (page text, brochure link, PDF)
  - runs analyzer + saves history
- `src/content/index.ts`
  - extracts on-page text
  - discovers likely brochure links
- `src/shared/parsing/pdf.ts`
  - PDF text extraction via `pdfjs-dist`
- `src/shared/analysis/analyzer.ts`
  - rule-based signal extraction with evidence snippets
  - conservative SAX fit scoring
  - confidence + missing info handling
- `src/shared/storage/history.ts`
  - local history persistence (20-item cap)
- `src/shared/export/format.ts`
  - copy-friendly text + CSV export
- `src/sidepanel/index.ts` + `public/sidepanel.html`
  - UI rendering, collapsible sections, copy/export actions

## Confidence / anti-fabrication design

- Returns `unclear` when evidence is weak or absent.
- Fee model logic avoids over-asserting `fee-only` when commissions/insurance/BD phrases exist.
- Confidence score decreases with missing fields and sparse evidence.

## Tests

Run:
```bash
npm test
```

Includes analyzer tests using mock ADV fixtures in `test/fixtures/`.

## Future roadmap (next phase)

1. **Section-aware ADV parser** with item-level extraction (`Item 4`, `Item 5`, `Item 10`, `Item 12`, `Item 14`) and source anchors.
2. **Provider-agnostic LLM layer** behind the existing analyzer interface for deeper summarization/ambiguity handling.
3. **Pipeline integrations** (DealCloud API, CRM push, analyst annotation workflow, team-shared watchlists).
