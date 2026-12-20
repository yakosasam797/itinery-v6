# Proposal studio

## Current workspace

Only J, K and L are live. The parent Paryatech Lab controls variation selection through its bottom dock; there is no in-module version switcher. Old A-I URLs open J without deleting saved data. The parent `@paryatech/ui` supplies the sidebar, top navigation, account menu, search and open records. Historical sections below describe the original source explorations.

The imported workflows still use their own local fixture data and saved drafts. They do not implement the parent app role, scope or cost permissions; the lab host must gate unsupported contexts. Public link publishing requires the local Vite API and is unavailable on a static-only preview.

A connected React/TypeScript proposal module built with Parya's existing AppShell, ThemeProvider, buttons, icons, dialog behavior, fonts, and semantic color tokens. It is a separate application entry; the design-system documentation remains available at `/`.

## Run

```powershell
npm install
npm run dev:proposal
```

Open `http://127.0.0.1:5194/proposal.html`. The separate port avoids interfering with a running documentation workspace on 5190.

Open a complete module UI at `/proposal.html?version=a`, `/proposal.html?version=b`, `/proposal.html?version=c`, `/proposal.html?version=d`, `/proposal.html?version=e`, or `/proposal.html?version=f`. Use `&mode=advanced` to start A–C in Advanced editing mode.

`npm run build` builds documentation and `site/dist/proposal.html`.

## Module UI versions and editor modes

The compact A/B/C/D/E/F/G toggle in the existing top bar changes the complete module UI without adding a header row. A–C preserve the active proposal, section, and editor mode when switching among those three. D, E, F, and G start at a query queue and share the saved proposal records with A–C. Switching between F and G preserves the open draft and expanded days for direct comparison.

- **Version A - Guided workspace:** a day navigation rail with one focused day editor and a step-by-step setup flow.
- **Version B - Journey canvas:** a horizontal board showing every day and its services together, with day-level service additions, editing, reordering, and totals.
- **Version C - Service discovery:** inventory search first, a horizontal day navigator, vendor budget tags, and independent service-type/budget/search filters for planned services.
- **Version D - Trip planner:** query intake first, with a prominent Create new proposal action, trip or standalone service setup, a compact stage toolbar, horizontal service timelines, and a separate client document. Trip setup includes dates, adults/children/infants, travel groups, and rooms. Simple has one place and image per date; Advanced adds vendor services, times, pricing, optional services, operations notes, images, and visual layout choices. Switching detail levels preserves the underlying itinerary. Visa, flight, stay, and transfer proposals use a single service day and do not require a destination cover image. New requests and existing drafts are searchable and filterable, and the saved proposal list paginates.

### Version D review and safeguards

D saves the selected detail level and additional setup fields with the shared record. Service and day edits autosave; Setup and Pricing commit with their named save actions. Removing a day/service and shortening an existing date range require an explicit confirmation. Trip lengths are bounded at 60 days and traveler totals at 100. Groups cannot exceed travelers. Empty drafts cannot enter client review: the app checks the client, title, trip imagery, service descriptions/prices, total, and terms. A package price can override the included service total; optional services stay outside that total.

The customer view shows trip imagery, itinerary, prices, inclusions, exclusions, and terms. Internal supplier costs and operations notes are not rendered. Accept and decline collect the client's name, optional feedback, explicit confirmation, and a timestamp. Responses persist in this browser and appear on the saved proposal; editing a proposal clears its previous response. This is a local approval simulation, without delivery, a public share link, authenticated clients, booking confirmation, or payment. Use Print / PDF for a customer document. A server-side snapshot and response service are required for real client decisions.

### Version E: focused workspace

E retains D's proposal data and features while changing their structure. Its expanded light sidebar follows the supplied [Paryatech explorer reference](https://pr-27-paryatech-studio.vimaksh.workers.dev/ds/explorer), with labeled navigation, a workspace search action, and pink selection. The sidebar and right workspace remain two separate rounded AppShell surfaces, with the standard outer inset, gap, borders, and panel shadows. Interface colors come from the existing Parya tokens; the orange experience treatment becomes pink.

The workspace stays inside the viewport. Setup fields scroll independently, the journey guide remains stationary, and Cancel / Create proposal / Save trip details stay at the shell's bottom edge. The itinerary and service inspector have separate scroll areas; Continue to pricing stays at the bottom. Scrollbars are hidden while wheel, touch, keyboard focus, and native scrolling remain available. Short desktop screens compact the guide, and phones display either the itinerary or selected details with a Back to itinerary action. Pricing uses the same pinned action pattern.

Services use rounded rectangular tiles. Add service opens a single type-first modal for stays, transfers, experiences, flights, meals, rail, ferries, extras, or visas. A type leads to searchable, budget-filtered vendor offerings or a custom-service form. The modal's header and actions stay visible while results scroll. After adding, the right inspector retains the service title, vendor, time, description, client price, internal cost, operations notes, optional flag, visual client layout options, image control, reordering, and removal. Simple / Advanced is selected in Setup and is not repeated on the itinerary toolbar.

E's customer document starts with a phone-sized layout, even on desktop. It includes destination photography, a personal introduction, day navigation, service imagery and layout variants, clear inclusions, the complete price, readable payment/cancellation terms, and accept/decline actions. A persistent bottom bar keeps Review & accept and View terms available. The acceptance dialog exposes the terms again and still requires the client's name and explicit agreement. The same local-only decision and CRM integration limitations described above apply; the design does not introduce availability claims or urgency timers.

