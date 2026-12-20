import {
  Button,
  DataTable,
  IconButton,
  ItemList,
  Menu,
  EmptyState,
  EntityCell,
  ListPageTemplate,
  MultiSelect,
  PageHeader,
  StatusChip,
  TabBar,
  searchRows,
  type DataTableColumn,
  type FilterGroup,
  type MenuItem,
} from "@paryatech/ui";
import { useState } from "react";
import { rateCardStatus, type RateCard, type SupplyData, type SupplyKind } from "../supply";
import { accepts, options, useListControls } from "./list-controls";
import { missingPrices } from "./matrix-model";
import { cardName, daysUntilEnd, families, fullValidity, kinds, shortValidity, successor, yearLabel } from "./model";
import type { Navigate, RateOrigin, RateTab } from "./routes";

export interface RateActions {
  navigate: Navigate;
  onDuplicate: (card: RateCard, from: RateOrigin) => void;
  onNewCard: (options: { vendorId?: string; supplierId?: string; from: RateOrigin }) => void;
}
const statuses = ["Active", "Upcoming", "Expired", "Missing prices"];
const sortOptions = [
  { value: "valid", label: "Ends soonest" },
  { value: "name", label: "Name" },
  { value: "missing", label: "Missing prices" },
  { value: "updated", label: "Last updated" },
];
export const latestSave = (card: RateCard) => card.history.at(-1);
export const openCard = (navigate: Navigate, card: RateCard, from: RateOrigin, tab: RateTab = "prices") =>
  navigate({ view: "rate-card", id: card.id, tab, from });

export function CardStatus({ card }: { card: RateCard }) {
  const { status } = rateCardStatus(card);
  return (
    <StatusChip size="sm" tone={status === "Active" ? "success" : status === "Upcoming" ? "info" : "neutral"}>
      {status}
    </StatusChip>
  );
}

function rateRow(card: RateCard, data: SupplyData) {
  const vendor = data.vendors.find(({ id }) => id === card.vendorId);
  const supplier = data.suppliers.find(({ id }) => id === card.supplierId);
  return {
    card,
    vendor,
    supplier,
    name: cardName(card, supplier),
    status: rateCardStatus(card).status,
    missing: missingPrices(card),
    ends: daysUntilEnd(card, data.rateCards),
  };
}
type Row = ReturnType<typeof rateRow>;

function cardColumns(): DataTableColumn<Row>[] {
  return [
    {
      id: "name",
      header: "Rate card",
      sortable: true,
      width: "minmax(200px, 3.4fr)",
      cell: ({ card, vendor, ends, name }) => (
        <EntityCell
          title={name}
          subtitle={[vendor?.name, families[card.kind].label, ends === undefined ? "" : "ends in " + ends + " days"].filter(Boolean).join(" · ")}
          media={families[card.kind]}
        />
      ),
    },
    {
      id: "valid",
      header: "Valid",
      sortable: true,
      width: "minmax(150px, 0.95fr)",
      cell: ({ card }) => (
        <span className="vendors-validity" title={fullValidity(card.validFrom, card.validTo)}>
          {shortValidity(card.validFrom, card.validTo)}
        </span>
      ),
    },
    { id: "status", header: "Status", width: "0.65fr", cell: ({ card }) => <CardStatus card={card} /> },
    {
      id: "missing",
      header: "Missing prices",
      sortable: true,
      width: "0.75fr",
      align: "end",
      cell: ({ missing }) => <span className="vendors-mono">{missing || "—"}</span>,
    },

  ];
}
function actionsFor(card: RateCard, cards: RateCard[], from: RateOrigin, actions: RateActions): MenuItem[] {
  const next = successor(card, cards);
  return [
    {
      id: "open",
      label: "Open",
      icon: "arrow-right",
      onSelect: () => openCard(actions.navigate, card, from),
    },
    {
      id: "test",
      label: "Test price",
      icon: "percent",
      onSelect: () => openCard(actions.navigate, card, from, "test"),
    },
    {
      id: "duplicate",
      label: "Duplicate for next year",
      icon: "duplicate",
      disabled: Boolean(next),
      description: next ? next.yearLabel + " already exists" : undefined,
      onSelect: () => actions.onDuplicate(card, from),
    },
  ];
}

