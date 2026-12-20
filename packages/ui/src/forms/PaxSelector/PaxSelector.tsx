import type { Ref } from "react";
import { useId, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { Button, Divider } from "../../primitives";
import { Popover } from "../../overlays";
import { cx } from "../../utils/cx";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { FormGrid } from "../FormGrid/FormGrid";
import { QuantityField } from "../QuantityField/QuantityField";
import { SelectField } from "../SelectField/SelectField";

// Experimental. Signature in docs/contracts/API.md § forms.

/** Travellers on a query or booking. Age bands: infant < 2, child 2–11, adult 12+. */
export interface PaxValue {
  adults: number;
  children: number;
  infants: number;
  /** One entry per child (2–11); null = not entered yet. Kept in sync with `children`. */
  childAges: (number | null)[];
  /** Rooms required (read when `fields` includes "rooms"). */
  rooms?: number;
  /** Extra beds (read when `fields` includes "extraBeds"). */
  extraBeds?: number;
}

/** Optional rows. Adults are always shown (minimum 1). */
export type PaxField = "children" | "childAges" | "infants" | "rooms" | "extraBeds";

export const DEFAULT_PAX_FIELDS: readonly PaxField[] = ["children", "childAges", "infants"];

/** Counted rows whose wording can be renamed with `labels`. */
export type PaxLabelKey = "adults" | "children" | "infants" | "rooms" | "extraBeds";

/** Wording for one row: `{ label: "Cabins", one: "cabin", other: "cabins" }`. */
export interface PaxFieldLabel {
  /** Row label in the popover ("Cabins"). */
  label: string;
  /** Singular noun for counts and summaries ("1 cabin", "Cabin 1 age" for children). */
  one: string;
  /** Plural noun ("2 cabins", "More cabins"). */
  other: string;
  /** Replaces the row's default hint ("12 years and over"); omit to keep it. */
  hint?: string;
}

/** Partial renames, e.g. `{ rooms: { label: "Cabins", one: "cabin", other: "cabins" } }`. */
export type PaxLabels = Partial<Record<PaxLabelKey, PaxFieldLabel>>;

const DEFAULT_PAX_LABELS: Record<PaxLabelKey, PaxFieldLabel> = {
  adults: { label: "Adults", one: "adult", other: "adults", hint: "12 years and over" },
  children: { label: "Children", one: "child", other: "children", hint: "2 to 11 years" },
  infants: { label: "Infants", one: "infant", other: "infants", hint: "Under 2 years" },
  rooms: { label: "Rooms", one: "room", other: "rooms", hint: "Leave at 0 if not decided" },
  extraBeds: { label: "Extra beds", one: "extra bed", other: "extra beds" },
};

function resolveLabels(labels?: PaxLabels): Record<PaxLabelKey, PaxFieldLabel> {
  if (!labels) return DEFAULT_PAX_LABELS;
  const merged = { ...DEFAULT_PAX_LABELS };
  for (const key of Object.keys(DEFAULT_PAX_LABELS) as PaxLabelKey[]) {
    const custom = labels[key];
    // The default hint (age band, "Leave at 0…") stays unless the rename supplies its own.
    if (custom) merged[key] = { ...DEFAULT_PAX_LABELS[key], ...custom };
  }
  return merged;
}

const capitalize = (text: string) => text.charAt(0).toLocaleUpperCase() + text.slice(1);
export const CHILD_AGE_MIN = 2;
export const CHILD_AGE_MAX = 11;

export interface PaxSelectorProps extends FieldBaseProps {
  value: PaxValue;
  onValueChange: (value: PaxValue) => void;
  /** Rows offered. Default children + child ages + infants. Flights: ["infants"]; stays: add "rooms", "extraBeds". */
  fields?: readonly PaxField[];
  /** Cap on adults + children + infants. Default 99. */
  maxTotal?: number;
  /**
   * Rename rows everywhere they appear (row label, stepper names, trigger summary, popover description),
   * e.g. `{ rooms: { label: "Cabins", one: "cabin", other: "cabins" } }` for a cruise.
   */
  labels?: PaxLabels;
  /** Trigger text while nobody is counted (never the case with adults ≥ 1; kept for symmetry). */
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
  ref?: Ref<HTMLButtonElement>;
}

const fmt = createFormatters();
const plural = (n: number, one: string, other: string) => `${fmt.number(n)} ${n === 1 ? one : other}`;

/** adults + children + infants. */
export function paxTotal(value: PaxValue): number {
  return value.adults + value.children + value.infants;
}

/** Resize `ages` to `children` entries, keeping existing ages and adding nulls. */
export function syncChildAges(ages: readonly (number | null)[], children: number): (number | null)[] {
  return Array.from({ length: children }, (_, i) => ages[i] ?? null);
}

/**
 * "2 adults · 2 children (4, 9) · 1 infant · 2 rooms" — for triggers, cards and record pages.
 * Pass the same `labels` as the PaxSelector to keep renamed rows consistent ("2 cabins").
 */
export function paxSummary(value: PaxValue, fields: readonly PaxField[] = DEFAULT_PAX_FIELDS, labels?: PaxLabels): string {
  const l = resolveLabels(labels);
  const count = (n: number, key: PaxLabelKey) => plural(n, l[key].one, l[key].other);
  const parts = [count(value.adults, "adults")];
  if (value.children > 0) {
    const ages = value.childAges.filter((age): age is number => age != null);
    const agesText = fields.includes("childAges") && ages.length > 0 ? ` (${ages.map((a) => fmt.number(a)).join(", ")})` : "";
    parts.push(`${count(value.children, "children")}${agesText}`);
  }
  if (value.infants > 0) parts.push(count(value.infants, "infants"));
  if (fields.includes("rooms") && value.rooms) parts.push(count(value.rooms, "rooms"));
  if (fields.includes("extraBeds") && value.extraBeds) parts.push(count(value.extraBeds, "extraBeds"));
  return parts.join(" · ");
}

const AGE_OPTIONS = Array.from({ length: CHILD_AGE_MAX - CHILD_AGE_MIN + 1 }, (_, i) => {
  const age = CHILD_AGE_MIN + i;
  return { value: String(age), label: plural(age, "year", "years") };
});

/**
 * Labelled traveller-count picker: a 38px trigger that summarises the party ("2 adults · 1 child (7) · 1 room")
 * and opens a popover with steppers for adults (min 1), children (one age select each, 2–11), infants and,
 * optionally, rooms and extra beds. Changing the child count keeps the entered ages.
 */
export function PaxSelector({
  label,
  hint,
  error,
  optional,
  span,
  className,
  value,
  onValueChange,
  fields = DEFAULT_PAX_FIELDS,
  maxTotal = 99,
  labels,
  placeholder = "Add travellers",
  disabled,
  required,
  id,
  ref,
}: PaxSelectorProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const [open, setOpen] = useState(false);
  const invalid = hasError(error);
  const total = paxTotal(value);
  const room = maxTotal - total;
  const show = (field: PaxField) => fields.includes(field);
  const missingAges = show("childAges") && value.childAges.some((age) => age == null);

  const patch = (next: Partial<PaxValue>) => onValueChange({ ...value, ...next });
  const l = resolveLabels(labels);
  const unit = (key: PaxLabelKey) => ({ one: l[key].one, other: l[key].other });
  const description = `${l.adults.label} 12+ · ${l.children.other} 2–11 · ${l.infants.other} under 2`;

  return (
    <Field
      label={label}
      htmlFor={triggerId}
      hint={hint}
      error={error}
      optional={optional}
      required={required}
      span={span}
      className={cx("pt-pax-selector", className)}
    >
      <Popover
        open={open}
        onOpenChange={setOpen}
        align="start"
        width="md"
        title={typeof label === "string" ? label : "Travellers"}
        description={description}
        footer={
          <Button variant="primary" size="sm" onClick={() => setOpen(false)}>
            Done
          </Button>
        }
        trigger={
          <button
            ref={ref}
            id={triggerId}
            type="button"
            disabled={disabled}
            className="pt-control pt-control--trigger"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-invalid={invalid || undefined}
            aria-required={required || undefined}
            aria-describedby={fieldDescribedBy(triggerId, { hint, error })}
          >
            <span className="pt-control__value">
              <Icon name="users" size="md" />
              {total > 0 ? <span>{paxSummary(value, fields, labels)}</span> : <span className="pt-control__placeholder">{placeholder}</span>}
            </span>
            <Icon name="chevron-down" size="md" className="pt-control__chevron" />
          </button>
        }
      >
        <div className="pt-pax-selector__rows">
          <QuantityField
            layout="inline"
            label={l.adults.label}
            hint={l.adults.hint}
            unit={unit("adults")}
            min={1}
            max={value.adults + room}
            value={value.adults}
            onValueChange={(adults) => patch({ adults })}
          />
          {show("children") ? (
            <QuantityField
              layout="inline"
              label={l.children.label}
              hint={l.children.hint}
              unit={unit("children")}
              max={value.children + room}
              value={value.children}
              onValueChange={(children) => patch({ children, childAges: syncChildAges(value.childAges, children) })}
            />
          ) : null}
          {show("children") && show("childAges") && value.children > 0 ? (
            <FormGrid columns={2}>
              {value.childAges.map((age, index) => (
                <SelectField
                  // Ages are positional: child 1, child 2…
                  key={`child-${index}`}
                  label={`${capitalize(l.children.one)} ${index + 1} age`}
                  placeholder="Age"
                  options={AGE_OPTIONS}
                  value={age == null ? "" : String(age)}
                  onValueChange={(next) => {
                    const childAges = [...value.childAges];
                    childAges[index] = next ? Number(next) : null;
                    patch({ childAges });
                  }}
                  error={invalid && missingAges && age == null ? "Choose an age" : undefined}
                />
              ))}
            </FormGrid>
          ) : null}
          {show("infants") ? (
            <QuantityField
              layout="inline"
              label={l.infants.label}
              hint={l.infants.hint}
              unit={unit("infants")}
              max={value.infants + room}
              value={value.infants}
              onValueChange={(infants) => patch({ infants })}
            />
          ) : null}
          {show("rooms") || show("extraBeds") ? <Divider /> : null}
          {show("rooms") ? (
            <QuantityField
              layout="inline"
              label={l.rooms.label}
              hint={l.rooms.hint}
              unit={unit("rooms")}
              max={Math.max(1, total)}
              value={value.rooms ?? 0}
              onValueChange={(rooms) => patch({ rooms })}
            />
          ) : null}
          {show("extraBeds") ? (
            <QuantityField
              layout="inline"
              label={l.extraBeds.label}
              hint={l.extraBeds.hint}
              unit={unit("extraBeds")}
              max={Math.max(1, value.rooms ?? 1) * 2}
              value={value.extraBeds ?? 0}
              onValueChange={(extraBeds) => patch({ extraBeds })}
            />
          ) : null}
        </div>
      </Popover>
    </Field>
  );
}
