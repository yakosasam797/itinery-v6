import type { OperationalProposal } from "../l-types";
import { deleteTier, recommendedTierOf, tiersOf } from "../v4b/tiers-model";
import { renameOption } from "../v4j/options";
import { reconcileCommercialOptions } from "../v4o/commercial";

/** Give a fresh demo record one authored option without changing the selected service plan. */
export function withStandardDemoOption(proposal: OperationalProposal): OperationalProposal {
  if (!proposal.tiers?.length) return proposal;
  const selected = recommendedTierOf(proposal);
  let draft = proposal;
  for (const option of tiersOf(proposal)) {
    if (option.id !== selected.id) draft = deleteTier(draft, option.id);
  }
  return reconcileCommercialOptions(renameOption(draft, selected.id, "Standard"));
}
