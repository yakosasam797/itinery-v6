import { useState } from "react";
import { Button, DataTable, DateCell, EmptyState, EntityCell, ListPageTemplate, ListToolbar, MoneyCell, PageHeader, StatusBadge } from "@paryatech/ui";
import { dateAt } from "./direction-model";
import { operations, quoteFor, type OperationalProposal } from "./l-model";

export function V4ProposalsList({ records, onOpen, onCreate }: {
  records: OperationalProposal[];
  onOpen: (proposal: OperationalProposal) => void;
  onCreate: () => void;
}) {
  const [search, setSearch] = useState("");
  const visible = records.filter((record) => `${record.title} ${record.client} ${record.destination}`.toLowerCase().includes(search.trim().toLowerCase()));
  return <ListPageTemplate scroll="page" header={<PageHeader title="Proposals" count={records.length}
    actions={<Button size="sm" variant="primary" leadingIcon="plus" onClick={onCreate}>Create proposal</Button>} />}
    toolbar={<ListToolbar search={{ placeholder: "Search proposals", value: search, onValueChange: setSearch }} />}
    table={<DataTable label="Saved proposals" rows={visible} getRowId={({ id }) => id} getRowLabel={({ title }) => title}
      density="compact" mobileLayout="cards" onRowClick={onOpen}
      columns={[
        { id: "proposal", header: "Proposal", cell: ({ title, client }) => <EntityCell title={title} subtitle={client} /> },
        { id: "destination", header: "Destination", mobile: "hidden", cell: ({ destination }) => destination },
        { id: "date", header: "Travel dates", cell: ({ start, days }) => <DateCell value={start} to={start && days.length > 1 ? dateAt(start, days.length - 1) : undefined} /> },
        { id: "status", header: "Status", cell: (proposal) => {
          const { archived, versions } = operations(proposal);
          const last = versions.at(-1);
          return <StatusBadge domain="proposal" status={archived ? "Archived" : last?.response?.status.toLowerCase() || (last?.share ? "sent" : "draft")} />;
        } },
        { id: "quote", header: "Total", align: "end", cell: (proposal) => {
          const quote = quoteFor(proposal);
          return quote.complete ? <MoneyCell amount={quote.total} /> : "—";
        } },
      ]}
      rowActions={(proposal) => [{ id: "open", label: "Open proposal", onSelect: () => onOpen(proposal) }]}
      empty={<EmptyState title={records.length ? "No matching proposals" : "No saved proposals yet"}
        action={<Button onClick={records.length ? () => setSearch("") : onCreate}>{records.length ? "Clear search" : "Create proposal"}</Button>} />}
    />} />;
}
