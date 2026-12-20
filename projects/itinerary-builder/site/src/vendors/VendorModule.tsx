import { proposalTestRequest, testDraftFor } from "../proposal/v4-rate-quotes";
import type { OperationalProposal } from "../proposal/l-types";
import { useEffect, useRef, useState } from "react";
import {
  Button,
  ConfirmDialog,
  EmptyState,
  toast,
  type BreadcrumbsProps,
  type OpenRecord,
} from "@paryatech/ui";
import { saveVendor, useSupply, type RateCard, type SupplyData } from "../supply";
import { cardName, errorMessage, families, type VendorDetails } from "./model";
import { DuplicateCardDialog, NewCardDialog } from "./RateCardDialogs";
import { RateCardPage } from "./RateCardPage";
import { RateCardsList, type RateActions } from "./RateCardsList";
import { type Navigate, type RateOrigin, type SetUnsaved, type VendorRoute, vendorHref } from "./routes";
import { SupplierForm } from "./SupplierForm";
import { SupplierRecord } from "./SupplierRecord";
import { VendorForm } from "./VendorForm";
import { VendorRecord } from "./VendorRecord";
import { VendorsList } from "./VendorsList";
import { isVariantG } from "../proposal/variant";
import { gCard, isGVendor, withGHotels } from "./g-hotels";
import { GHotelRecord, RateCardGPage } from "./RateCardGPage";
import "./vendors.css";

export function routeRecord(data: SupplyData, route: VendorRoute | null) {
  const card = route?.view === "rate-card" ? data.rateCards.find(({ id }) => id === route.id) : undefined;
  // V4 · G: a G rate card belongs to its hotel vendor.
  const g = route?.view === "rate-card" && !card && isVariantG() ? gCard(route.id) : undefined;
  if (g) return { vendor: data.vendors.find(({ id }) => id === g.vendor.id), supplier: undefined, card: undefined, gCard: g };
  const supplierId =
    card?.supplierId ??
    (route?.view === "supplier" || route?.view === "supplier-edit" ? route.id : undefined);
  const supplier = data.suppliers.find(({ id }) => id === supplierId);
  const parent = route && "vendorId" in route ? route.vendorId : undefined;
  const vendorId =
    card?.vendorId ??
    (route?.view === "vendor" || route?.view === "vendor-edit" || route?.view === "supplier-new"
      ? route.id
      : data.links.find((link) => link.supplierId === supplierId && (!parent || link.vendorId === parent))
          ?.vendorId);
  const vendor = data.vendors.find(({ id }) => id === vendorId);
  return { vendor, supplier, card, gCard: undefined };
}

