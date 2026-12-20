import { useState } from "react";
import { Button, FormFooter, FormPageTemplate, PageHeader, toast } from "@paryatech/ui";
import { saveLink, saveSupplier, type RateCard, type SupplyKind, type Vendor } from "../supply";
import {
  ActivitySupplierFields,
  makeOption,
  makeProduct,
  VisaSupplierFields,
} from "./ExperienceSupplierFields";
import { errorMessage, families, newId, type SupplierDetails } from "./model";
import { makeRoom, standardMeals, StaySupplierFields } from "./StaySupplierFields";
import { makeVehicle, TransportSupplierFields } from "./TransportSupplierFields";
import type { Navigate } from "./routes";

function initialSupplier(kind: SupplyKind, vendor: Vendor): SupplierDetails {
  const base = {
    id: newId(),
    name: "",
    location: vendor.city,
    city: vendor.city,
    country: vendor.country,
    description: "",
    inventoryItemIds: [],
  };
  switch (kind) {
    case "stay":
      return { ...base, kind, roomTypes: [makeRoom()], mealPlans: standardMeals.slice(0, 3) };
    case "transport":
      return { ...base, kind, vehicles: [makeVehicle()], methods: ["fixed-transfer"] };
    case "activity":
      return { ...base, kind, options: [makeOption()] };
    case "visa":
      return {
        ...base,
        kind,
        name: "United Arab Emirates tourist visa",
        destination: "United Arab Emirates",
        products: [{ ...makeProduct(), name: "Tourist · 30 days" }],
        documentChecklist: [],
      };
  }
}

function validate(supplier: SupplierDetails) {
  if (!supplier.name.trim()) return "Enter a supplier name.";
  switch (supplier.kind) {
    case "stay":
      if (supplier.roomTypes.some((room) => !room.name.trim() || room.maxOccupancy < room.baseOccupancy))
        return "Check the room names and occupancy.";
      if (!supplier.mealPlans.length) return "Choose at least one meal plan.";
      if (
        (supplier.infantAge ?? 1) >= (supplier.childFrom ?? 6) ||
        (supplier.childFrom ?? 6) > (supplier.childTo ?? 11) ||
        (supplier.childTo ?? 11) >= (supplier.adultAge ?? 12)
      )
        return "Check the guest ages. The age bands must be in order.";
      return "";
    case "transport":
      return supplier.methods?.length === 0 ? "Choose at least one pricing method." : "";
    case "activity":
      return supplier.options.some(
        (option) => !option.name.trim() || option.maxParticipants < option.minParticipants,
      )
        ? "Check the option names and group sizes."
        : "";
    case "visa":
      return "";
  }
}

export function SupplierForm({
  supplier,
  kind,
  vendor,
  rateCards,
  navigate,
  cancel,
}: {
  supplier?: SupplierDetails;
  kind: SupplyKind;
  vendor: Vendor;
  rateCards: RateCard[];
  navigate: Navigate;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState<SupplierDetails>(() => {
    if (!supplier) return initialSupplier(kind, vendor);
    if (supplier.kind !== "transport" || supplier.methods) return supplier;
    const methods = [
      ...new Set(rateCards.flatMap(({ pricing }) => (pricing.kind === "transport" ? [pricing.method] : []))),
    ];
    return { ...supplier, methods: methods.length ? methods : ["fixed-transfer"] };
  });
  const [attempt, setAttempt] = useState(false);
  const [failure, setFailure] = useState("");
  const title = supplier
    ? "Edit supplier"
    : "Add " + (kind === "activity" ? "activity" : families[kind].label.toLowerCase()) + " supplier";
  const error = validate(draft);
  return (
    <div className="vendors-form">
      <FormPageTemplate
        header={<PageHeader title={title} />}
        formLabel={title}
        banner={
          failure || (attempt && error) ? (
            <div className="vendors-alert vendors-alert--error" role="alert">
              {failure || error}
            </div>
          ) : undefined
        }
        onSubmit={() => {
          setAttempt(true);
          setFailure("");
          if (error) {
            requestAnimationFrame(() =>
              document.querySelector<HTMLElement>('.vendors-form [aria-invalid="true"]')?.focus(),
            );
            return;
          }
          try {
            const saved = saveSupplier({ ...draft, name: draft.name.trim() });
            if (!supplier)
              saveLink({ id: vendor.id + ":" + saved.id, vendorId: vendor.id, supplierId: saved.id });
            toast({ tone: "success", title: supplier ? "Supplier saved" : "Supplier added" });
            navigate({ view: "supplier", id: saved.id, vendorId: vendor.id });
          } catch (problem) {
            setFailure(errorMessage(problem, "Couldn't save. Your changes are still here."));
          }
        }}
        footer={
          <FormFooter>
            <Button onClick={cancel}>Cancel</Button>
            <Button variant="primary" type="submit">
              {supplier ? "Save" : "Add supplier"}
            </Button>
          </FormFooter>
        }
      >
        {draft.kind === "stay" && <StaySupplierFields value={draft} onChange={setDraft} attempt={attempt} />}
        {draft.kind === "transport" && (
          <TransportSupplierFields value={draft} onChange={setDraft} attempt={attempt} />
        )}
        {draft.kind === "activity" && (
          <ActivitySupplierFields value={draft} onChange={setDraft} attempt={attempt} />
        )}
        {draft.kind === "visa" && <VisaSupplierFields value={draft} onChange={setDraft} />}
      </FormPageTemplate>
    </div>
  );
}