### Version F: proposals within Queries

F uses the **actual deployed Paryatech UI v2 Sidebar implementation**, not E's customized sidebar. The component bodies were pinned from `AppShell-E42fqLxC.js` on the supplied design-system site. Its original Sidebar CSS, token dependency closure, dark theme values, and brand PNGs are stored locally under `site/src/proposal/vendor/`; `sidebar-v2.provenance.json` records URLs and SHA-256 hashes. Small adapters bind its React calls and supporting primitives to the host runtime, avoiding duplicate React copies. `scripts/vendor-sidebar-v2.mjs` refreshes this pinned snapshot. The AppShell `renderSidebar` slot retains the standard two-shell frame for both desktop and mobile. Sidebar component code and appearance are not rebuilt in F's stylesheet.

Queries stays selected through the entire proposal flow. Canonical groups, query-type disclosure, collapsed navigation popovers, workspace selection, and open records come from the design-system sidebar and its supported slots. Other platform destinations open an explicit local integration notice; they do not pretend to provide those modules.

F follows the supplied query workflow: choose **Create from scratch** or **Use an existing proposal**, complete trip/service requirements, build the itinerary, configure pricing and terms, then review the client document. A copied proposal gets fresh proposal/day/service IDs and the new query's client/date/traveler context. Its original remains unchanged, and previous client responses and contact details are cleared. Setup includes customer type, contact details, departure city, travel area, traveler groups, rooms, and preferences.

The itinerary keeps compact service tiles for every date, wrapping them as needed. **Show all services** expands each day's vendor offerings into a responsive card grid. Each card groups its image, service type, budget, time, supplier, description, price, and image/edit actions. Missing or unavailable images display a service-type placeholder. Optional cards clearly show that their prices are excluded. Cards wrap onto additional rows without sideways scrolling, and phones use one column. Day headers label their subtotals. The right column is reserved for the quote summary; service details never appear there. Vendor additions, custom services, template selection, setup, day editing/reordering/removal, service editing/reordering/removal, image inventory, pricing, and preview use modals. Modal headers/actions stay visible while content scrolls. The service editor uses paired essentials, full-width descriptions and notes, and a separate client presentation section. Service modal edits commit with Save service; Cancel discards the draft.

Pricing accepts either included service rates or a package override, plus an overall agency markup or per-service markup and a tax percentage. Optional services are excluded before markup and tax. Rates display in whole INR: base, markup, and tax are rounded to whole rupees in sequence so the displayed lines reconcile with the final price. The client document shows the final quote without internal costs, markup, or operations notes. Tax, rate, and booking rules remain manually configured demo inputs pending a real rate matrix/backend.

The mobile client document supports acceptance, decline, and **Request a change**, with locally persisted names, feedback, and timestamps. Editing clears the prior decision/change request. **Download HTML** renders only the customer document and embeds its images and fonts; it contains no proposal JSON or private supplier fields and needs no live asset server. Print / PDF is also available. These are local review/export flows, without a published access-controlled URL, messaging delivery, server-side approval audit, confirmed booking, or payment.

F's client preview is available for incomplete drafts. Missing details appear as optional **Draft suggestions** in the presentation settings and never prevent opening the customer view. Individual days do not require their own image to preview; text-only days and services are supported.

F's service picker matches the proposal setup typography: Onest titles and service names, with Public Sans for descriptions and controls. Category choices have larger readable labels, and vendor inventory uses image-led cards with grouped prices and actions. Custom service forms share the editor's field spacing. The service editor shows a live title/supplier/image summary and separates service details, pricing/team notes, and client presentation. Desktop, phone, and short-window layouts retain visible modal headers and actions.

Every UI version has a separate **Simple / Advanced** control. Simple contains the essentials. Advanced adds internal costs, notes, optional services, service reordering, layouts, galleries, uploaded videos and documents. These are editing modes, not module UI versions.

### Version G: balanced itinerary rows

Open `/proposal.html?version=g` or select **G** in the version switcher. G retains F's sidebar, modals, supplier detail cards, pricing, and preview behavior. Each day aligns its destination, compact service tiles, Add service tile, and subtotal in one overview row. Empty days keep Add service beside the day details and omit the extra empty expansion row. More services wrap inside the service area. On narrower screens the subtotal sits beneath the day context; very narrow phones place the service tiles below the header for readability. Expanded supplier cards stay beneath the overview. F remains available as its original layout.

### Version H: proposal operations in G's design

Open `/proposal.html?version=h`, or select **H** after G. H keeps G's sidebar, day rows, expanding service cards, typography and customer presentation. It adds Overview, Itinerary, Costing, Settings, Preview and Activity around the same saved record. H uses its own `parya.proposals.h.v1` browser storage; changing H never rewrites A–G's proposals.

The global Create proposal action starts an independent request. A query-row action links only that query. Blank, saved-template and past-proposal creation produce independent records and fresh day/service identities. Copied customer responses, room allocations, contact details and package-price overrides are cleared. Copied rates require explicit review for the new party and dates. Simple and Advanced are chosen at creation and remain fixed. Simple groups hotel, transport, flight and other arrangements below its daily story; every service remains editable and included in the same costing model. Both modes can show their arrangements in the customer document.

