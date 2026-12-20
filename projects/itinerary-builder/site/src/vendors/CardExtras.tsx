import { useEffect, useRef, useState } from "react";
import {
  Button,
  Checkbox,
  ConfirmDialog,
  DataTable,
  DateText,
  DateRangeField,
  EmptyState,
  FormGrid,
  Modal,
  MinorRateMatrix,
  Money,
  MultiSelect,
  Panel,
  SelectField,
  StackCell,
  rateCellKey,
  TextArea,
  TextField,
  MoneyField,
  type DataTableColumn,
  type DateRangeValue,
  type MinorRateMatrixValues,
} from "@paryatech/ui";
import type { RateCard, TransportCharge } from "../supply";
import { extraSections, applyExtra, removeExtra, newExtra, type ExtraRow } from "./extra-model";
import { validDates } from "./card-creation";
import { NumberField, itemOptions, selectOptions } from "./supplier-fields";
import { minorUnitsPerMajor, type CardChange } from "./PriceMatrix";
import { RateMatrixView } from "./RateMatrixView.gap";

const units: Partial<Record<ExtraRow["type"], string[]>> = {
  supplement: ["adult", "guest", "room", "night", "room-night", "stay", "vehicle", "item"],
  charge: ["hire", "vehicle", "day", "night", "hour", "km"],
  addon: ["person", "group", "unit"],
  express: ["applicant", "case"],
};
const appliesValues: Partial<Record<ExtraRow["type"], ExtraRow["applies"][]>> = {
  supplement: ["Optional", "Mandatory", "On request"],
  addon: ["Optional", "Mandatory", "On request"],
  charge: ["Always", "Included", "At actuals", "Not applicable", "Unconfirmed"],
  express: ["On request", "Optional"],
  availability: ["Closed", "On request"],
};

