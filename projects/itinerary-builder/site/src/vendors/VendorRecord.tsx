import { useState } from "react";
import {
  Button,
  ContactList,
  CountBadge,
  DateText,
  DescriptionList,
  EmptyState,
  IdChip,
  IconText,
  ItemList,
  KpiStrip,
  Menu,
  Panel,
  RecordHeader,
  RecordOverviewLayout,
  RecordPageTemplate,
  StatusBadge,
  TabBar,
  TextLink,
  VENDOR_TYPES,
  type MenuItem,
} from "@paryatech/ui";
import { rateCardStatus, type SupplyData } from "../supply";
import { missingPrices } from "./matrix-model";
import { cardName, daysUntilEnd, families, kinds, vendorSuppliers, type VendorDetails } from "./model";
import { RateCardsTable, type RateActions } from "./RateCardsList";
import { SuppliersTable } from "./SupplierRecord";
import type { Navigate, VendorTab } from "./routes";

export function supplierMenu(vendorId: string, navigate: Navigate): MenuItem[] {
  return kinds.map((kind) => ({
    id: kind,
    label: kind === "activity" ? "Activity" : families[kind].label,
    icon: families[kind].icon,
    description: families[kind].description,
    onSelect: () => navigate({ view: "supplier-new", id: vendorId, family: kind }),
  }));
}

