# Proposal H independent review

Reviewed 2 November 2026, approximately 11:48–12:02 IST, against the live local Vite build. Isolated Chromium contexts only; no shared user browser data changed. Implementation remained under active development during review. This report describes the latest rechecks, not intermediate failures.

**Verdict: PASS for designer review of the local frontend, with the inherited theme limitation below. Visual fidelity to G: 8.5/10.** No unresolved critical defect was found in the focused checks. This is not production readiness, backend parity, message delivery, or a complete test certification.

## Visual evidence

H keeps G's sidebar, neutral workspace, typography, pink selection, teal actions, day/service rows, spacing, expandable service cards and quote sidebar. The new six-section navigation now has G's visible pink active treatment; the initially missing selected state was fixed and independently rechecked. At 390px the section labels remain reachable and the original service grid reflows consistently with G. Phone Overview, Costing and Settings are readable and use the same design language.

Inspected captures: `artifacts/proposal-h-review/{g,h}-{1440,390}-{light,dark}.png`, plus `h-390-overview.png`, `h-390-costing.png`, `h-390-settings.png`. Dark captures were obtained by setting every existing `data-theme` surface to dark because this proposal entry point mounts ThemeProvider in light mode without a theme switch.

## Focused behavior evidence

- Global Create now opens an explicitly independent proposal. Blank Simple creation with a new client retained its independent identity and saved title after reload/reopen. Query-row creation produced an Advanced draft linked to Q-2048. Both editing modes were opened; Simple exposes its service categories rather than hiding cost-bearing records.
- A blank Simple draft could not create a frozen version. Its readiness list named missing itinerary/place/rates/room allocation. A mismatched room allocation was rejected with “Allocate every adult, child and infant exactly once.” See `checks.json`.
- Edited a sample stay to INR 1,000 per room, quantity 2, day span 1–3. Costing showed INR 4,000 for that line and INR 65,700 overall, replacing the original INR 24,000 line. Reload retained the result. Marking the line Unpriced blocked freezing. See `pricing-checks.json`.
- Created version 1, accepted with a name and terms checkbox, started a revision and changed the draft title. After reload version 1 still showed the original title, INR 85,700 and its Accepted response; the draft showed its revised title.
- Rechecked the newly added safe-facts projection: a saved room type and pickup location appeared in the frozen customer view; `PRIVATE-SENTINEL-REVIEW` in the internal operations note did not. The snapshot constructor uses an explicit allowlist. Supplier confirmation/private metadata remain outside customer projection.

## Remaining medium issue / boundary

**Inherited theme contrast:** G and H dark CSS captures show pale secondary buttons with almost white text (Trip details, Add day, Edit pricing & terms and Back to query). Some phone light secondary buttons also inherit a dark background with low-contrast text. This predates H and does not invalidate preservation of G, but dark mode should not be presented as finished until these shared controls are corrected and tested through a supported theme switch. Evidence: `g-1440-dark.png`, `h-1440-dark.png`, `h-390-dark.png`.

The global independent-create modal's empty context line was corrected after this review to read “Independent request”; linked query context uses nonempty fields only.

Template/past-proposal creation, concurrent-tab conflict recovery, storage quota/corrupt-data recovery, expiry/revocation and complete export payloads were not exhaustively retested by this reviewer. The builder's broader automated suite is separate evidence. Local frozen versions and local responses do not publish links, notify customers, authenticate recipients, create bookings or take payment.
