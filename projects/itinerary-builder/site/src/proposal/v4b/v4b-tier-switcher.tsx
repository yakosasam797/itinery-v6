import { useMemo, useState, useSyncExternalStore } from "react";
import { createFormatters } from "@paryatech/format";
import { IconButton, Menu, SegmentedControl, SelectField, type MenuItem } from "@paryatech/ui";
import { priceBreakdownFor, type OperationalProposal } from "../l-model";
import { useVariant } from "../variant";
import { proposalForTier, tiersOf } from "./tiers-model";
import { StaffOptionDialog } from "./v4b-options-editor";

const format = createFormatters();
const urlSelectionEvent = "parya:v4b-selection";

function subscribe(notify: () => void) {
  window.addEventListener("popstate", notify);
  window.addEventListener(urlSelectionEvent, notify);
  return () => {
    window.removeEventListener("popstate", notify);
    window.removeEventListener(urlSelectionEvent, notify);
  };
}

/** Tells `useV4BSelection` readers that the URL selection changed (e.g. the customer page wrote `tier` itself). */
export function notifyV4BSelection() {
  window.dispatchEvent(new Event(urlSelectionEvent));
}

export function useV4BSelection(param: "tier" | "family") {
  const value = useSyncExternalStore(subscribe, () => new URLSearchParams(window.location.search).get(param) ?? "", () => "");
  function setValue(next: string) {
    const url = new URL(window.location.href);
    if (next) url.searchParams.set(param, next);
    else url.searchParams.delete(param);
    history.replaceState(history.state, "", url);
    window.dispatchEvent(new Event(urlSelectionEvent));
  }
  return [value, setValue] as const;
}

export interface StaffOption {
  id: string;
  name: string;
  tripPrice: number | null;
  payable: number | null;
  recommended: boolean;
}

export function useStaffOptions(proposal: OperationalProposal) {
  const isB = useVariant() === "B";
  const [requested, setSelected] = useV4BSelection("tier");
  const tiers = useMemo(() => tiersOf(proposal), [proposal]);
  const recommended = tiers.find(({ id }) => id === proposal.recommendedTierId) ?? tiers[0];
  const tier = (isB ? tiers.find(({ id }) => id === requested) : undefined) ?? recommended;
  const view = useMemo(() => proposalForTier(proposal, tier.id), [proposal, tier.id]);
  const options = useMemo<StaffOption[]>(() => !isB || tiers.length < 2 ? [] : tiers.map(({ id, name }) => {
    const breakdown = priceBreakdownFor(proposal, id);
    const tripPrice = breakdown?.status === "ready" ? breakdown.total : null;
    return { id, name, tripPrice, payable: breakdown?.tcs?.payable ?? tripPrice, recommended: id === recommended.id };
  }), [isB, proposal, recommended.id, tiers]);
  return { tier, view, options, isB, setSelected };
}

export function StaffOptionControls({ proposal, options, selected, onChange, onPatch, onManage, disabled }: {
  proposal: OperationalProposal;
  options: StaffOption[];
  selected: string;
  onChange: (id: string) => void;
  onPatch?: (proposal: OperationalProposal, event: string) => void;
  onManage?: () => void;
  disabled?: boolean;
}) {
  const [action, setAction] = useState<"rename" | "duplicate">();
  const menu: MenuItem[] = disabled || !onPatch ? [] : [
    { id: "rename", label: "Rename option", icon: "pencil", onSelect: () => setAction("rename") },
    { id: "duplicate", label: "Duplicate option", icon: "copy", disabled: options.length >= 4, onSelect: () => setAction("duplicate") },
    ...(onManage ? [{ id: "manage", label: "Manage options", onSelect: onManage, navigates: true }] : []),
  ];
  return <>
    <StaffTierSwitcher options={options} selected={selected} onChange={onChange} menu={menu} />
    {action && onPatch && <StaffOptionDialog proposal={proposal} action={{ mode: action, tierId: selected }}
      onChange={(next) => onPatch(next, action === "rename" ? "Renamed proposal option" : "Duplicated proposal option")}
      onClose={() => setAction(undefined)} />}
  </>;
}

export function StaffTierSwitcher({ options, selected, onChange, menu = [] }: {
  options: StaffOption[];
  selected: string;
  onChange: (id: string) => void;
  menu?: MenuItem[];
}) {
  if (options.length < 2) return null;
  const entries = options.map(({ id, name, tripPrice, recommended }) => ({
    value: id, label: `${name}${recommended ? " ★" : ""} · ${tripPrice === null ? "Price coming" : format.money(tripPrice, { minimumFractionDigits: 0 })}`,
  }));
  return <div className="v4b-option-switcher">
    <span className="v4b-announcement" role="status">{entries.find(({ value }) => value === selected)?.label}</span>
    <div className="v4b-option-segments">
      <span className="v4b-subtitle">Option</span>
      <SegmentedControl aria-label="Option" options={entries} value={selected} onValueChange={onChange} size="toolbar" />
    </div>
    <div className="v4b-option-select"><SelectField label="Option" value={selected} options={entries} onValueChange={onChange} /></div>
    {!!menu.length && <Menu trigger={<IconButton variant="ghost" label="Option actions" icon="more-horizontal" />} items={menu} />}
  </div>;
}
