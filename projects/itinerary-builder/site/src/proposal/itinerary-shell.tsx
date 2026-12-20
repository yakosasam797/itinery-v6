import type { ReactNode } from "react";
import { AppShell, OpenRecordsList, paryatechNav } from "@paryatech/ui";
import { Toaster as LegacyToaster } from "../../../src/index";
import type { AppShellProps as LegacyShellProps } from "../../../src/index";
import { useThemeMode } from "./theme-bridge";

export interface ItineraryShellProps {
  activeNavId: string;
  onNavigate: (id: string) => void;
  breadcrumbs: LegacyShellProps["breadcrumbs"];
  account: LegacyShellProps["account"];
  topbarActions?: ReactNode;
  records: { id: string; title: string; reference?: string }[];
  activeRecordId: string | null;
  proposal?: import("./l-types").OperationalProposal;
  onOpenRecord: (id: string) => void;
  onCloseRecord: (id: string) => void;
  onSearch: () => void;
  sidebarCollapsed?: boolean;
  onSidebarCollapsedChange?: (collapsed: boolean) => void;
  children: ReactNode;
}

/** The prototype workflow lives inside the canonical Paryatech application frame. */
export function ItineraryShell({ activeNavId, onNavigate, breadcrumbs = [], account, records, activeRecordId, onOpenRecord, onCloseRecord, onSearch, children }: ItineraryShellProps) {
  const { mode, onModeChange } = useThemeMode();
  const categories = [
    { id: "Trip", label: "Trip", icon: "route" as const },
    { id: "Flight", label: "Flight", icon: "plane" as const },
    { id: "Stay", label: "Accommodation", icon: "bed" as const },
    { id: "Visa", label: "Visa", icon: "passport" as const },
    { id: "Transfer", label: "Transport", icon: "car" as const },
    { id: "Ferry", label: "Cruise", icon: "ship" as const },
  ];
  const navGroups = paryatechNav({
    children: { queries: [
      ...categories.map(({ id, label, icon }) => ({ id: `itinerary-${id}`, label, icon, onSelect: () => onNavigate(id) })),
      { id: "itinerary-proposals", label: "Proposals", icon: "file-text", onSelect: () => onNavigate("proposals") },
    ] },
    onSelect: onNavigate,
  });
  return <AppShell
    navGroups={navGroups}
    activeNavId={activeNavId}
    breadcrumbs={breadcrumbs.map(({ label, href }) => ({ label, href, onClick: href ? () => onNavigate(label === "Proposals" ? "proposals" : "queries") : undefined }))}
    renderLink={({ href, onClick, children, ...rest }) => <a href={href} {...rest} onClick={(event) => { if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !onClick) return; event.preventDefault(); onClick(); }}>{children}</a>}
    search={{ placeholder: "Search queries", onOpen: onSearch }}
    account={{ name: account?.name || "Wanderlust Travel", subtitle: "Agency workspace", menu: account?.items, theme: { value: mode, onValueChange: onModeChange } }}
    openRecords={<OpenRecordsList records={records.map((record) => ({ ...record, icon: "queries", typeLabel: "Proposal" }))} activeId={activeRecordId} onSelect={onOpenRecord} onClose={onCloseRecord} />}
  >{children}<LegacyToaster /></AppShell>;
}
