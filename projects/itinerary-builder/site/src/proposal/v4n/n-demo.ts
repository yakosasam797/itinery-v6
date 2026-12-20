import { details } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { ProposalEvent } from "../operations-model";
import type { IconName } from "@paryatech/ui";
import { mRajasthanProposal } from "../v4m/demo";

const queryPrefix = "QRY-V4N-";
const rajasthanId = "v4n-rajasthan";
const demoParty: Record<string, string> = {
  "l-a1": "Nikhil Mehta",
  "l-a2": "Riya Mehta",
  "l-a3": "Arun Mehta",
  "l-c7": "Ira Mehta",
};

export const isNExample = (proposal: Pick<OperationalProposal, "queryId">) =>
  !!proposal.queryId?.startsWith(queryPrefix);

interface ExampleActivity extends ProposalEvent {
  icon: IconName;
  markerTone?: "success";
}

// The original Rajasthan fixture can already be in a browser. Present the examples
// with the fixture without writing them into that browser's real edit history.
const rajasthanActivity: ExampleActivity[] = [
  { id: "raj-stay-confirmed", at: "2026-11-29T10:00:00Z", actor: "Fathima Kareem", title: "Recorded the Jaipur stay confirmation",
    note: "Two nights in a deluxe room with breakfast. Confirmation RJ-48213.", icon: "bed", markerTone: "success" },
  { id: "raj-flight-booked", at: "2026-11-29T05:10:00Z", actor: "Anjali Nair", title: "Recorded the outbound flight booking",
    note: "IndiGo 6E 2131 from Bengaluru to Jaipur.", icon: "plane", markerTone: "success" },
  { id: "raj-return-flight", at: "2026-11-28T09:45:00Z", actor: "Anjali Nair", title: "Added the return flight to the plan",
    note: "IndiGo 6E 6173 from Udaipur to Bengaluru. Booking is pending.", icon: "plane" },
  { id: "raj-driver-note", at: "2026-11-28T05:40:00Z", actor: "Fathima Kareem", title: "Added a driver note for Day 3",
    note: "Mahesh will pick up the group at 8:30 am. The Ajmer lunch stop is optional.", icon: "notes" },
  { id: "raj-udaipur-stay", at: "2026-11-27T09:50:00Z", actor: "Anjali Nair", title: "Added the Udaipur stay",
    note: "Two nights in a lake-view room with breakfast. Booking is pending.", icon: "bed" },
  { id: "raj-pichola-ride", at: "2026-11-27T06:40:00Z", actor: "Rahul Menon", title: "Added a sunset boat ride on Lake Pichola",
    note: "Day 4 in Udaipur, after the City Palace visit.", icon: "ship" },
  { id: "raj-party", at: "2026-11-26T10:30:00Z", actor: "Anjali Nair", title: "Recorded the traveller requirements",
    note: "Three adults and one child across two rooms for four nights.", icon: "users" },
  { id: "raj-created", at: "2026-11-26T09:00:00Z", actor: "Anjali Nair", title: "Created the Rajasthan proposal",
    note: "Five days in Jaipur and Udaipur for the Mehta family.", icon: "file-plus" },
];

export function nExampleActivity(proposal: Pick<OperationalProposal, "id" | "queryId">): readonly ExampleActivity[] {
  return proposal.id === rajasthanId && isNExample(proposal) ? rajasthanActivity : [];
}

export function nRajasthanProposal(): OperationalProposal {
  const proposal = mRajasthanProposal();
  const party = details(proposal);
  return {
    ...proposal,
    id: rajasthanId,
    queryId: `${queryPrefix}RAJ`,
    client: demoParty["l-a1"],
    l: {
      ...party,
      travellers: party.travellers.map((traveller) => ({ ...traveller, name: demoParty[traveller.id] ?? traveller.name })),
      customerContact: { email: "nikhil.mehta@example.com", phone: "+1 202 555 0143" },
    },
  };
}