export function recordNavigation(
  route: VendorRoute,
  data: SupplyData,
  navigate: Navigate,
): { breadcrumbs: BreadcrumbsProps["items"]; back?: VendorRoute | null; backLabel?: string } {
  const gRecord = routeRecord(data, route);
  const { vendor, supplier, card } = gRecord;
  const list = { view: "vendors" } as const;
  const toVendor = vendor ? ({ view: "vendor", id: vendor.id, tab: "overview" } as const) : list;
  const toSupplier =
    supplier && vendor ? ({ view: "supplier", id: supplier.id, vendorId: vendor.id } as const) : toVendor;
  const crumb = (label: string, target?: VendorRoute) => ({
    label,
    href: target ? vendorHref(target) : undefined,
    onClick: target ? () => navigate(target) : undefined,
  });
  const root = crumb("Vendors", route.view === "vendors" ? undefined : list);
  const vendorCrumb = (link: boolean) =>
    crumb(vendor?.name ?? "Vendor", link && vendor ? toVendor : undefined);
  switch (route.view) {
    case "vendors":
      return { breadcrumbs: [root] };
    case "rate-cards":
      return { breadcrumbs: [root, crumb("Rate cards")] };
    case "vendor":
      return { breadcrumbs: [root, vendorCrumb(false)], back: list, backLabel: "Back to vendors" };
    case "vendor-new":
      return { breadcrumbs: [root, crumb("Add vendor")], back: list, backLabel: "Back to vendors" };
    case "vendor-edit":
      return {
        breadcrumbs: [root, vendorCrumb(true), crumb("Edit vendor")],
        back: toVendor,
        backLabel: "Back to vendor",
      };
    case "supplier":
      return {
        breadcrumbs: [root, vendorCrumb(true), crumb(supplier?.name ?? "Supplier")],
        back: toVendor.view === "vendor" ? { ...toVendor, tab: "suppliers" } : list,
        backLabel: "Back to vendor",
      };
    case "supplier-new":
      return {
        breadcrumbs: [
          root,
          vendorCrumb(true),
          crumb(
            "Add " +
              (route.family === "activity" ? "activity" : families[route.family].label.toLowerCase()) +
              " supplier",
          ),
        ],
        back: toVendor.view === "vendor" ? { ...toVendor, tab: "suppliers" } : list,
        backLabel: "Back to vendor",
      };
    case "supplier-edit":
      return {
        breadcrumbs: [
          root,
          vendorCrumb(true),
          crumb(supplier?.name ?? "Supplier", toSupplier),
          crumb("Edit supplier"),
        ],
        back: toSupplier,
        backLabel: "Back to supplier",
      };
    case "rate-card": {
      const back =
        route.from === "proposal"
          ? null
          : route.from === "supplier"
            ? toSupplier
            : route.from === "vendor" && toVendor.view === "vendor"
              ? ({ ...toVendor, tab: "rate-cards" } as const)
              : ({ view: "rate-cards" } as const);
      return {
        breadcrumbs: [root, vendorCrumb(true), crumb(card ? cardName(card, supplier) : gRecord.gCard ? `Rate card ${gRecord.gCard.validity.asWritten}` : "Rate card")],
        back,
        backLabel:
          route.from === "supplier"
            ? "Back to supplier"
            : route.from === "proposal"
              ? "Back to proposal"
              : "Back to rate cards",
      };
    }
  }
}

function openRecord(
  data: SupplyData,
  route: VendorRoute | null,
): (OpenRecord & { route: VendorRoute }) | undefined {
  const { vendor, supplier, card } = routeRecord(data, route);
  if (route?.view === "vendor" && vendor)
    return {
      id: "vendors:vendor:" + vendor.id,
      title: vendor.name,
      reference: vendor.code,
      icon: "vendors",
      typeLabel: "Vendor",
      route: { ...route, addingSupplier: false },
    };
  if (route?.view === "supplier" && supplier && vendor)
    return {
      id: "vendors:supplier:" + supplier.id + ":" + vendor.id,
      title: supplier.name,
      icon: "building",
      typeLabel: "Supplier",
      route,
    };
  const g = routeRecord(data, route).gCard;
  if (route?.view === "rate-card" && g)
    return {
      id: "vendors:rate:" + g.id,
      title: g.hotel.name + " rate card",
      reference: g.vendor.code,
      icon: "receipt",
      typeLabel: "Rate card",
      route: { ...route, editing: false, focus: undefined },
    };
  if (route?.view === "rate-card" && card)
    return {
      id: "vendors:rate:" + card.id,
      title: cardName(card, supplier),
      reference: card.code,
      icon: "receipt",
      typeLabel: "Rate card",
      route: { ...route, editing: false, focus: undefined },
    };
}

export function useVendorRecords(route: VendorRoute | null, unsaved: boolean) {
  const supply = useSupply();
  // V4 · G adds its 15 supplier hotels in memory; other versions see the stored vendors only.
  const data = isVariantG() ? withGHotels(supply) : supply;
  const active = openRecord(data, route);
  const [records, setRecords] = useState<NonNullable<ReturnType<typeof openRecord>>[]>([]);
  useEffect(() => {
    if (!route) return;
    setRecords((current) => {
      const next = openRecord(data, route);
      if (!next) return current;
      return current.some((row) => row.id === next.id)
        ? current.map((row) => (row.id === next.id ? next : row))
        : [...current, next];
    });
  }, [data, route]);
  const all = active && !records.some((record) => record.id === active.id) ? [...records, active] : records;
  return {
    data,
    activeId: active?.id ?? null,
    records: all.map((row) => (row.id === active?.id ? { ...active, unsaved } : row)),
    close: (id: string) => setRecords((rows) => rows.filter((row) => row.id !== id)),
    closeAll: () => setRecords([]),
  };
}