export function RateCardsTable({
  data,
  cards,
  actions,
  from,
  vendorId,
  supplierId,
  filter,
}: {
  data: SupplyData;
  cards: RateCard[];
  actions: RateActions;
  from: "vendor" | "supplier";
  vendorId: string;
  supplierId?: string;
  filter?: string;
}) {
  const rows = cards
    .map((card) => rateRow(card, data))
    .filter((row) =>
      filter === "missing"
        ? row.missing
        : filter === "ending"
          ? row.ends !== undefined
          : filter === "active"
            ? row.status === "Active"
            : true,
    );
  const add = (
    <Button
      variant="brand"
      leadingIcon="plus"
      onClick={() => actions.onNewCard({ vendorId, supplierId, from })}
    >
      New rate card
    </Button>
  );
  const empty = (
    <EmptyState
      size="sm"
      icon="receipt"
      title={filter ? "No matching rate cards" : "No rate cards yet"}
      description={filter ? undefined : "Create a yearly card to price this supplier in proposals."}
      action={!filter ? add : undefined}
    />
  );
  if (from === "supplier") {
    return (
      <ItemList
        aria-label="Supplier rate cards"
        empty={empty}
        items={rows.map(({ card, name, missing }) => ({
          id: card.id,
          label: (
            <button type="button" className="vendors-entity-link" onClick={() => openCard(actions.navigate, card, from)}>
              <EntityCell title={name} subtitle={fullValidity(card.validFrom, card.validTo)} media={families[card.kind]} />
            </button>
          ),
          value: <CardStatus card={card} />,
          meta: missing ? missing + (missing === 1 ? " missing price" : " missing prices") : undefined,
          action: <Menu trigger={<IconButton icon="more-vertical" label={"Actions for " + name} variant="ghost" />} items={actionsFor(card, data.rateCards, from, actions)} />,
        }))}
      />
    );
  }
  return (
    <DataTable
      label="Rate cards"
      loading={false}
      layout="fit"
      bleed={false}
      columns={cardColumns()}
      rows={rows}
      getRowId={({ card }) => card.id}
      getRowLabel={({ name }) => name}
      mobileLayout="cards"
      onRowClick={({ card }) => openCard(actions.navigate, card, from)}
      rowActions={({ card }) => actionsFor(card, data.rateCards, from, actions)}
      empty={empty}
    />
  );
}

