import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Button, DateText, IconButton, IdChip, Menu, RecordHeader, RecordPageTemplate, StatusBadge,
  TabBar, TextLink, type MenuItem,
} from "@paryatech/ui";
import { dateAt } from "./direction-model";
import { operations, type OperationalProposal, type OperationTab } from "./l-model";
import { AssigneeMenu, ProposalAssigneesButton } from "./v4-assignee";
import { proposalAssignees } from "./team";
import { isRouteFirst, isVariantJ, isVariantK, isVariantL, isVariantM, isVariantR, useVariant } from "./variant";
import { familiesOf } from "./v4b/families-model";
import { heroPhoto } from "./v4m/m-day";
import "./v4-proposal.css";

export function V4RecordPage({ proposal, section, pending, banner, disabled, onSection, onEdit, onAssign, onAssignMembers, menu, builder, actions, versionControl, children }: {
  proposal: OperationalProposal;
  section: OperationTab;
  pending: number;
  banner: ReactNode;
  disabled: boolean;
  onSection: (section: OperationTab) => void;
  onEdit: () => void;
  onAssign: (owner: string) => void;
  onAssignMembers?: (names: string[]) => void;
  menu: MenuItem[];
  /** V4 · J builder on the Itinerary tab: the record header shrinks to the page's (visually hidden) title so the
   *  editor starts high; the builder puts its route, Customer view and Share beside the record tabs (`#jb-record-slot`). */
  builder?: boolean;
  /** V4 · M: Undo / Redo, Preview and Share beside ⋯ in the record header. */
  actions?: ReactNode;
  versionControl?: ReactNode;
  children: ReactNode;
}) {
  const record = operations(proposal);
  const { owner, archived, versions } = record;
  const assignMembers = onAssignMembers && <ProposalAssigneesButton key={proposal.id} names={proposalAssignees(record)}
    roster={record.assignmentRoster} disabled={disabled} onAssign={onAssignMembers} />;
  const isB = useVariant() === "B";
  const r = isVariantR();
  const [compact, setCompact] = useState(() => window.matchMedia?.("(max-width: 600px)").matches ?? false);
  const page = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const query = window.matchMedia?.("(max-width: 600px)");
    if (!query) return;
    const sync = () => setCompact(query.matches);
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const heading = page.current?.querySelector<HTMLElement>("h1");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [proposal.id]);

  const lastVersion = versions.at(-1);
  const status = archived ? "Archived" : lastVersion?.response?.status.toLowerCase() || (lastVersion?.share ? "sent" : "draft");
  const dates = proposal.start && <span className="v4-record-dates">
    <DateText value={proposal.start} />{proposal.days.length > 1 && <> – <DateText value={dateAt(proposal.start, proposal.days.length - 1)} /></>}
  </span>;
  const familyCount = isB ? familiesOf(proposal).length : 0;
  const party = `${proposal.travelers} ${proposal.travelers === 1 ? "traveller" : "travellers"}${familyCount > 1 ? ` · ${familyCount} families` : ""} · ${proposal.rooms} ${proposal.rooms === 1 ? "room" : "rooms"}`;
  // V4 · J: "Customer view" in the builder replaces the record's Preview tab.
  const tabs: OperationTab[] = isVariantJ() && !r ? ["Overview", "Itinerary", "Costing", "Activity"] : ["Overview", "Itinerary", "Costing", "Preview", "Activity"];
  if (section === "Settings" && !r) tabs.push("Settings");

  const tabBar = <TabBar variant="primary" className={[isB && "v4b-record-tabs", builder && "v4j-record-tabs"].filter(Boolean).join(" ") || undefined} aria-label="Proposal sections" value={section}
    items={tabs.map((value) => ({ value, label: value, count: value === "Itinerary" && !isVariantL() ? proposal.days.length : undefined }))}
    onValueChange={(value) => onSection(value as OperationTab)} />;

  // V4 · L: one tidy header on every record tab (Overview, Itinerary, Costing, Activity): the title with a small
  // status badge, the assignee and the record menu ("Edit trip details" lives there). The builder adds its Customer
  // view and Share to the same header through `#jb-record-slot`; no icon tile, no Edit details button, no Next strip.
  const isL = isVariantL();
  const lHeader = <RecordHeader className="v4j-record-heading v4l-record-heading" title={proposal.title}
    // Fix pass 3: on phones the status sits beside the assignee on one line, so the day starts sooner.
    tags={compact ? undefined : <StatusBadge domain="proposal" status={status} />}
    actions={compact ? undefined : <div className="v4l-head-actions">
      <AssigneeMenu labelled owner={owner} disabled={disabled} onAssign={onAssign} />
      {builder && <div className="v4j-record-slot v4l-head-slot" id="jb-record-slot" />}
      <Menu trigger={<IconButton icon="more-vertical" variant="ghost" size="sm" label="More actions for this proposal" />} items={menu} />
    </div>}
    meta={compact ? [<span className="v4l-head-assignee"><StatusBadge domain="proposal" status={status} /><AssigneeMenu labelled owner={owner} disabled={disabled} onAssign={onAssign} /></span>] : undefined}
    moreActions={compact && !builder ? menu : undefined} />;

  // V4 · M (designer 2026-11-28): the reference record header — the trip's cover photo, the title and one line of
  // facts (party · dates · reference · assignee · bookings). No status pill and no buttons beside it: Customer view
  // sits on the tab row, and every share action is in ⋯.
  const isM = isVariantM() && (builder || r);
  const firstDay = proposal.days[0];
  const cover = firstDay && (proposal.routeDayAuthoring === "manual" ? firstDay.image : heroPhoto(firstDay));
  const services = new Set(proposal.days.flatMap((day) => day.services.map(({ id }) => id)));
  const bookings = Object.entries(proposal.lBookings ?? {}).filter(([id]) => services.has(id));
  const booked = bookings.filter(([, booking]) => booking.booked).length;
  const mHeader = <RecordHeader className="v4m-record-heading" title={proposal.title}
    media={compact && isRouteFirst() ? undefined : cover ? { src: cover } : { icon: "route" }}
    meta={[
      proposal.client,
      dates,
      proposal.queryId ? <IdChip value={proposal.queryId} label="Query reference" /> : null,
      assignMembers ?? <AssigneeMenu owner={owner} disabled={disabled} onAssign={onAssign} />,
      !r && bookings.length ? `${booked} of ${bookings.length} booked` : null,
    ]}
    actions={versionControl ? <>{versionControl}{actions}</> : actions}
    moreActions={menu} />;

  return <div ref={page} data-variant={isB ? "B" : undefined} data-builder={builder || undefined} data-l-header={isL || undefined} data-m-header={isM || undefined}><RecordPageTemplate
    header={isM ? mHeader : isL ? lHeader : builder ? <RecordHeader className="v4j-record-heading" title={proposal.title}
      // V4 · K: the assignee sits beside the title (under it on phones) and reassigns from there.
      actions={isVariantK() && !compact ? <AssigneeMenu labelled owner={owner} disabled={disabled} onAssign={onAssign} /> : undefined}
      meta={isVariantK() && compact ? [<AssigneeMenu labelled owner={owner} disabled={disabled} onAssign={onAssign} />] : undefined} /> : <RecordHeader
      className="v4-record-heading"
      title={proposal.title}
      media={compact ? undefined : { icon: "route" }}
      tags={versionControl ?? <StatusBadge domain="proposal" status={status} />}
      meta={compact ? [<span className="v4-record-mobile-meta">{proposal.client}{dates && <> · {dates}</>}</span>, ...(familyCount > 1 ? [party] : []), assignMembers]
        : [proposal.client, dates, party, assignMembers ?? <AssigneeMenu owner={owner} disabled={disabled} onAssign={onAssign} />]}
      actions={compact
        ? <IconButton variant="ghost" size="sm" label="Edit details" icon="pencil" disabled={disabled} onClick={onEdit} />
        : <Button variant="tertiary" size="sm" leadingIcon="pencil" disabled={disabled} onClick={onEdit}>Edit details</Button>}
      moreActions={menu}
    />}
    banner={banner || (!archived && pending > 0 && !builder && !isL ? <div className="v4-next-step">
      <span><strong>Next:</strong> price {pending} {pending === 1 ? "service" : "services"}{owner ? ` · ${owner}` : ""}</span>
      <TextLink onClick={() => onSection("Costing")}>Open costing</TextLink>
    </div> : undefined)}
    // V4 · M (designer 2026-11-28): one tab row — the builder's, which also holds Overview, Costing and Activity.
    tabs={isVariantM() && builder ? undefined : r ? <div className="v4r-record-tabs">
      {tabBar}
      <IconButton icon="settings" label="Settings" variant={section === "Settings" ? "outline" : "ghost"}
        aria-pressed={section === "Settings"} onClick={() => onSection("Settings")} />
    </div> : isL && !compact ? <div className="v4j-tabs-row v4l-tabs-row">{tabBar}{builder && <div className="v4l-route-slot" id="lb-route-slot" />}</div> : builder ? <div className="v4j-tabs-row">
      {tabBar}
      <div className="v4j-record-slot" id="jb-record-slot" />
      <Menu trigger={<IconButton icon="more-vertical" variant="ghost" size="sm" label="More actions for this proposal" />} items={menu} />
    </div> : tabBar}
    contentLabel={section}
  >{children}</RecordPageTemplate></div>;
}
