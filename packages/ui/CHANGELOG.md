# @paryatech/ui

## 2.1.0

### Minor Changes

- dd4d688: Allow ActivityTimeline to present workspace-specific date copy while preserving validated workspace-local day grouping, existing defaults and instant semantics.
- dd4d688: Add `DataTable selectionAppearance="checkbox"` for bulk selection that keeps normal row surfaces with checked boxes (customer directories, queries lists), paired with the existing pink BulkActionBar. Keyboard selection, `aria-selected` and the independent `activeRowId` open-record highlight are unchanged. The default `"row"` keeps the current selected-row highlight.
- 3a31e25: Add opt-in DataTable fit layout and ListPageTemplate page scrolling for paginated tables without inner scrollbars. Preserve existing contained scrolling defaults, expose full wrapping cell values, and document the supported composition.
- 3e0d16c: Promote owner-selected Inbox v1-C into an experimental controlled InboxWorkspace pattern, with contact-first history, member-attributed inline composition, safe drafts and confirmed deletion. Add reference, discovery and starter guidance for agency Inbox integrations.
  
  Add Modal onCloseAutoFocus so a successful picker can intentionally focus the inline composer while cancellation preserves default opener restoration.
- 4611126: Add `KanbanBoard onColumnAdd(columnId)`: the column header "+" opens a caller-owned create surface (full page or modal) seeded with the clicked stage instead of the inline quick-add field. It takes precedence over `onQuickAdd` and stays hidden on `readOnly` boards and `quickAdd: false` columns. Add `showPinnedAdd` (default `true`); `false` hides only the saved-lane header picker while card Pin/Unpin and drag-to-pin keep working.
- 4611126: Add an optional `KanbanCard priorityAppearance="pill"`: named 20px Urgent/High/Medium/Low capsules using the shared semantic status tones (owner task and queries references). The default `"dot"` priority, card slots, intrinsic title motion and drag/read-only behavior are unchanged. Update API, catalog, reference demo/gallery and consumer guidance.
- dd4d688: Add optional absolute date and timestamp formatters to Kanban due signals and cards. Workspaces can use dd/mm/yyyy while retaining the existing relative age, due classification, solid overdue capsule, chronology, and default DS appearance.
- 0df37e8: Add an optional Modal titleAction slot for accessible controls beside the text title. The staged query reference uses it to change query type without restarting the form; ordinary Modal headers retain their existing markup.
- 0df37e8: Add optional Modal titleContent for a full-heading menu trigger while preserving the required plain title as the accessible dialog and heading name. Existing titleAction and default headers retain their behavior.
- e31005b: Add Noto Sans Devanagari, Tamil and Bengali (variable, script subset only) to `fonts.css` and to the `--pt-font-sans` / `--pt-font-display` stacks, and put Public Sans after Onest in the display stack because Onest has no ₹ glyph. Web pages now fall back per glyph exactly like the PDF renderer (paryatech-v2 decision 39). A browser downloads a Noto file only when the page contains that script.
- dd4d688: Add an optional numeric DateField display format that preserves dd/mm/yyyy after blur, calendar selection and in bounds messages. The text display default, civil form values and TimeField behavior remain unchanged.
- dd4d688: Add a 36px toolbar size to SegmentedControl and BoardViewSwitch for search-height view controls. Existing default sizes and consumers remain unchanged.
- dd4d688: Add the optional Button `input` size using the existing form-input height token. Companion form actions can align with inputs and selects while all existing button sizes retain their current appearance.
- 0df37e8: Add the 720px Modal form size with a desktop height cap of 70dvh and optional staged-query header eyebrow to match the owner's 2026-10-08 Add query reference. Mobile forms use the available viewport with the usual gutters. Existing modal defaults and accessible dialog naming stay unchanged. Document the scoped query flow in the reference, demos and agent guidance, while keeping ordinary page header checks intact.

### Patch Changes

