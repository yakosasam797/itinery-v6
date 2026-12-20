import { extraSections } from "./extra-model";
import { useState } from "react";
import {
  Button,
  Checkbox,
  Combobox,
  DateText,
  DateRangeField,
  FormGrid,
  Modal,
  RadioGroup,
  SegmentedControl,
  SelectField,
  TextField,
  TextLink,
  toast,
  type DateRangeValue,
} from "@paryatech/ui";
import { listRateCards, saveRateCard, type RateCard, type SupplyData, type TransportMethod } from "../supply";
import { defaultValidity, emptyCard, makeCardCopy, validDates } from "./card-creation";
import { matrices, matrixCells, missingPrices } from "./matrix-model";
import {
  cardName,
  countryCode,
  errorMessage,
  nextYear,
  transportMethods,
  yearLabel,
  type SupplierDetails,
} from "./model";

type CardChoice = {
  vendorId: string;
  supplier: SupplierDetails;
  country: string;
  key: string;
  label: string;
  description?: string;
};
const yearlyChoices = [
  { value: "fiscal", label: "Apr – Mar" },
  { value: "calendar", label: "Jan – Dec" },
];
const conflictsWith = (card: RateCard, range: DateRangeValue) =>
  Boolean(
    range.from &&
    range.to &&
    ((range.from <= card.validTo && range.to >= card.validFrom) ||
      yearLabel(range.from, range.to) === card.yearLabel),
  );

export function NewCardDialog({
  data,
  vendorId,
  supplierId,
  onClose,
  onCreate,
  onOpenCard,
}: {
  data: SupplyData;
  vendorId?: string;
  supplierId?: string;
  onClose: () => void;
  onCreate: (card: RateCard) => void;
  onOpenCard: (card: RateCard) => void;
}) {
  const choices: CardChoice[] = data.links
    .flatMap((link) => {
      if (vendorId && vendorId !== link.vendorId) return [];
      const supplier = data.suppliers.find((item) => item.id === link.supplierId);
      const vendor = data.vendors.find((item) => item.id === link.vendorId);
      return supplier
        ? [
            {
              vendorId: link.vendorId,
              supplier,
              country: vendor?.country ?? supplier.country,
              key: link.id,
              label: supplier.name,
              description: vendor?.name,
            },
          ]
        : [];
    })
    .sort(
      (a, b) => (a.description ?? "").localeCompare(b.description ?? "") || a.label.localeCompare(b.label),
    );
  const start = choices.find((choice) => choice.supplier.id === supplierId);
  const [selected, setSelected] = useState(start?.key ?? "");
  const [fiscal, setFiscal] = useState(!start || countryCode(start.country) === "IN");
  const [range, setRange] = useState<DateRangeValue>(() => defaultValidity(fiscal));
  const [currency, setCurrency] = useState(countryCode(start?.country) === "ID" ? "IDR" : "INR");
  const [methodValue, setMethod] = useState<TransportMethod>("fixed-transfer");
  const [startFrom, setStartFrom] = useState("empty");
  const [failure, setFailure] = useState("");
  const choice = choices.find((item) => item.key === selected);
  const cards = data.rateCards.filter(
    (card) => card.supplierId === choice?.supplier.id && card.vendorId === choice.vendorId,
  );
  const methods =
    choice?.supplier.kind === "transport"
      ? [
          ...new Set([
            ...(choice.supplier.methods ?? []),
            ...cards.flatMap((card) => (card.pricing.kind === "transport" ? [card.pricing.method] : [])),
          ]),
        ]
      : [];
  const method = methods.includes(methodValue) ? methodValue : (methods[0] ?? methodValue);
  const relevant = cards.filter(
    (card) => card.pricing.kind !== "transport" || card.pricing.method === method,
  );
  const prior = [...relevant]
    .sort((a, b) => b.validTo.localeCompare(a.validTo))
    .find((card) => range.from && card.validTo < range.from && card.currency === currency);
  const existing = relevant.find((card) => conflictsWith(card, range));
  const updateYear = (next: boolean) => {
    setFiscal(next);
    setRange(defaultValidity(next));
  };
  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title="New rate card"
      size="sm"
      onSubmit={() => {
        if (!choice || !validDates(range) || existing) return;
        try {
          const all = listRateCards();
          if (
            all.some(
              (card) =>
                card.supplierId === choice.supplier.id &&
                card.vendorId === choice.vendorId &&
                (card.pricing.kind !== "transport" || card.pricing.method === method) &&
                conflictsWith(card, range),
            )
          ) {
            setFailure("This supplier already has a card covering these dates.");
            return;
          }
          const from =
            startFrom === "copy" && prior ? { ...prior, name: cardName(prior, choice.supplier) } : undefined;
          const snapshot = from
            ? makeCardCopy(from, range, all, null, true, false)
            : emptyCard(choice.supplier, choice.vendorId, choice.country, range, currency, all, method);
          onCreate(
            saveRateCard(snapshot, {
              who: "Vimal Joseph",
              summary: from ? "Created from " + from.name : "Card created",
              expectedRevision: 0,
            }),
          );
        } catch (error) {
          setFailure(errorMessage(error, "Couldn't create this rate card."));
        }
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            type="submit"
            variant="primary"
            disabled={!choice || !validDates(range) || Boolean(existing)}
          >
            Create card
          </Button>
        </>
      }
    >
      <FormGrid columns={2}>
        <Combobox
          label="Supplier"
          span="full"
          required
          options={choices.map((item) => ({
            value: item.key,
            label: item.label,
            description: item.description,
          }))}
          value={selected}
          disabled={Boolean(start)}
          hint={!choices.length ? "Add a supplier before creating a rate card." : undefined}
          onValueChange={(value) => {
            setSelected(value);
            setStartFrom("empty");
            const country = choices.find((item) => item.key === value)?.country;
            updateYear(countryCode(country) === "IN");
            setCurrency(countryCode(country) === "ID" ? "IDR" : "INR");
          }}
        />
        {methods.length > 1 && (
          <SelectField
            label="Pricing method"
            options={methods.map((value) => ({ value, label: transportMethods[value] }))}
            value={method}
            onValueChange={(value) => {
              const next = methods.find((item) => item === value);
              if (next) setMethod(next);
            }}
          />
        )}
        <SelectField
          label="Currency"
          options={[
            { value: "INR", label: "INR" },
            { value: "IDR", label: "IDR" },
          ]}
          value={currency}
          onValueChange={setCurrency}
        />
        <div className="vendors-stack vendors-full">
          <label id="vendors-year-label">Year</label>
          <SegmentedControl
            aria-labelledby="vendors-year-label"
            options={yearlyChoices}
            value={fiscal ? "fiscal" : "calendar"}
            onValueChange={(value) => updateYear(value === "fiscal")}
          />
        </div>
        <DateRangeField
          label="Validity"
          variant="field"
          span="full"
          value={range}
          onValueChange={setRange}
          required
          error={
            existing ? (
              <>
                {" "}
                {choice?.supplier.name} already has a card covering these dates.{" "}
                <TextLink onClick={() => onOpenCard(existing)}>Open it</TextLink>
              </>
            ) : undefined
          }
        />
        <div className="vendors-stack vendors-full">
          <span id="vendors-start-from-label">Start from</span>
          <RadioGroup
            aria-label="Start from"
            value={prior ? startFrom : "empty"}
            onValueChange={setStartFrom}
            options={[
              {
                value: "empty",
                label: "Empty card",
                description: "Setup comes from the supplier. Prices start empty.",
              },
              ...(prior
                ? [{ value: "copy", label: "Copy prices from " + cardName(prior, choice?.supplier) }]
                : []),
            ]}
          />
        </div>
      </FormGrid>
      {failure && (
        <p role="alert" className="vendors-alert vendors-alert--error">
          {failure}
        </p>
      )}
    </Modal>
  );
}

