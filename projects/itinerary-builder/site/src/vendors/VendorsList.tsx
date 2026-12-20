import {
  Button,
  DataTable,
  EmptyState,
  EntityCell,
  ListPageTemplate,
  PageHeader,
  ServiceTypeList,
  StackCell,
  TabBar,
  searchRows,
  type DataTableColumn,
  type FilterGroup,
} from "@paryatech/ui";
import { type SupplyData, rateCardStatus } from "../supply";
import { accepts, options, useListControls } from "./list-controls";
import { daysUntilEnd, families, kinds, serviceTypes, vendorSuppliers, type VendorDetails } from "./model";
import { missingPrices } from "./matrix-model";
import { isVariantG } from "../proposal/variant";
import { gCardsOf } from "./g-hotels";
import type { Navigate } from "./routes";

interface Props {
  data: SupplyData;
  family?: keyof typeof families;
  navigate: Navigate;
  onAddSupplier: (vendor: VendorDetails) => void;
  onNewCard: (vendorId: string) => void;
  onToggleStatus: (vendor: VendorDetails) => void;
}

export function VendorsList({ data, family, navigate, onAddSupplier, onNewCard, onToggleStatus }: Props) {
  const controls = useListControls({ by: "name", direction: "asc" });
  const rows = data.vendors.map((vendor: VendorDetails) => {
    const suppliers = vendorSuppliers(data, vendor.id);
    const cards = data.rateCards.filter((card) => card.vendorId === vendor.id);
    const counts = cards.reduce(
      (all, card) => {
        all[rateCardStatus(card).status]++;
        return all;
      },
      { Active: 0, Upcoming: 0, Expired: 0 },
    );
    const ends = cards
      .map((card) => daysUntilEnd(card, cards))
      .filter((days) => days !== undefined)
      .sort((a, b) => a - b);
    // V4 · G hotels: one G-template rate card each and no supplier records.
    const gHotel = isVariantG() ? gCardsOf(vendor.id) : [];
    return {
      vendor,
      suppliers,
      cards,
      gHotel,
      counts,
      ends,
      kinds: gHotel.length ? (["stay"] as const).slice() : kinds.filter((kind) => suppliers.some((supplier) => supplier.kind === kind)),
      missing: cards.reduce((sum, card) => sum + missingPrices(card), 0),
    };
  });
  type Row = (typeof rows)[number];
  const groups: FilterGroup[] = [
    { id: "city", label: "City", options: options(rows.map(({ vendor }) => vendor.city)) },
    { id: "status", label: "Status", options: options(["Active", "Inactive"]) },
    { id: "rates", label: "Rate cards", options: options(["Missing prices", "Ends soon", "Expired only"]) },
  ];
  const visible = searchRows(rows, controls.query, (row) => [
    row.vendor.name,
    row.vendor.code,
    row.vendor.city,
    row.vendor.contactName,
    ...row.suppliers.map((supplier) => supplier.name),
  ]).filter(
    (row) =>
      (!family || row.kinds.includes(family)) &&
      accepts(controls.filters, "city", row.vendor.city) &&
      accepts(controls.filters, "status", row.vendor.inactive ? "Inactive" : "Active") &&
      accepts(
        controls.filters,
        "rates",
        ...(row.missing ? ["Missing prices"] : []),
        ...(row.ends.length ? ["Ends soon"] : []),
        ...(row.cards.length && row.counts.Expired === row.cards.length ? ["Expired only"] : []),
      ),
  );
  visible.sort(
    (a, b) =>
      (controls.sort.direction === "asc" ? 1 : -1) *
      (controls.sort.by === "missing"
        ? a.missing - b.missing
        : controls.sort.by === "updated"
          ? (a.vendor.updatedAt ?? "").localeCompare(b.vendor.updatedAt ?? "")
          : a.vendor.name.localeCompare(b.vendor.name)),
  );
  const columns: DataTableColumn<Row>[] = [
    {
      id: "name",
      header: "Vendor",
      width: "minmax(240px, 2fr)",
      sortable: true,
      cell: ({ vendor, suppliers, gHotel }) => (
        <EntityCell
          title={vendor.name}
          subtitle={[vendor.city, gHotel.length ? "Hotel" : suppliers.length + (suppliers.length === 1 ? " supplier" : " suppliers")].filter(Boolean).join(" · ")}
          media={{ name: vendor.name, tone: "work" }}
        />
      ),
    },
    {
      id: "services",
      header: "Services",
      width: "minmax(170px, 1.4fr)",
      cell: (row) => (
        <ServiceTypeList types={row.kinds.map((kind) => serviceTypes[kind])} max={2} size="sm" />
      ),
    },
    {
      id: "cards",
      header: "Rate cards",
      width: "minmax(144px, 1fr)",
      cell: ({ counts, ends, gHotel }) => gHotel.length ? (
        <StackCell primary={`${gHotel.length} hotel ${gHotel.length === 1 ? "card" : "cards"}`} secondary={`Sheet ${gHotel[0].validity.asWritten}`} />
      ) : (
        <StackCell
          primary={
            Object.entries(counts)
              .filter(([, count]) => count > 0)
              .map(([status, count]) => count + " " + status.toLowerCase())
              .join(" · ") || "—"
          }
          secondary={
            ends.length ? (
              <span className="vendors-warning">
                {ends.length} ends in {ends[0]} days
              </span>
            ) : undefined
          }
        />
      ),
    },
    {
      id: "missing",
      header: "Missing prices",
      width: "140px",
      align: "end",
      sortable: true,
      cell: (row) => (
        <span className="vendors-mono" aria-label={row.missing ? undefined : "No missing prices"}>
          {row.missing || "—"}
        </span>
      ),
    },
    {
      id: "contact",
      header: "Primary contact",
      width: "minmax(150px, 1fr)",
      mobile: "hidden",
      cell: ({ vendor }) => vendor.contactName || vendor.phone
        ? <StackCell primary={vendor.contactName || vendor.phone} secondary={vendor.contactName ? vendor.phone : undefined} />
        : null,
    },
  ];
  const add = (
    <Button variant="primary" leadingIcon="plus" onClick={() => navigate({ view: "vendor-new" })}>
      Add vendor
    </Button>
  );
  const open = ({ vendor }: Row) => navigate({ view: "vendor", id: vendor.id, tab: "overview" });
  return (
    <ListPageTemplate
      header={
        <PageHeader
          title="Vendors"
          count={rows.length}
          description="Vendors, their suppliers and the rate cards that price proposals."
          actions={add}
        />
      }
      tabs={
        <TabBar
          aria-label="Service family"
          items={[
            { value: "all", label: "All", count: rows.length },
            ...kinds.map((kind) => ({
              value: kind,
              label: families[kind].label,
              icon: families[kind].icon,
              count: rows.filter((row) => row.kinds.includes(kind)).length,
            })),
          ]}
          value={family ?? "all"}
          onValueChange={(value) => {
            controls.setPage(1);
            navigate({ view: "vendors", family: kinds.find((kind) => kind === value) });
          }}
        />
      }
      toolbar={controls.toolbar("Search vendors, suppliers or city", groups, [
        { value: "name", label: "Name" },
        { value: "missing", label: "Missing prices" },
        { value: "updated", label: "Last updated" },
      ])}
      table={
        <DataTable
          label="Vendors"
          loading={false}
          layout="fit"
          columns={columns}
          rows={controls.rows(visible)}
          getRowId={(row) => row.vendor.id}
          getRowLabel={(row) => row.vendor.name}
          mobileLayout="cards"
          onRowClick={open}
          sort={controls.tableSort}
          onSortChange={controls.sortTable}
          rowActions={(row) => [
            { id: "open", label: "Open", icon: "arrow-right", onSelect: () => open(row) },
            ...(!row.vendor.contactName && !row.vendor.phone ? [{
              id: "contact",
              label: "Add contact",
              icon: "user" as const,
              onSelect: () => navigate({ view: "vendor-edit", id: row.vendor.id }),
            }] : []),
            {
              id: "supplier",
              label: "Add supplier",
              icon: "plus",
              onSelect: () => onAddSupplier(row.vendor),
            },
            {
              id: "card",
              label: "New rate card",
              icon: "receipt",
              disabled: !row.suppliers.length,
              onSelect: () => onNewCard(row.vendor.id),
            },
            { type: "separator", id: "status" },
            {
              id: "inactive",
              label: row.vendor.inactive ? "Mark active" : "Mark inactive",
              onSelect: () => onToggleStatus(row.vendor),
            },
          ]}
          empty={
            rows.length ? (
              <EmptyState
                variant="no-results"
                title="No vendors match"
                action={
                  <Button
                    onClick={() => {
                      controls.clear();
                      navigate({ view: "vendors" });
                    }}
                  >
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                icon="vendors"
                title="Add your first vendor"
                description="Vendors hold the suppliers and yearly rate cards that price your proposals."
                action={add}
              />
            )
          }
        />
      }
      footer={controls.footer(visible.length, { one: "vendor", other: "vendors" })}
    />
  );
}
