import {
  Button,
  IconButton,
  Menu,
  StatusChip,
  type MenuItem,
  DataTable,
  DescriptionList,
  EmptyState,
  EntityCell,
  Icon,
  ItemList,
  Panel,
  RecordHeader,
  RecordOverviewLayout,
  RecordPageTemplate,
  ServiceTypeLabel,
  StackCell,
  TextLink,
  type DataTableColumn,
} from "@paryatech/ui";
import { rateCardStatus, type SupplyData, type Supplier, type Vendor } from "../supply";
import { defaultValidity } from "./card-creation";
import type { OptionDetails, VisaProductDetails } from "./ExperienceSupplierFields";
import { missingPrices } from "./matrix-model";
import {
  cardName,
  countryCode,
  countryLabel,
  families,
  serviceTypes,
  titleCase,
  transportMethods,
  vendorSuppliers,
  yearLabel,
  type SupplierDetails,
} from "./model";
import { CardStatus, RateCardsTable, type RateActions } from "./RateCardsList";

export function supplierSetup(supplier: SupplierDetails, data: SupplyData) {
  const count = (n: number, noun: string) => n + " " + noun + (n === 1 ? "" : "s");
  switch (supplier.kind) {
    case "stay":
      return {
        primary: [
          supplier.starRating ? supplier.starRating + " star" : "",
          count(supplier.roomTypes.length, "room type"),
        ]
          .filter(Boolean)
          .join(" · "),
        secondary: supplier.mealPlans.map((plan) => plan.id).join(" · "),
      };
    case "transport":
      return {
        primary: count(supplier.vehicles.length, "vehicle"),
        secondary: [
          ...new Set([
            ...(supplier.methods ?? []),
            ...data.rateCards.flatMap((card) =>
              card.supplierId === supplier.id && card.pricing.kind === "transport"
                ? [card.pricing.method]
                : [],
            ),
          ]),
        ]
          .map((method) => transportMethods[method])
          .join(" · "),
      };
    case "activity":
      return {
        primary: count(supplier.options.length, "option"),
        secondary: [
          ...new Set(supplier.options.map((option: OptionDetails) => "Per " + (option.method ?? "person"))),
        ].join(", "),
      };
    case "visa": {
      const product = supplier.products[0];
      return {
        primary: product ? product.visaType + " · " + titleCase(product.entry) + " entry" : "Visa",
        secondary: product
          ? product.stayDays +
            " days stay" +
            (product.processingDays ? " · " + product.processingDays + " working days" : "")
          : undefined,
      };
    }
  }
}

export function SuppliersTable({
  data,
  vendor,
  actions,
  add,
  compact = false,
}: {
  data: SupplyData;
  vendor: Vendor;
  actions: RateActions;
  add: React.ReactNode;
  compact?: boolean;
}) {
  const suppliers = vendorSuppliers(data, vendor.id);
  const year = defaultValidity(countryCode(vendor.country) === "IN");
  const currentYear = yearLabel(year.from, year.to);
  const open = (supplier: Supplier) =>
    actions.navigate({ view: "supplier", id: supplier.id, vendorId: vendor.id });
  const edit = (supplier: Supplier) =>
    actions.navigate({ view: "supplier-edit", id: supplier.id, vendorId: vendor.id });
  const newCard = (supplier: Supplier) =>
    actions.onNewCard({ vendorId: vendor.id, supplierId: supplier.id, from: "vendor" });
  const rowActions = (row: Supplier): MenuItem[] => [
    { id: "open", label: "Open", icon: "arrow-right", onSelect: () => open(row) },
    { id: "edit", label: "Edit supplier", icon: "pencil", onSelect: () => edit(row) },
    { id: "card", label: "New rate card", icon: "receipt", onSelect: () => newCard(row) },
  ];
  const currentCard = (row: Supplier) => {
    const cards = data.rateCards.filter((card) => card.vendorId === vendor.id && card.supplierId === row.id);
    return cards.find((card) => rateCardStatus(card).status === "Active") ??
      cards.find((card) => yearLabel(card.validFrom, card.validTo) === currentYear);
  };
  const empty = (
    <EmptyState
      icon="building"
      title="No suppliers yet"
      description="Add the hotels, vehicles, activities or visas this vendor provides."
      action={add}
      size={compact ? "sm" : "md"}
    />
  );
  if (compact) {
    return (
      <ItemList
        aria-label="Suppliers"
        empty={empty}
        items={suppliers.slice(0, 5).map((row) => {
          const card = currentCard(row);
          const missing = card ? missingPrices(card) : 0;
          return {
            id: row.id,
            label: (
              <button type="button" className="vendors-entity-link" onClick={() => open(row)}>
                <EntityCell title={row.name} subtitle={row.location} media={families[row.kind]} />
              </button>
            ),
            value: card ? (
              <span className="vendors-card-status" aria-label="This year’s rate card">
                <CardStatus card={card} />
                {missing > 0 && <span className="vendors-muted">{missing} missing</span>}
              </span>
            ) : <StatusChip tone="neutral" size="sm">No card for {currentYear}</StatusChip>,
            action: <Menu trigger={<IconButton icon="more-vertical" variant="ghost" label={"Actions for " + row.name} />} items={rowActions(row)} />,
          };
        })}
      />
    );
  }
  const columns: DataTableColumn<Supplier>[] = [
    {
      id: "name",
      header: "Supplier",
      width: "minmax(200px, 1.5fr)",
      cell: (row) => <EntityCell title={row.name} subtitle={row.location} media={families[row.kind]} />,
    },
    {
      id: "family",
      header: "Family",
      width: "minmax(126px, 1fr)",
      cell: (row) => <ServiceTypeLabel type={serviceTypes[row.kind]} size="sm" />,
    },
    {
      id: "setup",
      header: "Setup",
      width: "minmax(140px, 1fr)",
      cell: (row) => <StackCell {...supplierSetup(row, data)} />,
    },
    {
      id: "current",
      header: "This year’s card",
      width: "minmax(210px, 1.5fr)",
      cell: (row) => {
        const card = currentCard(row);
        if (!card)
          return (
            <StackCell
              primary={"No card for " + currentYear}
              secondary={
                <Button variant="brand" size="xs" onClick={() => newCard(row)}>
                  New rate card
                </Button>
              }
            />
          );
        const missing = missingPrices(card);
        return (
          <StackCell
            primary={cardName(card, row)}
            secondary={rateCardStatus(card).status + (missing ? " · " + missing + " missing" : "")}
          />
        );
      },
    },
  ];
  return (
    <DataTable
      label="Suppliers"
      columns={columns}
      rows={suppliers}
      loading={false}
      layout="fit"
      bleed={false}
      getRowId={(row) => row.id}
      getRowLabel={(row) => row.name}
      density="default"
      mobileLayout="cards"
      onRowClick={open}
      rowActions={rowActions}
      empty={empty}
    />
  );
}

