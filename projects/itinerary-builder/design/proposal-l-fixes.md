# Proposal L implementation

L is the new version after K. Start at [Version L](http://127.0.0.1:5194/proposal.html?version=l), then Continue latest draft.

Trip requirements uses the same Simple and Advanced itinerary cards as K. Choose the structure when creating a proposal; editing a saved proposal shows its fixed structure. L retains its named travellers and room assignments alongside this choice. Simple keeps the day, place and image plan with separate service groups; Advanced places services inside each day.

The Bali example begins with Rahul, Priya, Rahul's mother and Aarav, the correct two-room allocation, six nights and seven day stories. Apply Bali service plan from inventory adds explicitly labelled sample contracts. Staff can use the ordinary day service picker instead.

Costing defaults to the most expensive eligible setup on the selected service's single vendor card. Rooms, nights, child beds, traveller participation, vehicle/luggage capacity, taxes and markup remain editable. Missing, expired or mismatched rates block creating a customer version while allowing the draft to be saved.

Create V1 from Overview, publish it, open its customer link, and request changes. Start revision preserves the existing itinerary and party. Replace the Ubud stay through its service editor, add the family activity, review Costing and create V2. V1 remains in history with its original response. Accept V2 through its customer link; Overview can then create a draft booking from that exact accepted snapshot.

See the B01–B16 implementation map and local integration boundary in [PROPOSAL-STUDIO.md](../PROPOSAL-STUDIO.md).

## Golden-trip retest fixes · 4 November 2026

The seven findings in the [golden-trip retest](qa/l-golden-trip-retest-2026-11-04/report.html) are addressed:

- Child-bed costing is checked against the saved room assignment, independently of free-text traveller notes. Conflicts block creating a customer version; requirements must be explicitly changed before removing a required bed.
- New requirements keep a resumable proposal identity per enquiry. Cancel/reopen and refresh retain names, ages, room assignments, preferences and itinerary mode; successful creation clears the pending setup reference.
- Vendor photos accept existing relative asset paths and http(s) URLs. Invalid values show an inline error and focus the photo field.
- Day-place edits reconcile overnight stops while preserving the origin and return endpoints. A separate final-day place allows the departure story to remain in Ubud while the return endpoint is Bengaluru.
- L defaults to chronological service order. Edit service supports a saved custom position or returning the day to time order. Customer day-start times use the earliest scheduled service, including when custom order is selected.
- Replacing a vendor service opens the selected service type, independently of earlier picker searches.
- Booking comparisons use the accepted snapshot's rooms/nights/meals, passengers/baggage, vehicles and named participants for each service type.

Regression coverage: `tests/proposal-l-audit-fixes.spec.ts`, the extended L publication/revision/booking journey, and the L pricing and route model tests. The original retest report remains a record of the findings before these fixes.
