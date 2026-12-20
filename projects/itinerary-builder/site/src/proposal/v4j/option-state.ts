// V4 · J shared option state. The builder and anything it opens (Add hotel, contact the hotel, options
// and "Make different in Premium") read and change the selected option here. It lives in the URL (`tier`),
// the same place the customer page reads it, so the builder, its live customer view and a reload all agree.
import { useMemo } from "react";
import type { MenuItem } from "@paryatech/ui";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { proposalForTier, recommendedTierOf, tiersOf } from "../v4b/tiers-model";
import { useV4BSelection } from "../v4b/v4b-tier-switcher";
import type { ProposalTier } from "../v4b/contracts";

export interface JOption {
  id: string;
  name: string;
  recommended: boolean;
  /** Selling price for the whole trip, or null while it is still being priced. */
  total: number | null;
}

export interface JOptionState {
  /** The option being edited. */
  tier: ProposalTier;
  tiers: ProposalTier[];
  /** The proposal as the selected option sees it (services in other options removed). */
  view: OperationalProposal;
  options: JOption[];
  select: (tierId: string) => void;
}

/** The selected option for a proposal. Every J component that depends on the option uses this hook. */
export function useJOption(p: OperationalProposal): JOptionState {
  const [requested, setRequested] = useV4BSelection("tier");
  const tiers = useMemo(() => tiersOf(p), [p]);
  const recommended = recommendedTierOf(p);
  const tier = tiers.find(({ id }) => id === requested) ?? recommended;
  const view = useMemo(() => proposalForTier(p, tier.id), [p, tier.id]);
  const options = useMemo(() => tiers.map(({ id, name }) => {
    const breakdown = priceBreakdownFor(p, tiers.length > 1 ? id : undefined);
    return { id, name, recommended: id === recommended.id, total: breakdown?.status === "ready" ? breakdown.total : null };
  }), [p, tiers, recommended.id]);
  return { tier, tiers, view, options, select: setRequested };
}

/**
 * Hooks the builder exposes to the flows another agent builds in its own files. Pass them to `JBuilder`;
 * each has a working default so the builder is complete without them.
 */
export interface JBuilderHooks {
  /** "+ Hotel" and "Add hotel": opens the Add hotel modal for the night after this day. */
  onAddHotel: (dayId: string) => void;
  /** "+ Add option" in the options row. */
  onAddOption: () => void;
  /** "Contact hotel" on a stay, when the flow exists. */
  onContactHotel?: (service: Service, dayId: string) => void;
  /** Extra actions for a service in the selected option, e.g. "Make different in Premium". */
  serviceActions?: (service: Service, dayId: string, tier: ProposalTier) => MenuItem[];
}