function SupplierDetailsPanel({ supplier, data }: { supplier: SupplierDetails; data: SupplyData }) {
  const table = <T extends { id: string }>(label: string, rows: T[], columns: DataTableColumn<T>[]) => (
    <DataTable
      label={label}
      loading={false}
      density="compact"
      mobileLayout="cards"
      bleed={false}
      rows={rows}
      columns={columns}
      getRowId={(row) => row.id}
      empty={<EmptyState size="sm" title={"No " + label.toLowerCase() + " yet"} />}
    />
  );
  switch (supplier.kind) {
    case "stay":
      return (
        <Panel
          title="Rooms and meal plans"
          padding="none"
          footer={
            <div className="vendors-stack">
              <p>{supplier.mealPlans.map((plan) => plan.id + " " + plan.name).join(" · ")}</p>
              <p>
                Children {supplier.childFrom ?? 6}–{supplier.childTo ?? 11} · Infants 0–
                {supplier.infantAge ?? 1} · Adults {supplier.adultAge ?? 12}+
              </p>
            </div>
          }
        >
          {table("Room types", supplier.roomTypes, [
            { id: "name", header: "Room type", cell: (room) => room.name },
            {
              id: "sleeps",
              header: "Sleeps",
              cell: (room) =>
                room.baseOccupancy + (room.maxExtraBeds ? " + " + room.maxExtraBeds + " extra bed" : ""),
            },
            {
              id: "max",
              header: "Max guests",
              align: "end",
              cell: (room) => <span className="vendors-mono">{room.maxOccupancy}</span>,
            },
          ])}
        </Panel>
      );
    case "transport":
      return (
        <Panel title="Vehicles" padding="none" footer={supplierSetup(supplier, data).secondary}>
          {table("Vehicles", supplier.vehicles, [
            { id: "name", header: "Vehicle", cell: (vehicle) => vehicle.name },
            { id: "model", header: "Example model", cell: (vehicle) => vehicle.model || "—" },
            {
              id: "seats",
              header: "Seats",
              align: "end",
              cell: (vehicle) => <span className="vendors-mono">{vehicle.seats}</span>,
            },
            {
              id: "bags",
              header: "Bags",
              align: "end",
              cell: (vehicle) => <span className="vendors-mono">{vehicle.bags}</span>,
            },
            {
              id: "ac",
              header: "AC",
              cell: (vehicle) =>
                vehicle.airConditioned ? <Icon name="check" label="Air-conditioned" /> : "Non-AC",
            },
          ])}
        </Panel>
      );
    case "activity":
      return (
        <Panel title="Options" padding="none">
          {table<OptionDetails>("Options", supplier.options, [
            { id: "name", header: "Option", cell: (option) => option.name },
            {
              id: "duration",
              header: "Duration",
              cell: (option) => (option.durationMinutes ? option.durationMinutes + " min" : "—"),
            },
            {
              id: "method",
              header: "Priced",
              cell: (option) => {
                const card = data.rateCards.find(
                  (card) => card.supplierId === supplier.id && card.pricing.kind === "activity",
                );
                const methods =
                  card?.pricing.kind === "activity"
                    ? card.pricing.options
                        .find(({ id }) => id === option.id)
                        ?.rates.map(({ method }) => "Per " + method)
                    : undefined;
                return option.method ? "Per " + option.method : [...new Set(methods)].join(", ") || "—";
              },
            },
            {
              id: "group",
              header: "Group size",
              cell: (option) => option.minParticipants + "–" + option.maxParticipants,
            },
            {
              id: "ages",
              header: "Ages",
              cell: (option) => (option.minAge === undefined ? "—" : option.minAge + "+"),
            },
          ])}
        </Panel>
      );
    case "visa":
      return (
        <Panel title="Visa product">
          {(supplier.products as VisaProductDetails[]).map((product) => (
            <DescriptionList
              key={product.id}
              items={[
                { label: "Destination", value: product.destination },
                { label: "Visa type", value: product.visaType },
                { label: "Entry", value: titleCase(product.entry) },
                { label: "Stay allowed", value: product.stayDays + " days" },
                {
                  label: "Visa valid for",
                  value: product.validityDays ? product.validityDays + " days" : "—",
                },
                {
                  label: "Processing",
                  value:
                    (product.processingDays
                      ? "Standard · " + product.processingDays + " working days"
                      : "Standard") +
                    (product.expressDays ? " · Express " + product.expressDays + " days" : ""),
                },
                { label: "Eligible passports", value: product.nationalities?.join(", ") },
                { label: "Apply from", value: product.applicationCountries?.join(", ") },
              ]}
            />
          ))}
          {supplier.documentChecklist.length > 0 && (
            <div className="vendors-stack">
              <h3 className="vendors-subheading">Documents the traveller provides</h3>
              <ItemList
                items={supplier.documentChecklist.map((label, index) => ({
                  id: String(index),
                  icon: "file-text",
                  label,
                }))}
              />
            </div>
          )}
        </Panel>
      );
  }
}

