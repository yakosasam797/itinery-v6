import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { createFormatters } from "@paryatech/format";
import {
  Button, Checkbox, ConfirmDialog, DateField, DateText, DescriptionList, EmptyState, FormFooter, FormGrid, Icon, IconButton, ItemList, Meter, Modal, Money, MoneyField,
  Pagination, Panel, SearchField, SegmentedControl, SelectField, StatusChip, TextArea, TextField, type IconName, type ItemListItem, type StatusTone,
} from "@paryatech/ui";
import { addDays, daysBetween, validRange } from "../../supply/dates";
import type { SupplyData } from "../../supply";
import { priceBreakdownFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { factsFor } from "../operations-model";
import { ActivityPriceFields } from "../route-first/activity-price-fields";
import { activityParty, activityPricing, activityPricingDraft, type ActivityPricingDraft } from "../route-first/activity-pricing";
import { worksheetVehicleGroups } from "../route-first/journey/arrangement-model";
import { transportModeLabel } from "../route-first/transport-mode";
import { useStaffOptions } from "../v4b/v4b-tier-switcher";
import { PaymentScheduleEditor } from "../v4b/v4b-payment-schedule";
import { billingOf, familiesOf } from "../v4b/families-model";
import { paymentPlanFor } from "../v4b/payment-schedule";
import { tiersOf } from "../v4b/tiers-model";
import { isTransport } from "../v4j/j-model";
import { isRouteFirst, isVariantAG, isVariantAI, isVariantAJ, isVariantAK, isVariantAL, isVariantP, isVariantQ, isVariantR, isVariantS, isVariantT } from "../variant";
import { stayPhoto } from "../v4l/l-stay-card";
import { detailedSelling, detailedSellingContext, setDetailedSelling } from "../v4p/detailed";
import { DetailedSellingEditor, hasUnsavedCustomerPricing } from "../v4p/detailed-selling-editor";
import { ServiceSellingMargin } from "../v4q/service-selling-margin";
import { CostingRooming, SavedStayCharges, StayQuoteFields, stayChargeDraftsFromRooming, stayQuoteDrafts, type StayChargeReview } from "../v4q/stay-quote-fields";
import { buildStayCharges, stayChargesTotal, stayMealSupplementTotal, type StayChargeDraft } from "../v4q/supplier-stay-charges";
import { RStayCostingRooms } from "../v4r/stay-costing-rooming";
import { costingStayCoverageIssues } from "../v4r/stay-costing-rooming-model";
import { SupplierAmountField, validSupplierAmount } from "../v4r/supplier-amount";
import { VendorQuoteRequestContent } from "../v4r/vendor-quote-request";
import { useEditorDirty } from "../v4s/use-editor-dirty";
import { calculateTransportCost, emptyTransportPricing, mixedFleetCapacity, transportCapacityWarnings, transportDescription, transportQuoteDraft, type TransportPricing, type TransportQuote } from "../v4s/transport-cost";
import { TransportCostBreakdown, TransportMethodField, TransportPricingFields, TransportRequirementFields, transportQuoteError } from "../v4s/transport-cost-fields";
import {
  commercialRateCandidate, commercialServiceSignature, commercialSummary, describeStayMealPlan, illustrativeQuoteNote, isIllustrativeQuote, selectCommercialSource, setCommercialManual, setCommercialPrice,
  setCommercialRate, withJourneyVisitQuote, type CommercialManualQuote, type CommercialPrice, type CommercialRateQuote,
} from "./commercial";
import { CostingWorksheet } from "./costing-worksheet";
import { RoomRatesWorksheet, matchRoomRates, roomRateContexts } from "./room-rates-worksheet";
import { scaleIncludedCharges } from "./scale-selling";
import { worksheetRow, type CostCategory } from "./worksheet-rates";
import "./costing.css";
import "../v4q/q-costing.css";
import "../v4r/costing.css";

type Summary = ReturnType<typeof commercialSummary>;
type CostRow = Summary["services"][number];
type Patch = (patch: Partial<OperationalProposal>, log: string, adjustFacts?: boolean) => void;
type CostingPane = "supplier" | "rooms" | "selling" | "request";

interface OCostingProps {
  p: OperationalProposal;
  supply: SupplyData;
  disabled: boolean;
  initialServiceId?: string | null;
  onPatch: Patch;
  onItinerary: () => void;
  directCosting?: boolean;
  worksheet?: boolean;
  compactWorksheet?: boolean;
  headerActions?: ReactNode;
  onEditJourneyService?: (serviceId: string) => void;
  onAddAnotherStay?: (serviceId: string) => void;
  onDirtyChange?: (dirty: boolean) => void;
  roomRateNavigationGuard?: RefObject<((run: () => void) => void) | null>;
}

const groups: { types: string[]; title: string; icon: IconName }[] = [
  { types: ["Stay"], title: "Stays", icon: "bed" },
  { types: ["Transfer"], title: "Transport", icon: "car" },
  { types: ["Place"], title: "Places", icon: "map-pin" },
  { types: ["Experience"], title: "Activities", icon: "compass" },
  { types: ["Meal"], title: "Meals", icon: "utensils" },
  { types: ["Flight"], title: "Flights", icon: "plane" },
  { types: ["Train", "Ferry"], title: "Rail & ferry", icon: "ticket" },
  { types: ["Visa"], title: "Visas", icon: "passport" },
];
const fallbackGroup = { types: [], title: "Other services", icon: "package-plus" } satisfies (typeof groups)[number];
const groupOf = (service: Service) => groups.find(({ types }) => types.includes(service.type)) ?? fallbackGroup;
const journeyPricingTab = (type: string) => type === "Place" || type === "Experience" ? "Itinerary"
  : type === "Stay" ? "Hotel" : ["Transfer", "Flight", "Train", "Ferry"].includes(type) ? "Transport" : undefined;

const statuses: Record<Summary["state"], { label: string; tone: StatusTone }> = {
  "not-priced": { label: "Not priced", tone: "neutral" },
  partial: { label: "Partially priced", tone: "warning" },
  priced: { label: "Priced", tone: "success" },
};
const scopeOptions = [
  { value: "all", label: "All services" },
  { value: "missing", label: "Needs pricing" },
  { value: "costed", label: "Costed" },
];
const methods = [
  { value: "package", label: "Set a package total" },
  { value: "markup", label: "Apply markup and adjustments" },
];
const rMethods = [
  { value: "package", label: "Fixed price" },
  { value: "markup", label: "Markup on supplier costs" },
];
const gstOptions = [
  { value: "inclusive", label: "Included in the price" },
  { value: "exclusive", label: "Added to the price" },
];
const costOrigins = [
  { value: "agency-data", label: "Agency data" },
  { value: "vendor-quote", label: "Vendor quote" },
];

function samePackagePrice(next: CommercialPrice, previous: CommercialPrice, defaultTax: number) {
  if (next.taxPercent !== (previous.taxPercent ?? defaultTax) || next.tcsPercent !== previous.tcsPercent) return false;
  if (next.mode === "package") return previous.mode === "package" && next.amount === previous.amount
    && (next.gstBasis ?? "inclusive") === (previous.gstBasis ?? "inclusive");
  return previous.mode === "markup" && next.markupPercent === previous.markupPercent
    && next.flatMarkup === previous.flatMarkup
    && next.serviceFee === (previous.serviceFee ?? 0)
    && next.discount === (previous.discount ?? 0)
    && next.adjustment === (previous.adjustment ?? 0);
}

const money = (value: number | null) => value === null ? "Pending" : <Money value={value} />;
const format = createFormatters();
function plural(value: number, singular: string) {
  return `${value} ${value === 1 ? singular : singular + "s"}`;
}

function contextOf({ service, dayIndex, required, manual }: CostRow) {
  const { customerStay, vehicle } = service;
  const nights = customerStay ? daysBetween(customerStay.checkIn, customerStay.checkOut) : 0;
  const stay = customerStay && [nights > 0 && plural(nights, "night"), customerStay.rooms > 0 && plural(customerStay.rooms, "room")]
    .filter(Boolean).join(" · ");
  const transport = isVariantS() && manual?.transport ? transportDescription(manual.transport) : "";
  return [`Day ${dayIndex + 1}`, stay || transport || vehicle?.type, !required && "Optional"].filter(Boolean).join(" · ");
}

function roomRateDescription(row: CostRow, optionName: string) {
  const stay = row.service.customerStay;
  const details = stay && [
    validRange({ from: stay.checkIn, to: stay.checkOut }) ? format.dateRange(stay.checkIn, stay.checkOut) : "",
    stay.mealPlan,
  ];
  return [row.service.title, optionName, ...(details ?? [])].filter(Boolean).join(" · ");
}

function serviceRateTitle({ type }: Service) {
  if (type === "Stay") return "Room rates";
  if (["Transfer", "Flight", "Train", "Ferry"].includes(type)) return "Transport rates";
  if (type === "Place" || type === "Experience") return "Activity rates";
  return "Service rates";
}

function sourceLabel(source: CostRow["source"]) {
  return source === "rate-card" ? "Rate card" : source === "manual" ? "Manual quote" : null;
}

function isIllustrativeCost(row: CostRow) {
  return row.source === "manual" && isIllustrativeQuote(row.manual);
}

function includesIllustrativeCosts(summary: Summary) {
  return isVariantQ() && !isVariantR() && summary.services.some((row) => row.required && isIllustrativeCost(row));
}

function CostingPhoto({ service }: { service: Service }) {
  const photo = service.type === "Stay" ? stayPhoto(service) : service.photo || service.image;
  return <span className="q-costing-card-photo" aria-hidden="true">
    <Icon name={groupOf(service).icon} />
    {photo && <img src={photo} alt="" loading="lazy" onError={(event) => { event.currentTarget.hidden = true; }} />}
  </span>;
}

type RateInspection = { title: string; items: ItemListItem[] } | { title: string; rooming: true };
type OpenSupplierCharges = (title: string, items: ItemListItem[]) => void;

function RateDetail({ rate, caption, mealPlan }: { rate: CommercialRateQuote; caption: string; mealPlan?: string }) {
  const items = rate.lines.map((line, index) => ({
    id: `${index}-${line.label}`,
    label: line.label,
    meta: [line.season, line.date].filter(Boolean).join(" · "),
    ...(line.amount != null && { value: <Money value={line.amount} currency={rate.currency} /> }),
  }));
  return <div className="o-costing-source-detail">
    <span className="o-costing-muted">{caption}{mealPlan && ` · ${mealPlan}`}</span>
    <strong>{rate.cardName}</strong>
    <span className="o-costing-muted">{rate.supplier} · Revision {rate.revision}</span>
    <Money size="lg" value={rate.amount} currency={rate.currency} />
    {items.length > 0 && <details className="o-costing-evidence"><summary>Rate lines</summary><ItemList items={items} /></details>}
  </div>;
}

function SupplierChargePages({ items, title }: { items: ItemListItem[]; title: string }) {
  const [page, setPage] = useState(1);
  const perPage = 4;
  const pageCount = Math.ceil(items.length / perPage);
  return <>
    <ItemList items={items.slice((page - 1) * perPage, page * perPage)} />
    {pageCount > 1 && <Pagination aria-label={`${title} pages`} page={page} pageCount={pageCount} onPageChange={setPage} />}
  </>;
}

function ServiceEditor({ p, row, optionId, supply, disabled, directCosting, roomRateDialog, roomRatesModal, serviceRatesModal, quoteFormId, roomingSectionId, roomsFooter, inlinePricing, pane, onPaneChange, quoteEditorOpen, setQuoteEditorOpen, onPatch, onClose, onBreakdown, onOpenService, onAddAnotherStay, onDirtyChange, confirmRoomRateExit }: {
  p: OperationalProposal; row: CostRow; optionId: string; supply: SupplyData; disabled: boolean; onPatch: Patch; onClose: () => void;
  directCosting?: boolean;
  roomRateDialog?: boolean;
  roomRatesModal?: boolean;
  serviceRatesModal?: boolean;
  quoteFormId?: string;
  roomingSectionId?: string;
  roomsFooter?: { formId: string; onSaveAvailabilityChange: (canSave: boolean) => void };
  inlinePricing?: { formId: string; markupOpen: boolean; setMarkupOpen: (open: boolean) => void };
  pane: CostingPane;
  onPaneChange: (pane: CostingPane) => void;
  quoteEditorOpen: boolean;
  setQuoteEditorOpen: (open: boolean) => void;
  onBreakdown?: () => void;
  onOpenService: (id: string, pane?: CostingPane) => void;
  onAddAnotherStay?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  confirmRoomRateExit?: (next: () => void) => void;
}) {
  const { service, rateCard, source } = row;
  const q = isVariantQ();
  const r = isVariantR();
  const s = isVariantS();
  const manualCostLabel = r ? "Supplier cost" : "Manual supplier quote";
  const sTransport = s && service.type === "Transfer";
  const manualRoomRates = roomRateDialog || roomRatesModal;
  const ratesModal = roomRatesModal || serviceRatesModal;
  const roomWorksheet = roomRatesModal && isVariantAJ();
  const directRoomRates = roomRatesModal && isVariantAK();
  const directRates = directRoomRates || serviceRatesModal;
  const compactQuote = roomWorksheet || serviceRatesModal;
  const serviceWorksheet = serviceRatesModal ? worksheetRow(p, row, optionId) : undefined;
  const transportPlan = serviceWorksheet?.transportPlan;
  const activeRateCard = directCosting && source === "rate-card" ? rateCard : undefined;
  const manual = (activeRateCard && !manualRoomRates) || (r && isIllustrativeQuote(row.manual)) ? undefined : row.manual;
  const activityRates = serviceRatesModal && service.type === "Experience" && isVariantAL();
  const savedGuestRate = serviceRatesModal && source === "manual" && (service.type === "Place" || service.type === "Experience")
    ? manual?.perGuest : undefined;
  const guestRate = activityRates ? undefined
    : savedGuestRate && Number.isSafeInteger(savedGuestRate.quantity) && savedGuestRate.quantity > 0
      ? savedGuestRate : serviceWorksheet?.rateUnit === "guest" ? { rate: serviceWorksheet.rate, quantity: serviceWorksheet.units } : undefined;
  const stay = service.customerStay;
  const nights = stay ? daysBetween(stay.checkIn, stay.checkOut) : 0;
  const worksheetRooms = roomWorksheet ? roomRateContexts(p, service) : undefined;
  const defaultRoomRates = directRoomRates && !manual && !activeRateCard && nights > 0 && Boolean(worksheetRooms?.length);
  const itemizedQuote = Boolean(manual?.stayCharges?.length || defaultRoomRates);
  const newQuoteRows = () => defaultRoomRates ? stayChargeDraftsFromRooming(p, service)
    : stayQuoteDrafts(p, service, manual?.stayCharges, directRoomRates ? worksheetRooms : undefined);
  const rateCardEnabled = !manualRoomRates && (!r || (isRouteFirst() && service.type === "Stay"));
  const candidate = rateCardEnabled ? commercialRateCandidate(p, service.id, supply) : undefined;
  const savedExample = q && isIllustrativeQuote(manual);
  const [quoteSaved, setQuoteSaved] = useState(false);
  const [replacingExample, setReplacingExample] = useState(false);
  const exampleDraft = savedExample && !replacingExample;
  const [draft, setDraft] = useState<{
    supplier?: string; amount?: number | null; currency?: string; note?: string; amountInINR?: number | null;
    validUntil?: string; reference?: string; origin?: CommercialManualQuote["origin"];
  }>({});
  const [structured, setStructured] = useState(q && itemizedQuote);
  const [chargeRows, setChargeRows] = useState<StayChargeDraft[]>(newQuoteRows);
  const [attempted, setAttempted] = useState(false);
  const [chargeReview, setChargeReview] = useState<StayChargeReview>();
  const [error, setError] = useState("");
  const [transportDraft, setTransportDraft] = useState<TransportQuote>();
  const transportMethodDrafts = useRef<Partial<Record<TransportPricing["kind"], TransportPricing>>>({});
  const [activityDraft, setActivityDraft] = useState<ActivityPricingDraft>();
  const [inspection, setInspection] = useState<RateInspection>();
  const [breakdownOpen, setBreakdownOpen] = useState(false);
  const [requestOpen, setRequestOpen] = useState(false);
  const [editingRooms, setEditingRooms] = useState(false);
  const breakdownId = useId();
  const costingPaneId = useId();
  const requestId = useId();
  const breakdownToggle = useRef<HTMLButtonElement>(null);
  const markupToggle = useRef<HTMLButtonElement>(null);
  const requestToggle = useRef<HTMLButtonElement>(null);
  const markupOpen = Boolean(inlinePricing?.markupOpen);
  const [manualStep, setManualStep] = useState<"details" | "charges" | "notes">("details");
  const inspectionTitle = useRef<HTMLHeadingElement>(null);
  const focusedManual = roomRateDialog && quoteEditorOpen && pane === "supplier";
  const chargeStep = focusedManual && manualStep === "charges";
  const notesStep = focusedManual && manualStep === "notes";
  const showManualDetails = !chargeStep && !notesStep;
  const openSupplierCharges: OpenSupplierCharges = (title, items) => setInspection({ title, items });
  useLayoutEffect(() => { if (inspection) inspectionTitle.current?.focus(); }, [inspection]);
  const quoteState = onDirtyChange ? JSON.stringify([draft, structured, chargeRows, transportDraft, activityDraft]) : "";
  const lastQuoteState = useRef(quoteState);
  useEditorDirty((quoteEditorOpen || pane === "request") && pane !== "selling" ? onDirtyChange : undefined, quoteState !== lastQuoteState.current);
  const heading = useRef<HTMLHeadingElement>(null);
  const requestHeading = useRef<HTMLHeadingElement>(null);
  const supplierInput = useRef<HTMLInputElement>(null);
  const amountInput = useRef<HTMLInputElement>(null);
  const quoteTrigger = useRef<HTMLButtonElement>(null);
  const validityInput = useRef<HTMLInputElement>(null);
  const currencyInput = useRef<HTMLInputElement>(null);
  const recordedRoomCharges = worksheetRooms && source === "manual" && !row.quoteExpired ? manual?.stayCharges ?? [] : [];
  const matchedRoomCharges = worksheetRooms ? matchRoomRates(worksheetRooms, recordedRoomCharges) : undefined;
  const displayedRoomCharges = matchedRoomCharges ? new Set(matchedRoomCharges.values()) : undefined;
  const otherSupplierCharges = manual?.stayCharges?.filter((charge) => !displayedRoomCharges?.has(charge));
  const origin = draft.origin ?? manual?.origin ?? (serviceWorksheet?.canEditRate ? "agency-data" : s ? undefined : "vendor-quote");
  const agencyData = r && origin === "agency-data";
  const supplierOptional = s || agencyData;
  const suppliedName = r && manual?.origin === "agency-data" && manual.supplier === "Agency data" ? undefined : manual?.supplier;
  const worksheetSupplier = serviceWorksheet?.canEditRate && !manual ? service.vendorName : undefined;
  const supplier = draft.supplier ?? suppliedName ?? activeRateCard?.supplier ?? worksheetSupplier ?? (supplierOptional ? ""
    : (!r && row.supplier) || service.vendorName || (q && service.type === "Stay" ? service.title : ""));
  const missingSupplier = !supplierOptional && !supplier.trim();
  const currency = draft.currency ?? manual?.currency ?? activeRateCard?.currency ?? "INR";
  const savedAmount = row.missingTransportCoverage ? null : manual?.amount ?? activeRateCard?.amount ?? null;
  const allInAmount = draft.amount === undefined ? savedAmount : draft.amount;
  const activityGuests = activityRates ? activityParty(p, service.id) : undefined;
  const activityInputs = activityDraft ?? activityPricingDraft(manual);
  const activityCost = activityGuests && activityPricing(activityInputs, activityGuests);
  const enteredAmount = guestRate && draft.amount === undefined ? guestRate.rate : allInAmount;
  const amountInINR = draft.amountInINR === undefined ? (row.activityNeedsReview ? null : manual?.amountInINR ?? null) : draft.amountInINR;
  const note = draft.note ?? (row.missingTransportCoverage ? "" : manual?.note ?? "");
  const validUntil = draft.validUntil ?? manual?.validUntil ?? "";
  const reference = draft.reference ?? manual?.reference ?? "";
  const stayAmount = isVariantP() && service.type === "Stay";
  const mealPlan = q ? describeStayMealPlan(stay?.mealPlan) : undefined;
  const mealSupplementLabel = mealPlan && !mealPlan.roomOnly ? mealPlan.label : undefined;
  const canItemize = q && service.type === "Stay" && nights > 0;
  const itemized = canItemize && structured;
  const stayCharges = itemized ? buildStayCharges(chargeRows) : null;
  const savedTransport = sTransport ? transportQuoteDraft(p, service, manual?.transport) : undefined;
  const unpricedVehicle = !transportPlan && serviceWorksheet?.rateUnit === "vehicle" && row.supplierCost === null && !manual && !activeRateCard;
  const transportQuote = transportDraft ?? (savedTransport && unpricedVehicle && savedTransport.pricing.kind === "total"
    ? { ...savedTransport, pricing: emptyTransportPricing("fixed") } : savedTransport);
  const transportItemized = Boolean(transportQuote && transportQuote.pricing.kind !== "total");
  const transportError = transportQuote ? transportQuoteError(transportQuote) : null;
  const transportWarnings = transportQuote ? transportCapacityWarnings(p, service, transportQuote) : [];
  const guestCostInMinor = guestRate && enteredAmount !== null ? Math.round(enteredAmount * 100) * guestRate.quantity : null;
  const invalidGuestTotal = guestCostInMinor !== null && !Number.isSafeInteger(guestCostInMinor);
  const amount = activityCost ? activityCost.amount : transportQuote && transportItemized ? calculateTransportCost(transportQuote)
    : itemized ? stayCharges && stayChargesTotal(stayCharges, nights)
    : guestRate ? guestCostInMinor === null || invalidGuestTotal ? null : guestCostInMinor / 100 : allInAmount;
  const savedMealSupplement = q && manual?.stayCharges ? stayMealSupplementTotal(manual.stayCharges, nights) : null;
  const stayUnits = stay && [stay.rooms > 0 && plural(stay.rooms, "room"), nights > 0 && plural(nights, "night")]
    .filter(Boolean).join(" · ");
  const currencyValid = /^[A-Z]{3}$/.test(currency.trim());
  const needsConversion = currencyValid && currency !== "INR";
  const amountError = guestRate && enteredAmount !== null && !validSupplierAmount(enteredAmount)
    ? "Enter a supplier rate of zero or more."
    : invalidGuestTotal ? "Enter a smaller rate for this service."
    : amount !== null && !validSupplierAmount(amount) ? "Enter a supplier cost of zero or more." : undefined;
  const inrError = amountInINR !== null && !validSupplierAmount(amountInINR) ? "Enter an INR equivalent of zero or more." : undefined;
  const invalidCharge = r && itemized ? chargeRows.find(({ rate }) => rate !== null && !validSupplierAmount(rate)) : undefined;
  const missingRoomCharge = directRoomRates && itemized && worksheetRooms?.length
    && matchRoomRates(worksheetRooms, chargeRows).size < worksheetRooms.length;
  const missingAmount = guestRate ? "Enter the supplier rate." : supplierOptional ? "Enter the cost." : "Enter the quoted amount.";
  const manualError = missingSupplier ? "Enter the supplier name."
    : !currencyValid ? "Enter a three-letter currency code."
    : transportError ? transportError
    : missingRoomCharge ? "Enter a supplier rate for each assigned room or use All-in total."
    : invalidCharge ? "Enter supplier rates of zero or more."
    : activityCost ? activityCost.issue || inrError || ""
    : guestRate && amountError ? amountError
    : amount === null ? itemized ? chargeRows.length ? "Complete the required room and charge rates." : "Add at least one charge."
      : missingAmount
      : (r && (amountError || inrError)) || "";
  const newCard = candidate?.quote;
  const rateUnavailable = !candidate?.reason || candidate.reason === "No applicable rate card available."
    ? mealPlan ? `No rate card covers the ${mealPlan.label.toLowerCase()} plan for this stay.` : "No applicable rate card available."
    : candidate.reason;
  const unchangedCard = !!(rateCard && newCard && rateCard.cardId === newCard.cardId && rateCard.revision === newCard.revision && rateCard.signature === newCard.signature && rateCard.amount === newCard.amount);
  const apply = (build: () => Partial<OperationalProposal>, label: string) => {
    if (disabled) return false;
    try {
      onPatch(build(), label, false);
      setError("");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save this price. Try again.");
      return false;
    }
  };

  useEffect(() => {
    if (roomRateDialog || ratesModal) return;
    heading.current?.focus({ preventScroll: true });
    if (!q) heading.current?.scrollIntoView({ block: "start" });
  }, [q, roomRateDialog, ratesModal]);

  useLayoutEffect(() => {
    if (q && !roomRateDialog && !ratesModal) heading.current?.scrollIntoView({ block: "start" });
  }, [pane, q, roomRateDialog, ratesModal]);

  function saveManual(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (notesStep) {
      leaveQuoteDetails();
      return;
    }
    setAttempted(true);
    if (compactQuote && !currencyValid) {
      const details = currencyInput.current?.closest("details");
      if (details) details.open = true;
      currencyInput.current?.focus();
      return;
    }
    if (r && validityInput.current?.validity.customError) {
      setError("Enter a valid quote expiry date.");
      const details = validityInput.current.closest("details");
      if (details) details.open = true;
      validityInput.current.focus();
      return;
    }
    if (itemized && (amount === null || invalidCharge) && !missingSupplier && currencyValid) {
      const incomplete = invalidCharge ?? chargeRows.find((row) => (!row.optional || row.rate !== null)
        && (row.rate === null || !row.label.trim()));
      if (incomplete) setChargeReview({ id: incomplete.id, field: incomplete.label.trim() ? "rate" : "label" });
      if (focusedManual) setManualStep("charges");
    }
    if (chargeStep && (missingSupplier || !currencyValid || inrError)) setManualStep("details");
    if (manualError) {
      if (transportPlan) {
        const form = event.currentTarget;
        requestAnimationFrame(() => {
          const field = form.querySelector<HTMLElement>('[aria-invalid="true"]');
          for (let details = field?.closest("details"); details; details = details.parentElement?.closest("details")) {
            details.open = true;
          }
          field?.focus();
        });
      }
      return;
    }
    if (amount === null) {
      if (!activityRates) return;
      const saved = apply(() => ({ commercialOptions: withJourneyVisitQuote(p, service.id, null).commercialOptions }),
        `Cleared cost for ${service.title}`);
      if (saved) lastQuoteState.current = quoteState;
      setQuoteSaved(saved);
      return;
    }
    setChargeReview(undefined);
    if (serviceRatesModal && source === "manual" && manual && !row.quoteExpired && !row.missingTransportCoverage && !row.activityNeedsReview
      && quoteState === lastQuoteState.current) {
      setQuoteSaved(true);
      return;
    }
    const coveredByServiceId = row.missingTransportCoverage || transportItemized ? undefined : manual?.coveredByServiceId;
    const quote: CommercialManualQuote = {
      supplier: supplier.trim(), amount, currency: currency.trim(), note: note.trim(),
      ...(exampleDraft && { illustrative: true }),
      ...(r && { origin, validUntil: validUntil || undefined, reference: reference.trim() || undefined }),
      ...(currency !== "INR" && amountInINR !== null ? { amountInINR } : {}),
      ...(stayCharges && { stayCharges }),
      ...(activityCost?.perTraveller && { perTraveller: activityCost.perTraveller }),
      ...(guestRate && enteredAmount !== null ? { perGuest: { rate: enteredAmount, quantity: guestRate.quantity } }
        : !activityRates && manual?.perGuest && amount === manual.amount && currency === manual.currency && { perGuest: manual.perGuest }),
      ...(transportQuote && { transport: transportQuote }),
      ...(coveredByServiceId && { coveredByServiceId }),
    };
    const saved = apply(() => directCosting && (service.type === "Place" || service.type === "Experience")
      ? { commercialOptions: withJourneyVisitQuote(p, service.id, quote).commercialOptions }
      : setCommercialManual(p, optionId, service.id, quote),
      `Saved ${s ? "cost" : agencyData ? "agency cost" : "supplier quote"} for ${service.title}`);
    if (saved && directRoomRates && !itemized) {
      lastQuoteState.current = JSON.stringify([{}, false, [], undefined, undefined]);
      setDraft({});
      setChargeRows([]);
      setAttempted(false);
    } else if (saved) lastQuoteState.current = quoteState;
    setQuoteSaved(saved);
    if (saved && roomWorksheet && !directRoomRates) {
      setQuoteEditorOpen(false);
      requestAnimationFrame(() => quoteTrigger.current?.focus());
    }
  }

  function leaveQuoteDetails() {
    if (validityInput.current?.validity.customError) {
      setError("Enter a valid quote expiry date.");
      validityInput.current.focus();
      return;
    }
    setManualStep("details");
  }

  function startSupplierQuote() {
    const initialSupplier = service.vendorName || (stay ? service.title : "");
    setReplacingExample(true);
    setDraft({ supplier: initialSupplier, amount: null, currency: "INR", note: "", amountInINR: null });
    setChargeRows([]);
    setStructured(false);
    setAttempted(false);
    setChargeReview(undefined);
    setError("");
    openSupplierQuote(Boolean(initialSupplier));
  }

  function openSupplierQuote(focusAmount = !itemized && !transportItemized && (supplierOptional || Boolean(supplier))) {
    setQuoteSaved(false);
    setManualStep("details");
    setQuoteEditorOpen(true);
    requestAnimationFrame(() => {
      const firstRate = roomWorksheet && itemized && quoteFormId
        ? document.getElementById(quoteFormId)?.querySelector<HTMLInputElement>('input[id^="stay-charge-"]') : undefined;
      (firstRate ?? (focusAmount ? amountInput : supplierInput).current)?.focus();
    });
  }

  function resetSupplierQuote() {
    const rows = newQuoteRows();
    if (onDirtyChange) lastQuoteState.current = JSON.stringify([{}, itemizedQuote, rows, undefined, undefined]);
    setDraft({});
    setActivityDraft(undefined);
    setTransportDraft(undefined);
    transportMethodDrafts.current = {};
    setReplacingExample(false);
    setStructured(itemizedQuote);
    setChargeRows(rows);
    setAttempted(false);
    setChargeReview(undefined);
    setError("");
    if (directRates) setQuoteSaved(false);
  }

  function closeSupplierQuote(restoreFocus = true) {
    resetSupplierQuote();
    setQuoteEditorOpen(false);
    if (restoreFocus) requestAnimationFrame(() => quoteTrigger.current?.focus());
  }

  function editSupplierCost() {
    const open = () => {
      setEditingRooms(false);
      if (savedExample) startSupplierQuote();
      else {
        if (roomWorksheet) resetSupplierQuote();
        openSupplierQuote();
      }
    };
    if (ratesModal && confirmRoomRateExit) confirmRoomRateExit(open);
    else open();
  }

  function editRooms() {
    confirmRoomRateExit?.(() => {
      if (quoteEditorOpen) closeSupplierQuote(false);
      setEditingRooms(true);
    });
  }

  function focusSelectedPane() {
    requestAnimationFrame(() => document.getElementById(costingPaneId)
      ?.querySelector<HTMLElement>('[aria-checked="true"], input:checked')?.focus({ preventScroll: true }));
  }

  function closeRooms(saved?: boolean) {
    if (directRoomRates) {
      if (!saved) {
        onPaneChange("supplier");
        focusSelectedPane();
      }
      return;
    }
    setEditingRooms(false);
    if (roomingSectionId) requestAnimationFrame(() => document.getElementById(roomingSectionId)?.focus());
  }

  function changePane(next: CostingPane) {
    const selectPane = () => {
      onPaneChange(next);
      if (next === "request") requestAnimationFrame(() => (serviceRatesModal ? requestHeading : heading).current?.focus({ preventScroll: true }));
    };
    // The quote request can use the active transport draft. Switching other views discards the current form.
    const keepsQuoteDraft = serviceRatesModal && next === "request" && quoteEditorOpen;
    if (ratesModal && confirmRoomRateExit && !keepsQuoteDraft) {
      confirmRoomRateExit(() => {
        if (quoteEditorOpen) closeSupplierQuote(false);
        setEditingRooms(false);
        setBreakdownOpen(false);
        setRequestOpen(false);
        selectPane();
        if (next !== "request") focusSelectedPane();
      });
    } else selectPane();
  }

  function changeTransport(next: TransportQuote) {
    setQuoteSaved(false);
    setError("");
    const methodChanged = next.pricing.kind !== transportQuote?.pricing.kind;
    const restored = methodChanged && transportPlan && transportMethodDrafts.current[next.pricing.kind];
    if (methodChanged && transportPlan && transportQuote) {
      transportMethodDrafts.current[transportQuote.pricing.kind] = transportQuote.pricing;
    }
    if (restored) next = { ...next, pricing: restored };
    else if (directCosting && methodChanged
      && (next.pricing.kind === "outstation" || next.pricing.kind === "daily")) {
      const { startDay, endDay } = factsFor(p, service, row.dayIndex + 1);
      next = { ...next, pricing: { ...next.pricing, days: Math.max(1, endDay - startDay + 1) } };
    }
    if (methodChanged
      || transportItemized && transportQuote && calculateTransportCost(next) !== calculateTransportCost(transportQuote))
      setDraft((previous) => ({ ...previous, amountInINR: null }));
    setTransportDraft(next);
  }

  const transportRequirements = transportQuote && <>
    <TransportRequirementFields quote={transportQuote} onChange={changeTransport} attempted={attempted} disabled={disabled} compactFields={serviceRatesModal} />
    {transportWarnings.map((warning) => <p className="o-costing-muted" key={warning}>{warning}</p>)}
  </>;
  const billingMethod = transportPlan && transportQuote && !transportQuote.vehicle.mixed
    ? <TransportMethodField quote={transportQuote} onChange={changeTransport} disabled={disabled} compactFields /> : undefined;

  const quoteReference = <TextArea span="full" label={r ? "Supplier notes" : "Quote note or reference"} optional rows={2} value={note}
    disabled={disabled} onValueChange={(note) => setDraft((previous) => ({ ...previous, note }))} />;
  const supplierNameField = <TextField ref={supplierInput} span={compactQuote || (roomRatesModal && itemized) ? undefined : "full"}
    label={s ? "Supplier" : "Supplier or vendor"} value={supplier} required={!supplierOptional} optional={supplierOptional} disabled={disabled}
    error={attempted && missingSupplier ? "Enter the supplier name." : undefined}
    onValueChange={(supplier) => setDraft((previous) => ({ ...previous, supplier }))} />;
  const quoteCurrencyField = <TextField ref={currencyInput} className={directRates ? "costing-room-currency-field" : undefined}
    label="Currency code" value={currency} maxLength={3} required disabled={disabled}
    error={attempted && !currencyValid ? "Enter a three-letter code." : undefined}
    onValueChange={(value) => setDraft((previous) => ({ ...previous, currency: value.toUpperCase(), amountInINR: null }))} />;
  const quoteDetailFields = <FormGrid columns={2} className={directRates ? "costing-room-quote-details-fields" : undefined}>
    {compactQuote && supplierNameField}
    {compactQuote && quoteCurrencyField}
    <DateField ref={validityInput} label="Valid until" value={validUntil} optional disabled={disabled}
      onValueChange={(validUntil) => {
        setError("");
        setDraft((previous) => ({ ...previous, validUntil }));
      }} />
    <TextField label="Quote reference" value={reference} optional maxLength={120} disabled={disabled}
      onValueChange={(reference) => setDraft((previous) => ({ ...previous, reference }))} />
    {quoteReference}
  </FormGrid>;
  const savedQuoteDetails = manual && <>
    {compactQuote && suppliedName && <p className="o-costing-muted">Supplier {manual.supplier}</p>}
    {savedMealSupplement !== null && <p className="o-costing-muted">
      Includes meal supplements of <Money value={savedMealSupplement} currency={manual.currency} />
    </p>}
    {manual.currency !== "INR" && manual.amountInINR != null && <p className="o-costing-muted">INR equivalent <Money value={manual.amountInINR} /></p>}
    {r && manual.validUntil && <p className="o-costing-muted">{row.quoteExpired ? "Expired" : "Valid until"} <DateText value={manual.validUntil} /></p>}
    {r && manual.reference && <p className="o-costing-muted">Reference {manual.reference}</p>}
    {savedExample && <p className="o-costing-muted">Demo prices were seeded at 72% of the exported customer selling prices. Use your supplier’s quote to record the actual cost.</p>}
    {manual.note && (!savedExample || manual.note !== illustrativeQuoteNote) && <p className="o-costing-muted">{manual.note}</p>}
  </>;
  const AmountField = r ? SupplierAmountField : MoneyField;
  const supplierAmountLabel = transportPlan ? "Supplier cost" : guestRate ? "Supplier rate per guest" : r ? stayAmount ? "Supplier cost for this stay" : service.type === "Transfer" ? "Supplier cost for this transfer" : "Supplier cost"
    : exampleDraft ? "Example supplier amount" : stayAmount ? "Total supplier cost for this stay" : "Supplier amount";
  const transport = r && service.type === "Transfer" ? service.vehicle : undefined;
  const planned = r && service.type === "Transfer" ? p.l?.selections[service.id] : undefined;
  const fleet = mixedFleetCapacity(transport);
  const transportSeats = fleet ? fleet.seats : transport?.seats || planned?.manual?.seats;
  const transportBags = fleet ? fleet.bags : transport?.seats ? transport.bags : planned?.manual?.bagCapacity;
  const roomFields = (fields: ReactNode) => compactQuote ? <div className="costing-room-fields-group">{fields}</div> : fields;
  const plannedVehicle = transportPlan && (sTransport ? worksheetVehicleGroups(transportPlan)
    .map(({ name, units }) => `${units} × ${name}`).join(" + ") : transportPlan.vehicle);
  const plannedTravellers = transportPlan && !sTransport && service.type !== "Flight" ? plural(transportPlan.units, "traveller") : undefined;
  const transportSummary = transportPlan && <div className="costing-transport-plan" role="group" aria-label="Itinerary transport">
    {transportPlan.route && <p>{transportPlan.route}</p>}
    <p className="o-costing-muted costing-transport-plan__meta">
      <strong>{transportModeLabel(service)}</strong>
      {plannedVehicle && <span>{plannedVehicle}</span>}
      {plannedTravellers && <span>{plannedTravellers}</span>}
      <span>{transportPlan.checkOut ? format.dateRange(transportPlan.checkIn, transportPlan.checkOut)
        : <DateText value={transportPlan.checkIn} />}</span>
    </p>
  </div>;
  const requestQuote = roomRatesModal && !directRoomRates && !disabled && !editingRooms && <details className="q-costing-disclosure">
    <summary>Request quote</summary>
    <section aria-label="Quote request">
      <VendorQuoteRequestContent proposal={p} service={service} dayIndex={row.dayIndex} />
    </section>
  </details>;
  const rooming = r && stay && !quoteEditorOpen && (!roomWorksheet || (directRoomRates ? pane === "rooms" : editingRooms)) && <RStayCostingRooms
    proposal={p} service={service} optionId={optionId} supply={supply} disabled={disabled}
    focused={roomRateDialog} sectionId={roomWorksheet ? undefined : roomingSectionId}
    onCloseInlineEdit={roomWorksheet ? closeRooms : undefined}
    directRooms={directRoomRates}
    footerFormId={roomsFooter?.formId} onSaveAvailabilityChange={roomsFooter?.onSaveAvailabilityChange}
    roomRateValue={roomWorksheet ? (id) => {
      const charge = matchedRoomCharges?.get(id);
      return charge ? <>
        <span className={directRoomRates ? "jb-sr" : undefined}>Saved rate</span>
        <Money value={charge.rate} currency={currency} />
        <span>{charge.basis === "night" ? directRoomRates ? "per night" : "Per night"
          : directRoomRates ? "per stay" : "Once per stay"}</span>
      </> : undefined;
    } : undefined}
    onAddAnotherStay={onAddAnotherStay} onDirtyChange={onDirtyChange}
    onSave={(next, serviceId) => {
      onPatch(next, `Updated rooms at ${service.title}`, false);
      onOpenService(serviceId, directRoomRates ? "rooms" : undefined);
      if (!roomWorksheet && roomingSectionId) requestAnimationFrame(() => {
        const section = document.getElementById(roomingSectionId);
        if (section instanceof HTMLDetailsElement) {
          section.open = true;
          section.querySelector("summary")?.focus();
        }
      });
    }} />;

  const header = q ? <div className="o-costing-editor-head q-costing-editor-card">
      <CostingPhoto service={service} />
      <div className="q-costing-card-content">
        <h3 tabIndex={-1} ref={heading}>{service.title}</h3>
        <p>{contextOf(row)}</p>
        {stay && <p><DateText value={stay.checkIn} /> → <DateText value={stay.checkOut} /></p>}
        {mealPlan && <p>Meal plan <strong>{mealPlan.label}</strong>{mealPlan.supplierCode && ` · ${mealPlan.supplierCode}`}</p>}
        {r && service.type === "Transfer" && <>
          <p>{p.days[row.dayIndex]?.location} · <DateText value={addDays(p.start, row.dayIndex)} />
            {transportSeats ? ` · ${plural(transportSeats, "seat")}` : ""}{typeof transportBags === "number" ? ` · ${plural(transportBags, "bag")}` : ""}</p>
          {service.description.trim() && <p>{service.description}</p>}
        </>}
      </div>
      {(!quoteEditorOpen || pane !== "supplier") && <div className="q-costing-editor-status">
        <RowStatus row={row} showAmount={!s || pane !== "supplier"} />
      </div>}
      <IconButton icon="x" label="Close editor" variant="ghost" size="sm" onClick={onClose} />
    </div> : <div className="o-costing-editor-head">
      <div>
        <h3 tabIndex={-1} ref={heading}>{service.title}</h3>
        <p className="o-costing-muted">{contextOf(row)}</p>
      </div>
      <Button variant="tertiary" size="sm" leadingIcon="x" onClick={onClose}>Close editor</Button>
    </div>;
  const paneSelector = q && pane !== "request" && !focusedManual && <SegmentedControl
      id={costingPaneId}
      aria-label="Service costing view"
      className="q-costing-editor-tabs"
      value={pane}
      options={[
        { value: "supplier", label: directRates ? "Rates" : "Supplier costs" },
        ...(directRoomRates ? [{ value: "rooms", label: "Rooms" }] : []),
        { value: "selling", label: r ? "Customer price" : "Selling & margin" },
      ]}
      onValueChange={(value) => changePane(value === "selling" || value === "rooms" ? value : "supplier")}
    />;
  const toggleBreakdown = <Button ref={breakdownToggle} variant="tertiary" size="sm" type="button"
    leadingIcon={breakdownOpen ? "chevron-up" : "chevron-down"}
    aria-expanded={breakdownOpen} aria-controls={breakdownId} onClick={() => {
      confirmRoomRateExit?.(() => {
        setBreakdownOpen((open) => !open);
        requestAnimationFrame(() => breakdownToggle.current?.focus());
      });
    }}>Customer breakdown</Button>;
  const closeMarkup = () => {
    inlinePricing?.setMarkupOpen(false);
    requestAnimationFrame(() => markupToggle.current?.focus({ preventScroll: true }));
  };
  const content = <>
    {compactQuote ? <div className="costing-room-worksheet-toolbar">
      {paneSelector}
      {directRates && pane === "selling" && <Button ref={markupToggle} className="costing-room-toolbar-action" type="button" size="sm" variant="secondary"
        disabled={disabled || markupOpen} aria-expanded={markupOpen} aria-controls={breakdownId}
        onClick={() => confirmRoomRateExit?.(() => inlinePricing?.setMarkupOpen(true))}>Set markup</Button>}
      {directRates && pane === "supplier" && !disabled && <Button ref={requestToggle} className="costing-room-toolbar-action" type="button" size="sm" variant="secondary"
        aria-expanded={requestOpen} aria-controls={requestId} onClick={() => setRequestOpen((open) => !open)}>Request quote</Button>}
      {roomWorksheet && !directRoomRates && pane === "supplier" && !disabled && <div className="o-costing-form-actions">
        {stay && Boolean(p.l?.travellers.length) && <Button id={roomingSectionId} type="button" size="sm" variant="secondary"
          disabled={editingRooms} onClick={editRooms}>Edit rooms</Button>}
        {!quoteEditorOpen && <Button ref={quoteTrigger} type="button" size="sm" variant={editingRooms ? "secondary" : "primary"} onClick={editSupplierCost}>
          {manual && !savedExample ? "Edit cost" : "Enter cost"}
        </Button>}
      </div>}
    </div> : paneSelector}
    {pane === "supplier" && transportSummary}
    {directRates && pane === "supplier" && !disabled && <section id={requestId} className="costing-room-inline-section costing-room-quote-request"
      aria-label="Quote request" hidden={!requestOpen}>
      {requestOpen && <VendorQuoteRequestContent proposal={p} service={service} dayIndex={row.dayIndex} transport={transportQuote} transportPlan={transportPlan} onClose={() => {
        setRequestOpen(false);
        requestToggle.current?.focus({ preventScroll: true });
      }} />}
    </section>}
    {r && pane === "request" ? <section className="o-costing-source r-costing-request" aria-label="Quote request">
      <h4 ref={requestHeading} tabIndex={serviceRatesModal ? -1 : undefined}>Request quote</h4>
      {transportQuote && !transportPlan && <details className="r-costing-disclosure">
        <summary>Vehicle and route requirements</summary>
        {transportRequirements}
      </details>}
      <VendorQuoteRequestContent proposal={p} service={service} dayIndex={row.dayIndex} transport={transportQuote} transportPlan={transportPlan} />
      <div className="o-costing-form-actions">
        <Button type="button" size="sm" variant="tertiary" onClick={() => {
          onPaneChange("supplier");
          openSupplierQuote();
        }}>Enter cost</Button>
      </div>
    </section> : directRoomRates && pane === "rooms" ? <section className="costing-room-worksheet-assignments" aria-label="Rooms and travellers">
      {stay && p.l?.travellers.length ? rooming : <p className="o-costing-muted">No travellers to assign.</p>}
    </section> : directRates && pane === "selling" ? <div className="costing-room-rate-selling">
      <div id={breakdownId} hidden={!markupOpen}>
        {markupOpen && <ServiceSellingMargin p={p} optionId={optionId} service={service} supplierCost={row.supplierCost}
          disabled={disabled} onPatch={onPatch} onDirtyChange={onDirtyChange} inRoomRates compactFields onCancel={closeMarkup} onSaved={closeMarkup} />}
      </div>
      {roomFields(<div inert={markupOpen}><DetailedSellingEditor key={markupOpen ? "markup" : "selling"} proposal={p} optionId={optionId}
        optionName={tiersOf(p).find(({ id }) => id === optionId)?.name ?? ""} onlyServiceId={service.id}
        disabled={disabled} onPatch={onPatch} onDirtyChange={onDirtyChange} formId={inlinePricing?.formId} /></div>)}
    </div> : ratesModal && pane === "selling" ? <div className="costing-room-rate-selling">
      {!breakdownOpen && roomFields(<ServiceSellingMargin p={p} optionId={optionId} service={service} supplierCost={row.supplierCost}
        disabled={disabled} onPatch={onPatch} onDirtyChange={onDirtyChange} inRoomRates />)}
      {roomFields(<>{toggleBreakdown}
      <div id={breakdownId} hidden={!breakdownOpen}>
        {breakdownOpen && <DetailedSellingEditor proposal={p} optionId={optionId} optionName={tiersOf(p).find(({ id }) => id === optionId)?.name ?? ""}
          disabled={disabled} onPatch={onPatch} initialServiceId={service.id} onDirtyChange={onDirtyChange} />}
      </div></>)}
    </div> : q && pane === "selling" && onBreakdown ? <ServiceSellingMargin
      p={p} optionId={optionId} service={service} supplierCost={row.supplierCost} disabled={disabled}
      onPatch={onPatch} onBreakdown={onBreakdown} onDirtyChange={onDirtyChange}
    /> : <div className="o-costing-editor-body">
      {!manualRoomRates && rooming}
      {rateCardEnabled && (!q || !quoteEditorOpen) && <section className={q && !newCard && !rateCard ? "o-costing-source q-costing-empty-rate" : "o-costing-source"} aria-label="Rate card">
        <div className="o-costing-source-head">
          <h4><Icon name="file-check" size="sm" /> Rate card</h4>
          {source === "rate-card" && <StatusChip size="sm" tone="success">Selected</StatusChip>}
        </div>
        {rateCard && <RateDetail rate={rateCard} caption="Saved rate-card result" mealPlan={mealPlan?.label} />}
        {newCard && !unchangedCard && <RateDetail rate={newCard} caption={rateCard ? "Current applicable rate" : "Applicable rate"} mealPlan={mealPlan?.label} />}
        {!newCard && <p className="o-costing-muted">{rateUnavailable}</p>}
        {newCard && newCard.currency !== "INR" && <p className="o-costing-muted">Save a manual quote with the INR equivalent to include this service in package totals.</p>}
        {(!q || newCard || rateCard) && <div className="o-costing-form-actions">
          <Button size="sm" variant="secondary" disabled={disabled || !newCard || (unchangedCard && source === "rate-card")}
            onClick={() => {
              if (!newCard) return;
              const saved = apply(() => setCommercialRate(p, optionId, service.id, newCard), `Applied rate card to ${service.title}`);
              if (saved && directCosting) onClose();
            }}>Bring price from rate card</Button>
          {rateCard && source !== "rate-card" && <Button size="sm" variant="tertiary" disabled={disabled}
            onClick={() => {
              const saved = apply(() => selectCommercialSource(p, optionId, service.id, "rate-card"), `Selected rate card for ${service.title}`);
              if (saved && directCosting) onClose();
            }}>
            Use saved rate-card price
          </Button>}
        </div>}
      </section>}
      <section className="o-costing-source" aria-label={manualCostLabel} data-room-rate-edit={focusedManual || undefined}>
        {!compactQuote && (!chargeStep || quoteSaved) && <div className="o-costing-source-head">
          <h4><Icon name="receipt" size="sm" /> {manualCostLabel}</h4>
          {q && quoteEditorOpen ? quoteSaved && <span className="o-costing-muted" role="status">
            {s ? "Cost saved" : exampleDraft ? "Saved example quote" : agencyData ? "Saved agency cost" : "Saved supplier quote"}
          </span> : !r && source === "manual" && <StatusChip size="sm" tone="success">Selected</StatusChip>}
          {r && !disabled && !focusedManual && !roomRatesModal && <Button type="button"
            variant={s ? "secondary" : "tertiary"} size="sm" onClick={() => changePane("request")}>Request quote</Button>}
        </div>}
        {r && !s && !disabled && <SegmentedControl aria-label="Cost source" value={origin ?? "vendor-quote"} options={costOrigins} size="sm"
          onValueChange={(value) => {
            setQuoteSaved(false);
            setAttempted(false);
            setError("");
            setDraft((previous) => ({ ...previous, origin: value === "agency-data" ? "agency-data" : "vendor-quote" }));
            if (!quoteEditorOpen) openSupplierQuote(value === "agency-data" && !itemized);
          }} />}
        {row.missingTransportCoverage && <p className="o-costing-muted">
          The current hire no longer confirms this transfer is included. Enter a separate cost for the transfer.
        </p>}
        {r && quoteEditorOpen && row.quoteExpired && <p className="o-costing-muted">
          {s || manual?.origin === "agency-data" ? "Cost expired" : "Quote expired"}
        </p>}
        {directRoomRates && row.incompleteRoomRates && <p className="o-costing-muted">
          The saved cost is missing room rates. Complete them or use All-in total.
        </p>}
        {manualRoomRates && activeRateCard && !quoteEditorOpen && roomFields(<div className="o-costing-source-detail">
          <span className="o-costing-muted">Current supplier cost</span>
          <Money value={activeRateCard.amount} currency={activeRateCard.currency} size="lg" />
        </div>)}
        {manual && !row.missingTransportCoverage && (!q || !quoteEditorOpen) && (!manualRoomRates || !activeRateCard) && roomFields(<div className="o-costing-source-detail">
          {!s && <span className="o-costing-muted">{savedExample ? "Saved example quote" : r && manual.origin === "agency-data" ? "Agency data" : "Saved supplier quote"}</span>}
          {!compactQuote && (!r || suppliedName) && <strong>{manual.supplier}</strong>}
          {compactQuote ? <div className="costing-room-supplier-total">
            <strong>{row.activityNeedsReview ? "Previous supplier total" : "Supplier total"}</strong>
            <Money value={manual.amount} currency={manual.currency} size="lg" />
            {row.quoteExpired && <span className="r-costing-missing" data-expired>Quote expired</span>}
            {row.activityNeedsReview && <span className="r-costing-missing">Review traveller counts</span>}
            {quoteSaved && <span role="status" className="o-costing-muted">Cost saved</span>}
          </div> : <Money value={manual.amount} currency={manual.currency} size="lg" />}
          {compactQuote ? (suppliedName || savedMealSupplement !== null || (manual.currency !== "INR" && manual.amountInINR != null)
            || manual.note || manual.reference || manual.validUntil) && <details className="q-costing-disclosure">
            <summary>Saved quote details</summary>
            {savedQuoteDetails}
          </details> : savedQuoteDetails}
          {!roomWorksheet && q && manual.stayCharges && <SavedStayCharges charges={manual.stayCharges} currency={manual.currency} nights={nights}
            onOpenLines={roomRateDialog ? openSupplierCharges : undefined} />}
          {sTransport && manual.transport && <TransportCostBreakdown quote={manual.transport} currency={manual.currency} includeTotal={false} />}
        </div>)}
        {compactQuote && !quoteEditorOpen && !manual && !activeRateCard && roomFields(
          <p className="o-costing-muted">No supplier cost recorded.</p>)}
        {worksheetRooms && !quoteEditorOpen && !editingRooms && roomFields(<>
          <RoomRatesWorksheet rooms={worksheetRooms} charges={recordedRoomCharges} currency={currency}
            allIn={source === "manual" && !row.quoteExpired && !!manual && !manual.stayCharges?.length} />
          {otherSupplierCharges && otherSupplierCharges.length > 0 && !activeRateCard && <SavedStayCharges
            charges={otherSupplierCharges} currency={currency} nights={nights}
            label={matchedRoomCharges?.size ? "Other supplier charges" : "Supplier charge lines"}
            initiallyOpen={recordedRoomCharges.length > 0 && matchedRoomCharges?.size === 0} />}
        </>)}
        {roomWorksheet && rooming && roomFields(<section className="costing-room-worksheet-assignments" aria-label="Edit room assignments">{rooming}</section>)}
        {q && !quoteEditorOpen && <div className="o-costing-form-actions">
          {!compactQuote && <Button ref={quoteTrigger} type="button" variant="primary" size="sm" disabled={disabled} onClick={editSupplierCost}>
            {s ? manual && !savedExample ? "Edit cost" : "Enter cost"
              : agencyData ? manual ? "Edit agency cost" : "Enter agency cost"
              : !manual || savedExample ? "Enter supplier quote" : row.quoteExpired ? "Update supplier quote" : "Edit supplier quote"}
          </Button>}
          {savedExample && !r && <Button type="button" variant="tertiary" size="sm" disabled={disabled} onClick={() => openSupplierQuote()}>Edit example quote</Button>}
          {(!r || manualRoomRates) && manual && source !== "manual" && <Button type="button" variant="tertiary" size="sm" disabled={disabled}
            onClick={() => {
              const useCost = () => {
                const saved = apply(() => selectCommercialSource(p, optionId, service.id, "manual"), `Selected manual quote for ${service.title}`);
                if (saved && manualRoomRates) onClose();
              };
              if (ratesModal && confirmRoomRateExit) confirmRoomRateExit(useCost);
              else useCost();
            }}>
            {manualRoomRates ? "Use saved supplier cost" : savedExample ? "Use saved example quote" : "Use saved manual quote"}
          </Button>}
        </div>}
        {(!q || quoteEditorOpen) && <form id={quoteFormId} className={compactQuote ? "o-costing-form costing-room-worksheet-quote" : "o-costing-form"}
          onSubmit={saveManual} onChange={() => setQuoteSaved(false)} noValidate>
          {chargeStep && <Button size="sm" type="button" variant="tertiary" leadingIcon="arrow-left" className="costing-room-rate-back"
            onClick={() => setManualStep("details")}>Supplier details</Button>}
          {billingMethod && <div className="costing-transport-billing">{billingMethod}</div>}
          {showManualDetails && (!transportPlan || !transportItemized || needsConversion) && roomFields(<>
          {canItemize && <SegmentedControl className={roomWorksheet ? "costing-room-quote-format" : undefined} aria-label="Supplier quote format" value={itemized ? "rates" : "total"}
            options={[{ value: "total", label: "All-in total" }, { value: "rates", label: "Room rates" }]}
            onValueChange={(mode) => {
              setQuoteSaved(false);
              if (!r && mode === "total" && amount !== null) setDraft((previous) => ({ ...previous, amount }));
              if (mode === "rates") {
                if (!chargeRows.length) setChargeRows(stayChargeDraftsFromRooming(p, service));
                setDraft((previous) => ({ ...previous, amountInINR: null }));
              }
              setAttempted(false);
              setChargeReview(undefined);
              setStructured(mode === "rates");
            }} />}
          {activityGuests && <ActivityPriceFields value={activityInputs} party={activityGuests} review={row.activityNeedsReview} currency={currencyValid ? currency : "INR"}
            disabled={disabled} onChange={(next) => {
              setActivityDraft(next);
              setDraft((previous) => amountInINR === null ? previous : { ...previous, amountInINR: null });
              setQuoteSaved(false);
            }} />}
          {(!activityRates || needsConversion) && (!compactQuote || !itemized || needsConversion) && <FormGrid columns={2}
            className={serviceRatesModal ? "costing-service-rate-fields" : undefined}>
            {!compactQuote && supplierNameField}
            {transportQuote && !transportPlan && <TransportMethodField quote={transportQuote} onChange={changeTransport} disabled={disabled} compactFields={serviceRatesModal} />}
            {!activityRates && !itemized && !transportItemized && <AmountField ref={amountInput} className={directRates ? "costing-room-amount-field" : undefined} label={supplierAmountLabel}
              currency={currencyValid ? currency : "INR"} value={enteredAmount} required disabled={disabled}
              placeholder={q ? "" : undefined}
              hint={guestRate ? plural(guestRate.quantity, "guest") : sTransport && !transportPlan ? "Enter the total for all vehicles and hire days." : stayAmount && (r || !q) ? stayUnits : undefined}
              error={attempted ? enteredAmount === null ? missingAmount : r ? amountError : undefined : undefined}
              onValueChange={(value) => setDraft((previous) => value === enteredAmount ? previous : { ...previous, amount: value, amountInINR: null })} />}
            {!compactQuote && quoteCurrencyField}
            {needsConversion && <AmountField span="full" className={directRates ? "costing-room-amount-field" : undefined}
              label="INR equivalent" value={amountInINR} optional disabled={disabled}
              hint="Enter the INR amount your agency will use. This service needs pricing until that amount is recorded."
              error={attempted && r ? inrError : undefined}
              onValueChange={(amountInINR) => setDraft((previous) => ({ ...previous, amountInINR }))} />}
            {!q && quoteReference}
          </FormGrid>}
          </>)}
          {transportQuote && !transportPlan && <details className={serviceRatesModal ? "r-costing-disclosure costing-service-rate-requirements" : "r-costing-disclosure"}
            open={transportWarnings.length > 0 || Boolean(attempted && transportError)}>
            <summary>Vehicle and route requirements</summary>
            {transportRequirements}
          </details>}
          {transportQuote && transportItemized && (serviceRatesModal
            ? <div className={transportPlan ? "costing-room-fields-group costing-service-rate-fields" : "costing-service-rate-fields"}>
              <TransportPricingFields quote={transportQuote} onChange={changeTransport}
                disabled={disabled} attempted={attempted} currency={currencyValid ? currency : "INR"} compactFields condensed={Boolean(transportPlan)} />
            </div>
            : <TransportPricingFields quote={transportQuote} onChange={changeTransport}
              disabled={disabled} attempted={attempted} currency={currencyValid ? currency : "INR"} />)}
          {transportPlan && transportWarnings.map((warning) => <p className="o-costing-muted" key={warning}>{warning}</p>)}
          {roomFields(<>
          {r && stay && !itemized && !focusedManual && (worksheetRooms
            ? <RoomRatesWorksheet rooms={worksheetRooms} charges={[]} currency={currencyValid ? currency : "INR"} allIn />
            : <CostingRooming p={p} service={service} />)}
          {itemized && (!focusedManual || chargeStep) && <StayQuoteFields p={p} service={service} nights={nights} currency={currencyValid ? currency : "INR"} mealSupplementLabel={mealSupplementLabel}
              rows={chargeRows} attempted={attempted} disabled={disabled} illustrative={exampleDraft} review={chargeReview} compact={focusedManual}
              showRooming={!focusedManual && !roomWorksheet} worksheetRooms={worksheetRooms} directRates={directRoomRates} onChange={(rows) => {
                setQuoteSaved(false);
                setChargeReview(undefined);
                setChargeRows(rows);
                setDraft((previous) => ({ ...previous, amountInINR: null }));
              }} />}
          </>)}
          {focusedManual && showManualDetails && <Button type="button" size="sm" variant="tertiary"
            className="costing-room-rate-back" trailingIcon="chevron-right" onClick={() => setManualStep("notes")}>
            Quote details
          </Button>}
          {notesStep && quoteDetailFields}
          {!focusedManual && roomFields(<>{r ? <details className="r-costing-disclosure">
            <summary>{ratesModal || !supplierOptional ? "Quote details" : "Cost details"}</summary>
            {transportPlan && transportQuote ? <div className="costing-transport-quote-fields">
              {quoteDetailFields}
              <details className="r-costing-disclosure">
                <summary>Luggage and vehicle request</summary>
                <TransportRequirementFields quote={transportQuote} onChange={changeTransport}
                  disabled={disabled} attempted={attempted} compactFields quoteOnly />
              </details>
            </div> : quoteDetailFields}
          </details> : q && <details className="q-costing-disclosure">
            <summary>Add quote note or reference</summary>
            {quoteReference}
          </details>}{roomWorksheet && requestQuote}</>)}
          {ratesModal ? <>
            {attempted && manualError && <p role="alert" className="o-costing-error">{manualError}</p>}
            {directRates && quoteSaved && <p role="status" className="o-costing-muted">Cost saved</p>}
          </> : notesStep ? <FormFooter>
            <Button type="submit" size="sm" variant="secondary" leadingIcon="arrow-left">Supplier details</Button>
          </FormFooter> : q ? <FormFooter sticky start={attempted && manualError ? <span role="alert" className="o-costing-error">{manualError}</span> : undefined}>
            <Button onClick={() => closeSupplierQuote()} type="button" size="sm" variant="secondary">Cancel</Button>
            {focusedManual && itemized && !chargeStep ? <Button type="button" size="sm" variant="primary" trailingIcon="chevron-right"
              onClick={() => {
                if (validityInput.current?.validity.customError) {
                  setError("Enter a valid quote expiry date.");
                  validityInput.current.focus();
                  return;
                }
                setManualStep("charges");
              }}>Room and charge rates</Button>
              : <Button type="submit" size="sm" variant="primary" disabled={disabled}>
              {s ? "Save cost" : exampleDraft ? "Save example" : agencyData ? "Save cost" : "Save quote"}
            </Button>}
          </FormFooter> : <div className="o-costing-form-actions">
            <Button type="submit" size="sm" variant="primary" disabled={disabled}>Save and use manual quote</Button>
            {manual && source !== "manual" && <Button type="button" variant="tertiary" size="sm" disabled={disabled}
              onClick={() => apply(() => selectCommercialSource(p, optionId, service.id, "manual"), `Selected manual quote for ${service.title}`)}>
              Use saved manual quote
            </Button>}
          </div>}
        </form>}
      </section>
      {roomRatesModal && !roomWorksheet && rooming}
      {requestQuote && (!roomWorksheet || !quoteEditorOpen) && roomFields(requestQuote)}
      {roomRateDialog && rooming && <Button size="sm" type="button" variant="tertiary" trailingIcon="chevron-right"
        data-room-rate-detail="rooming" onClick={() => setInspection({ title: "Rooms & travellers", rooming: true })}>
        Rooms &amp; travellers
      </Button>}
    </div>}
    {error && <p role="alert" className="o-costing-error">{error}</p>}
  </>;
  return roomRateDialog ? <div className="o-costing-editor q-costing-editor">
      {inspection ? <section className="o-costing-form costing-room-rate-inspection" aria-label={inspection.title}>
        <Button size="sm" type="button" variant="tertiary" leadingIcon="arrow-left" className="costing-room-rate-back" onClick={() => {
          const opener = "rooming" in inspection ? "rooming" : "charges";
          const dialog = inspectionTitle.current?.closest("[role=dialog]");
          confirmRoomRateExit?.(() => {
            setInspection(undefined);
            requestAnimationFrame(() => dialog?.querySelector<HTMLButtonElement>(`[data-room-rate-detail="${opener}"]`)?.focus());
          });
        }}>Back to room rates</Button>
        <h3 ref={inspectionTitle} tabIndex={-1}>{inspection.title}</h3>
        {"rooming" in inspection ? rooming : <SupplierChargePages items={inspection.items} title={inspection.title} />}
      </section> : content}
    </div>
    : ratesModal ? <div className={`o-costing-editor q-costing-editor ${roomRatesModal ? "costing-room-rates" : "costing-service-rates"}`} data-worksheet={compactQuote || undefined}
      data-direct-rates={directRates || undefined}>
      {content}
    </div>
    : <Panel id={q ? "proposal-service-costing" : undefined} className={q ? "o-costing-editor q-costing-editor" : "o-costing-editor"}>
      {header}
      {content}
    </Panel>;
}

function PackageEditor({ p, optionId, price, disabled, onPatch, onClose, initialMode, onBreakdown, onDirtyChange }: {
  p: OperationalProposal; optionId: string; price: CommercialPrice | null; disabled: boolean; onPatch: Patch; onClose: () => void;
  initialMode?: CommercialPrice["mode"];
  onBreakdown?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const q = isVariantQ();
  const r = isVariantR();
  const [mode, setMode] = useState<CommercialPrice["mode"]>(initialMode ?? price?.mode ?? "package");
  const [amount, setAmount] = useState<number | null>(price?.mode === "package" ? price.amount : null);
  const [markup, setMarkup] = useState(price?.mode === "markup" ? String(price.markupPercent) : q ? "" : "0");
  const flatMarkup = price?.mode === "markup" ? price.flatMarkup : undefined;
  const [flat, setFlat] = useState<number | null>(flatMarkup ?? null);
  const [fee, setFee] = useState<number | null>(price?.mode === "markup" ? price.serviceFee ?? null : null);
  const [discount, setDiscount] = useState<number | null>(price?.mode === "markup" ? price.discount ?? null : null);
  const [adjustment, setAdjustment] = useState(String(price?.mode === "markup" ? price.adjustment ?? "" : ""));
  const [tax, setTax] = useState(String(price?.taxPercent ?? p.pricing?.taxPercent ?? 0));
  const [gstBasis, setGstBasis] = useState(price?.mode === "package" ? price.gstBasis ?? "inclusive" : "inclusive");
  const [tcsMode, setTcsMode] = useState(price?.tcsPercent === undefined ? "default" : price.tcsPercent === 0 ? "none" : "custom");
  const [tcs, setTcs] = useState(price?.tcsPercent ? String(price.tcsPercent) : "");
  const [attempted, setAttempted] = useState(false);
  const [error, setError] = useState("");
  const [scaleBreakdown, setScaleBreakdown] = useState(false);
  const fields = onDirtyChange ? JSON.stringify([mode, amount, markup, flat, fee, discount, adjustment, tax, gstBasis, tcsMode, tcs, scaleBreakdown]) : "";
  const initialFields = useRef(fields);
  useEditorDirty(onDirtyChange, fields !== initialFields.current);
  const priceMethod = useRef<HTMLDivElement>(null);
  const taxValid = tax.trim() !== "" && Number.isFinite(Number(tax)) && Number(tax) >= 0 && Number(tax) <= 100;
  const tcsValid = !r || tcsMode !== "custom" || (tcs.trim() !== "" && Number.isFinite(Number(tcs)) && Number(tcs) > 0 && Number(tcs) <= 100);
  const tcsPercent = r ? tcsMode === "custom" ? Number(tcs) : tcsMode === "none" ? 0 : undefined : price?.tcsPercent;
  const markupValid = flatMarkup !== undefined ? flat !== null
    : markup.trim() !== "" && Number.isFinite(Number(markup)) && Number(markup) >= 0 && Number(markup) <= 100;
  const adjustmentValid = Number.isFinite(Number(adjustment));
  const next: CommercialPrice | null = !taxValid || !tcsValid ? null : mode === "package"
    ? amount === null ? null : { mode, amount, taxPercent: Number(tax), ...(r || (price?.mode === "package" && price.gstBasis) ? { gstBasis } : {}), ...(tcsPercent !== undefined && { tcsPercent }) }
    : markupValid && adjustmentValid
      ? { mode, markupPercent: flatMarkup === undefined ? Number(markup) : 0,
          ...(flatMarkup !== undefined && flat !== null && { flatMarkup: flat }),
          serviceFee: fee ?? 0, discount: discount ?? 0, adjustment: Number(adjustment), taxPercent: Number(tax), ...(tcsPercent !== undefined && { tcsPercent }) }
      : null;
  const defaultTcsRate = useMemo(() => r ? commercialSummary(p, optionId).defaultTcsRate : 0, [r, p, optionId]);
  const tcsOptions = [
    { value: "default", label: `Trip default (${defaultTcsRate}%)` },
    { value: "none", label: "No TCS" },
    { value: "custom", label: "Enter a rate" },
  ];
  let preview: Summary | undefined;
  let previewTcs: NonNullable<ReturnType<typeof priceBreakdownFor>>["tcs"];
  if (q && next && !disabled) {
    try {
      const priced = { ...p, ...setCommercialPrice(p, optionId, next) };
      preview = commercialSummary(priced, optionId);
      if (r && preview.tcsRate > 0) previewTcs = priceBreakdownFor(priced, optionId)?.tcs;
    } catch {
      // Save reports invalid combinations through the normal costing validation.
    }
  }
  const breakdown = q ? detailedSelling(p, optionId) : undefined;
  const detail = breakdown?.mode === "detailed" ? detailedSellingContext(p, optionId, breakdown) : undefined;
  const included = detail?.services.filter(({ optional }) => !optional) ?? [];
  const needsAlignment = Boolean(detail && preview?.preTaxTotal != null && preview.preTaxTotal !== detail.allocated);
  const canScale = needsAlignment && Boolean(detail?.allocated && included.every(({ id }) => breakdown?.charges[id]?.length)
    && (Boolean(onDirtyChange) || !hasUnsavedCustomerPricing(p.id, optionId)));
  const hasSamePrice = next && price && samePackagePrice(next, price, p.pricing?.taxPercent ?? 0);
  const canSave = !disabled && (!q || Boolean(next && (!hasSamePrice || (canScale && scaleBreakdown))));

  useEffect(() => {
    priceMethod.current?.querySelector<HTMLElement>("button, input")?.focus();
  }, []);

  const savePrice = (followBreakdown = false) => {
    setAttempted(true);
    if (!canSave || !next) return;
    try {
      const pricePatch = setCommercialPrice(p, optionId, next);
      const target = preview?.preTaxTotal;
      let patch = pricePatch;
      if (scaleBreakdown && canScale && target != null && breakdown) {
        const scaled = scaleIncludedCharges(breakdown, included.map(({ id }) => id), target);
        if (!scaled) throw new Error("Could not scale the selling lines. Review the customer breakdown.");
        patch = setDetailedSelling({ ...p, ...pricePatch }, optionId, scaled);
      }
      onPatch(patch, "Saved option selling price", false);
      if (followBreakdown && onBreakdown) onBreakdown();
      else onClose();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the selling price. Try again.");
    }
  };

  const markupField = flatMarkup !== undefined ? <MoneyField label="Flat markup" value={flat} disabled={disabled}
    onValueChange={setFlat} error={attempted && !markupValid ? "Enter a markup amount." : undefined} />
    : <TextField label="Markup" suffix="%" type="number" min={0} max={100} step="0.01" value={markup} disabled={disabled}
    hint={q && !r ? "Enter a percentage to calculate the customer price." : undefined}
    onValueChange={setMarkup} error={attempted && !markupValid ? "Enter 0 to 100%." : undefined} />;
  const adjustmentFields = <>
    <MoneyField label="Service fee" value={fee} onValueChange={setFee} optional disabled={disabled} />
    <MoneyField label="Discount" value={discount} onValueChange={setDiscount} optional disabled={disabled} />
    <TextField label="Adjustment" suffix="INR" type="number" step="0.01" value={adjustment} onValueChange={setAdjustment} optional disabled={disabled}
      error={attempted && !adjustmentValid ? "Enter a valid adjustment." : undefined} />
  </>;
  const gstField = <TextField label={r ? "GST rate" : "Customer tax"} suffix="%" type="number" min={0} max={100} step={r ? "0.01" : undefined}
    value={tax} disabled={disabled} onValueChange={setTax} error={attempted && !taxValid ? "Enter 0 to 100%." : undefined} />;

  return <form className="o-costing-form o-costing-package-editor" onSubmit={(event) => {
    event.preventDefault();
    savePrice();
  }} noValidate>
    <div ref={priceMethod}>
      <SelectField label="Pricing method" options={r ? rMethods : methods} value={mode} disabled={disabled}
        onValueChange={(value) => setMode(value === "markup" ? "markup" : "package")} />
    </div>
    {mode === "package" ? <MoneyField label={r ? gstBasis === "inclusive" ? "Price including GST" : "Price before GST" : "Final customer price"}
      hint={r ? "Enter the price before TCS." : "Enter the package total including applicable customer tax."} value={amount}
      required disabled={disabled} onValueChange={setAmount} error={attempted && amount === null ? "Enter the package total." : undefined} />
      : r ? <>{markupField}<details className="r-costing-disclosure"><summary>Fees, discount and adjustments</summary>
        <FormGrid columns={2}>{adjustmentFields}</FormGrid>
      </details></> : <FormGrid columns={2}>{markupField}{adjustmentFields}</FormGrid>}
    {r ? <FormGrid columns={2}>
      {gstField}
      {mode === "package" && <SelectField label="GST on fixed price" value={gstBasis} options={gstOptions} disabled={disabled}
        onValueChange={(value) => setGstBasis(value === "exclusive" ? "exclusive" : "inclusive")} />}
      <SelectField label="TCS" value={tcsMode} options={tcsOptions} disabled={disabled} onValueChange={setTcsMode} />
      {tcsMode === "custom" && <TextField label="TCS rate" suffix="%" type="number" min={0.01} max={100} step="0.01"
        value={tcs} disabled={disabled} onValueChange={setTcs}
        error={attempted && !tcsValid ? "Enter a rate above 0 and up to 100%." : undefined} />}
    </FormGrid> : gstField}
    {preview && <div className="q-costing-package-preview" aria-live="polite">
      <DescriptionList columns={r ? 2 : 3} items={r ? [
        { label: "Package total before TCS", value: money(preview.sellingTotal) },
        { label: "GST", value: money(preview.customerTax) },
        { label: `TCS (${preview.tcsRate}%)`, value: money(preview.tcsRate > 0 ? previewTcs?.amount ?? null : 0) },
        { label: "Total payable", value: money(preview.tcsRate > 0 ? previewTcs?.payable ?? null : preview.sellingTotal) },
      ] : [
        { label: "Proposed customer price", value: money(preview.sellingTotal) },
        { label: "Customer tax", value: money(preview.customerTax) },
        { label: includesIllustrativeCosts(preview) ? "Proposed margin using example costs" : "Proposed agency margin", value: money(preview.margin) },
      ]} />
    </div>}
    {needsAlignment && <div className="o-costing-form">
      {canScale && <Checkbox checked={scaleBreakdown} onCheckedChange={setScaleBreakdown}
        label="Scale included charges to match the new package subtotal"
        description="Keep the same proportions and traveller assignments. Optional extra prices stay as entered." />}
      {(!canScale || !scaleBreakdown) && <p className="o-costing-muted">
        Review the included amounts in the customer breakdown before sharing this price.
      </p>}
      {onBreakdown && (!canScale || !scaleBreakdown) && <div className="o-costing-form-actions">
        <Button type="button" size="sm" variant="tertiary" onClick={() => {
          if (hasSamePrice) onBreakdown();
          else savePrice(true);
        }}>{hasSamePrice ? "Edit customer breakdown" : "Save and edit customer breakdown"}</Button>
      </div>}
    </div>}
    {error && <p role="alert" className="o-costing-error">{error}</p>}
    <FormFooter sticky={false}>
      <Button type="button" variant="secondary" size="sm" onClick={onClose}>Cancel</Button>
      <Button type="submit" variant="primary" size="sm" disabled={!canSave}>Save selling price</Button>
    </FormFooter>
  </form>;
}

function PackagePricing({ p, summary, disabled, onPatch, children }: {
  p: OperationalProposal; summary: Summary; disabled: boolean; onPatch: Patch; children?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const editTrigger = useRef<HTMLButtonElement>(null);
  const ready = summary.required > 0 && summary.missing === 0;
  const includesExamples = includesIllustrativeCosts(summary);
  const close = () => {
    setEditing(false);
    requestAnimationFrame(() => editTrigger.current?.focus({ preventScroll: true }));
  };
  return <Panel title="Package pricing" padding="none">
    <div className="o-costing-final-price">
      <span>Final customer price</span>
      {summary.sellingTotal === null ? <strong>Pending</strong> : <Money size="xl" value={summary.sellingTotal} />}
    </div>
    <DescriptionList columns={1} items={[
      { label: includesExamples ? "Supplier cost including examples" : ready ? "Total supplier cost" : "Cost recorded so far", value: summary.costed ? <Money value={summary.supplierTotal} /> : "Pending" },
      { label: "Customer tax", value: money(summary.customerTax) },
      { label: includesExamples ? "Agency margin using example costs" : "Agency margin", value: money(summary.margin) },
    ]} />
    {children || <div className="o-costing-package-action">
      {!ready && <p className="o-costing-muted">{summary.required > 0
        ? "Finish costing the required services to set a selling price." : "Add a required service to price this option."}</p>}
      {!editing && <Button size="sm" variant="primary" ref={editTrigger} disabled={!ready || disabled}
        onClick={() => setEditing(true)}>{summary.price ? "Edit selling price" : "Set selling price"}</Button>}
      {editing && <PackageEditor p={p} optionId={summary.optionId} price={summary.price}
        disabled={disabled || !ready} onPatch={onPatch} onClose={close} />}
    </div>}
  </Panel>;
}

function RPackagePricing({ summary, optionName, price, payable, children }: {
  summary: Summary;
  optionName: string;
  price: ReturnType<typeof priceBreakdownFor>;
  payable: number | null;
  children: ReactNode;
}) {
  const breakdown = price?.status === "ready" ? price : undefined;
  const tcs = breakdown?.tcs;
  const displayPrice = payable ?? summary.sellingTotal;
  return <Panel title="Customer price" meta={optionName} padding="none">
    <div className="o-costing-final-price">
      <span>{payable === null && summary.sellingTotal !== null ? "Package total before TCS" : "Total payable"}</span>
      {displayPrice === null ? <strong>Pending</strong> : <Money size="xl" value={displayPrice} />}
    </div>
    {summary.costed > 0 && <ItemList items={[
      { id: "supplier", label: summary.missing ? "Supplier cost recorded" : "Supplier cost", value: money(summary.supplierTotal) },
      ...(summary.sellingTotal === null ? [] : [
        { id: "selling", label: "Selling price before GST", value: money(summary.preTaxTotal) },
        { id: "gst", label: `GST (${summary.taxPercent}%)`, value: money(summary.customerTax) },
        { id: "tcs", label: `TCS (${summary.tcsRate}%)`, value: money(summary.tcsRate ? tcs?.amount ?? null : 0) },
      ]),
    ]} />}
    {children}
  </Panel>;
}

function RowStatus({ row, showAmount = true }: { row: CostRow; showAmount?: boolean }) {
  const r = isVariantR();
  return <span className="o-costing-row-status">
    <StatusChip tone={row.supplierCost === null ? "warning" : "success"} size="sm">
      {row.supplierCost === null ? r ? row.quoteExpired
        ? isVariantS() || row.manual?.origin === "agency-data" ? "Cost expired" : "Quote expired"
        : "Needs cost" : "Needs pricing" : r ? "Cost recorded" : "Costed"}
    </StatusChip>
    {showAmount && row.supplierCost !== null && <Money value={row.supplierCost} />}
  </span>;
}

export function OCosting({ p, supply, disabled, initialServiceId, onPatch, onItinerary, directCosting, worksheet, compactWorksheet, headerActions, onEditJourneyService, onAddAnotherStay, onDirtyChange, roomRateNavigationGuard }: OCostingProps) {
  const { tier, setSelected } = useStaffOptions(p);
  const tiers = tiersOf(p);
  const summary = commercialSummary(p, tier.id);
  const includesExamples = includesIllustrativeCosts(summary);
  const [scope, setScope] = useState("all");
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState<{ optionId: string; serviceId: string; pane: CostingPane; quoteEditorOpen: boolean; markupOpen?: boolean }>(
    { optionId: tier.id, serviceId: initialServiceId ?? "", pane: "supplier", quoteEditorOpen: false });
  const [workspace, setWorkspace] = useState<"costing" | "customer" | "payments" | "package">("costing");
  const [customerService, setCustomerService] = useState<string>();
  const [priceDetailsOpen, setPriceDetailsOpen] = useState(false);
  const [roomRateDirty, setRoomRateDirty] = useState(false);
  const [canSaveRooms, setCanSaveRooms] = useState(false);
  const [discardRoomRate, setDiscardRoomRate] = useState<() => void>();
  const roomRateReturnFocus = useRef<HTMLElement | null>(null);
  const roomRateFormId = useId();
  const roomsFormId = useId();
  const customerPriceFormId = useId();
  const roomingSectionId = useId();
  const [worksheetCategory, setWorksheetCategory] = useState<CostCategory>(initialServiceId ? "all" : "accommodation");
  const detailed = isVariantP();
  const q = isVariantQ();
  const r = isVariantR();
  const s = isVariantS();
  const t = isVariantT();
  const searchInput = useRef<HTMLInputElement>(null);
  const opener = useRef<HTMLButtonElement | null>(null);
  const workspaceBack = useRef<HTMLButtonElement>(null);
  const customerWorkspace = useRef<HTMLButtonElement>(null);
  const paymentWorkspace = useRef<HTMLButtonElement>(null);
  const packageWorkspace = useRef<HTMLButtonElement>(null);
  const summaryRegion = useRef<HTMLDivElement>(null);
  const worksheetOpener = useRef<HTMLButtonElement | null>(null);
  const optionControlRef = useRef<HTMLDivElement>(null);
  const focusCostingOption = useRef(false);
  useLayoutEffect(() => {
    if (!focusCostingOption.current) return;
    focusCostingOption.current = false;
    optionControlRef.current?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')?.focus({ preventScroll: true });
  }, [tier.id]);
  const active = editing.optionId === tier.id ? summary.services.find(({ service }) =>
    service.id === editing.serviceId && !(onEditJourneyService && journeyPricingTab(service.type))) : undefined;
  const manualStayRates = Boolean(worksheet && isVariantAG());
  const useInlineRoomRates = manualStayRates && isVariantAI();
  const manualRoomRates = manualStayRates && active?.service.type === "Stay";
  const roomRateDialog = manualRoomRates && !useInlineRoomRates;
  const roomRatesModal = manualRoomRates && useInlineRoomRates;
  const useServiceRatesModal = Boolean(worksheet && compactWorksheet && isVariantAK());
  const serviceRatesModal = Boolean(useServiceRatesModal && active && !manualRoomRates);
  const ratesModal = roomRatesModal || serviceRatesModal;
  const directRoomRates = roomRatesModal && isVariantAK();
  const directRates = directRoomRates || serviceRatesModal;
  const quoteEditorOpen = editing.quoteEditorOpen || (directRates && editing.pane === "supplier" && !disabled);
  if ((useInlineRoomRates || useServiceRatesModal) && editing.optionId !== tier.id) {
    setEditing({ optionId: tier.id, serviceId: "", pane: "supplier", quoteEditorOpen: false });
  }
  const onRoomRateDirtyChange = useCallback((dirty: boolean) => {
    setRoomRateDirty(dirty);
    onDirtyChange?.(dirty);
  }, [onDirtyChange]);
  const presentation = q ? customerPricePresentation(p, tier.id) : undefined;
  const query = search.trim().toLowerCase();
  const visible = summary.services.filter((row) => {
    const match = scope === "all" || (scope === "missing" && row.supplierCost === null) || (scope === "costed" && row.supplierCost !== null);
    return match && [row.service.title, row.supplier, row.service.vendorName].some((value) => value?.toLowerCase().includes(query));
  });
  const status = statuses[summary.state];
  const ready = summary.required > 0 && summary.missing === 0;
  const rPrice = useMemo(() => r && summary.sellingTotal !== null ? priceBreakdownFor(p, tier.id) : undefined,
    [r, p, tier.id, summary.sellingTotal]);
  const rPayable = rPrice?.tcs?.payable ?? (summary.tcsRate > 0 ? null : summary.sellingTotal);
  const roomingIssues = useMemo(() => r ? costingStayCoverageIssues(p, tier.id) : [], [r, p, tier.id]);
  const tripDetails = p.l;
  const billing = r ? billingOf(p) : "lead";
  const rScopeOptions = r ? [
    { value: "all", label: "All services" },
    { value: "missing", label: `Needs cost (${summary.services.filter(({ supplierCost }) => supplierCost === null).length})` },
    { value: "costed", label: "Cost recorded" },
  ] : scopeOptions;
  const selectService = (serviceId: string, pane: CostingPane = "supplier", enterCost = false) => setEditing((current) => ({
    optionId: tier.id, serviceId, pane,
    quoteEditorOpen: enterCost || (pane === "request" && current.optionId === tier.id && current.serviceId === serviceId && current.quoteEditorOpen),
  }));
  const pickOption = (id: string) => {
    selectService("");
    setSelected(id);
  };
  const openWorkspace = (next: typeof workspace, serviceId?: string) => {
    selectService("");
    setWorkspace(next);
    setCustomerService(serviceId);
    const target = next !== "costing" ? workspaceBack : workspace === "customer" ? customerWorkspace
      : workspace === "package" ? packageWorkspace : paymentWorkspace;
    requestAnimationFrame(() => {
      const preferred = target.current;
      (preferred?.getClientRects().length ? preferred : searchInput.current ?? summaryRegion.current
        ?? (worksheet ? document.querySelector<HTMLElement>(".costing-sheet-price-tools summary") : null))?.focus();
    });
  };
  const closeEditor = () => {
    const trigger = worksheetOpener.current;
    worksheetOpener.current = null;
    selectService("");
    requestAnimationFrame(() => {
      if (worksheet && trigger?.isConnected && trigger.getClientRects().length) {
        trigger.focus();
        return;
      }
      if (worksheet && active) {
        const { id, title } = active.service;
        (document.querySelector<HTMLButtonElement>(`[data-cost-details="${CSS.escape(id)}"], [data-rate-trigger="${CSS.escape(id)}"]`)
          ?? document.querySelector<HTMLButtonElement>(`.costing-sheet [aria-label="${CSS.escape(`Actions for ${title}`)}"]`)
          ?? document.querySelector<HTMLButtonElement>('.costing-sheet [role="tab"][aria-selected="true"]'))?.focus();
        return;
      }
      const listTrigger = opener.current?.isConnected ? opener.current : searchInput.current;
      listTrigger?.focus();
    });
  };
  const confirmRoomRateExit = (next: () => void) => {
    if (!roomRateDirty) {
      next();
      return;
    }
    if (ratesModal) roomRateReturnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setDiscardRoomRate(() => next);
  };
  const keepEditingRoomRates = () => {
    setDiscardRoomRate(undefined);
    requestAnimationFrame(() => roomRateReturnFocus.current?.focus({ preventScroll: true }));
  };
  const closeRoomRate = () => confirmRoomRateExit(closeEditor);
  useLayoutEffect(() => {
    if (!ratesModal || !roomRateNavigationGuard) return;
    roomRateNavigationGuard.current = (next) => confirmRoomRateExit(() => {
      worksheetOpener.current = null;
      selectService("");
      next();
    });
    return () => { roomRateNavigationGuard.current = null; };
  });
  const editor = active && <ServiceEditor key={`${tier.id}-${active.service.id}${r ? `-${commercialServiceSignature(p, active.service.id)}` : ""}`} p={p}
    supply={supply}
    row={active} optionId={tier.id} disabled={disabled} directCosting={directCosting} onPatch={onPatch} onClose={closeEditor}
    roomRateDialog={roomRateDialog} roomRatesModal={roomRatesModal} serviceRatesModal={serviceRatesModal}
    quoteFormId={ratesModal ? roomRateFormId : undefined} roomingSectionId={ratesModal ? roomingSectionId : undefined}
    roomsFooter={directRoomRates ? { formId: roomsFormId, onSaveAvailabilityChange: setCanSaveRooms } : undefined}
    inlinePricing={directRates ? { formId: customerPriceFormId, markupOpen: Boolean(editing.markupOpen),
      setMarkupOpen: (markupOpen) => setEditing((current) => ({ ...current, markupOpen })) } : undefined}
    confirmRoomRateExit={manualRoomRates || ratesModal ? confirmRoomRateExit : undefined}
    pane={editing.pane} onPaneChange={(pane) => setEditing((current) => ({ ...current, pane, markupOpen: false }))}
    quoteEditorOpen={quoteEditorOpen} setQuoteEditorOpen={(quoteEditorOpen) => setEditing((current) => ({ ...current, quoteEditorOpen }))}
    onAddAnotherStay={onAddAnotherStay && !disabled && !roomRatesModal ? () => {
      if (serviceRatesModal) {
        confirmRoomRateExit(() => {
          worksheetOpener.current = null;
          selectService("");
          onAddAnotherStay(active.service.id);
        });
        return;
      }
      if (manualRoomRates) selectService("");
      onAddAnotherStay(active.service.id);
    } : undefined}
    onBreakdown={() => openWorkspace("customer", active.service.id)} onOpenService={selectService}
    onDirtyChange={manualRoomRates || ratesModal ? onRoomRateDirtyChange : onDirtyChange} />;

  const rows = (group: (typeof groups)[number]): ReactNode => {
    const selected = visible.filter(({ service }) => groupOf(service) === group);
    if (!selected.length) return null;
    const actionLabel = disabled ? "View costing" : "Edit costing";
    const title = (directCosting || onEditJourneyService) && group.types.includes("Stay") ? "Hotels" : group.title;
    return <section key={group.title} className="o-costing-service-group" aria-label={title}>
      <h3><Icon name={group.icon} size="sm" /> {title}</h3>
      {r ? <ItemList items={selected.map((row) => {
        const journeyTab = onEditJourneyService && journeyPricingTab(row.service.type);
        const journeyLabel = row.supplierCost === null ? "Enter cost" : "Edit cost";
        const activeRow = active?.service.id === row.service.id;
        const costOpen = activeRow && editing.pane === "supplier" && (disabled || editing.quoteEditorOpen);
        const requesting = activeRow && editing.pane === "request";
        const hasCost = directCosting ? row.supplierCost !== null : row.manual && !row.missingTransportCoverage;
        const label = disabled ? "View cost" : hasCost ? "Edit cost" : "Enter cost";
        const coveredBy = s && row.supplierCost === 0
          && (t ? row.manual?.coveredByServiceId : row.service.sellingPackage?.coveredBy);
        const bundledWith = coveredBy && summary.services.find(({ service }) => service.id === coveredBy)?.service.title;
        const source = bundledWith ? `Included with ${bundledWith}`
          : s || !row.manual ? "" : row.manual.origin === "agency-data" ? "Agency data" : "Vendor quote";
        const supplier = s && row.manual?.origin === "agency-data" && row.supplier === "Agency data" ? "" : row.supplier;
        return {
          id: row.service.id,
          label: disabled || journeyTab ? row.service.title : <Button variant="link" type="button" className="r-costing-service-link"
            aria-label={`View supplier details for ${row.service.title}`} onClick={(event) => {
              opener.current = event.currentTarget;
              selectService(row.service.id);
            }}>{row.service.title}</Button>,
          meta: [contextOf(row), row.supplierCost !== null && source,
            !bundledWith && row.supplierCost !== null && supplier !== source && supplier].filter(Boolean).join(" · "),
          value: row.supplierCost === null ? row.required || row.quoteExpired
            ? <span className="r-costing-missing" data-expired={row.quoteExpired || undefined}>
              {row.quoteExpired ? s || row.manual?.origin === "agency-data" ? "Cost expired" : "Quote expired" : "Needs cost"}
            </span> : "—" : money(row.supplierCost),
          action: journeyTab ? !disabled && <Button variant="secondary" size="sm" type="button"
            aria-label={`${journeyLabel} for ${row.service.title} in ${journeyTab}`}
            onClick={() => onEditJourneyService?.(row.service.id)}>{journeyLabel} in {journeyTab}</Button> : <span className="r-costing-row-actions">
            <Button variant={s && !costOpen && label === "Edit cost" ? "brand" : "secondary"} size="sm" type="button" aria-label={`${costOpen ? "Close costing" : label} for ${row.service.title}`}
              aria-expanded={costOpen} aria-controls={costOpen ? "proposal-service-costing" : undefined} onClick={(event) => {
                opener.current = event.currentTarget;
                if (costOpen) closeEditor();
                else selectService(row.service.id, "supplier", !disabled);
              }}>{costOpen ? "Close cost" : label}</Button>
            {!disabled && !directCosting && <Button variant={s ? "secondary" : "tertiary"} size="sm" type="button" aria-label={`Request quote for ${row.service.title}`}
              aria-expanded={requesting} aria-controls={requesting ? "proposal-service-costing" : undefined} onClick={(event) => {
                opener.current = event.currentTarget;
                if (requesting) closeEditor();
                else selectService(row.service.id, "request");
              }}>Request quote</Button>}
          </span>,
        };
      })} /> : q ? <ul className="q-costing-cards" role="list">{selected.map((row) => {
        const { service } = row;
        const isActive = Boolean(active && active.service.id === service.id);
        return <li className="q-costing-card" key={service.id} data-current={isActive || undefined}>
          {isActive ? <Icon name={group.icon} aria-hidden="true" size="sm" /> : <CostingPhoto service={service} />}
          <div className="q-costing-card-content">
            <h4>{service.title}</h4>
            {!isActive && <p>{contextOf(row)}</p>}
            {!isActive && (row.supplier || row.source) && <p>{isIllustrativeCost(row) ? "Example quote" : [row.supplier, sourceLabel(row.source)].filter(Boolean).join(" · ")}</p>}
          </div>
          <div className="q-costing-card-controls">
            {!isActive && <RowStatus row={row} />}
            <span className="q-costing-card-action"><Button type="button" variant={isActive ? "secondary" : "tertiary"} size="sm"
              aria-label={isActive ? `Close costing for ${service.title}` : `${actionLabel} for ${service.title}`} aria-expanded={isActive} aria-controls={isActive ? "proposal-service-costing" : undefined}
              onClick={(event) => {
                opener.current = event.currentTarget;
                if (isActive) closeEditor();
                else selectService(service.id);
              }}>{isActive ? disabled ? "Viewing" : "Editing" : actionLabel}</Button></span>
          </div>
        </li>;
      })}</ul> : <ItemList items={selected.map((row) => ({
        id: row.service.id,
        label: row.service.title,
        meta: <>
          {[contextOf(row), row.supplier || "Supplier pending", sourceLabel(row.source)].filter(Boolean).join(" · ")}
          <span className="o-costing-narrow-status"><RowStatus row={row} /></span>
        </>,
        value: <span className="o-costing-wide-status"><RowStatus row={row} /></span>,
        action: <Button type="button" variant="tertiary" size="sm" disabled={disabled && !row.source}
          aria-label={`${actionLabel} for ${row.service.title}`} onClick={(event) => {
            opener.current = event.currentTarget;
            selectService(row.service.id);
          }}>{actionLabel}</Button>,
      }))} />}
    </section>;
  };

  if (worksheet && workspace === "costing") {
    const discardConfirmation = <ConfirmDialog open={Boolean(discardRoomRate)}
      onOpenChange={(open) => { if (!open) setDiscardRoomRate(undefined); }} title="Discard room rate changes?"
      description="The changes in this editor have not been saved."
      cancelLabel="Keep editing" confirmLabel="Discard changes"
      onConfirm={() => { setDiscardRoomRate(undefined); discardRoomRate?.(); }} />;
    if (editor && !manualRoomRates && !serviceRatesModal) return <section className="o-costing q-costing r-costing costing-sheet-service-editor" aria-label="Proposal service costing">
      <div className={headerActions ? "o-costing-head" : undefined}>
        <Button size="sm" variant="tertiary" leadingIcon="arrow-left" onClick={closeEditor}>Back to costing sheet</Button>
        {headerActions && <div className="costing-sheet-heading-actions">{headerActions}</div>}
      </div>
      {editor}
    </section>;
    return <>
      <CostingWorksheet key={tier.id} proposal={p} summary={summary} compact={compactWorksheet} roomRatesInDialog={manualStayRates}
        serviceRatesInDialog={useServiceRatesModal}
        category={worksheetCategory} onCategoryChange={setWorksheetCategory} disabled={disabled} headerActions={headerActions}
        options={isVariantAL() ? tiers : undefined} optionControlRef={optionControlRef}
        onOptionChange={(id) => confirmRoomRateExit(() => {
          focusCostingOption.current = true;
          pickOption(id);
        })}
        onOpenService={(id, editCost, trigger) => {
          worksheetOpener.current = useServiceRatesModal ? trigger ?? null : null;
          selectService(id, "supplier", Boolean(editCost && !disabled));
        }}
        onAddAnotherStay={useInlineRoomRates ? onAddAnotherStay : undefined}
        onOpenWorkspace={openWorkspace} onPatch={onPatch} onDirtyChange={onDirtyChange} onItinerary={onItinerary}
        packageButton={packageWorkspace} customerButton={customerWorkspace} paymentButton={paymentWorkspace} />
      {ratesModal && active && <Modal open title={serviceRatesModal ? serviceRateTitle(active.service) : "Room rates"}
        size={serviceRatesModal && isVariantAL() && isTransport(active.service) ? "md" : serviceRatesModal || isVariantAJ() ? "lg" : "form"}
        {...(serviceRatesModal ? { description: active.service.title } : { "aria-describedby": undefined })}
        onOpenChange={(open) => {
          if (open) return;
          if (discardRoomRate) keepEditingRoomRates();
          else closeRoomRate();
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        footer={discardRoomRate ? <FormFooter sticky={false} start={<strong role="alert">Discard unsaved changes?</strong>}>
          <Button type="button" size="sm" variant="secondary" autoFocus onClick={keepEditingRoomRates}>Keep editing</Button>
          <Button type="button" size="sm" variant="danger" onClick={() => {
            setDiscardRoomRate(undefined);
            discardRoomRate();
          }}>Discard changes</Button>
        </FormFooter> : quoteEditorOpen && editing.pane === "supplier" ? <Button type="submit" form={roomRateFormId}
          size="sm" variant="primary" disabled={disabled}>Save cost</Button>
          : directRoomRates && editing.pane === "rooms" && p.l?.travellers.length ? <>
            <Button type="reset" form={roomsFormId} size="sm" variant="secondary">Cancel</Button>
            <Button type="submit" form={roomsFormId} size="sm" variant="primary" disabled={disabled || !canSaveRooms}>Save rooms</Button>
          </> : directRates && editing.pane === "selling" && !editing.markupOpen ? <>
            {roomRateDirty && <Button type="reset" form={customerPriceFormId} size="sm" variant="secondary" disabled={disabled}>Discard edits</Button>}
            <Button type="submit" form={customerPriceFormId} size="sm" variant="primary" disabled={disabled || !roomRateDirty}>Save customer pricing</Button>
          </> : undefined}>
        <div className="o-costing q-costing r-costing costing-room-rate-modal-body" inert={Boolean(discardRoomRate)}>{editor}</div>
      </Modal>}
      {roomRateDialog && active && <>
        <Modal open title="Room rates" description={roomRateDescription(active, tier.name)}
          onOpenChange={(open) => { if (!open) closeRoomRate(); }}
          footer={<Button type="button" variant="secondary" onClick={closeRoomRate}>Done</Button>}>
          <div className="o-costing q-costing r-costing costing-stay-rate-dialog">{editor}</div>
        </Modal>
        {discardConfirmation}
      </>}
    </>;
  }

  return <section className={r ? "o-costing q-costing r-costing" : q ? "o-costing q-costing" : "o-costing"} aria-label="Proposal costing">
    {(!q || workspace !== "costing") && <header className="o-costing-head">
      {workspace === "costing"
        ? <div>
          <h2>Costing</h2>
          {!q && <p className="o-costing-muted">Record supplier costs and set the package price for each option.</p>}
          {detailed && !q && <nav className="o-costing-tools" aria-label="Customer pricing tools">
            <Button ref={customerWorkspace} size="sm" variant="tertiary" leadingIcon="file-check" onClick={() => openWorkspace("customer")}>
              {disabled ? "View breakdown" : "Edit breakdown"}
            </Button>
            <Button ref={paymentWorkspace} size="sm" variant="tertiary" leadingIcon="calendar" onClick={() => openWorkspace("payments")}>
              {disabled ? "View schedule" : "Edit schedule"}
            </Button>
          </nav>}
        </div>
        : <Button ref={workspaceBack} variant="tertiary" leadingIcon="arrow-left" size="sm"
          onClick={() => openWorkspace("costing")}>Back to costing</Button>}
      {!q && tiers.length > 1 && <SelectField label="Proposal option" options={tiers.map(({ id, name }) => ({ value: id, label: name }))}
        value={tier.id} onValueChange={pickOption} />}
      {headerActions && <div className="costing-sheet-heading-actions">{headerActions}</div>}
    </header>}
    {q && workspace === "costing" && !active && <span className="q-costing-rail-jump">
      {r ? <span className="r-costing-mobile-price">
        <Button size="sm" variant="tertiary" leadingIcon="wallet" onClick={() => summaryRegion.current?.focus()}>Customer price</Button>
        {rPayable !== null && <Money value={rPayable} />}
      </span> : <Button size="sm" variant="tertiary" leadingIcon="wallet" onClick={() => packageWorkspace.current?.focus()}>Package pricing</Button>}
    </span>}
    {!q && workspace === "costing" && <Panel className="o-costing-progress">
      <div className="o-costing-progress-row">
        <div className="o-costing-option">
          <span className="o-costing-option-icon"><Icon name="wallet" /></span>
          <div><h3>{tier.name}</h3>
            {/* paryatech-ignore-next-line status-chip-domain -- The DS has no proposal costing lifecycle domain. */}
            <StatusChip tone={status.tone} size="sm">{status.label}</StatusChip>
          </div>
        </div>
        <div className="o-costing-meter">
          {summary.required > 0
            ? <Meter className="o-costing-meter-widget" value={summary.costed} max={summary.required} tone={summary.missing ? "primary" : "success"}
                label="Required services costed" valueText={`${summary.costed} of ${summary.required}`} />
            : <span className="o-costing-muted">No required services yet</span>}
          {summary.missing > 0 && <p className="o-costing-muted">{plural(summary.missing, "service")} {summary.missing === 1 ? "needs" : "need"} pricing</p>}
        </div>
      </div>
    </Panel>}
    {detailed && workspace !== "costing" && <>
      {workspace === "customer" && <DetailedSellingEditor key={`${tier.id}-${customerService ?? "all"}`}
        proposal={p} optionId={tier.id} optionName={tier.name} disabled={disabled} onPatch={onPatch} initialServiceId={customerService} onDirtyChange={onDirtyChange} />}
      {workspace === "package" && <Panel title={r ? "Selling price" : "Package price and margin"} meta={r ? tier.name : undefined}
        className={r ? "r-costing-price-editor" : undefined}>
        {(!r || disabled || !ready) && <DescriptionList columns={2} items={[
          { label: includesExamples ? "Supplier cost including examples"
            : ready ? "Total supplier cost" : "Cost recorded so far", value: money(summary.costed ? summary.supplierTotal : null) },
          { label: r ? "Package total before TCS" : "Current customer price", value: money(summary.sellingTotal) },
          { label: r ? "GST" : "Customer tax", value: money(summary.customerTax) },
          { label: includesExamples ? "Agency margin using example costs" : "Agency margin", value: money(summary.margin) },
        ]} />}
        {!ready && <p className="o-costing-muted">Finish costing the required services to {r ? "set the selling price" : "set the package margin"}.</p>}
        {ready && !disabled && <PackageEditor p={p} optionId={summary.optionId} price={summary.price}
          key={summary.optionId} disabled={disabled} onPatch={onPatch} onClose={() => openWorkspace("costing")} initialMode={r ? undefined : "markup"}
          onBreakdown={() => openWorkspace("customer")} onDirtyChange={onDirtyChange} />}
      </Panel>}
      {workspace === "payments" && <>
          {r && tripDetails && familiesOf(p).length > 1 && <Panel title="Billing" className="r-costing-price-editor">
            <div className="o-costing-form">
              <SelectField label="Who pays" hint="Applies to every option on this proposal." options={[
                { value: "lead", label: "Lead traveller" },
                { value: "per-family", label: "Each family" },
              ]} value={billing} disabled={disabled} onValueChange={(value) => onPatch({
                l: { ...tripDetails, billing: value === "per-family" ? "per-family" : "lead" },
              }, "Updated who pays for the trip", false)} />
              {billing === "per-family" && presentation?.label === "Package total" && <div className="o-costing-form-actions">
                <p className="o-costing-muted">A package total has one payer. Set up a detailed breakdown to bill each family.</p>
                <Button size="sm" variant="tertiary" onClick={() => openWorkspace("customer")}>{disabled ? "View breakdown" : "Edit breakdown"}</Button>
              </div>}
            </div>
          </Panel>}
          {!r && <p className="o-costing-muted">The customer proposal uses these due dates. Edit cancellation and refund rules in Inclusions &amp; terms.</p>}
          <PaymentScheduleEditor key={tier.id} proposal={p} tier={tier} plan={paymentPlanFor(p, tier.id)} disabled={disabled}
            onSave={(tiers, event) => onPatch({ tiers }, event, false)} familyShares={false} />
        </>}
    </>}
    {workspace === "costing" && !q && editor}
    {workspace === "costing" && <div className="o-costing-columns" data-q-editor={q && active ? "" : undefined}>
      <div className="o-costing-lines">
        <Panel title="Service costs" meta={r && summary.services.length ? summary.missing && !query && scope === "all"
          ? `${summary.missing} required ${summary.missing === 1 ? "cost" : "costs"} missing`
          : plural(visible.length, "service") : undefined} padding="none">
          {summary.services.length > 0 && <div className="o-costing-filters">
            <SearchField ref={searchInput} placeholder="Search services" value={search} onValueChange={setSearch} shortcut="" />
            <SelectField label="Pricing status" options={rScopeOptions} value={scope} onValueChange={setScope} />
          </div>}
          {roomingIssues.length > 0 && <details className="r-costing-disclosure r-costing-rooming-review">
            <summary>{plural(roomingIssues.length, "room assignment issue")}</summary>
            <p className="o-costing-muted">Open a stay to edit Rooms &amp; travellers.</p>
            <ul>{roomingIssues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
            <Button size="sm" variant="tertiary" onClick={onItinerary}>Open itinerary</Button>
          </details>}
          {visible.length ? [...groups, fallbackGroup].map(rows) : summary.services.length
            ? <EmptyState size="sm" variant="no-results" title="No matching services" action={<Button size="sm" onClick={() => {
                setSearch("");
                setScope("all");
                searchInput.current?.focus();
              }}>Clear filters</Button>} />
            : <EmptyState size="sm" icon="route" title="No costable services yet" description="Add a stay, transfer or other service in Itinerary."
                action={<Button size="sm" variant="secondary" onClick={onItinerary}>Open itinerary</Button>} />}
        </Panel>
      </div>
      <div className="o-costing-rail">
        {q && active ? editor : <>
        {r ? <div ref={summaryRegion} tabIndex={-1} className="r-costing-price-region" role="group" aria-label={`Customer price for ${tier.name}`}>
          <RPackagePricing summary={summary} price={rPrice} payable={rPayable} optionName={tier.name}>
            <div className="r-costing-selling-action">
              {!ready && <p className="o-costing-muted">{summary.required > 0
                ? s ? "Enter the required costs to set a selling price."
                  : "Enter the required costs from agency data or vendor quotes to set a selling price."
                : "Add a required service to price this option."}</p>}
              <Button ref={packageWorkspace} size="sm" variant="primary" disabled={!ready}
                onClick={() => openWorkspace("package")}>
                {disabled ? "View selling price" : summary.price ? "Edit selling price" : "Set selling price"}
              </Button>
              {summary.sellingTotal !== null && presentation?.issue && <p className="o-costing-muted" role="status">Review the customer breakdown to finish pricing.</p>}
            </div>
            <details className="r-costing-disclosure r-costing-price-details" open={priceDetailsOpen} onToggle={(event) => setPriceDetailsOpen(event.currentTarget.open)}>
              <summary>Price details</summary>
              <ItemList items={[
                { id: "margin", label: "Agency margin", value: money(summary.margin) },
                ...(billing === "per-family" && rPrice?.familyShares ? rPrice.familyShares.map(({ familyId, total }) => ({
                  id: `family-${familyId}`, label: rPrice.families?.find(({ id }) => id === familyId)?.name ?? "Family", meta: "Family payable",
                  value: money(total + (rPrice.tcsByFamily?.[familyId] ?? 0)),
                })) : []),
                {
                  id: "presentation", label: "Customer breakdown",
                  meta: billing === "per-family" && presentation?.label === "Package total"
                    ? "One payer for a package total. Use a detailed breakdown for separate family totals."
                    : presentation?.label,
                  action: <Button ref={customerWorkspace} size="sm" variant="tertiary"
                    aria-label={disabled ? "View customer breakdown" : "Edit customer breakdown"}
                    onClick={() => openWorkspace("customer")}>{disabled ? "View" : "Edit"}</Button>,
                },
                {
                  id: "payments", label: "Payment schedule",
                  meta: tier.schedule.source === "agency-default" ? "Agency default" : "Custom schedule",
                  action: <Button ref={paymentWorkspace} size="sm" variant="tertiary"
                    aria-label={disabled ? "View payment schedule" : "Edit payment schedule"}
                    onClick={() => openWorkspace("payments")}>{disabled ? "View" : "Edit"}</Button>,
                },
              ]} />
            </details>
          </RPackagePricing>
        </div> : <PackagePricing key={tier.id} p={p} summary={summary} disabled={disabled} onPatch={onPatch}>
          {q && presentation && <>
          <div className="o-costing-package-action q-costing-package-action">
            <Button ref={packageWorkspace} size="sm" variant="secondary" leadingIcon="percent" onClick={() => openWorkspace("package")}>
              {disabled ? "View package margin" : "Set package margin"}
            </Button>
          </div>
          <ItemList items={[
            {
              id: "price-presentation", label: "Customer price presentation",
              meta: <>{presentation.label}{presentation.issue && <p className="o-costing-muted">{presentation.issue}</p>}</>,
              action: <Button ref={customerWorkspace} size="sm" variant="tertiary"
                onClick={() => openWorkspace("customer")}>{disabled ? "View breakdown" : "Edit breakdown"}</Button>,
            },
            {
              id: "payments", label: "Payment schedule",
              meta: tier.schedule.source === "agency-default" ? "Agency default" : "Custom schedule",
              action: <Button ref={paymentWorkspace} size="sm" variant="tertiary"
                onClick={() => openWorkspace("payments")}>{disabled ? "View schedule" : "Edit schedule"}</Button>,
            },
          ]} />
          </>}
        </PackagePricing>}
        {detailed && !q && <>
          <CustomerPresentation proposal={p} optionId={tier.id} />
          <Panel title="Payment schedule">
            <p className="o-costing-muted">{tier.schedule.source === "agency-default" ? "Agency default" : "Custom schedule"}</p>
          </Panel>
        </>}
        {!q && <p className="o-costing-muted">Customer versions include eligible priced options.</p>}
        </>}
      </div>
    </div>}
  </section>;
}

function customerPricePresentation(proposal: OperationalProposal, optionId: string) {
  const { mode } = detailedSelling(proposal, optionId);
  const issue = mode === "detailed" ? detailedSellingContext(proposal, optionId).issues[0] : undefined;
  return { label: mode === "detailed" ? "Detailed breakdown" : "Package total", issue };
}

function CustomerPresentation({ proposal, optionId }: { proposal: OperationalProposal; optionId: string }) {
  const { label, issue } = customerPricePresentation(proposal, optionId);
  return <Panel title="Customer price presentation">
    <p className="o-costing-muted">{label}</p>
    {issue && <p className="o-costing-muted">{issue}</p>}
  </Panel>;
}
