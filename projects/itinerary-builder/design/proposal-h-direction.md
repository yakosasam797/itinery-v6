# Proposal H: G design, complete operational journey

Owner direction, 2 November 2026: keep the current G design at
`http://127.0.0.1:5194/proposal.html?version=g`. Use the older proposal at
`http://127.0.0.1:5182/lab/t/packages/v6-B?module=proposals&view=list`
as behavioral and information-structure evidence. Build a new H version;
preserve A–G.

## Direction

Keep G's shared sidebar, typography, neutral workspace, pink selection,
teal actions, aligned day/service rows, expandable service cards and quote
summary. Add operational sections within this grammar. Do not reproduce
the older application's styling or copy its implementation.

The direction fails if H looks like the older application, if Simple hides
services that still affect its total, or if the customer sees an edited draft
instead of the version they reviewed.

## Reference study

The older application was opened in the shared browser. Separate blank
Simple and Advanced drafts were created, named `H research · Simple · 2 Nov`
and `H research · Advanced · 2 Nov`. Their record overview, itinerary,
costing, settings and private preview were inspected. Existing source
research and behavior were also read; this is not a claim that every older
interaction passed a fresh manual test.

Both modes share Overview, Itinerary, Costing, Settings, Preview and
Activity. Simple groups route, daily plans, hotels, transport, flights and
optional services. Advanced organizes typed services by day, with route,
date, duplication and trip-level services. Rooms, party and service facts
feed costing; customer presentation is configured separately. Private
preview does not send a version or count a customer view. Explicit issue
freezes the customer content and prices; revisions preserve history.

## Acceptance checklist

- Create Simple and Advanced proposals from blank, a template and an
  existing proposal; preserve mode and independent identities.
- Keep the correct query/customer context. An unlinked proposal must not
  silently acquire the first example query.
- Validate dates, party, children, rooms and service quantities together.
  Missing prices remain distinguishable from an explicit zero rate.
- Keep every planned service reachable in either editing mode; totals
  reconcile with included services, optional extras, markup and tax.
- Preserve edits and selected record sections across reload and history
  navigation. Show save failures and competing-edit recovery explicitly.
- Keep overview, costing, customer settings, private preview and activity
  connected to the same saved record.
- Issue an immutable local customer version; preserve previous responses
  and content when creating a new draft revision. Expiry/revocation and
  response state belong to that version.
- Customer rendering and exports use an explicit allowlist. Internal costs,
  supplier identities, operations notes, activity and draft metadata stay
  private.
- Exercise desktop and phone layouts, keyboard dialogs, empty/error
  recovery and G regression tests before handoff.

## Integration boundary

This project is a browser-persisted frontend. Local version issuance and
customer responses demonstrate workflow; they do not deliver messages,
publish an access-controlled public link, authenticate a customer, confirm
supplier availability, create a booking or take payment. Live providers,
shared backend permissions, concurrent multi-user operations and server
document generation require integration work. Any remaining parity gaps
must be named in the implementation handoff.