export function VendorRecord({
  vendor,
  data,
  tab,
  actions,
  addingSupplier,
  onToggleStatus,
}: {
  vendor: VendorDetails;
  data: SupplyData;
  tab: VendorTab;
  actions: RateActions;
  addingSupplier?: boolean;
  onToggleStatus: () => void;
}) {
  const [filter, setFilter] = useState("");
  const [menuOpen, setMenuOpen] = useState(Boolean(addingSupplier));
  const suppliers = vendorSuppliers(data, vendor.id);
  const cards = data.rateCards.filter((card) => card.vendorId === vendor.id);
  const gaps = cards.filter((card) => missingPrices(card));
  const ending = cards.filter((card) => daysUntilEnd(card, cards) !== undefined);
  const active = cards.filter((card) => rateCardStatus(card).status === "Active");
  const vendorType =
    Object.entries(VENDOR_TYPES).find(([value]) => value === vendor.type)?.[1]?.label ?? vendor.categories[0];
  const switchTo = (next: VendorTab, nextFilter = "") => {
    setFilter(nextFilter);
    actions.navigate({ view: "vendor", id: vendor.id, tab: next });
  };
  const add = (
    <Menu
      align="end"
      open={menuOpen}
      onOpenChange={setMenuOpen}
      items={supplierMenu(vendor.id, actions.navigate)}
      trigger={
        <Button variant="brand" leadingIcon="plus" trailingIcon="chevron-down">
          Add supplier
        </Button>
      }
    />
  );
  const newCard = () => actions.onNewCard({ vendorId: vendor.id, from: "vendor" });
  return (
    <RecordPageTemplate
      header={
        <RecordHeader
          title={vendor.name}
          media={{ name: vendor.name }}
          tags={vendor.inactive ? <StatusBadge domain="vendor" status="inactive" size="sm" /> : undefined}
          meta={[
            vendorType && (
              <IconText key="type" icon="building">
                {vendorType}
              </IconText>
            ),
            <IconText key="city" icon="map-pin">
              {[vendor.city, vendor.state].filter(Boolean).join(", ")}
            </IconText>,
            <IdChip key="code" value={vendor.code} label="Vendor code" />,
            vendor.contactName && (
              <IconText key="contact" icon="user">
                {[vendor.contactName, vendor.phone].filter(Boolean).join(", ")}
              </IconText>
            ),
          ]}
          actions={
            <Button
              variant="tertiary"
              leadingIcon="pencil"
              onClick={() => actions.navigate({ view: "vendor-edit", id: vendor.id })}
            >
              Edit
            </Button>
          }
          moreActions={[
            ...supplierMenu(vendor.id, actions.navigate),
            { type: "separator", id: "rates" },
            {
              id: "card",
              label: "New rate card",
              icon: "receipt",
              onSelect: newCard,
              disabled: !suppliers.length,
            },
            {
              id: "status",
              label: vendor.inactive ? "Mark active" : "Mark inactive",
              onSelect: onToggleStatus,
            },
          ]}
        />
      }
      tabs={
        <TabBar
          aria-label="Vendor sections"
          value={tab}
          onValueChange={(value) => {
            if (value === "overview" || value === "suppliers" || value === "rate-cards") switchTo(value);
          }}
          items={[
            { value: "overview", label: "Overview" },
            { value: "suppliers", label: "Suppliers", count: suppliers.length },
            { value: "rate-cards", label: "Rate cards", count: cards.length },
          ]}
        />
      }
    >
      {tab === "overview" && (
        <RecordOverviewLayout
          summary={
            <KpiStrip
              items={[
                {
                  label: "Suppliers",
                  value: suppliers.length,
                  icon: "building",
                  onSelect: () => switchTo("suppliers"),
                },
                {
                  label: "Active rate cards",
                  value: active.length,
                  icon: "receipt",
                  onSelect: () => switchTo("rate-cards", "active"),
                },
                {
                  label: "Missing prices",
                  value: gaps.reduce((sum, card) => sum + missingPrices(card), 0),
                  icon: "alert-triangle",
                  tone: gaps.length ? "warning" : "default",
                  onSelect: () => switchTo("rate-cards", "missing"),
                },
                {
                  label: "Ending soon",
                  value: ending.length,
                  icon: "calendar",
                  onSelect: () => switchTo("rate-cards", "ending"),
                },
              ]}
            />
          }
          main={
            <>
              <Panel title="Needs attention" padding="none">
                <ItemList
                  items={[
                    ...gaps.map((card) => ({
                      id: "missing-" + card.id,
                      label: cardName(
                        card,
                        suppliers.find(({ id }) => id === card.supplierId),
                      ),
                      icon: "alert-triangle" as const,
                      meta: missingPrices(card) + (missingPrices(card) === 1 ? " missing price" : " missing prices"),
                      action: (
                        <TextLink
                          onClick={() =>
                            actions.navigate({
                              view: "rate-card",
                              id: card.id,
                              tab: "prices",
                              from: "vendor",
                              editing: true,
                            })
                          }
                        >
                          Add prices
                        </TextLink>
                      ),
                    })),
                    ...ending.map((card) => ({
                      id: "ending-" + card.id,
                      label: cardName(
                        card,
                        suppliers.find(({ id }) => id === card.supplierId),
                      ),
                      icon: "calendar" as const,
                      meta: (
                        <>
                          Ends <DateText value={card.validTo} /> · no next-year card
                        </>
                      ),
                      action: (
                        <TextLink onClick={() => actions.onDuplicate(card, "vendor")}>
                          Duplicate for next year
                        </TextLink>
                      ),
                    })),
                  ]}
                  empty={<EmptyState size="sm" icon="check-circle" title="All rate cards are complete" />}
                />
              </Panel>
              <Panel
                title="Suppliers"
                padding="none"
                footer={
                  suppliers.length ? (
                    <TextLink onClick={() => switchTo("suppliers")}>View all suppliers</TextLink>
                  ) : undefined
                }
              >
                <SuppliersTable data={data} vendor={vendor} actions={actions} add={add} compact />
              </Panel>
            </>
          }
          rail={
            <>
              <Panel title="Details">
                <DescriptionList
                  columns={1}
                  items={[
                    { label: "Vendor code", value: vendor.code, mono: true },
                    { label: "Vendor type", value: vendorType },
                    ...(vendor.gstin ? [{ label: "GSTIN", value: vendor.gstin, mono: true }] : []),
                    {
                      label: "Location",
                      value: [vendor.city, vendor.state, vendor.country].filter(Boolean).join(", "),
                    },
                    ...(vendor.createdAt && Number.isFinite(Date.parse(vendor.createdAt)) ? [{ label: "Added on", value: <DateText value={vendor.createdAt} /> }] : []),
                  ]}
                />
              </Panel>
              <Panel title="Contacts">
                <ContactList
                  max={3}
                  contacts={
                    vendor.contactName
                      ? [
                          {
                            id: vendor.id,
                            name: vendor.contactName,
                            role: vendor.contactRole,
                            phone: vendor.phone,
                            email: vendor.email,
                            whatsapp: vendor.whatsapp,
                            primary: true,
                          },
                        ]
                      : []
                  }
                />
              </Panel>
            </>
          }
        />
      )}
      {tab === "suppliers" && (
        <>
          <div className="vendors-section-bar">
            <h2>
              Suppliers <CountBadge count={suppliers.length} />
            </h2>
            {suppliers.length > 0 && add}
          </div>
          <SuppliersTable data={data} vendor={vendor} actions={actions} add={add} />
        </>
      )}
      {tab === "rate-cards" && (
        <>
          <div className="vendors-section-bar">
            <h2>
              Rate cards <CountBadge count={cards.length} />
            </h2>
            {filter && (
              <Button variant="link" onClick={() => setFilter("")}>
                Show all rate cards
              </Button>
            )}
            {cards.length > 0 && (
              <Button variant="brand" leadingIcon="plus" onClick={newCard}>
                New rate card
              </Button>
            )}
          </div>
          <div className="vendors-stack">
            <RateCardsTable
              data={data}
              cards={cards}
              actions={actions}
              from="vendor"
              vendorId={vendor.id}
              filter={filter}
            />
          </div>
        </>
      )}
    </RecordPageTemplate>
  );
}