export function RateCardsList({ data, actions }: { data: SupplyData; actions: RateActions }) {
  const [family, setFamily] = useState<SupplyKind>();
  const controls = useListControls({ by: "valid", direction: "asc" });
  const rows = data.rateCards.map((card) => rateRow(card, data));
  const matches = (row: Row, value: string) =>
    value === "Missing prices" ? row.missing > 0 : row.status === value;
  const status = controls.filters.status?.[0];
  const scope = family ? rows.filter((row) => row.card.kind === family) : rows;
  const emptyStatus = status && !scope.some((row) => matches(row, status));
  const statusTitle = status === "Missing prices" ? "No rate cards with missing prices" : "No " + status?.toLowerCase() + " rate cards";
  const groups: FilterGroup[] = [
    {
      id: "status",
      label: "Status",
      selection: "single",
      options: statuses.map((value) => {
        const count = scope.filter((row) => matches(row, value)).length;
        return { value, label: value, count };
      }),
    },
    {
      id: "vendor",
      label: "Vendor",
      options: data.vendors.map((vendor) => ({ value: vendor.id, label: vendor.name })),
    },
    { id: "year", label: "Year", options: options(rows.map(({ card }) => yearLabel(card.validFrom, card.validTo))) },
    ...(new Set(rows.map(({ card }) => card.currency)).size > 1
      ? [{ id: "currency", label: "Currency", options: options(rows.map(({ card }) => card.currency)) }]
      : []),
    { id: "ends", label: "Ends soon", selection: "toggle", options: options(["Ends soon"]) },
  ];
  const visible = searchRows(rows, controls.query, ({ card, vendor, supplier, name }) => [
    name,
    card.code,
    vendor?.name ?? "",
    supplier?.name ?? "",
  ]).filter(
    (row) =>
      (!status || matches(row, status)) &&
      (!family || row.card.kind === family) &&
      accepts(controls.filters, "vendor", row.card.vendorId) &&
      accepts(controls.filters, "year", yearLabel(row.card.validFrom, row.card.validTo)) &&
      accepts(controls.filters, "currency", row.card.currency) &&
      accepts(controls.filters, "ends", row.ends === undefined ? "" : "Ends soon"),
  );
  visible.sort(
    (a, b) =>
      (controls.sort.direction === "asc" ? 1 : -1) *
      (controls.sort.by === "missing"
        ? a.missing - b.missing
        : controls.sort.by === "name"
          ? a.name.localeCompare(b.name)
          : controls.sort.by === "updated"
            ? (latestSave(a.card)?.when ?? "").localeCompare(latestSave(b.card)?.when ?? "")
            : a.card.validTo.localeCompare(b.card.validTo)),
  );
  const add = (
    <Button variant="primary" leadingIcon="plus" onClick={() => actions.onNewCard({ from: "global" })}>
      New rate card
    </Button>
  );
  return (
    <ListPageTemplate
      header={
        <PageHeader
          title="Rate cards"
          count={rows.length}
          description="Yearly supplier prices used to price proposals."
          actions={add}
        />
      }
      tabs={
        <TabBar
          aria-label="Service family"
          value={family ?? "all"}
          onValueChange={(value) => {
            setFamily(kinds.find((kind) => kind === value));
            controls.setPage(1);
          }}
          items={[
            { value: "all", label: "All families", count: rows.length },
            ...kinds.map((kind) => ({ value: kind, label: families[kind].label, icon: families[kind].icon, count: rows.filter((row) => row.card.kind === kind).length })),
          ]}
        />
      }
      toolbar={controls.toolbar("Search rate cards, suppliers or vendors", groups, sortOptions, {
        filterGroups: groups.filter(({ id }) => id !== "vendor"),
        vendorPicker: <MultiSelect
          className="vendors-filter-picker"
          label={<span className="vendors-visually-hidden">Filter by vendor</span>} placeholder="Vendors" searchPlaceholder="Search vendors"
          options={data.vendors.map(({ id, name }) => ({ value: id, label: name }))}
          value={controls.filters.vendor ?? []} max={0}
          onValueChange={(vendor) => controls.changeFilters({ ...controls.filters, vendor })}
        />,
      })}
      table={
        <DataTable
          label="Rate cards"
          loading={false}
          layout="fit"
          columns={cardColumns()}
          rows={controls.rows(visible)}
          getRowId={({ card }) => card.id}
          getRowLabel={({ name }) => name}
          mobileLayout="cards"
          onRowClick={({ card }) => openCard(actions.navigate, card, "global")}
          rowActions={({ card }) => actionsFor(card, data.rateCards, "global", actions)}
          sort={controls.tableSort}
          onSortChange={controls.sortTable}
          empty={
            rows.length && emptyStatus ? (
              <EmptyState
                variant="first-use"
                title={statusTitle}
                description={status === "Upcoming" ? "Duplicate an active card for next year so new proposals keep pricing." : undefined}
                action={status === "Upcoming" ? (
                  <Button onClick={() => {
                    setFamily(undefined);
                    controls.clear();
                    controls.changeFilters({ ends: ["Ends soon"] });
                  }}>Open Ending soon</Button>
                ) : undefined}
              />
            ) : family && !scope.length && rows.length ? (
              <EmptyState
                variant="first-use"
                icon={families[family].icon}
                title={"No " + families[family].label.toLowerCase() + " rate cards yet"}
                description="Create a yearly card to price this service family."
                action={add}
              />
            ) : rows.length ? (
              <EmptyState
                variant="no-results"
                title="No rate cards match"
                action={
                  <Button
                    onClick={() => {
                      controls.clear();
                      setFamily(undefined);
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="receipt"
                title="Create your first rate card"
                description="Add yearly prices for a supplier to price proposals automatically."
                action={add}
              />
            )
          }
        />
      }
      footer={controls.footer(visible.length, { one: "rate card", other: "rate cards" })}
    />
  );
}
