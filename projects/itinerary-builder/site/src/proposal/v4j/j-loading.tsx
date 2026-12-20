/**
 * V4 · J loading state: the builder's final layout in skeletons (record tabs beside the route, Customer view and
 * Share; section tabs beside the options; rail rows; editor fields) inside the same shell, so nothing jumps when the proposal opens. `aria-busy` on the region.
 */
import type { ReactNode } from "react";
import { AppShell, NotificationsPanel, OpenRecordsList, OpenRecordsSwitcher, QUERY_TYPES, Skeleton, paryatechNav, type QueryType } from "@paryatech/ui";
import "../v4-proposal.css";
import "./j-builder.css";

const bar = (width: number, n: number) => <Skeleton key={n} width={`${width}rem`} height="var(--pt-size-control-xs)" radius="md" />;

/** The builder body only: section tabs + options, rail and editor. */
export function JBuilderSkeleton() {
  return <div className="jb jb-skeleton" aria-hidden="true">
    <div className="jb-skeleton-tabs jb-skeleton-nav">
      <span className="jb-skeleton-group">{[3, 3.5, 4, 5, 4.5, 7, 8].map(bar)}</span>
      <span className="jb-skeleton-actions jb-skeleton-options">
        <Skeleton width="6rem" height="var(--pt-size-control-sm)" radius="pill" />
        <Skeleton width="6rem" height="var(--pt-size-control-xs)" radius="md" />
      </span>
    </div>
    <div className="jb-body jb-skeleton-body">
      <div className="jb-skeleton-rail">
        <Skeleton width="4rem" height="var(--pt-size-control-xs)" />
        {Array.from({ length: 6 }, (_, n) => <Skeleton key={n} height="var(--jb-skeleton-day-h)" radius="md" />)}
      </div>
      <div className="jb-skeleton-editor">
        <Skeleton width="min(16rem, 70%)" height="var(--pt-size-control-xs)" />
        <div className="jb-skeleton-fields">
          <Skeleton height="var(--pt-size-control-md)" radius="md" />
          <Skeleton height="var(--pt-size-control-md)" radius="md" />
        </div>
        <Skeleton height="calc(var(--pt-size-control-md) * 2)" radius="md" />
        <Skeleton width="6rem" height="var(--pt-size-control-xs)" />
        <Skeleton lines={3} height="var(--pt-size-control-sm)" />
      </div>
    </div>
  </div>;
}

const noop = () => {};
const queryTypes: QueryType[] = ["trip", "flight", "accommodation", "visa", "cruise", "transport"];

/**
 * Shown while the J builder's code loads. The shell has the live builder's props (the V4 shell in
 * `itinerary-v3-shell.tsx`): Queries open on Proposals, the topbar search, open records, help and notifications,
 * and the proposal being opened as the one open record, so the sidebar and topbar don't move when it loads.
 */
export function JWorkspaceLoading({ children }: {
  /** A round's own page skeleton inside the same shell (V4 · M); J, K and L use the default below. */
  children?: ReactNode;
} = {}) {
  const id = new URLSearchParams(location.search).get("proposal") ?? "opening";
  const records = [{ id, title: "Opening proposal", icon: "queries" as const, typeLabel: "Proposal" }];
  const navGroups = paryatechNav({ children: { queries: [
    ...queryTypes.map((type) => ({ id: `queries-${type}`, ...QUERY_TYPES[type] })),
    { id: "itinerary-proposals", label: "Proposals", icon: "file" as const },
  ], vendors: [
    { id: "vendors-list", label: "Vendors", icon: "vendors" as const },
    { id: "vendors-rate-cards", label: "Rate cards", icon: "receipt" as const },
  ] } });
  const version = new URLSearchParams(location.search).get("version") ?? "u";
  return <AppShell navGroups={navGroups} activeNavId="itinerary-proposals"
    breadcrumbs={[{ label: "Sales" }, { label: "Queries", href: `${location.pathname}?version=${version}` },
      { label: "Proposals", href: `${location.pathname}?version=${version}&view=proposals` }]}
    search={{ placeholder: "Search anything", shortcut: "Ctrl K", onOpen: noop }}
    topbarActions={<OpenRecordsSwitcher records={records} activeId={id} onSelect={noop} onClose={noop} home={{ label: "Queries", icon: "queries" }} />}
    notifications={{ unread: 0, onOpen: noop, panel: <NotificationsPanel items={[]} /> }}
    help={{ menu: [] }}
    account={{ name: "Vimal Joseph", email: "vimal@paryatech.in", subtitle: "Owner · Paryatech Travels", meta: "vimal@paryatech.in" }}
    openRecords={<OpenRecordsList records={records} activeId={id} onSelect={noop} onClose={noop} />}>
    {/* data-round="4" picks up the V4 page rules the loaded page uses (topbar gutter, stable scrollbar). */}
    {children ?? <div className="jb-loading" data-round="4" role="status" aria-busy="true" aria-label="Opening proposal">
      {/* Phones show the trip title above the record tabs (like the loaded builder). */}
      <Skeleton className="jb-skeleton-title" width="min(18rem, 80%)" height="calc(var(--pt-size-control-xs) + var(--pt-space-1))" radius="md" />
      <div className="jb-skeleton-tabs jb-skeleton-record" aria-hidden="true">
        <span className="jb-skeleton-group">{[5, 5.5, 4.5, 4.5].map(bar)}</span>
        <span className="jb-skeleton-actions">
          <Skeleton className="jb-skeleton-route" width="min(22rem, 40vw)" height="var(--pt-size-control-xs)" radius="md" />
          <Skeleton className="jb-skeleton-view" width="8rem" height="var(--pt-size-control-sm)" radius="md" />
          <Skeleton width="6rem" height="var(--pt-size-control-sm)" radius="md" />
        </span>
      </div>
      <JBuilderSkeleton />
    </div>}
  </AppShell>;
}