Service editors retain the saved unit rate, billable quantity, total/per-person/per-room/per-vehicle basis, day span, room/fare details, meals/baggage, pickup/drop-off and supplier confirmation. A total rate is counted once; per-person and per-vehicle rates multiply the entered quantity; per-room rates multiply room quantity by the end-minus-start night span, with a one-night minimum. Per-person quantities remain explicit because infant/child billing must be reviewed. Optional lines stay outside the quote. Unknown rates are separate from an explicit no-charge decision; incomplete included rates block version creation. Service and day reordering commit on Save, and copying/moving services preserves independent identities. Changes to dates, party, rooms or day order require rate review again.

Settings validates adult/child/infant allocation against the saved party and room count, including child ages and bed choice. The current local age convention is child 2–17, infant under 2. Version validity, owner and internal notes stay with the staff record. Activity stores local events and team notes. The active section and record survive reload and browser Back. Storage failures offer an internal backup and retry; competing-tab writes pause saving until the saved copy is explicitly loaded. Invalid stored data is preserved for recovery rather than silently overwritten.

Private draft preview is always available. It cannot accept customer decisions; incomplete prices say “Awaiting rates.” Overview issues a **frozen local customer version** only after readiness checks pass. Each version preserves its customer text, effective rates, quote and terms, with its own expiry, revocation and one local accepted/declined/change-request response. Draft revisions never overwrite a prior version or response. Customer rendering and HTML export use an explicit allowlist; customer-safe room/fare, meal/baggage, pickup/drop-off, span and quantity facts are included, while supplier identities, costs, markup, confirmation state, team notes and operations history are excluded. HTML download uses a frozen version.

This remains a local frontend workflow. H does not provide a public delivery link, authenticated customer responses, supplier availability, booking/payment integration, shared backend authorization or live rate providers. The older product's alternative hotel tiers, seasonal/child rate matrices, foreign currencies/FX, per-passenger taxes, live flight/visa search and provider-generated server documents are not implemented here. H is not a claim of full historical parity or production readiness.

H-specific files use the `operations-` prefix under `site/src/proposal/`; its model checks are in `src/proposal-operations.test.tsx` and its browser journeys in `tests/proposal-operations.spec.ts`.

### Version I: overview, costing, and activity

Open `/proposal.html?version=i&section=Overview`, or select **I**. I uses H as its base and shares H's saved records so the same proposal can be compared between H and I. A–G retain their separate existing behavior. The itinerary builder, service details, customer preview, and frozen customer versions continue to use H's model.

The rectangular proposal header groups the title, status, customer, dates, party, and editing mode. Overview starts directly with its content cards; its repeated section title, subtitle and separate owner row are removed. The owner remains available in Travelers & proposal details. **Proposal options** opens on hover, click, or keyboard activation and includes trip details, costing, settings, preview, activity, templates, version creation, and archive/restore. Overview separates trip requirements, route, traveler and room allocation, vehicles, customer engagement, and immutable customer versions. Pricing uses the existing pale teal surface and compact Onest amount typography.

Costing is a full page. Hotels, Transport, Flights, Activities, and Custom tabs group every service. Unit rate, basis, quantity, date span, optional status, and supplier total cost can be edited inline; custom costs can also be added inline. Pricing rules, package override, whole-proposal or per-service markup, taxes, inclusions, exclusions, and payment terms stay on the page. The quote previews unsaved pricing changes; **Save pricing & terms** updates the draft without opening a preview. Leaving through the section navigation or back action prompts before discarding unfinished costing edits.

I's Activity tab uses the design-system Recent activity layout from https://paryatech-studio.vimaksh.workers.dev/ds/explorer, inspected on 2 November 2026: grouped dates, timestamp/rail/event/actor columns, row dividers, dot markers and responsive stacked actor details. It uses the shared ActivityTimeline with `actorPlacement=column`. Recent activity shows four events; View all activity exposes the full searchable history. Category filters and the separate team-notes area remain available. Events retain their recorded actor, and notes, customer versions, and history remain specific to each proposal. Customer engagement reports local version/response state; it does not fabricate delivery or customer views. H's frontend-only persistence, customer privacy, availability, and delivery boundaries still apply.

I's Queries landing page follows the supplied pipeline reference: service-category tabs with actual local counts, search, priority/owner filters, global sorting, Board/List switching, a pink pinned lane, and Unassigned, New, Quoting, Negotiation, and Won lanes. Cards support pinning, assignment, drag/drop stage changes, and equivalent keyboard menu actions. Add query captures a local request; its card passes the saved customer, dates, party, and query ID into the existing proposal creation flow. Cruise requests start a trip itinerary where ferry/cruise arrangements can be added. Query records are separate from proposals in `parya.queries.i.v1`; all data and assignments remain browser-local examples. Invalid saved query data is preserved for explicit recovery. Empty pinned lanes are omitted on phones so actual queries appear first. Saved proposals remain available from the sidebar and footer.

`site/src/proposal/operations-refined.tsx` and `operations-refined.css` contain I's scoped proposal surfaces. The `query-pipeline` files contain its query model, board/list, and styling. `tests/proposal-refined.spec.ts` and `tests/query-pipeline.spec.ts` cover navigation, hover options, costing, queries, proposal context, persistence, versions, notes, accessibility, and responsive layouts.

