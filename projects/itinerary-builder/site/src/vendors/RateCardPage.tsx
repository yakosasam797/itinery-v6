import { useRef, useState } from "react";
import {
  Button,
  DateText,
  Icon,
  IconText,
  IdChip,
  RecordHeader,
  RecordPageTemplate,
  StatusChip,
  TabBar,
  TextLink,
  Tooltip,
  toast,
} from "@paryatech/ui";
import {
  getRateCard,
  listRateCards,
  rateCardStatus,
  saveRateCard,
  type RateCard,
  type QuoteRequest,
  type SupplyData,
} from "../supply";
import { ActivityPrices } from "./ActivityPrices";
import { CardExtras } from "./CardExtras";
import { CardHistory, cardDiff } from "./CardHistory";
import { CardTaxes, isTaxOverride } from "./CardTaxes";
import { extraSections } from "./extra-model";
import { matrices, matrixCells, missingPrices } from "./matrix-model";
import { cardName, daysUntilEnd, errorMessage, successor, yearLabel, type EditorCard } from "./model";
import type { CardChange } from "./PriceMatrix";
import { CardStatus, type RateActions } from "./RateCardsList";
import { ValidityDialog } from "./RateCardDialogs";
import { rangeErrors } from "./SeasonsPanel";
import { StayPrices, type PricesProps } from "./StayPrices";
import { RateCardTest } from "./RateCardTest";
import { TransportPrices } from "./TransportPrices";
import { VisaPrices } from "./VisaPrices";
import { rateTabs, vendorHref, type RateTab, type SetUnsaved, type VendorRoute } from "./routes";

type CardRoute = Extract<VendorRoute, { view: "rate-card" }>;
type Problem = { message: string; tab: RateTab; id?: string };

function validate(card: EditorCard, before: EditorCard): Problem[] {
  const problems: Problem[] = [];
  if (!Number.isFinite(card.markupPercent) || card.markupPercent < 0 || card.markupPercent > 300)
    problems.push({ message: "Markup must be between 0% and 300%.", tab: "taxes", id: "card-markup" });
  if (
    isTaxOverride(card) &&
    !card.taxReason?.trim() &&
    (card.taxReason !== before.taxReason || JSON.stringify(card.tax) !== JSON.stringify(before.tax))
  )
    problems.push({
      message: "Add a reason for the different GST rule.",
      tab: "taxes",
      id: "card-tax-reason",
    });
  if (
    card.tax.mode !== "exempt" &&
    card.tax.ratePercent !== undefined &&
    (!Number.isFinite(card.tax.ratePercent) || card.tax.ratePercent < 0 || card.tax.ratePercent > 100)
  )
    problems.push({ message: "GST must be between 0% and 100%.", tab: "taxes", id: "card-custom-gst" });
  const validity = { from: card.validFrom, to: card.validTo };
  const beforeValidity = { from: before.validFrom, to: before.validTo };
  const pricing = card.pricing,
    original = before.pricing;
  const ranges = (
    seasons: { id: string; name: string; ranges: { from: string; to: string }[] }[],
    baseline: typeof seasons,
  ) => {
    const previous = rangeErrors(baseline, beforeValidity, true);
    for (const season of seasons)
      if (!season.name.trim()) problems.push({ message: "Enter a name for each period.", tab: "prices" });
    for (const [key, message] of Object.entries(rangeErrors(seasons, validity, true))) {
      const [seasonId, at] = key.split(":");
      const current = seasons.find(({ id }) => id === seasonId);
      const old = baseline.find(({ id }) => id === seasonId);
      if (
        message === previous[key] &&
        JSON.stringify(current?.ranges[Number(at)]) === JSON.stringify(old?.ranges[Number(at)]) &&
        beforeValidity.from === validity.from &&
        beforeValidity.to === validity.to
      )
        continue;
      problems.push({
        message: (current?.name ?? "Period") + " · " + message,
        tab: "prices",
        id: "range-" + seasonId + "-" + at,
      });
    }
  };
  if (pricing.kind === "stay" && original.kind === "stay") ranges(pricing.seasons, original.seasons);
  if (pricing.kind === "visa" && original.kind === "visa")
    pricing.products.forEach((product) => {
      ranges(product.periods, original.products.find((item) => item.id === product.id)?.periods ?? []);
      if (product.periods.some((period) => period.fees.some((fee) => !fee.name.trim())))
        problems.push({ message: "Enter a name for each fee row.", tab: "prices" });
    });
  return problems;
}