export function DuplicateCardDialog({
  card,
  cards,
  onClose,
  onCreate,
  onOpenCard,
}: {
  card: RateCard;
  cards: RateCard[];
  onClose: () => void;
  onCreate: (card: RateCard) => void;
  onOpenCard: (card: RateCard) => void;
}) {
  const defaultRange = { from: nextYear(card.validFrom), to: nextYear(card.validTo) };
  const [range, setRange] = useState<DateRangeValue>(defaultRange);
  const [adjust, setAdjust] = useState("same");
  const [percent, setPercent] = useState("5");
  const [shift, setShift] = useState(true);
  const [failure, setFailure] = useState("");
  const label = validDates(range)
    ? yearLabel(range.from, range.to)
    : yearLabel(defaultRange.from, defaultRange.to);
  const related = cards.filter(
    (item) =>
      item.id !== card.id &&
      item.vendorId === card.vendorId &&
      item.supplierId === card.supplierId &&
      (card.pricing.kind !== "transport" ||
        item.pricing.kind !== "transport" ||
        item.pricing.method === card.pricing.method),
  );
  const existing = related.find((item) => conflictsWith(item, range));
  const overlapsSource = Boolean(range.from && range.from <= card.validTo);
  const value = Number(percent);
  const invalidPercent =
    adjust === "adjust" && (!percent.trim() || !Number.isFinite(value) || value < -50 || value > 100);
  const canSubmit = validDates(range) && !existing && !overlapsSource && !invalidPercent;
  const missing = missingPrices(card);
  const isDated = card.kind === "stay" || card.kind === "visa";
  const priced = matrices(card).flatMap((spec) =>
    matrixCells(spec).filter(({ row, group, column }) => spec.get(row.id, group.id, column.id) != null),
  ).length;
  const extraCount = extraSections(card).reduce((count, section) => count + section.rows.length, 0);
  const { pricing } = card;
  const counts = (count: number, noun: string) => count + " " + noun + (count === 1 ? "" : "s");
  const setup = pricing.kind === "stay" ? [
    counts(pricing.roomTypes.length, "room type"),
    counts(pricing.mealPlans.length, "meal plan"),
    counts(pricing.seasons.length, "season"),
  ] : [];
  const summary = [...setup, counts(priced, "price"), missing + " missing", counts(extraCount, "extra"), "GST and markup"];

  return (
    <Modal
      open
      title={"Duplicate for " + label}
      size="sm"
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      description={"Creates a new card from " + card.name + ". This card stays as it is."}
      onSubmit={() => {
        if (!canSubmit) return;
        try {
          const all = listRateCards();
          if (
            all.some(
              (item) =>
                item.id !== card.id &&
                item.vendorId === card.vendorId &&
                item.supplierId === card.supplierId &&
                (card.pricing.kind !== "transport" ||
                  item.pricing.kind !== "transport" ||
                  item.pricing.method === card.pricing.method) &&
                conflictsWith(item, range),
            )
          ) {
            setFailure("A card for this period already exists.");
            return;
          }
          const change = adjust === "adjust" ? value : null;
          const saved = saveRateCard(
            makeCardCopy(card, range, all, change, shift, range.from === defaultRange.from),
            {
              who: "Vimal Joseph",
              expectedRevision: 0,
              summary:
                "Created from " +
                card.name +
                (change === null ? "" : " (prices " + (change >= 0 ? "+" : "") + change + "%)"),
            },
          );
          onCreate(saved);
          toast({
            tone: "success",
            title: saved.name + " created",
            action: { label: "Open " + card.yearLabel, onClick: () => onOpenCard(card) },
          });
        } catch (error) {
          setFailure(errorMessage(error, "Couldn't create next year's card."));
        }
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!canSubmit}>
            Create {label} card
          </Button>
        </>
      }
    >
      <div className="vendors-stack">
        <DateRangeField
          label="Validity"
          variant="field"
          value={range}
          onValueChange={setRange}
          required
          error={
            existing ? (
              <>
                {existing.name} already covers these dates.{" "}
                <TextLink onClick={() => onOpenCard(existing)}>Open it</TextLink>
              </>
            ) : overlapsSource ? (
              "Choose dates after the source card ends."
            ) : undefined
          }
        />
        <RadioGroup
          aria-label="Prices"
          value={adjust}
          onValueChange={setAdjust}
          options={[
            { value: "same", label: "Keep the same prices" },
            { value: "adjust", label: "Change all prices by a percentage" },
          ]}
        />
        {adjust === "adjust" && (
          <TextField
            label="Price adjustment"
            type="number"
            value={percent}
            mono
            suffix="%"
            onValueChange={setPercent}
            error={invalidPercent ? "Enter a percentage from −50 to +100" : undefined}
            hint={
              card.currency === "IDR" ? "Rounded to the nearest IDR 1,000." : "Rounded to the nearest ₹10."
            }
          />
        )}
        {isDated && (
          <Checkbox
            label={
              card.kind === "visa" ? "Move fee dates forward one year" : "Move season dates forward one year"
            }
            checked={shift}
            onCheckedChange={setShift}
          />
        )}
        <p className="vendors-muted">
          <strong>What’s copied</strong> {summary.join(" · ")}. Dated extras move into the new validity.
        </p>
        {failure && (
          <p role="alert" className="vendors-alert vendors-alert--error">
            {failure}
          </p>
        )}
      </div>
    </Modal>
  );
}

