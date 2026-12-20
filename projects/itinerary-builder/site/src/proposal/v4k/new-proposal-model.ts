/**
 * V4 · K "New proposal" form model: H's form (proposal, dates, route, start from) with the travellers as K rooms,
 * an assignee, and no Simple / Advanced choice (K always opens the J builder, so proposals are saved as Advanced).
 * Pure: unit-tested directly.
 */
import type { PlannerDay } from "../direction-model";
import type { OperationalProposal } from "../l-types";
import { operations } from "../l-model";
import { currentUser } from "../team";
import { buildProposal, validateForm, type FormErrors, type NewProposalForm } from "../v4h/new-proposal-model";
import { applyParty, partyErrors, trimNames, type KParty } from "./travellers-model";

export interface KNewProposalForm extends Omit<NewProposalForm, "families" | "editMode"> {
  party: KParty;
  /** Team member name; defaults to the signed-in user. */
  owner: string;
}

const hForm = (form: KNewProposalForm): NewProposalForm => {
  const { party: _party, owner: _owner, ...rest } = form;
  return { ...rest, families: [], editMode: "Advanced" };
};

/** H's checks for the proposal, route and source, with K's party checks in place of the families'. */
export function validateKForm(form: KNewProposalForm, sourceDays: readonly PlannerDay[] = []): FormErrors {
  const { party: _hParty, ...errors } = validateForm(hForm(form), sourceDays);
  return { ...errors, ...partyErrors(form.party) };
}

/** The finished proposal: H's build (days, route, contact) with the K party and the assignee. */
export function buildKProposal(base: OperationalProposal, form: KNewProposalForm): OperationalProposal {
  const built = buildProposal(base, hForm(form));
  const withOwner = { ...built, editMode: "Advanced" as const, operations: { ...operations(built), owner: form.owner.trim() || currentUser.name } };
  return applyParty(withOwner, trimNames(form.party));
}