### I itinerary and preview refinement

Version I's itinerary uses the full width without the Proposal summary sidebar. Every service-type tile has a direct trash control in place of its top-right vendor badge. Removal confirms the service identity, prunes the matching rate/facts/costing/markup records, updates the quote and restores focus to Add service. Duplicate offerings can be removed independently. Service icons share the same green/teal treatment in the picker, day overview and service placeholders, including Meal and Experience.

Preview gives the customer-only presentation the full workspace width, using one keyboard-focusable scroll region. The repeated Preview title/subtitle, Presentation draft label, outer paper frame and permanently open preparation sidebar are removed. Cover selection, client introduction, draft suggestions and Customer versions are available through the native Cover & introduction disclosure. The proposal header is compact on this page, and Open client preview sits beside the proposal tabs. The Preview tab and proposal menu navigate to the preparation page; only Open client preview opens the modal. It offers Desktop (wide, responsive presentation) and Mobile (390px paper) modes, and returning closes the modal back to the preparation page. Frozen customer-version review still opens its immutable client modal and retains response/export rules. Supplier costs, margins, rate-card details and internal notes remain excluded from customer projections.

The Settings tab is removed in I. Manage rooms and Travelers & proposal details still open the operational details page with a return to Overview, preserving room allocation, owner and validity controls. The application-level Settings item in the main sidebar is a separate module.

`proposal-preview.tsx` and `proposal-preview.css` contain I's preparation page, responsive client-view styling and service controls. `tests/proposal-i-workflow.spec.ts` verifies duplicate-service removal/cancel, pricing cleanup, uniform service icons, page/modal behavior, desktop/mobile modes, source-backed activity, settings access, mobile sizing and automated accessibility checks.

### I service-specific costing

Open `/proposal.html?version=i&section=Costing`. Each linked service expands into requirements, a supplier calculation, and confirmation. Hotels, Transport, Flights, Activities, Visa, and Custom remain separate categories. Search by service, supplier or rate-card code, and filter by costing status. The right-side Client quote panel shows the proposal price. Service rows retain their supplier and selling amounts, and unresolved included services expose a review action above the service list. Unlinked services retain manual pricing; flights and other categories without a supplied card use the manual editor.

The six reference cards are local snapshots captured from the supplied vendor pages on 2 November 2026. They are not live CRM rates or availability holds. Saving a selected card records its supplier, code, version, requirements, overrides and confirmation reference. Existing screenshot-derived costings can still be edited. Switching to J retains the detailed editor for services already linked to these new cards.

- Accommodation calculates each occupied night by season, room and meal plan, with room allocation, child ages/beds, occupancy limits, supplements, mandatory galas and minimum stays. Checkout is excluded. The 25 December 2026 blackout refuses the arrangement. The conflicting weekend definitions remain unresolved until the operator records the supplier's authoritative rule and reference.
- Transport supports local hour/km packages, directional one-way fares, outstation distance with a confirmed daily minimum, daily hire, and the supplied whole-trip circuit. Vehicle/passenger/luggage capacity, pickup/drop, night pickups, extra usage, driver allowances and charge treatments retain their respective quantity bases. Missing charges and amounts payable at actuals remain unresolved.
- Activities calculate participant or supplier-unit quantities across booked sessions, check capacity and participant groups, and record session confirmation. A transfer already costed elsewhere is excluded from the activity calculation.
- Visa costing uses application date, product, passport nationality, application country and applicant count. Government, centre, vendor and biometrics fees remain separate; express processing is optional. Missing biometrics pricing and dates outside the tariff remain unresolved.

Supplier tax is separate from customer tax. Included tax is not added again; an unknown rate or treatment is not assumed to be zero. Service markup applies once to supplier payable. A reasoned negotiated selling total can replace that calculation; additional proposal markup requires acknowledgement. Supplier amounts retain paise, while the final service selling price rounds to whole INR. No-charge services retain supplier cost, and optional services stay outside the included quote.

Statuses distinguish missing rates, missing confirmation, changed requirements, manual overrides, completed calculations and arrangements that cannot be sold. Draft costing can be saved with unresolved items, but included unresolved services prevent a complete quote or new customer version, including when a package override is entered. Requirement changes clear supplier confirmations. Previously frozen customer versions remain unchanged, and customer documents exclude supplier costs, rate-card data and internal confirmation references.

Implementation: `service-rate-cards.ts`, `operational-cost-editor.tsx` and `operational-costing.css`, connected through the existing proposal costing model. `src/service-rate-cards.test.tsx` covers calculation and persistence rules; `tests/proposal-operational-costing.spec.ts` covers save/reload, refusal, frozen-version privacy, transport/activity/visa workflows, unsaved changes, responsive sizing and automated accessibility checks in both themes.

### Version J: banners and a sequential itinerary

Open `/proposal.html?version=j&section=Itinerary`, or select **J** from an open I proposal. J shares I/H's saved records, query pipeline and customer versions. Its Overview uses a route-led trip brief, raised cards, grouped traveler/transport details and an emphasized quote. The rectangular proposal header has a separate quote area, teal icon and subtle elevation. J has five tabs: Overview, Itinerary, Costing, Preview and Activity. Room allocation, owner, validity and internal operational details remain accessible through Manage rooms / Travelers & proposal details, with a return to Overview; there is no Settings tab. Its Activity tab reuses the shared ActivityTimeline specimen with timeline/table views, recorded dates, times, actors and event details, styled with the proposal's Onest titles and body typography. History fills the page; the Team notes panel, composer and filter are removed from J. Existing stored notes are retained, and I remains available for comparison. Switching between I and J preserves the open proposal and section.