function ExtraDialog({
  card,
  entry,
  create,
  focusField,
  onClose,
  onSave,
}: {
  card: RateCard;
  entry: ExtraRow;
  create: boolean;
  focusField?: "dates" | "amount";
  onClose: () => void;
  onSave: (row: ExtraRow, paidBy?: TransportCharge["paidBy"]) => void;
}) {
  const [row, setRow] = useState(entry);
  useEffect(() => {
    if (!focusField) return;
    const frame = requestAnimationFrame(() => {
      const field = document.getElementById("extra-edit-" + focusField);
      if (!field) return;
      field.dataset.vendorFocus = "true";
      field.focus();
      field.addEventListener("blur", () => delete field.dataset.vendorFocus, { once: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [focusField]);
  const [dates, setDates] = useState<DateRangeValue>(entry.range ?? {});
  const { pricing } = card;
  const [paidBy, setPaidBy] = useState<TransportCharge["paidBy"]>(() =>
    pricing.kind === "transport"
      ? (pricing.charges.find((item) => item.id === entry.id)?.paidBy ?? "agency")
      : "agency",
  );
  const [savedAmount, setSavedAmount] = useState<number | null>(entry.amount ?? null);
  const type = row.type;
  const dated = type === "supplement" || type === "availability" || type === "minimum-nights";
  const fixedLabel = type === "guest" || type === "minimum-nights" || type === "minimum-charge";
  const needsAmount =
    type !== "availability" && type !== "minimum-nights" && (type !== "charge" || row.applies === "Always");
  const options =
    pricing.kind === "activity" && (type === "addon" || type === "minimum-charge")
      ? pricing.options.filter(
          (option) => type === "addon" || option.id === entry.scope || option.minCharge === undefined,
        )
      : pricing.kind === "visa" && type === "express"
        ? pricing.products.flatMap((product) =>
            product.periods
              .filter((period) => !period.expressSupplement || period.id === entry.parent)
              .map((period) => ({
                id: product.id + "|" + period.id,
                name: product.name + " · " + period.name,
              })),
          )
        : [];
  const datesRequired =
    type === "availability" || type === "minimum-nights" || Boolean(dates.from || dates.to);
  const dateError =
    dated &&
    datesRequired &&
    (!validDates(dates)
      ? "Enter a start and end date in order."
      : dates.from < card.validFrom || dates.to > card.validTo
        ? "Choose dates within this card’s validity."
        : "");
  const amountInvalid = needsAmount && row.amount != null && !Number.isSafeInteger(row.amount);
  const valid =
    (fixedLabel || Boolean(row.name.trim())) &&
    !dateError &&
    !amountInvalid &&
    (!options.length || Boolean(row.scope));
  const applies = appliesValues[type];
  const title = create
    ? "Add " + (type === "availability" ? "availability rule" : type.replaceAll("-", " "))
    : fixedLabel
      ? "Edit " + (type === "guest" ? "guest price" : type.replaceAll("-", " "))
      : "Edit charge";
  return (
    <Modal
      open
      title={title}
      size="sm"
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      onSubmit={() => {
        if (valid)
          onSave(
            {
              ...row,
              name: row.name.trim(),
              range: dated ? (validDates(dates) ? dates : undefined) : row.range,
            },
            paidBy,
          );
      }}
      footer={
        <>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!valid}>
            {create ? "Add" : "Apply"}
          </Button>
        </>
      }
    >
      <FormGrid columns={2}>
        {!fixedLabel && (
          <TextField
            label={type === "availability" ? "Reason" : "Name"}
            value={row.name}
            onValueChange={(name) => setRow({ ...row, name })}
            required
          />
        )}
        {fixedLabel && row.name && <p className="vendors-full">{row.name}</p>}
        {applies &&
          (type === "charge" ? (
            <SelectField
              label="Treatment"
              value={row.applies === "At actuals" ? paidBy : row.applies}
              options={[
                { value: "Always", label: "Fixed amount" },
                { value: "Included", label: "Included in price" },
                { value: "customer", label: "Customer pays at actuals" },
                { value: "agency", label: "Added at actuals to our cost" },
                { value: "Not applicable", label: "Not applicable" },
                { value: "Unconfirmed", label: "Unconfirmed" },
              ]}
              onValueChange={(value) => {
                if (value === "customer" || value === "agency") {
                  setPaidBy(value);
                  setRow({ ...row, applies: "At actuals" });
                } else {
                  const selected = applies.find((item) => item === value);
                  if (selected) setRow({ ...row, applies: selected });
                }
              }}
            />
          ) : (
            <SelectField
              label="Applies"
              value={row.applies}
              options={selectOptions(applies)}
              onValueChange={(value) => {
                const selected = applies.find((item) => item === value);
                if (selected) setRow({ ...row, applies: selected });
              }}
            />
          ))}
        {units[type] && (
          <SelectField
            label="Unit"
            value={row.unit}
            options={selectOptions(units[type] ?? [])}
            onValueChange={(unit) => setRow({ ...row, unit })}
          />
        )}
        {type === "minimum-nights" && (
          <NumberField
            label="Nights"
            min={1}
            value={row.amount ?? 3}
            onValueChange={(amount) => setRow({ ...row, amount })}
          />
        )}
        {needsAmount && (
          <MoneyField
            id="extra-edit-amount"
            label="Amount"
            value={row.amount ?? null}
            currency={card.currency}
            error={amountInvalid ? "Enter a whole currency amount" : undefined}
            onValueChange={(amount) => {
              setSavedAmount(amount);
              setRow({ ...row, amount });
            }}
          />
        )}
        {needsAmount && (
          <Checkbox
            label="Free"
            checked={row.amount === 0}
            onCheckedChange={(checked) => {
              setRow({ ...row, amount: checked ? 0 : savedAmount === 0 ? null : savedAmount });
            }}
          />
        )}
        {dated && (
          <DateRangeField
            id="extra-edit-dates"
            label="Dates"
            variant="field"
            span="full"
            value={dates}
            onValueChange={setDates}
            error={dateError || undefined}
          />
        )}
        {type === "guest" && pricing.kind === "stay" && (
          <SelectField
            label="Applies to"
            span="full"
            value={row.applyTo[0] ?? "all"}
            options={[{ value: "all", label: "All room types" }, ...itemOptions(pricing.roomTypes)]}
            onValueChange={(id) => setRow({ ...row, applyTo: id === "all" ? [] : [id] })}
          />
        )}
        {type === "charge" && pricing.kind === "transport" && (
          <MultiSelect
            label="Applies to vehicles"
            span="full"
            options={itemOptions(pricing.vehicles)}
            value={row.applyTo}
            placeholder="All vehicles"
            onValueChange={(applyTo) => setRow({ ...row, applyTo })}
          />
        )}
        {options.length > 0 && (
          <SelectField
            label={type === "express" ? "Product and fee period" : "Activity option"}
            span="full"
            options={itemOptions(options)}
            value={
              type === "express" && row.scope && row.parent ? row.scope + "|" + row.parent : (row.scope ?? "")
            }
            placeholder="Choose an option"
            onValueChange={(value) => {
              const [scope, parent] = value.split("|");
              setRow({ ...row, scope, parent });
            }}
          />
        )}
      </FormGrid>
    </Modal>
  );
}

export function CardExtras({
  card,
  editing,
  onChange,
  onInvalid,
  focus,
}: {
  card: RateCard;
  editing: boolean;
  onChange: CardChange;
  onInvalid: (message: string) => void;
  focus?: string;
}) {
  const [entry, setEntry] = useState<{ row: ExtraRow; create: boolean; focusField?: "dates" | "amount" }>();
  const [remove, setRemove] = useState<ExtraRow>();
  const [guestRoom, setGuestRoom] = useState<string>();
  const [manageGuests, setManageGuests] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focus?.startsWith("extra:")) return;
    const row = extraSections(card).flatMap(({ rows }) => rows).find(({ id }) => id === focus.slice(6));
    if (editing && row) {
      setEntry({ row, create: false, focusField: row.hint === "Confirm applicable dates" || row.type === "availability" ? "dates" : "amount" });
      return;
    }
    const frame = requestAnimationFrame(() => {
      const target = [...(root.current?.querySelectorAll<HTMLElement>("[data-extra-key]") ?? [])].find(
        (item) => item.dataset.extraKey === focus.slice(6),
      );
      target?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [editing, focus]);
  const sections = extraSections(card);
  const rooms = card.pricing.kind === "stay" ? card.pricing.roomTypes : [];
  const guestRows = sections.find(({ type }) => type === "guest")?.rows ?? [];
  const guestColumns = [
    ...(guestRows.some(({ applyTo }) => !applyTo.length) ? [{ id: "all", name: "All rooms" }] : []),
    ...rooms,
  ];
  const room = guestRoom ?? guestRows.find(({ id }) => "extra:" + id === focus)?.applyTo[0] ?? guestColumns[0]?.id;
  const guestScope = (row: ExtraRow) => row.applyTo[0] ?? "all";
  const showGuests = (rows: ExtraRow[]) => {
    const groups = [{ id: "guests", name: "Extra guests", columns: guestColumns.map(({ id, name }) => ({ id, label: name })) }];
    const rowKey = (row: ExtraRow) => row.name + "|" + (row.scope ?? "");
    const labels = new Map(rows.map((row) => [rowKey(row), row.name + (row.scope ? " · " + row.scope : "")]));
    const scale = BigInt(minorUnitsPerMajor(card.currency));
    const matrixRows = [...labels].map(([id, label]) => ({ id, label }));
    const cells = new Map(rows.map((row) => [rateCellKey(rowKey(row), "guests", guestScope(row)), row]));
    const values: MinorRateMatrixValues = Object.fromEntries(matrixRows.flatMap(({ id }) => guestColumns.map((room) => {
      const key = rateCellKey(id, "guests", room.id);
      const row = cells.get(key);
      return [key, !row ? { state: "na" } : row.amount == null ? { state: "blank" } : row.amount === 0 ? { state: "free" } :
        { state: "price", amountMinor: BigInt(row.amount) * scale }];
    })));
    const matrix = { currency: card.currency, rowHeaderLabel: "Guest", unit: "Per night", rows: matrixRows, groups, values };
    return editing ? <MinorRateMatrix {...matrix} aria-label="Extra guest rates" mode="edit" trimWholeAmounts
      onValuesChange={(next, changed) => {
        if (changed.some((key) => {
          const value = next[key];
          return cells.has(key) && value?.state === "price" &&
            (value.amountMinor % scale !== 0n || value.amountMinor / scale > BigInt(Number.MAX_SAFE_INTEGER));
        })) {
          onInvalid("Use whole " + card.currency + " amounts for extra guest rates.");
          return;
        }
        onChange((draft) => {
          if (draft.pricing.kind !== "stay") return;
          for (const key of changed) {
            const row = cells.get(key);
            const value = next[key];
            if (!row || !value || value.state === "na") continue;
            const rule = draft.pricing.guestRules.find(({ id }) => id === row.id);
            if (rule) rule.amount = value.state === "price" ? Number(value.amountMinor / scale) : value.state === "free" ? 0 : null;
          }
        });
      }} /> : <RateMatrixView {...matrix} label="Extra guest rates" />;
  };
  const columns: DataTableColumn<ExtraRow>[] = [
    {
      id: "name",
      header: "Charge",
      width: "minmax(175px, 2fr)",
      cell: (row) => (
        <div tabIndex={-1} data-extra-key={row.id}>
          <StackCell
            primary={row.name}
            secondary={
              <>
                {row.range && <span><DateText value={row.range.from} /> – <DateText value={row.range.to} /></span>}
                {row.hint && <span>{row.hint}</span>}
              </>
            }
          />
        </div>
      ),
    },
    {
      id: "applies",
      header: "Applies",
      width: "minmax(110px, 1fr)",
      cell: (row) => row.applies,
    },
    {
      id: "unit",
      header: "Unit",
      width: "minmax(105px, 1fr)",
      cell: (row) => (row.unit ? "Per " + row.unit : "—"),
    },
    {
      id: "amount",
      header: "Amount",
      width: "minmax(105px, 1fr)",
      align: "end",
      cell: (row) => {
        if (row.type === "availability" || row.type === "minimum-nights") return "—";
        if (row.applies === "At actuals" || row.applies === "Included" || row.applies === "Not applicable")
          return <span className="vendors-muted">{row.applies}</span>;
        return row.amount === 0 ? (
          "Free"
        ) : row.amount == null ? (
          <span className="vendors-warning" aria-label="Not priced">—</span>
        ) : (
          <Money value={row.amount} currency={card.currency} />
        );
      },
    },
  ];
  return (
    <div className="vendors-stack" ref={root}>
      {sections.map((section) => (
        <Panel
          key={section.type}
          title={section.title}
          padding="none"
          actions={
            editing && section.canAdd && (section.type !== "minimum-nights" || section.rows.length > 0) ? (
              <>
              {section.type === "guest" && section.rows.length > 0 &&
                <Button aria-expanded={manageGuests} onClick={() => setManageGuests(!manageGuests)}>{manageGuests ? "Hide guest rules" : "Manage guest rules"}</Button>}
              <Button
                leadingIcon="plus"
                onClick={() => setEntry({ row: newExtra(section.type), create: true })}
              >
                {section.type === "minimum-nights" ? "Add stay rule" : "Add " + section.label}
              </Button>
              </>
            ) : undefined
          }
          footer={
            editing && section.type === "minimum-nights" ? (
              <Button
                leadingIcon="plus"
                onClick={() => setEntry({ row: newExtra("availability"), create: true })}
              >
                Add availability rule
              </Button>
            ) : undefined
          }
        >
          {section.type === "guest" && editing && manageGuests && guestColumns.length > 1 && (
            <div className="vendors-panel-fields">
              <SelectField label="Room type" value={room} onValueChange={setGuestRoom} options={itemOptions(guestColumns)} />
            </div>
          )}
          {section.type === "guest" && section.rows.length > 0 && showGuests(section.rows)}
          {(section.type !== "guest" || (editing && manageGuests) || section.rows.length === 0) && (
          <DataTable
            label={section.title}
            loading={false}
            columns={section.type === "minimum-nights" ? columns.map((column) => column.id === "name" ? { ...column, header: "Rule" } : column) : columns}
            rows={section.type === "guest" ? section.rows.filter((row) => guestScope(row) === room) : section.rows}
            getRowId={(row) => [row.type, row.scope, row.id].join(":")}
            getRowLabel={(row) => row.name}
            density="compact"
            layout="fit"
            mobileLayout="cards"
            bleed={false}
            rowActions={
              editing
                ? (row) => [
                    {
                      id: "edit",
                      label: "Edit",
                      icon: "pencil",
                      onSelect: () => setEntry({ row, create: false }),
                    },
                    {
                      id: "remove",
                      label: "Remove",
                      icon: "trash",
                      destructive: true,
                      onSelect: () => setRemove(row),
                    },
                  ]
                : undefined
            }
            empty={
              <EmptyState
                size="sm"
                icon="receipt"
                title={"No " + section.title.toLowerCase() + " yet"}
                description={section.type === "minimum-nights" ? "Minimum stays and closed dates block pricing on those dates." : undefined}
                action={editing && section.type === "minimum-nights" ? (
                  <Button variant="brand" size="sm" onClick={() => setEntry({ row: newExtra(section.type), create: true })}>
                    Add stay rule
                  </Button>
                ) : undefined}
              />
            }
          />)}

        </Panel>
      ))}
      <Panel title="Notes">
        {editing ? (
          <TextArea
            label="Internal notes"
            value={card.notes}
            onValueChange={(notes) =>
              onChange((draft) => {
                draft.notes = notes;
              })
            }
          />
        ) : (
          <p className="vendors-muted">{card.notes || "No internal notes."}</p>
        )}
      </Panel>
      {entry && (
        <ExtraDialog
          card={card}
          entry={entry.row}
          create={entry.create}
          focusField={entry.focusField}
          onClose={() => setEntry(undefined)}
          onSave={(row, paidBy) => {
            onChange((draft) => applyExtra(draft, row, entry.create ? undefined : entry.row, paidBy));
            setEntry(undefined);
          }}
        />
      )}
      {remove && (
        <ConfirmDialog
          open
          title={"Remove " + remove.name + "?"}
          description="The charge or rule will be removed when you save."
          confirmLabel="Remove"
          onOpenChange={(open) => {
            if (!open) setRemove(undefined);
          }}
          onConfirm={() => {
            onChange((draft) => removeExtra(draft, remove));
            setRemove(undefined);
          }}
        />
      )}
    </div>
  );
}