- 03edd5a: Add an optional EmailCommunication onMessageOpen callback for the actual visible message, including initial and keyboard selection, so providers can update one thread's read state without marking unopened conversations read.
- 03edd5a: Keep DateField and DateRangeField calendar popovers above Modal and Sheet using the existing overlay layer, matching Popover. Preserve range selection, focus return and nested Escape behavior when editing dates inside a dialog.
- f06e2b6: Keep complete record titles and metadata readable in narrow cards. RecordHeader places its full-width identity below media/actions, and IconText wraps long labels without changing the public props or desktop record composition. Opt-in DataTable mobile cards also wrap complete EntityCell titles and customer subtitles while desktop cells retain their original ellipsis.
- 03edd5a: Load the built UI module through its file URL when validating catalog exports. This lets the existing catalog build and all its validation run on Windows as well as other platforms.
  
  Resolve the shared control stylesheet through Node's file URL conversion in the chevron regression suite, preserving its real CSS assertions on Windows paths.
- @paryatech/format@2.1.0

## 2.0.0

### Major Changes

- aaddb0c: Freeze the owner-reviewed component anatomy and fix control behavior. Add tertiary detail actions, loader/refresh variants, searchable country codes, live Indian money grouping, slash search focus, date/time controls and single-calendar range selection. Align the Board/List switch with adjacent toolbar controls and refine shell, notes, steps, icons and credit usage.
  
  Breaking UI migration: Avatar is rounded only and no longer accepts `shape`; TierBadge takes an agency-defined `label` and semantic `color` instead of `tier`; VisuallyHidden and Banner public exports are removed; SummaryStrip is replaced by KpiStrip with a required `href` or `onSelect` destination and no embedded chart; RecordHeader no longer accepts `status`. EntityCell combines ID and subtitle on one metadata line. Existing screen, starter, catalog and recipe usage is migrated with the changes.
  
  Refine ChartCard headers with sentence-case metric labels, compact values, quiet trend text and responsive period/export controls.
  
  Add optional TabBar `showZeroCounts` for filtered lists that need to display explicit zero counts; existing tabs continue to hide zero by default. Strengthen compact Steps current-state typography and keep completed labels quiet.
  
  Update consumer recipes, checker guidance and screenshots so future screens preserve this anatomy. Internal screen-reader text remains accessible after the public helper removal.
- aaddb0c: Promote the owner-selected checklist (`Steps` cards) and preset range picker (`DateRangeField` presets) to their default variants. Keep the former instructions and plain field available explicitly. Update import examples to advance from download to the current upload step, preserving the selected checklist's completed/current states and active controls.

### Minor Changes

- aaddb0c: Add application-configured child destinations and controlled or initial parent expansion to `paryatechNav`. The helper recursively copies and filters navigation while preserving explicit child routes and callbacks, canonical module order, and independent parent/child counts.
- aaddb0c: Add an experimental CustomerTierDialog for agency-defined names and validated full hexadecimal record colours. TierBadge supports those custom colours through an internal validated dot property, with semantic label text and outlined dots for readable light/dark presentation. Reference customer forms, records and tier filters share a local configurable catalog.
- aaddb0c: Add a primary IconButton variant with the same semantic normal, hover, pressed, focus and disabled states as Button primary. Place CreditsMeter percentage and usage bar beside a primary plus upgrade action on one row; preserve the collapsed rail tooltip, usage clamping and optional upgrade callback.
- aaddb0c: Refine existing KanbanBoard/Card to the owner recording and Figma2581:17545 with the owner-selected DS font. Add controlled Pinned saved views preserving canonical identity/stage, structured related-record suffixes, named assignee stacks, Avatar chip24 and explicit card Signal/Priority appearances. Preserve accessible moves, pending/refusal/read-only, reduced motion, full-page Open/Back and existing non-card defaults. Refs#54.
- d61e45f: Add MinorRateMatrix for exact bigint minor-unit money, currency-aware decimal editing, price/NA/free/blank states, atomic paste, fill, exact percentage adjustments and command undo. Preserve the legacy numeric RateMatrix API.
  
  Add an explicit currencyMinorDigits formatter configuration so authoritative ISO exponents retain exact display precision when ICU defaults differ.