type Dialog =
  | { kind: "new-card"; vendorId?: string; supplierId?: string; from: RateOrigin }
  | { kind: "duplicate"; card: RateCard; from: RateOrigin }
  | { kind: "status"; vendor: VendorDetails };

export function VendorModule({
  route,
  proposal,
  data,
  navigate,
  setUnsaved,
}: {
  route: VendorRoute;
  proposal?: OperationalProposal;
  data: SupplyData;
  navigate: Navigate;
  setUnsaved: SetUnsaved;
}) {
  const [dialog, setDialog] = useState<Dialog>();
  const [failure, setFailure] = useState("");
  const workspace = useRef<HTMLDivElement>(null);
  const { vendor, supplier, card } = routeRecord(data, route);
  const navigation = recordNavigation(route, data, navigate);
  const goBack = () => navigate(navigation.back === undefined ? { view: "vendors" } : navigation.back);
  const actions: RateActions = {
    navigate,
    onDuplicate: (card, from) => setDialog({ kind: "duplicate", card, from }),
    onNewCard: (options) => setDialog({ kind: "new-card", ...options }),
  };
  const status = (vendor: VendorDetails) => {
    setFailure("");
    setDialog({ kind: "status", vendor });
  };
  const showCard = (target: RateCard, from: RateOrigin, editing = false) => {
    setDialog(undefined);
    navigate({ view: "rate-card", id: target.id, from, tab: "prices", editing });
  };
  const routeId = "id" in route ? route.id : undefined;
  useEffect(() => {
    const element = workspace.current;
    if (!element) return;
    element.closest("main")?.scrollTo?.(0, 0);
    const heading = element.querySelector<HTMLElement>("h1");
    if (heading) {
      if (!heading.id) heading.id = "vendors-page-heading";
      element.setAttribute("aria-labelledby", heading.id);
      element.focus({ preventScroll: true });
    }
  }, [route.view, routeId]);
  let content;
  switch (route.view) {
    case "vendors":
      content = (
        <VendorsList
          data={data}
          family={route.family}
          navigate={navigate}
          onAddSupplier={(vendor) =>
            navigate({ view: "vendor", id: vendor.id, tab: "suppliers", addingSupplier: true })
          }
          onNewCard={(vendorId) => actions.onNewCard({ vendorId, from: "global" })}
          onToggleStatus={status}
        />
      );
      break;
    case "vendor":
      if (vendor && isVariantG() && isGVendor(vendor.id))
        content = <GHotelRecord key={vendor.id} vendor={vendor} tab={route.tab} navigate={navigate} />;
      else if (vendor)
        content = (
          <VendorRecord
            key={vendor.id}
            vendor={vendor}
            data={data}
            tab={route.tab}
            addingSupplier={route.addingSupplier}
            actions={actions}
            onToggleStatus={() => status(vendor)}
          />
        );
      break;
    case "vendor-new":
    case "vendor-edit":
      if (route.view === "vendor-new" || vendor)
        content = (
          <VendorForm
            key={route.view + (vendor?.id ?? "")}
            vendor={vendor}
            vendors={data.vendors}
            navigate={navigate}
            cancel={goBack}
          />
        );
      break;
    case "supplier":
      if (supplier && vendor)
        content = <SupplierRecord supplier={supplier} vendor={vendor} data={data} actions={actions} />;
      break;
    case "supplier-new":
    case "supplier-edit": {
      const kind = route.view === "supplier-new" ? route.family : supplier?.kind;
      if (vendor && kind)
        content = (
          <SupplierForm
            key={route.view + (supplier?.id ?? kind)}
            supplier={supplier}
            kind={kind}
            vendor={vendor}
            rateCards={data.rateCards.filter((card) => card.supplierId === supplier?.id)}
            navigate={navigate}
            cancel={goBack}
          />
        );
      break;
    }
    case "rate-cards":
      content = <RateCardsList data={data} actions={actions} />;
      break;
    case "rate-card": {
      const g = isVariantG() ? routeRecord(data, route).gCard : undefined;
      if (g) content = <RateCardGPage key={g.id} card={g} />;
      else if (card) {
        const fromProposal = route.from === "proposal" && route.serviceId && proposal &&
          new URLSearchParams(location.search).get("proposal") === proposal.id;
        const pin = fromProposal ? proposal.operations?.rateQuotes?.[route.serviceId!]?.pin : undefined;
        const testDraft = fromProposal ? testDraftFor() : undefined;
        content = (
          <RateCardPage
            key={card.id}
            saved={card}
            testRequest={testDraft?.request ?? (fromProposal ? proposalTestRequest(proposal, route.serviceId!, card) : undefined)}
            testRevision={testDraft?.revision ?? (pin?.cardId === card.id ? pin.revision : undefined)}
            proposalTitle={fromProposal ? proposal.title : undefined}
            route={route}
            data={data}
            actions={actions}
            setUnsaved={setUnsaved}
          />
        );
      }
      break;
    }
  }
  return (
    <div role="region" className="vendors-workspace" ref={workspace} tabIndex={-1}>
      {content ?? (
        <EmptyState
          variant="error"
          title={
            route.view.startsWith("supplier")
              ? "This supplier no longer exists"
              : route.view === "rate-card"
                ? "This rate card no longer exists"
                : "This vendor no longer exists"
          }
          action={<Button onClick={goBack}>{navigation.backLabel ?? "Back to vendors"}</Button>}
        />
      )}
      {dialog?.kind === "new-card" && (
        <NewCardDialog
          data={data}
          vendorId={dialog.vendorId}
          supplierId={dialog.supplierId}
          onClose={() => setDialog(undefined)}
          onCreate={(card) => {
            showCard(card, dialog.from, true);
            toast({ tone: "success", title: card.name + " created" });
          }}
          onOpenCard={(card) => showCard(card, dialog.from)}
        />
      )}
      {dialog?.kind === "duplicate" && (
        <DuplicateCardDialog
          card={{
            ...dialog.card,
            name: cardName(
              dialog.card,
              data.suppliers.find(({ id }) => id === dialog.card.supplierId),
            ),
          }}
          cards={data.rateCards}
          onClose={() => setDialog(undefined)}
          onCreate={(card) => showCard(card, dialog.from)}
          onOpenCard={(card) => showCard(card, dialog.from)}
        />
      )}
      {dialog?.kind === "status" && (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setDialog(undefined);
          }}
          title={(dialog.vendor.inactive ? "Mark active" : "Mark inactive") + " · " + dialog.vendor.name}
          description={
            dialog.vendor.inactive
              ? "This vendor will appear as active again."
              : "This vendor will appear as inactive in the Vendors directory."
          }
          confirmLabel={dialog.vendor.inactive ? "Mark active" : "Mark inactive"}
          tone={dialog.vendor.inactive ? "primary" : "danger"}
          onConfirm={() => {
            try {
              const next: VendorDetails = {
                ...dialog.vendor,
                inactive: !dialog.vendor.inactive,
                updatedAt: new Date().toISOString(),
              };
              saveVendor(next);
              setDialog(undefined);
              toast({
                tone: "success",
                title: next.name + (next.inactive ? " marked inactive" : " marked active"),
              });
            } catch (error) {
              setFailure(errorMessage(error, "Couldn't update this vendor."));
              return false;
            }
          }}
        >
          {failure && <p role="alert">{failure}</p>}
        </ConfirmDialog>
      )}
    </div>
  );
}