J's itinerary uses the full workspace width. The price sidebar, day subtotals, service amounts, and proposal header price are absent from this page; **Continue to costing** opens J's dedicated costing page. Each day has an explicit **Add banner** action. Uploaded or inventory images save to that day's image field, appear in customer preview, and support change/removal. Banner photography fills the horizontal day overview behind its day badge, teal destination/date panel, service-type icons, and Add service tile, following G/I. Service names and time/type labels sit directly beneath the colored icons without enclosing white cards. A surface overlay keeps labels readable over the image; editing controls sit in a compact row below the banner. Each service icon expands the day if needed and jumps to its matching horizontal vendor card below. Unavailable media displays a replaceable placeholder.

Services render as long rectangular cards in an ordered list, with readable service names, vendor identity, descriptions, time, and relevant room/meal/route facts. Every card exposes Edit, Image, Move earlier/later, and Remove. The day footer exposes Remove day; keyboard menus provide day editing, positioning, and banner actions. Services expand by default. Jump links and collapse/expand controls support longer itineraries. Empty days retain an Add service CTA, and phone layouts keep readable content, wrapping controls, and fixed navigation to Costing.

Removing a service or day requires confirmation and prunes associated draft rates, facts, and per-service markup. Day removal shifts subsequent dates, bounds surviving service spans, and requires another rate review. Removing the last day leaves one fresh blank day so the proposal remains editable. Frozen customer versions retain their original content and quote. Focus returns to a useful planning control after removal.

The `itinerary-timeline` files contain J's component, styles, and removal model. `src/proposal-timeline.test.tsx` checks removal math and snapshot preservation; `tests/proposal-timeline.spec.ts` exercises banners, preview, media failure, sequential cards, reordering, removals, adding services/days, costing, I/J comparison, responsive layouts, and automated accessibility checks. This is a tested frontend refinement of the existing local prototype; the repository's experimental-component and backend integration boundaries still apply.

### J vendor-rate costing

Costing keeps service categories and inline editing, and adds a vendor rate-card selector for accommodation, activities and transfers. Existing unlinked services retain their manual rates. Selecting a screenshot-derived example card explicitly changes the service supplier when saved; it never silently attributes an unrelated rate card to an existing vendor. The current source records are examples transcribed from the eight supplied screenshots, not live CRM data. Flights and other service types retain manual pricing until their own rate-card structure is supplied.

- Accommodation resolves each chargeable night against the supplied season, room type and CP/MAP/AP plan. Checkout is excluded. Double occupancy is included; extra adults, child age bands and per-child bed choices resolve from room allocation. Child 5?11 without-bed prices remain missing; child 0?4 sharing is explicitly free. Supplied per-category guest limits are checked. Heating applies automatically per room/night from 1 November to 28 February. Optional services and supplements are excluded until selected. Winter prices/date boundaries are not inferred.
- Activities select per-participant or per-supplier-unit rates, participant/adult counts, units and sessions. Kayak capacities and the village walk adult minimum / group maximum are checked. No age discounts or durations are invented when absent from the source.
- Transport distinguishes directional one-way routes from local hour/km packages. Vehicle, quantity, trips and seats determine the base rate. The screenshot's night fee is per pickup, from 22:00 inclusive to 06:00 exclusive; it is not implicitly multiplied by vehicles. Excess hours/km require confirmed rates instead of being silently included.
- Source validity covers every service date. The source code/version and selected inputs persist. Changed dates, room allocation, travelers or service placement/timing require review. Copying remaps service keys and requires review; removals prune their cost records. Saved customer versions remain immutable.
- Supplier tax can be added, included or explicitly not applicable. An unspecified percentage or unconfirmed treatment stays unresolved. Service selling markup applies once to supplier payable, including non-recoverable supplier tax; proposal markup is an explicit additional layer, followed by customer tax. A no-charge customer service retains supplier cost. Optional services stay outside the quote.

A calculation table shows source components, quantities, units, dates, overrides, supplier subtotal, tax, supplier payable and service selling price. Missing values stay unresolved; overrides require a non-negative amount and recorded reason, including explicit zero. Operators can save incomplete drafts, but included unresolved lines prevent a complete quote / customer version even when a package price exists. Supplier and rate-card details remain outside customer documents. Cancellation policies, availability and unspecified charges still require actual supplier information.

The implementation is in `vendor-rates.ts`, `vendor-cost-editor.tsx` and `vendor-costing.css`. `src/vendor-rates.test.tsx` covers pricing and lifecycle relationships; `tests/proposal-vendor-costing.spec.ts` covers source selection, persistence, child overrides, operational quantities, privacy, unsaved edits, navigation, responsive layouts and accessibility. `proposal-polish.css` scopes the Overview/header refinement to J.

## Vendor inventory and media

Adding a service opens a bounded **Add a vendor service** modal in every version. Search by vendor or offering and combine service-type and budget-tag filters. Choosing an offering attaches its vendor ID, vendor name, inventory item ID, budget tag, price, and presentation details to the selected itinerary day. This build contains clearly labelled example CRM inventory; it does not query the user's live CRM or confirm supplier availability.