- aaddb0c: Add the controlled EmailCommunication workspace for record Communication tabs: mailbox navigation, thread detail, draft composer, templates, attachments and provider-neutral async sending with accessible pending/error/permission states. Loading skeletons preserve contact/header, inline mailbox navigation and thread/composer geometry at desktop and phone widths. Add record recipe guidance and reference integrations with explicitly local, record-scoped simulation.
- aaddb0c: Add optional RecordHeader moreActions using the supported MenuItem array. A contextual ghost kebab appears beside tertiary Edit, with keyboard selection and focus restoration; empty or fully unavailable menus are omitted. Migrate customer/vendor reference headers and the record starter to this composition while preserving existing actions and responsive identity rows.
- aaddb0c: Add accessible collapsible child navigation to Sidebar with independent parent links, controlled expansion and icon-rail navigation popovers. OpenRecordsList now starts collapsed and stays above the sidebar footer, with independently scrolling navigation and bounded expanded records. Keep focus in the working set after a confirmed record close and return focus when a section is collapsed.
- aaddb0c: Keep clickable KPI and summary tiles to two visible text lines, preserving full values and accessible supplementary context through focus/hover tooltips. Add explicit ActivityItem markerTone milestone semantics and refine timelines to solid teal/semantic success dots with a neutral connector, quiet day headings, wrapping text and lightweight actor context.

### Patch Changes

- aaddb0c: Make RecordHeader reflow its actions using its own card width, preserving readable record names when used outside an AppShell workspace.
- aaddb0c: Restore ActivityTimeline's ruled day sections and independent time, marker, event/context and actor columns. Keep solid equal-sized teal/explicit-success green dots, full wrapping text, accessible day labels and time-only grouped rows; stack cells in narrow containers. Align discovery and reference recipes with the owner-selected table-like anatomy.
- aaddb0c: Keep OpenRecordsList focus recovery pending until a confirming dialog has actually dismissed, then focus the surviving record or section header without overriding another deliberate destination. Restore focus to the mobile navigation opener through the supported dialog close-focus lifecycle.
  
  Keep ConfirmDialog focus inside its alert container when asynchronous confirmation disables the focused action, without overriding a deliberate focus destination. Synchronous confirmation callbacks retain their normal focus behavior without entering the pending state.
  
  Expose the supported confirmation close-focus lifecycle so email template confirmations return to the connected Template button after their menu item opener disappears.
  
  Prevent a blocked pending-confirmation backdrop press from blurring the alert, while leaving pointer actions inside its content untouched.
- aaddb0c: Replace the TimeField half-hour slot list with separate Hours and Minutes dropdowns using shared SelectField anatomy. Preserve exact 24-hour typing, native form validation, bound/step-aware choices, keyboard focus, and overnight time windows.
- Updated dependencies [d61e45f]
  - @paryatech/format@2.0.0

## 1.1.0

### Minor Changes

- fbebdad: Add opt-in `Drawer mode="nonmodal"` for notification inboxes that stay beside an interactive page. The labelled region lets Tab leave, takes focus on opening, and returns focus on Escape or explicit close. Existing modal consumers retain the default scrim and focus trap. Both modes use a full-screen layout at 640px and below; include a visible close button in the drawer content.

### Patch Changes

- @paryatech/format@1.1.0

## 1.0.0

### Minor Changes

- 1c90cb6: Promote the decided app shell (lab topic app-shell, v3-A):
  
  - **Sidebar / AppShell `openRecords`** slot and the new **`OpenRecordsList`** (experimental). It renders open records as DS nav-item rows with a collapsible header (count stays visible), a ⋯ menu (Show all, Close others, Reopen, Close all) and drag or Alt+↑/↓ reorder. The nav keeps its natural height. In the collapsed rail the list is one icon with a popover, and the Collapse footer always sits at the bottom.
  - **`OpenRecordsSwitcher`** (experimental): under 1000px, a topbar count button that opens a Modal. Pass it as the new AppShell **`topbarActions`**.
  - **`Drawer`** (experimental): Sheet's overlay without the header or padding, used only for the notifications panel. The catalog now documents the overlay hierarchy: small → Popover, medium → Modal, scrolls → page, notifications → Drawer.
  - **`NotificationsDrawer` + `NotificationRow`** (experimental): the notifications inbox, with module groups, folded rows, context and reason lines, triage keys (J/K, Enter, Ctrl Enter, E, Shift E, M with Undo) and designed states.
  - **`AccountMenu`** gains `meta` (third header line) and a footer with the Theme switch and Shortcuts. **`Menu`** gains `footer`. AppShell `account` gains `meta`, `theme` and `onShortcuts`, and `help` can open a `menu`.
  - **`IconButton`** accepts `badge={number}` (count chip, 99+ cap). The topbar bell now shows the unread count and announces changes politely.
  - **`CommandPalette`** v2 (additive):
    - row data: `code`, `shortcut` and `hint` on items;
    - keys: `onSelectAlt` (Ctrl/⌘ Enter);
    - query and scopes: controlled `query`, `filter={false}`, and `scopes` (Tab cycles);
    - extras: `renderPreview` and `loading`.
  - Agent kit: a shell rule and synonyms (open records, notifications, drawer, theme).
