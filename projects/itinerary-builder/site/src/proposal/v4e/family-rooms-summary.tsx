import type { OperationalProposal } from "../l-types";
import { tiersOf } from "../v4b/tiers-model";
import { familyRoomSummary } from "./rooms-model";
import "./stay-rooms.css";

/** V4 · E Edit trip details: a family's rooms on each option's first stay, e.g. "2 rooms · Standard + Deluxe". */
export function FamilyRoomsSummary({ proposal, familyId }: { proposal: OperationalProposal; familyId: string }) {
  const tiers = tiersOf(proposal);
  const lines = tiers.flatMap((tier) => {
    const summary = familyRoomSummary(proposal, familyId, proposal.tiers?.length ? tier.id : undefined);
    return summary ? [{ id: tier.id, name: tier.name, summary }] : [];
  });
  if (!lines.length) return null;
  return <p className="v4e-family-rooms" aria-label="Rooms booked">
    {lines.map(({ id, name, summary }) => <span key={id}>
      {proposal.tiers?.length ? <><strong>{name}</strong> · </> : <strong>Rooms · </strong>}{summary}
    </span>)}
  </p>;
}