Budget tags are Economy, Comfort, Premium, and Luxury. They are manually editable service classifications, not automatic currency brackets. Filtering planned services does not remove them or change full itinerary totals.

Media fields accept direct uploads or selection/drag-and-drop from the media inventory. No URL entry is required. Images support JPEG, PNG, and WebP; videos support MP4 and WebM; documents support PDF, plain text, and DOCX. The local demo limits each file to 2 MB because proposals currently save in browser local storage. Uploaded media assigned to a proposal stays embedded in that record; new upload inventory entries are shared for the current session. CRM object storage and a persistent shared media inventory remain integration work.

A proposal library also supports search, duplication, blank proposals, a Bali template, and a sample travel query. Query data is illustrative.

## Save and share

Changes autosave to versioned browser local storage on the current origin. Records are validated on load. Invalid storage falls back to the sample. A storage error is shown explicitly; use **Proposal library → Internal backup** to download the complete agency workspace, including costs and notes. Keep that file internal. Clearing browser data removes locally saved records.

**Share proposal** offers:

- A standalone customer HTML page using the same preview renderer and selected mode. Bundled inventory images and uploaded media are embedded. Existing legacy external media may still require an internet connection.
- A customer JSON export that omits internal costs and notes.
- A customer preview with print styling for browser **Print / PDF**.
- A local “Ready” status. This marks preparation complete; it does not send a message or publish a link.

Image uploads accept JPEG, PNG, and WebP up to 2 MB each. Browser storage limits still apply across the entire workspace. Images bundled with the example are illustrative, not representations of the named properties. Image sources: Unsplash photo IDs `1537996194471-e657df975ab4`, `1571896349842-33c89424de2d`, `1604999333679-b86d54738315`, and `1518548419970-58e3b4079ab2`.

## Code

- `site/src/proposal/model.ts`: proposal schema, data validation, sample, pricing, customer data projection.
- `site/src/proposal/workspace.tsx` and `versions.css`: global module version switch and distinct compositions.
- `site/src/proposal/journey-canvas.tsx`: Version B whole-journey board.
- `site/src/proposal/budget-browser.tsx` and `catalog.ts`: CRM vendor inventory modal and example vendor offerings.
- `site/src/proposal/direction-studio.tsx`, `direction-model.ts`, and `direction.css`: Version D query queue, setup, timeline, service inspector, pricing, and local client decisions. Loaded on demand.
- `site/src/proposal/elevation.css`, `service-picker.tsx`, and `mobile-proposal.tsx`: Version E viewport layouts, type-first service modal, and phone-first client document, using the shared D workflow.
- `site/src/proposal/folio-studio.tsx`, `folio.css`, and `folio-export.tsx`: Version F query-centered modal workflow, inline vendor services, pricing, local responses, and self-contained customer export.
- `site/src/proposal/row-studio.css`: Version G's same-row day overview, using the shared F workflow and data.
- `site/src/proposal/vendor/`: pinned v2 Sidebar implementation, scoped original styles, supporting adapters, brand assets, declaration, and source provenance.
- `site/src/proposal/media-inventory.tsx`: direct file uploads and inventory drag-and-drop.
- `site/src/proposal/studio.tsx`: library, setup, both builders, service editing, pricing, presentation, preview, export.
- `site/src/proposal/proposal.css`: token-based layouts, responsive behavior, full-page advanced editor, customer views, print styles.
- `site/proposal.html`: application entry.
- `tests/proposal.spec.ts`: end-to-end workflow, persistence, privacy, exports, media, mobile, recovery, and automated accessibility checks.
- `tests/proposal-direction.spec.ts`: Version D query-to-trip and standalone-visa flows, mode/image persistence, incomplete review checks, destructive-date confirmation, client decisions, privacy, and responsive/accessibility checks.
- `tests/proposal-elevation.spec.ts`: Version E sidebar, independent scrolling, fixed actions and guide, type-first service selection, custom visas, preserved images/layouts, mobile review and acceptance, privacy, short-screen pricing, and accessibility.
- `tests/proposal-folio.spec.ts` and `src/folio-pricing.test.tsx`: native v2 sidebar navigation, two-shell frame, inline vendor details, modal save/cancel and images, query/template/visa creation, pricing reconciliation, private-field exclusion, customer responses, offline HTML export, mobile, and accessibility checks.
- `tests/proposal-row.spec.ts`: G's empty and six-service row alignment, F/G comparison, adding/editing services, client preview, five responsive widths, and automated accessibility checks.

## Validate

```powershell
npm run check
$env:PARYA_TEST_PORT='5194'
npm run test:e2e
```

## Production integration boundary

This is a working local application, not a production deployment. The Parya repository itself labels its components experimental. Before a production release, connect authenticated agency/tenant storage, server-side validation and customer-only projections, object storage for media, published proposal snapshots and access controls, real query/customer/catalog data, and delivery/acceptance services. Prices use INR major units; detailed supplier calculations retain paise and final service selling prices round to whole rupees. Tax treatments and supplier confirmations are recorded inputs, without an external tax, availability, payment or booking engine. No supplier availability or booking confirmation is implied by an itinerary service. Review the business rules and manual accessibility behavior with the real agency workflow before release.