- ca3af93: Charts (all experimental, additive):
  - `onSelect` on `BarChart` (`{ categoryId, seriesId }`, new type `BarChartSelection`) and on `LineChart` / `AreaChart` (`{ x, seriesId }`, new type `TimeSeriesSelection`): click a bar/point, or press Enter/Space on the keyboard-focused one, to drill down. The plot gets a pointer cursor (`data-selectable="true"`) and the chart description says marks can be activated.
  - `maskValues` on `BarChart`, `LineChart`, `AreaChart` and `Sparkline`: a "hide amounts" privacy screen. Shapes stay real; value-axis labels are hidden (gridlines and the category/period axis stay), tooltip values and stacked totals show "••••" (spoken "Amount hidden"), data-table cells read "Hidden", and the spoken summary drops every number ("Highest: Week of 28 Sep.", "Sep 2025 – Feb 2026, values hidden."). A masked Sparkline's name ends in "values hidden".
  - New `BarList` (with `BarListItem`): a ranked/ordered horizontal bar list in plain HTML where every row can drill — pipeline by stage, receivables ageing, what's holding trips. Label · pill bar · mono value (money compact, exact in the row's name) · optional secondary column; `colorScheme="ordinal"` for ordered buckets, `onSelect` turns rows into buttons (zero rows disabled), `maskValues`, ChartCard title/loading inherited, empty state. Fits a third-width ChartCard; the secondary column hides below 280px.
- ca3af93: Promote the decided Home (lab topic `home`, v5-A) parts into the content area, all experimental:
  
  - `KpiStrip`: drillable stat tiles for a workspace home or dashboard — tone-tinted icon tile, sentence-case label, one value, optional hint, "Now" badge and sparkline; the whole tile is a button (`onSelect`) or link (`href`). Container-responsive (4 → 2 columns ≤ 720px).
  - `PageHeader variant="greeting"`: centred greeting with a date caption generated from `date` ("Monday 5 October · 10:30") above the title and centred quick actions. There is still no free-text eyebrow; the caption can only be the date.
  - `Money masked`: "••••" announced "Amount hidden", for a hide-amounts eye button.
