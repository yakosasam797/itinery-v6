# Version I presentation and record header QA

final result: passed

Reviewed 2 November 2026. The presentation target is the customer document at https://proposal-builder-flax-nine.vercel.app/. The header target is the supplied Atlas Visa Services vendor bar, adapted to proposal data with an icon and an **Edit proposal** action. The latest correction removes **Preview proposal** from I's tab bar and retains **Open client preview** on the Preview page.

## Evidence and normalization

- Source DOM and styles: `design/reference-preview-source.html`, `design/reference-preview-source.css`.
- Source desktop: `C:/Users/YAKSHITH/.t3/userdata/browser-artifacts/browser-screenshot-proposal-builder-flax-nine-vercel-app-mvz85gah-b20b48f2.png`. Captured at 1440 × 1000 CSS pixels; returned image 1280 × 889, normalized to 1440 × 1000 for comparison.
- Source mobile: `C:/Users/YAKSHITH/.t3/userdata/browser-artifacts/browser-screenshot-proposal-builder-flax-nine-vercel-app-mvz8aexy-6e0d8c1a.png`. Captured at 390 × 844 CSS pixels; returned image 488 × 1055, normalized to 390 × 844.
- Implementation: `design/qa/reference-desktop.png` and `design/qa/reference-mobile.png`, captured by Chromium at those same CSS viewports, density 1. These render the actual ReferencePresentation component with matching public destination, dates, customer, agency and total. The test fixture has fewer selected services than the source demo; lower-section content density therefore differs.
- Full-view comparison inputs: `design/qa/compare-desktop.png`, `design/qa/compare-mobile.png`. Both contain source and implementation together. The reference's study toolbar/back button sit outside the customer document and are intentionally absent from this component; I supplies its own workspace and modal controls. This accounts for the vertical offset at the top of the full-view comparisons. Native scrollbar width also differs.
- Lower-section comparison inputs: `design/qa/compare-pricing-desktop.png`, `design/qa/compare-review-mobile.png`. Scroll positions and draft/revision labels differ; section proportions and typography were compared within the corresponding regions.
- Header source: `C:/Users/YAKSHITH/.t3/userdata/attachments/e75d7f76-ac8e-4440-9c1c-370311b561b2-19b616eb-c182-4232-97f9-7b8cbd11ec94.png`. Header-only comparison: `design/qa/compare-header.png`, with both crops at native density. Source and implementation bars have different available widths but are both 104 pixels high.
- Integrated desktop evidence: `design/qa/i-preparation-final.png` at 1617 × 995, density 1. This shows the corrected header, aligned preparation columns and absence of the tab-bar Preview proposal CTA. `design/qa/i-client-desktop.png` and `design/qa/i-client-mobile.png` show the presentation in the actual device-switching client modal.
- Additional states: `design/qa/reference-days-desktop.png`, `design/qa/reference-review-desktop.png`, `design/qa/reference-gallery-mobile.png`, `design/qa/reference-film-mobile.png`.

## Fidelity review

- **Fonts:** Onest and Public Sans use the existing local font files. Captured display sizes, line heights, weights, letter spacing and mobile wrapping are retained. Source browser screenshots are rescaled and softer than the density-1 Chromium captures; that sharpness difference is not a font substitution.
- **Layout:** The photo hero, teal title block, facts, document navigation, destination journal, date rail, itinerary cards, quote rail, inclusions and review section follow the captured source styles. Responsive rules use the paper's width so Mobile works inside a desktop modal. Preparation controls remain in their own fixed desktop column, while the paper scrolls independently; the full preparation page scrolls on small screens.
- **Header:** Pale mint semantic surface, work border, rounded rectangle, record icon, compact metadata and right-aligned primary edit action match the requested vendor treatment. There is no header image. The existing proposal overflow menu remains available.
- **Colors:** Existing Parya tokens supply teal actions, pale mint surfaces, neutral borders and text. Share has the source's outlined teal treatment. Light/dark automated accessibility checks pass on the revised surfaces.
- **Assets:** Source logo, destination photographs and film are copied into `site/public/proposal-media/reference`; no source assets are hotlinked. Shimla/Manali inspiration appears only for the corresponding destination. Other proposals use their own selected photographs. Existing library SVG icons match the captured source icon shapes.
- **Content:** Customer name, dates, party, route, services, room details, public tax breakdown and total come from the current public proposal projection or frozen customer version. Staff costs, markup, supplier identifiers and operations notes are excluded. Approval remains gated by a valid saved customer version and agreement. Draft review, sharing and confirmation states describe their actual local behavior.

## Comparison history

1. Initial comparison found a filled Share action where the source uses an outlined teal action (P2). Restored the outlined treatment and recaptured the matching mobile fixture; `compare-mobile.png` is the post-fix evidence.
2. Integrated checks confirmed aligned heading/column edges and identical preparation sidebar bounds before/after scrolling the paper by 700 pixels. The dedicated workflow test repeats this with 850 pixels. The right paper moves while the sidebar position stays unchanged.
3. Final header comparison and `i-preparation-final.png` confirm the requested vendor treatment and removal of the redundant Preview proposal CTA.

No actionable P0/P1/P2 visual findings remain. Native sticky-card motion can differ slightly in timing from the source's animated stacking; the full day remains readable before the next card stacks, and the list toggle is available.

## Verification

- `npm run check`: typecheck, 76 unit tests, library build and documentation build.
- Full browser regression: 118 tests passed.
- Focused final preview workflow: 7 tests passed, including desktop/mobile layouts, privacy, fixed preparation, gallery navigation, film, list mode, section links, private sharing, self-contained download, saved-version approval gating and print isolation.
- Automated accessibility checks cover I's revised surfaces at desktop and phone widths, in both themes.
- Captured integrated page emitted no browser runtime errors.
- Browser printing retains the complete document and hides the editor, header and preparation controls. Downloads inline images and fonts and use a read-only document layout.

## Implementation checklist

- [x] Vendor-style proposal header and working Edit proposal CTA, without a photo.
- [x] Remove the Preview proposal action from I's tab bar.
- [x] Keep Open client preview inside Preview.
- [x] Align preparation content and keep its desktop column stationary.
- [x] Use the reference presentation with current proposal data in the paper and client modal.
- [x] Preserve responsive layouts, saved-version decisions and customer privacy.
- [x] Verify interactions, exports, print layout and regression coverage.