export function SupplierRecord({
  supplier,
  vendor,
  data,
  actions,
}: {
  supplier: SupplierDetails;
  vendor: Vendor;
  data: SupplyData;
  actions: RateActions;
}) {
  const cards = data.rateCards.filter(
    (card) => card.supplierId === supplier.id && card.vendorId === vendor.id,
  );
  const add = () => actions.onNewCard({ vendorId: vendor.id, supplierId: supplier.id, from: "supplier" });
  return (
    <RecordPageTemplate
      header={
        <RecordHeader
          title={supplier.name}
          region={supplier.location}
          media={families[supplier.kind]}
          meta={[
            <ServiceTypeLabel key="family" type={serviceTypes[supplier.kind]} />,
            <TextLink
              key="vendor"
              onClick={() => actions.navigate({ view: "vendor", id: vendor.id, tab: "overview" })}
            >
              {vendor.name}
            </TextLink>,
            supplier.kind === "stay" && supplier.starRating ? supplier.starRating + " star" : undefined,
          ]}
          actions={
            <Button
              variant="tertiary"
              leadingIcon="pencil"
              onClick={() =>
                actions.navigate({ view: "supplier-edit", id: supplier.id, vendorId: vendor.id })
              }
            >
              Edit
            </Button>
          }
        />
      }
    >
      <RecordOverviewLayout
        main={
          <>
            <SupplierDetailsPanel supplier={supplier} data={data} />
            <Panel
              title="Rate cards"
              padding="none"
              actions={
                cards.length ? (
                  <Button variant="brand" leadingIcon="plus" onClick={add}>
                    New rate card
                  </Button>
                ) : undefined
              }
            >
              <RateCardsTable
                data={data}
                cards={cards}
                actions={actions}
                from="supplier"
                vendorId={vendor.id}
                supplierId={supplier.id}
              />
            </Panel>
          </>
        }
        rail={
          <Panel title="Details">
            <DescriptionList
              columns={1}
              items={[
                { label: "Location", value: supplier.location },
                { label: "Country", value: countryLabel(supplier.country) },
                ...(supplier.kind === "stay"
                  ? [
                      { label: "Check-in", value: supplier.checkIn ?? "14:00" },
                      { label: "Check-out", value: supplier.checkOut ?? "11:00" },
                    ]
                  : []),
                ...(supplier.kind === "activity" && supplier.meetingPoint
                  ? [{ label: "Meeting point", value: supplier.meetingPoint }]
                  : []),
                ...(supplier.description ? [{ label: "Description", value: supplier.description }] : []),
              ]}
            />
          </Panel>
        }
      />
    </RecordPageTemplate>
  );
}