### Proposal header navigation

I and J use the existing AppShell Breadcrumbs in the top navigation to return to Proposals. The duplicate back/query/save-status row above the proposal card is removed. The Proposals breadcrumb preserves the costing discard/keep-editing guard and supports a direct proposals-list URL. Costing starts with service categories and editing; its duplicate Price summary card is removed, with the Client quote panel retained on the right.

### Proposal type and overview refinements

H-J setup retains the icon-and-name proposal cards. Trip is exclusive; Visa, Flight, Stay, and Transfer can be selected individually or together. Selecting Trip clears service selections, and selecting a service clears Trip. At least one type is required. The saved `kinds` list preserves the selections, while `kind` remains the primary type for compatibility with existing drafts. The service picker offers the selected categories for service proposals. Existing proposal types remain fixed when editing details. The Customer & travel preferences section is removed from this setup form; previously saved requirements are preserved.

I/J's Travellers and rooms card uses a divided details grid: Party, Rooms requested, Children (with recorded ages and bed choices), and one cell per allocated room. Missing child details and room allocations are explicit. Edit opens the existing travellers and room editor. The Ready to share card is removed; version-creation validation still applies.

### Compact itinerary, route and day editing

I starts the itinerary with a compact Route card; the repeated Build the journey heading, date/destination line, Trip details and top Add day action are removed. The existing lower Add another day control and proposal-level editing remain available. Route editing is a full workspace view with searchable start/end cities, ordered stops, night counts, reordering, and departure date. City suggestions use local saved values and popular examples; other cities can be entered explicitly. Stop nights plus one final day determine the itinerary length. Saving keeps existing day identities, content and services on their dates and appends blank days as needed. Shortening cannot silently discard populated days. Route changes invalidate rate review. I and J persist route data; J also includes the route summary in its itinerary.

I/J Edit day stages title, description, a cover photo and highlights from saved proposal activities or the local vendor inventory in the same popup. The cover chooser and searchable activity selection expand inside it. Save day commits the changes together; Cancel leaves the record untouched. Added activity services keep independent IDs and saved rates, and removed activities have their rate, facts, costing and markup metadata cleaned up. I shows the saved cover, title and description in the day row.

### Hotel variants and simplified activity

I hotel costing exposes quick vendor-card, room-category, meal-plan and check-in/checkout selectors on each hotel entry. Linked local hotel offerings are available in Add service; choosing one attaches its saved rate card and infers the checkout from consecutive itinerary nights. The existing supplier-rate engine handles room allocations, children and bed choices, seasons, weekend rules, tax and confirmation requirements. Room/meal/date changes recalculate the nightly tariff, clear old rate and selling overrides, and require supplier confirmation again. The detailed costing editor remains available for missing rates, supplier evidence and guest-level rules. Hotel choices use the supplied local card snapshots, without a live vendor backend.

I/J costing starts directly with its working panels. Add custom cost sits in the service list header below the categories. Activity starts directly with its history panel, without a repeated page heading, subtitle, team-visibility label, or Team notes sidebar. Previously saved notes remain in the record and stay out of customer documents.

### Version K: I's day overview inside the cover

Open `/proposal.html?version=k` or select K. K continues I's routes, day editor, service tiles, hotel costing, full-width client preparation, and activity history using the same working proposal data. A day with a cover groups its date, title, city, services, Add service, subtotal and pencil action inside the image banner. A theme-aware reading surface keeps the controls legible; longer service lists and narrow layouts grow the banner instead of overflowing. Days without a cover retain I's normal row. Unavailable covers retain every control with a clear image fallback. I remains available unchanged for comparison.

### Version L: vendor rates, revisions and accepted booking handoff

Open `/proposal.html?version=l` or select L. L continues K's banner layout, route modal and inline day titles. It has separate proposal, query, inventory, form-draft and booking storage; it does not migrate or overwrite K. Continue latest draft opens the Bali family example with named travellers, one child with a bed, two rooms and seven relaxed day stories. **Apply Bali service plan from inventory** explicitly adds the sample hotel, flight, private vehicle and activity services; it is safe to repeat.

L's Overview uses K's card layout: structured trip facts and route, a divided travellers-and-rooms grid, transport summary, customer versions, and the quote/engagement sidebar. Named occupants and individual child-bed choices come from L's saved allocations. L's readiness checks remain beside Create version, with publishing, revisions and accepted-booking actions on each version. The quote uses L's supplier calculations; its internal breakdown expands separately. Record details contains saved preferences, template and archive actions.

The approved audit fixes are implemented as follows:

| Finding | L behavior |
| --- | --- |
| B01 · Party carry-forward | Queries capture adults, child ages and rooms. Requirements store names, ages, individual needs and unique room assignments. |
| B02 · Missing inventory | Vendors opens editable sample supplier services with dated cards, tiers, descriptions, photos and accessibility notes. |
| B03 · Unpriced custom service | Custom services save as Needs quote with nullable commercial inputs; version creation waits for an evidenced supplier quote. |
| B04 · International flights | BLR–DPS return economy sample includes adult/child prices, baggage, cabin, connection limits and validity. The vendor editor exposes these fields. |
| B05 · Inferred supplier cost | L calculates supplier amounts from its selected card or explicit confirmed manual quote. It does not use the catalogue's inferred cost ratio. |
| B06 · Wrong card binding | A service has exactly one vendor-bound rate card. Staff can select its tiers, dates and markup; unrelated card selection is unavailable. Source-version changes require review. |
| B07 · Public stay detail | Customer stays include the property, dates, rooms, tier, meal plan, named occupants, child age/bed and single occupancy. Internal supplier identity stays private. |
| B08 · Transport capacity | Vehicle tiers validate passengers, suitcases and hand luggage. Manual transfers require confirmed seat and luggage capacity too. |
| B09 · Vendors disconnected | The Vendors module creates/edits sample services and their one card; card edits increment the source version. |
| B10 · Booking disconnected | Accepted versions create a deterministic, idempotent draft booking from the commercial snapshot, with a line-by-line inspection screen. |
| B11 · Refresh loss | Requirements, day forms, rate forms, pricing/terms and custom service drafts persist per record. An open custom-service form recovers after refresh. |
| B12 · Wrong units | Hotel defaults infer checkout from route days and calculate each allocated room × nights, with single occupancy and exactly one child option. The costliest eligible supplied tier is the default. |
| B13 · Hidden readiness | Overview lists party, rate, description, terms, budget and coverage problems beside Create version, with review actions. |
| B14 · Sharing unavailable | Publish creates an immutable customer-only bearer URL on the running local server. A separate browser can request changes or accept; publishing and responses are idempotent. |
| B15 · Incomplete accepted snapshot | Each version stores its public document plus internal costs, sources/card versions, allocations, selections, taxes, selling and terms. Booking copies the accepted snapshot without consulting current cards. |
| B16 · Version lineage | Revisions stay on the same proposal. Prior unaccepted versions are marked Superseded/Revised, original responses remain, and V2 records its parent version. |

Rates include supplier tax before per-service markup. Additional proposal markup and customer tax are separate inputs. Detailed supplier amounts retain paise; service selling rounds to whole INR. Costing shows supplier cost, selling, profit and margin on selling before customer tax. Customer views expose only selling figures.

L's customer-link API is implemented by `site/proposal-l-api.ts` for Vite dev and preview servers. Public documents and responses persist atomically under ignored `.local/proposal-l-shares.json`; internal proposal and booking snapshots remain in this browser's L storage. Random customer tokens, expiry, supersession/revocation and response idempotency are enforced by that local server. Staff responses sync when the window regains focus and every 15 seconds.

This is a local implementation with **editable sample contracts**, not real supplier availability or a deployed multi-user booking system. Localhost links require this server; static hosting alone does not supply the API. Email delivery, authenticated agency storage, payment and supplier reservations remain external integrations. Creating a draft booking does not reserve or confirm inventory.

### L Simple itinerary: shared day design and grouped arrangements

Simple keeps the reference's Route → Day by day → Hotels / Transport / Flights → Costing → Preview / customer version structure. Its visual language matches Advanced: the same connected Day / 01 markers, cover banners, date and place typography, inline title editing, sightseeing tiles, cover controls and Add another day treatment. Both modes reuse `DayMarker`, `DayOverview`, `BannerDayOverview` and `InlineDayTitle`, with the existing shared styles and responsive layouts. Simple retains grouped arrangements without day subtotals, vendor panels or expand/collapse controls. The “Version L · Workspace sample vendor contracts and rates · Changes save in this browser” notice is removed from the proposal workspace.

The supplied reference record returned “Workspace not found” in this browser. The saved “Team review · Uttarakhand 7 days · Simple” record in the same reference app was used instead; the reference app was not edited. Captured evidence is under `design/qa/l-simple-reference-*.png`.

1. Route and day editing: the pencil and Edit day controls open the existing staged editor; titles also edit inline as in Advanced. Saved activities come from L's sample inventory, bind their own vendor cards when saved, and cancel without changing the itinerary. Photo, title and activity edits survive refresh. Copy/move/removal preserve or prune service selections and date spans; saved customer versions remain immutable.
2. Travel arrangements: hotels show dates, nights, rooms and tier/meal facts. Transport and flights show their service spans. An explicit “Add services on” selection chooses the target day. Rate & dates opens the selected service's costing editor and category. Extra categories appear only when used or requested. Removal requires confirmation and cleans the selection metadata.
3. Costing and sharing: grouped prices use L's calculations, with supplier checks, named rooms, terms, revisions and booking snapshots preserved. New Simple drafts require overnight stays by default; flights and transfers are optional requirements that staff can select in trip details. Returning to Costing no longer reopens an old rate editor.

Checks: Simple and Advanced creation/restoration, staged activity editing, selected-day additions, rate navigation, removal, customer preview and published Simple versions; K/L regression workflows; 1440/768/390 layouts and automated accessibility checks. Screenshots are `design/qa/l-simple-{width}.png` and `design/qa/l-simple-arrangements-{width}.png`. Automated checks do not establish full accessibility conformance; real supplier availability and production backend integrations remain outside this local prototype.

Validation: `src/proposal-l.test.tsx` covers room-night/child calculations, card ownership/expiry, capacity, pending rates, privacy, revision costs and frozen-booking idempotency. `tests/proposal-l-workflow.spec.ts` performs V1 publication, customer change request, Ubud upgrade, added family activity, V2 acceptance, repeated acceptance/conversion, exact snapshot comparison, K isolation and form refresh through browser controls.