- b186583: Add experimental `PaxSelector` (forms) with `paxSummary`, `paxTotal`, `syncChildAges`: a traveller-count trigger that opens adults / children (with ages 2–11) / infants / rooms / extra beds steppers.
- b186583: Add experimental `QuantityField` (forms): labelled whole-number stepper (spinbutton) with `min`/`max`/`step`, a counted `unit` for the spoken value and button names, and a `stacked` / `inline` layout. For pax counts, rooms, nights per city and vehicle units.
- f098935: Catalog lifecycle: entries may carry `"status": "experimental" | "stable"` (default `stable`) and `"since"`; the catalog build rejects invalid values and `paryatech find` labels experimental entries.
- 791e3ff: Tailwind CSS v4 support alongside the plain CSS: new export `@paryatech/ui/tailwind.css` maps the semantic `--pt-*` tokens to Tailwind theme namespaces (colours, type roles, weights, radius, shadows, spacing on the 4px token scale, named control/shell sizes, breakpoints, dark variant) and resets Tailwind's default scales so raw palette colours and arbitrary type/radius/shadow values cannot be generated from the theme. Adds composite `type-*` utilities for every type role plus `duration-*`, `z-*` and `focus-ring`. The DS reset (`styles/base.css`) now lives in `@layer base` so Tailwind utilities beat it; `.pt-*` component CSS stays unlayered and still wins over utilities. `tailwindcss` is an optional peer dependency.
- b186583: Board and content fixes. Additive; existing props and default rendering are unchanged.
  
  - `KanbanBoard`: new `readOnly?: boolean` for view-only boards. No drag and drop (cards are not draggable, no drag instructions or keyboard pick-up), no "Move to" menu entries, no quick add, no Won/Lost drop zones and no "Drop a card here" hint (empty columns say "No <noun>"). Cards still open with a click or Enter (`onSelect`) and keep their own menu items. `onMove` is now optional; it is only needed when the board is not `readOnly`, and without it moves are rejected. `KanbanCard` drops its "draggable card" semantics in a read-only board.
  - `ItemList`: long values no longer squeeze the label. The value column is capped at 60% of the row (`fit-content(60%)`) and wraps; labels wrap on words.
  - `RecordHeader`: when the card is 520px wide or less, the title wraps to at most two lines (line-clamp) instead of a one-line ellipsis, so a status badge on the same row cannot squeeze it. Wider cards are unchanged.
  - `Money`: new `size?: "sm" | "md" | "lg" | "xl"` (default `md` = current look; the sizes use existing type-scale tokens), a `"muted"` value for `tone`, and `struck?: boolean` for a previous price. A struck amount is rendered in `<s>`, and screen readers hear "was" before it through visually hidden text. New exported type `MoneySize`.
  - `SummaryStrip`: item `tone` accepts every `StatusTone` (adds `"info"` and `"neutral"`), so `statusMeta(domain, key).tone` can be passed directly. `SummaryTone` is widened.
  - `KanbanCard`: new `today?: string` ("YYYY-MM-DD" read as 12:00 Asia/Kolkata, or an offset instant) pins the "updated … ago" text, like `KanbanSignal` `today`. It is set per card; `KanbanBoard` does not pass it.
  - `DateText`: new `now?: string`, the reference point for `relative` (an instant, or a civil today read as 12:00 Asia/Kolkata).
  - Docs: `KanbanBoard` guidance to use `bleed={false}` outside a page workspace (Panel, Sheet, demo).
- b186583: Forms, overlays and primitives fixes. All additive; existing callers keep type-checking.
  
  - `Combobox` / `MultiSelect`: filtering ranks options whose label starts with the query, then label-contains, then description-only matches (original order kept inside each group).
  - `ConfirmDialog`: `onConfirm` may return or resolve `false` to keep the dialog open without an error (e.g. a reason field fails validation). Type: `() => void | boolean | Promise<void | boolean>`.
  - `PaxSelector`: `labels?: PaxLabels` renames rows everywhere they appear (row label, stepper names, spoken value, trigger summary, description), e.g. Rooms → Cabins; `paxSummary(value, fields?, labels?)`. New types `PaxLabels`, `PaxFieldLabel`, `PaxLabelKey`.
  - `CountBadge`: `hideZero?: boolean` renders nothing when the count is 0.
  - `ChoiceChips` / `SegmentedControl`: accept `aria-labelledby` as an alternative to `aria-label`; at least one is required (type-enforced via the new `GroupNameProps`).
  - `Modal` / `Sheet`: `busy?: boolean` blocks dismissal (Escape, outside click, close button) while saving, like ConfirmDialog's pending state.
  - New `VisuallyHidden` primitive (`as?: "span" | "div"`) for screen-reader-only text. `.pt-visually-hidden` is now anchored to its containing block (inset 0, plus `clip-path`), so hidden text deep inside scrollers can no longer grow the document. DS components now use `<VisuallyHidden>` instead of ad-hoc spans.
  - New `Stack` primitive: flex layout inside a region (`direction`, `gap` from the space scale, `align`, `justify`, `wrap`, `as` div/ul/ol) to replace ad-hoc flex wrappers with inline styles.
- b186583: `Combobox`: add `onCreate` + `createLabel` — a "create new" action docked under the list that receives the typed text (e.g. "New customer “Ravi Menon”"). Additive; existing callers unchanged.
- b186583: `StatusBadge` / `STATUS_MAP`: add the experimental `proposal` status domain (draft, sent, viewed, accepted, declined, expired). Additive. Needed by proposals lists.

### Patch Changes

- Updated dependencies [b437533]
  - @paryatech/format@1.0.0