export function ValidityDialog({
  card,
  cards,
  onClose,
  onSave,
}: {
  card: RateCard;
  cards: RateCard[];
  onClose: () => void;
  onSave: (name: string, range: { from: string; to: string }) => void;
}) {
  const [name, setName] = useState(card.name);
  const [range, setRange] = useState<DateRangeValue>({ from: card.validFrom, to: card.validTo });
  const existing = cards.find(
    (row) =>
      row.id !== card.id &&
      row.vendorId === card.vendorId &&
      row.supplierId === card.supplierId &&
      (card.pricing.kind !== "transport" ||
        row.pricing.kind !== "transport" ||
        row.pricing.method === card.pricing.method) &&
      conflictsWith(row, range),
  );
  return (
    <Modal
      open
      title="Edit validity"
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      size="sm"
      onSubmit={() => {
        if (name.trim() && validDates(range) && !existing) onSave(name.trim(), range);
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            type="submit"
            disabled={!name.trim() || !validDates(range) || Boolean(existing)}
          >
            Apply
          </Button>
        </>
      }
    >
      <FormGrid columns={1}>
        <TextField label="Rate card name" value={name} onValueChange={setName} required />
        <DateRangeField
          label="Validity"
          variant="field"
          value={range}
          onValueChange={setRange}
          required
          error={existing ? "These dates overlap " + existing.name + "." : undefined}
          hint={validDates(range) ? <><DateText value={range.from} /> – <DateText value={range.to} /></> : undefined}
        />
      </FormGrid>
    </Modal>
  );
}
