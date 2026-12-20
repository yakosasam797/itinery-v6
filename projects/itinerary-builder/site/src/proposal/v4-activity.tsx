import { useState } from "react";
import { ActivityTimeline, ChoiceChips, DataTable, DateCell, DateText, ListToolbar, Panel, SegmentedControl, Steps } from "@paryatech/ui";
import { operations, partyIssues, quoteFor, type OperationalProposal } from "./l-model";
import { unpricedServices } from "./v4-overview";

export function V4Activity({ proposal }: { proposal: OperationalProposal }) {
  const [scope, setScope] = useState(["all"]);
  const [view, setView] = useState("timeline");
  const [search, setSearch] = useState("");
  const record = operations(proposal);
  const created = record.events[0];
  const rows = record.events.slice().reverse().filter(({ title, note, actor }) => (scope[0] === "all" || /version|revision/i.test(title))
    && `${title} ${note} ${actor}`.toLowerCase().includes(search.trim().toLowerCase()));
  const pending = unpricedServices(proposal).length;
  const milestones = [
    { title: "Requirements", nextLabel: "Complete requirements", done: !!proposal.client && !!proposal.start && !partyIssues(proposal).length },
    { title: "Services", nextLabel: "Add services", done: proposal.days.some(({ services }) => services.length > 0) },
    { title: pending ? `Priced (${pending} pending)` : "Priced", nextLabel: "Price services", done: quoteFor(proposal).complete },
    { title: "Shared", nextLabel: "Share with client", done: record.versions.some(({ share }) => Boolean(share)) },
    { title: "Accepted", nextLabel: "Wait for client acceptance", done: record.versions.some(({ response }) => response?.status === "Accepted") },
  ];
  const complete = milestones.filter(({ done }) => done).length;
  const next = milestones.find(({ done }) => !done);

  return <div className="v4-stack" aria-label="Proposal activity">
    <Panel title="Story so far" footer={created && <p className="v4-muted">Created by {created.actor} · <DateText value={created.at} /> · {record.source || "Created from scratch"}</p>}>
      <div className="v4-milestone-strip">
        <Steps variant="compact" aria-label="Proposal milestones" steps={milestones.map(({ title, done }) => ({
          title, state: done ? "complete" : "upcoming",
        }))} />
      </div>
      <p className="v4-muted v4-milestone-summary">{complete} of {milestones.length} done{next && ` · Next: ${next.nextLabel}`}</p>
    </Panel>
    <div className="v4-stack-small">
      <ListToolbar aria-label="Activity controls" search={{ value: search, onValueChange: setSearch, placeholder: "Search activity" }}
        filters={<ChoiceChips aria-label="Activity filter" multiple={false} value={scope} onValueChange={setScope}
          options={[{ value: "all", label: "All" }, { value: "versions", label: "Customer versions" }]} />}
        actions={<SegmentedControl aria-label="Activity view" size="toolbar" value={view} onValueChange={setView}
          options={[{ value: "timeline", label: "Timeline", icon: "history" }, { value: "table", label: "Table", icon: "table" }]} />} />
      {view === "timeline" ? <ActivityTimeline className="v4-proposal-timeline" aria-label="Proposal history"
        items={rows.map(({ id, at, title, note, actor }) => ({ id, at, title: <>{title}{actor && <span className="v4-event-actor"> · {actor}</span>}</>, description: note || undefined }))} />
        : <DataTable label="Proposal history" density="compact" layout="fit" rows={rows} getRowId={({ id }) => id} columns={[
          { id: "time", header: "When", cell: ({ at }) => <DateCell value={at} /> },
          { id: "event", header: "Event", cell: ({ title, note }) => <>{title}{note && <p className="v4-muted">{note}</p>}</> },
          { id: "actor", header: "Changed by", cell: ({ actor }) => actor },
        ]} />}
    </div>
  </div>;
}