export function RateCardPage({
  saved,
  testRequest,
  testRevision,
  proposalTitle,
  route,
  data,
  actions,
  setUnsaved,
}: {
  saved: EditorCard;
  testRequest?: QuoteRequest;
  testRevision?: number;
  proposalTitle?: string;
  route: CardRoute;
  data: SupplyData;
  actions: RateActions;
  setUnsaved: SetUnsaved;
}) {
  const [working, setWorking] = useState<EditorCard>();
  const current = useRef<EditorCard | undefined>(undefined);
  const base = useRef<EditorCard | undefined>(undefined);
  const [errors, setErrors] = useState<Problem[]>([]);
  const [failure, setFailure] = useState("");
  const matrixIssue = useRef("");
  const [validityOpen, setValidityOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const main = useRef<HTMLDivElement>(null);
  const card = working ?? saved;
  const baseline = base.current ?? saved;
  const editing = Boolean(route.editing);
  const diff = cardDiff(baseline, card);
  const changeCount = diff.prices.length + diff.sections.length;
  const missing = missingPrices(card);
  const missingVisaFee = card.kind === "visa" ? matrices(card).flatMap((spec) =>
    matrixCells(spec).filter(({ row, group, column, availableKey }) =>
      spec.offered?.(row.id, group.id, column.id) && spec.get(row.id, group.id, column.id) == null &&
      !card.notOffered?.includes(availableKey),
    ).map(({ column }) => column.label),
  )[0] : undefined;
  const vendor = data.vendors.find(({ id }) => id === card.vendorId);
  const supplier = data.suppliers.find(({ id }) => id === card.supplierId);
  const displayName = cardName(card, supplier);
  const next = successor(saved, data.rateCards);
  const ends = daysUntilEnd(saved, data.rateCards);
  const status = rateCardStatus(saved).status;
  const origin = route.from ?? "global";

  const reset = () => {
    current.current = undefined;
    base.current = undefined;
    matrixIssue.current = "";
    setWorking(undefined);
    setErrors([]);
    setFailure("");
    setValidityOpen(false);
  };
  const editChange: CardChange = (change) => {
    const start = (base.current ??= saved);
    const draft = structuredClone(current.current ?? start);
    change(draft);
    const changed = cardDiff(start, draft);
    const count = changed.prices.length + changed.sections.length;
    current.current = draft;
    setWorking(draft);
    matrixIssue.current = "";
    setErrors([]);
    setFailure("");
    setUnsaved(count > 0 ? { title: cardName(draft, supplier), changes: count, reset } : null);
  };
  const openTab = (tab: RateTab, focus?: string, edit = editing) =>
    actions.navigate({ ...route, tab, editing: edit, focus });
  const linkTo = (destination: CardRoute) => ({
    href: vendorHref(destination),
    activate: () => actions.navigate(destination),
  });
  const focusProblem = (problem: Problem) => {
    openTab(problem.tab);
    window.setTimeout(() => {
      const wrapper = problem.id ? document.getElementById(problem.id) : null;
      const element = wrapper?.matches("input,button")
        ? wrapper
        : wrapper?.querySelector<HTMLElement>("input,button");
      (element ?? main.current?.querySelector<HTMLElement>('[aria-invalid="true"]') ?? main.current)?.focus();
    }, 50);
  };
  const submit = () => {
    const editor = main.current?.querySelector<HTMLInputElement>('[role="grid"] [role="gridcell"] input');
    if (editor?.ariaInvalid === "true" || editor?.value.trim().startsWith("-")) {
      editor.focus();
      setFailure("Enter a nonnegative price or clear the cell.");
      return;
    }
    const active = document.activeElement;
    if (active instanceof HTMLElement && active.closest('[role="grid"]')) active.blur();
    if (matrixIssue.current) {
      setFailure(matrixIssue.current);
      return;
    }
    const draft = current.current ?? saved;
    const original = base.current ?? saved;
    const problems = validate(draft, original);
    if (problems.length) {
      setErrors(problems);
      focusProblem(problems[0]);
      return;
    }
    if (getRateCard(card.id)?.revision !== original.revision) {
      setFailure("Someone saved this card while you were editing. Copy your changes, then reload.");
      return;
    }
    if (
      listRateCards().some(
        (row) =>
          row.id !== draft.id &&
          row.vendorId === draft.vendorId &&
          row.supplierId === draft.supplierId &&
          (draft.pricing.kind !== "transport" ||
            row.pricing.kind !== "transport" ||
            row.pricing.method === draft.pricing.method) &&
          row.validFrom <= draft.validTo &&
          row.validTo >= draft.validFrom,
      ) &&
      (draft.validFrom !== original.validFrom || draft.validTo !== original.validTo)
    ) {
      setFailure("Another rate card now covers these dates.");
      return;
    }
    setSaving(true);
    const change = cardDiff(original, draft);
    const summary =
      [
        ...(change.prices.length
          ? [change.prices.length + (change.prices.length === 1 ? " price changed" : " prices changed")]
          : []),
        ...change.sections.map((section) => section + " updated"),
      ].join(" · ") || "Saved rate card";
    try {
      const result = saveRateCard(
        { ...draft, draft: undefined },
        { who: "Vimal Joseph", expectedRevision: original.revision, summary },
      );
      setUnsaved(null);
      reset();
      actions.navigate(proposalTitle ? null : { ...route, editing: false, focus: undefined }, true);
      toast({ tone: "success", title: cardName(result, supplier) + " saved", description: summary });
    } catch (error) {
      setFailure(errorMessage(error, "Couldn't save. Your changes are still here."));
    } finally {
      setSaving(false);
    }
  };

  const pricesProps: PricesProps = {
    baseline: editing ? baseline : undefined,
    editing,
    onChange: editChange,
    focus: route.focus,
    onInvalid: (message) => {
      matrixIssue.current = message;
      setFailure(message);
    },
  };
  const siblingCards = data.rateCards.filter(
    (row) => row.vendorId === card.vendorId && row.supplierId === card.supplierId,
  );
  const duplicate = (
    <Button
      variant="brand"
      size="sm"
      leadingIcon="duplicate"
      onClick={() => actions.onDuplicate(saved, origin)}
    >
      Duplicate for next year
    </Button>
  );
  const editPrices = () => openTab("prices", undefined, true);
  const cancel = () => {
    actions.navigate({ ...route, editing: false, focus: undefined }, true);
    if (!changeCount) reset();
  };
  const prices =
    card.kind === "stay" ? (
      <StayPrices card={card} {...pricesProps} />
    ) : card.kind === "transport" ? (
      <TransportPrices
        card={card}
        siblingCards={siblingCards}
        openCard={(row) => actions.navigate({ ...route, id: row.id, editing: false })}
        {...pricesProps}
      />
    ) : card.kind === "activity" ? (
      <ActivityPrices card={card} {...pricesProps} />
    ) : (
      <VisaPrices card={card} {...pricesProps} />
    );
  const extraCount = extraSections(card).reduce((sum, section) => sum + section.rows.length, 0);
  const tabItems = [
    { value: "prices", label: "Prices" },
    { value: "extras", label: "Extras & charges", count: extraCount },
    { value: "taxes", label: "Taxes & markup" },
    { value: "test", label: "Test price" },
    { value: "history", label: "History", count: saved.history.length },
  ];
  let banner;
  if (editing)
    banner =
      errors.length || failure ? (
        <div className="vendors-alert vendors-alert--error" role="alert">
          <Icon name="alert-triangle" />
          <div>
            {errors.length ? (
              <>
                Fix {errors.length} {errors.length === 1 ? "problem" : "problems"} to save.
                <ul className="vendors-blockers">
                  {errors.map((problem, index) => (
                    <li key={index}>
                      <TextLink onClick={() => focusProblem(problem)}>{problem.message}</TextLink>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              failure
            )}
            {failure.startsWith("Someone saved") && (
              <>
                {" "}
                <TextLink
                  onClick={() => {
                    setUnsaved(null);
                    reset();
                    actions.navigate({ ...route, editing: false, focus: undefined }, true);
                  }}
                >
                  Reload card
                </TextLink>
              </>
            )}
          </div>
        </div>
      ) : (
        <div className="vendors-alert" role="status">
          <Icon name="info" />
          <span>Editing {displayName}. Saving updates the live card. Sent proposals keep their prices.</span>
          <span className="vendors-muted vendors-edit-count">
            {changeCount} {changeCount === 1 ? "change" : "changes"} · {missing} missing
          </span>
        </div>
      );
  else if (status === "Expired" || status === "Upcoming" || ends !== undefined)
    banner = (
      <div className={"vendors-alert" + (ends !== undefined ? " vendors-alert--warning" : "")} role="status">
        <Icon name={ends !== undefined ? "alert-triangle" : "info"} />
        <span>
          {status === "Expired" ? (
            <>
              This card ended on <DateText value={card.validTo} />. Proposals with later dates can’t use it.
            </>
          ) : status === "Upcoming" ? (
            <>
              Starts <DateText value={card.validFrom} />. Proposals with dates from then will use it.
            </>
          ) : (
            "Ends in " + ends + " days. Create next year’s card so new proposals keep pricing."
          )}
        </span>
        {!next && status !== "Upcoming" && <span className="vendors-alert-action">{duplicate}</span>}
      </div>
    );
  return (
    <RecordPageTemplate
      header={
        <RecordHeader
          title={displayName}
          media={{ icon: "receipt" }}
          tags={
            <>
              <CardStatus card={saved} />
              {missing > 0 && (
                missingVisaFee ? (
                  <Tooltip content={"Missing fee · " + missingVisaFee}>
                    <button type="button" className="vendors-status-trigger">
                      <StatusChip tone="warning" size="sm">{missing} missing</StatusChip>
                    </button>
                  </Tooltip>
                ) : <StatusChip tone="warning" size="sm">{missing} missing</StatusChip>
              )}
            </>
          }
          meta={[
            vendor && (
              <TextLink
                key="vendor"
                onClick={() => actions.navigate({ view: "vendor", id: vendor.id, tab: "overview" })}
              >
                {vendor.name}
              </TextLink>
            ),
            <IconText key="validity" icon="calendar">
              <DateText value={card.validFrom} /> – <DateText value={card.validTo} />
            </IconText>,
            <IdChip key="code" value={card.code} label="Rate card code" />,
            <span key="currency" className="vendors-mono">
              {card.currency}
            </span>,
          ]}
          actions={
            editing ? (
              <div className="vendors-edit-actions">
                <Button onClick={cancel}>Cancel</Button>
                <Button
                  variant="primary"
                  loading={saving}
                  onMouseDown={(event) => {
                    if (document.activeElement?.closest('[role="gridcell"]')) event.preventDefault();
                  }}
                  onClick={submit}
                >
                  {proposalTitle ? "Save and return to proposal" : "Save"}
                </Button>
              </div>
            ) : (
              <Button variant="tertiary" leadingIcon="pencil" onClick={editPrices}>
                Edit prices
              </Button>
            )
          }
          moreActions={
            editing
              ? [
                  {
                    id: "validity",
                    label: "Edit validity",
                    icon: "calendar",
                    onSelect: () => setValidityOpen(true),
                  },
                ]
              : [
                  {
                    id: "duplicate",
                    label: "Duplicate for next year",
                    icon: "duplicate",
                    disabled: Boolean(next),
                    description: next ? next.yearLabel + " already exists" : undefined,
                    onSelect: () => actions.onDuplicate(saved, origin),
                  },
                  { id: "test", label: "Test price", icon: "percent", onSelect: () => openTab("test") },
                  {
                    id: "supplier",
                    label: "Open supplier",
                    icon: "building",
                    onSelect: () =>
                      actions.navigate({ view: "supplier", id: card.supplierId, vendorId: card.vendorId }),
                  },
                ]
          }
        />
      }
      banner={proposalTitle ? (
        <div className="vendors-stack">
          <div className="vendors-alert" role="status">
            <Icon name="info" />
            <span>Opened from {proposalTitle}</span>
            <TextLink href={vendorHref(null)} onClick={(event) => {
              if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
              event.preventDefault();
              actions.navigate(null);
            }}>Back to proposal</TextLink>
          </div>
          {banner}
        </div>
      ) : banner}
      tabs={
        <TabBar
          aria-label="Rate card sections"
          items={tabItems}
          value={route.tab}
          onValueChange={(value) => {
            const tab = rateTabs.find((item) => item === value);
            if (tab) openTab(tab);
          }}
        />
      }
    >
      <div className="vendors-card-tab" tabIndex={-1} ref={main}>
        {route.tab === "prices" && prices}
        {route.tab === "extras" && (
          <CardExtras card={card} editing={editing} onChange={editChange} onInvalid={pricesProps.onInvalid} focus={route.focus} />
        )}
        {route.tab === "taxes" && (
          <CardTaxes
            card={card}
            billingCountry={vendor?.country ?? supplier?.country}
            editing={editing}
            onChange={editChange}
          />
        )}
        {route.tab === "test" && (
          <RateCardTest
            card={saved}
            data={data}
            proposalRevision={testRevision}
            seedRequest={testRequest}
            siblingCards={siblingCards}
            openTransportCard={(id) => {
              if (id !== saved.id) actions.navigate({ ...route, id, editing: false });
            }}
            fixLink={({ tab, focus, edit }) => linkTo({ ...route, tab, focus, editing: Boolean(edit) || editing })}
            successor={
              next ? linkTo({ ...route, id: next.id, editing: false, focus: undefined }) : undefined
            }
          />
        )}
        {route.tab === "history" && <CardHistory card={saved} />}
      </div>
      {validityOpen && (
        <ValidityDialog
          card={{ ...card, name: displayName }}
          cards={data.rateCards}
          onClose={() => setValidityOpen(false)}
          onSave={(name, range) => {
            editChange((draft) => {
              draft.name = name === displayName ? name.slice(0, -yearLabel(card.validFrom, card.validTo).length).trim() : name;
              draft.validFrom = range.from;
              draft.validTo = range.to;
              draft.yearLabel = yearLabel(range.from, range.to);
            });
            setValidityOpen(false);
          }}
        />
      )}
    </RecordPageTemplate>
  );
}
