import { useState } from "react";
import {
  Button,
  Checkbox,
  ConfirmDialog,
  DescriptionList,
  FormGrid,
  Modal,
  Panel,
  SegmentedControl,
  SelectField,
  TextField,
} from "@paryatech/ui";
import type { RateCard, RateCardFor, TransportPricing } from "../supply";
import { transportMatrices } from "./matrix-model";
import { newId, transportMethods, type EditorCard } from "./model";
import { PriceMatrix, type CardChange } from "./PriceMatrix";
import type { PricesProps } from "./StayPrices";
import { NumberField, itemOptions } from "./supplier-fields";

const excessOptions = [
  { value: "both", label: "Charge both" },
  { value: "higher", label: "Charge the higher" },
  { value: "km-only", label: "Km only" },
  { value: "hour-only", label: "Hours only" },
] as const;

function MethodSettings({
  pricing,
  editing,
  onChange,
}: {
  pricing: TransportPricing;
  editing: boolean;
  onChange: CardChange;
}) {
  if (pricing.method === "fixed-transfer") return null;
  if (pricing.method === "local-package")
    return (
      <Panel title="Extra usage rule">
        {editing ? (
          <FormGrid columns={2}>
            <SelectField
              label="When both allowances are exceeded"
              options={[...excessOptions]}
              value={pricing.excessRule}
              onValueChange={(value) =>
                onChange(({ pricing }) => {
                  const rule = excessOptions.find((option) => option.value === value);
                  if (pricing.kind === "transport" && pricing.method === "local-package" && rule)
                    pricing.excessRule = rule.value;
                })
              }
            />
          </FormGrid>
        ) : (
          <p>
            {excessOptions.find((item) => item.value === pricing.excessRule)?.label} when both allowances are
            exceeded.
          </p>
        )}
      </Panel>
    );
  return (
    <Panel title={pricing.method === "outstation-km" ? "Distance and day rules" : "Included per day"}>
      {pricing.method === "outstation-km" ? (
        <>
          {editing ? (
            <FormGrid columns={3}>
              <SelectField
                label="Distance counted"
                value={pricing.positioningTreatment ?? "within-minimum"}
                options={[
                  { value: "within-minimum", label: "Garage to garage" },
                  { value: "after-minimum", label: "Pickup to drop, then positioning" },
                ]}
                onValueChange={(value) =>
                  onChange(({ pricing }) => {
                    if (pricing.kind === "transport" && pricing.method === "outstation-km")
                      pricing.positioningTreatment =
                        value === "after-minimum" ? "after-minimum" : "within-minimum";
                  })
                }
              />
              <SelectField
                label="Day counted as"
                value={pricing.billableDayMethod ?? "calendar"}
                options={[
                  { value: "calendar", label: "Calendar day" },
                  { value: "24-hour", label: "24 hours" },
                ]}
                onValueChange={(value) =>
                  onChange(({ pricing }) => {
                    if (pricing.kind === "transport")
                      pricing.billableDayMethod = value === "24-hour" ? "24-hour" : "calendar";
                  })
                }
              />
              <SelectField
                label="Minimum distance rule"
                value={pricing.minimumRule}
                options={[
                  { value: "pooled", label: "Average across days" },
                  { value: "daily", label: "Each day" },
                  { value: "none", label: "No minimum" },
                ]}
                onValueChange={(value) =>
                  onChange(({ pricing }) => {
                    if (
                      pricing.kind === "transport" &&
                      pricing.method === "outstation-km" &&
                      (value === "pooled" || value === "daily" || value === "none")
                    )
                      pricing.minimumRule = value;
                  })
                }
              />
              {pricing.minimumRule !== "none" &&
                pricing.vehicles.map((vehicle) => (
                  <NumberField
                    key={vehicle.id}
                    label={vehicle.name + " minimum km per day"}
                    value={pricing.rates[vehicle.id]?.minKmPerDay ?? 0}
                    onValueChange={(minKmPerDay) =>
                      onChange(({ pricing }) => {
                        if (pricing.kind === "transport" && pricing.method === "outstation-km")
                          (pricing.rates[vehicle.id] ??= {
                            ratePerKm: null,
                            minKmPerDay: null,
                            driverPerDay: null,
                          }).minKmPerDay = minKmPerDay;
                      })
                    }
                  />
                ))}
            </FormGrid>
          ) : (
            <DescriptionList
              columns={2}
              items={[
                {
                  label: "Day counted as",
                  value: pricing.billableDayMethod === "24-hour" ? "24 hours" : "Calendar day",
                },
                {
                  label: "Distance counted",
                  value:
                    pricing.positioningTreatment === "after-minimum"
                      ? "Pickup to drop, then positioning"
                      : "Garage to garage",
                },
                {
                  label: "Minimum km per day",
                  value:
                    pricing.minimumRule === "none"
                      ? "No minimum"
                      : pricing.vehicles
                          .map(
                            (vehicle) => vehicle.name + " " + (pricing.rates[vehicle.id]?.minKmPerDay ?? "—"),
                          )
                          .join(" · "),
                },
              ]}
            />
          )}
        </>
      ) : pricing.plannedUsageIncluded ? (
        <p>Planned itinerary duty is included.</p>
      ) : editing ? (
        <div className="vendors-stack">
          {pricing.vehicles.map((vehicle) => (
            <FormGrid key={vehicle.id} columns={2}>
              <NumberField
                label={vehicle.name + " included km"}
                value={pricing.rates[vehicle.id]?.includedKmPerDay ?? 0}
                onValueChange={(value) =>
                  onChange(({ pricing }) => {
                    if (pricing.kind === "transport" && pricing.method === "daily-hire")
                      (pricing.rates[vehicle.id] ??= {
                        pricePerDay: null,
                        includedKmPerDay: null,
                        includedHoursPerDay: null,
                      }).includedKmPerDay = value;
                  })
                }
              />
              <NumberField
                label={vehicle.name + " included hours"}
                value={pricing.rates[vehicle.id]?.includedHoursPerDay ?? 0}
                onValueChange={(value) =>
                  onChange(({ pricing }) => {
                    if (pricing.kind === "transport" && pricing.method === "daily-hire")
                      (pricing.rates[vehicle.id] ??= {
                        pricePerDay: null,
                        includedKmPerDay: null,
                        includedHoursPerDay: null,
                      }).includedHoursPerDay = value;
                  })
                }
              />
            </FormGrid>
          ))}
        </div>
      ) : (
        <DescriptionList
          items={pricing.vehicles.map((vehicle) => ({
            label: vehicle.name,
            value:
              (pricing.rates[vehicle.id]?.includedKmPerDay ?? "—") +
              " km · " +
              (pricing.rates[vehicle.id]?.includedHoursPerDay ?? "—") +
              " h",
          }))}
        />
      )}
    </Panel>
  );
}

type RouteDetails = { from: string; to: string; distanceKm?: number; minutes?: number };
type RowDetails = RouteDetails & { hours: number; km: number };
type RowState = { id?: string; fields: RowDetails };
const rowDefaults: RowDetails = { from: "", to: "", hours: 8, km: 80 };

function TransportRowDialog({
  entry,
  isRoute,
  close,
  save,
}: {
  entry: RowState;
  isRoute: boolean;
  close: () => void;
  save: (row: RowDetails, addReturn: boolean) => void;
}) {
  const [fields, setFields] = useState(entry.fields);
  const [returnRoute, setReturnRoute] = useState(true);
  const valid =
    !isRoute || Boolean(fields.from.trim() && fields.to.trim() && fields.from.trim() !== fields.to.trim());
  const title = (entry.id ? "Edit " : "Add ") + (isRoute ? "route" : "package");
  return (
    <Modal
      open
      title={title}
      size="sm"
      onOpenChange={(open) => {
        if (!open) close();
      }}
      onSubmit={() => {
        if (valid) save(fields, !entry.id && returnRoute);
      }}
      footer={
        <>
          <Button onClick={close}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={!valid}>
            {entry.id ? "Apply" : title}
          </Button>
        </>
      }
    >
      {isRoute ? (
        <FormGrid columns={2}>
          <TextField
            label="From"
            value={fields.from}
            onValueChange={(from) => setFields({ ...fields, from })}
            required
          />
          <TextField
            label="To"
            value={fields.to}
            onValueChange={(to) => setFields({ ...fields, to })}
            required
          />
          <NumberField
            label="Distance (km)"
            value={fields.distanceKm ?? 0}
            onValueChange={(distanceKm) => setFields({ ...fields, distanceKm })}
            optional
          />
          <NumberField
            label="Time (minutes)"
            value={fields.minutes ?? 0}
            onValueChange={(minutes) => setFields({ ...fields, minutes })}
            optional
          />
          {!entry.id && (
            <div className="vendors-full">
              <Checkbox
                label="Also add the return route"
                checked={returnRoute}
                onCheckedChange={setReturnRoute}
              />
            </div>
          )}
        </FormGrid>
      ) : (
        <FormGrid columns={2}>
          <NumberField
            label="Hours"
            value={fields.hours}
            min={1}
            onValueChange={(hours) => setFields({ ...fields, hours })}
          />
          <NumberField
            label="Km"
            value={fields.km}
            min={1}
            onValueChange={(km) => setFields({ ...fields, km })}
          />
        </FormGrid>
      )}
    </Modal>
  );
}

export function TransportPrices({
  card,
  siblingCards,
  openCard,
  ...props
}: PricesProps & {
  card: RateCardFor<"transport"> & EditorCard;
  siblingCards: RateCard[];
  openCard: (card: RateCard) => void;
}) {
  const [edit, setEdit] = useState<RowState>();
  const [remove, setRemove] = useState<{ id: string; name: string }>();
  const [selected, setSelected] = useState("");
  const pricing = card.pricing;
  const isRoute = pricing.method === "fixed-transfer";
  const noun = isRoute ? "route" : "package";
  const rows =
    pricing.method === "fixed-transfer"
      ? pricing.routes.map((row) => ({
          id: row.id,
          name: row.from + " → " + row.to,
          fields: { ...rowDefaults, ...row },
        }))
      : pricing.method === "local-package"
        ? pricing.packages.map((row) => ({ id: row.id, name: row.name, fields: { ...rowDefaults, ...row } }))
        : [];
  const row = rows.find(({ id }) => id === selected);
  const add = (
    <Button leadingIcon="plus" onClick={() => setEdit({ fields: rowDefaults })}>
      Add {noun}
    </Button>
  );
  const specs = transportMatrices(pricing);
  const peers = [
    card,
    ...siblingCards.filter(
      (item) =>
        item.id !== card.id &&
        item.yearLabel === card.yearLabel &&
        item.pricing.kind === "transport" &&
        item.pricing.method !== pricing.method,
    ),
  ];
  const methods = [
    ...new Map(
      peers.flatMap((item) => {
        if (item.pricing.kind !== "transport") return [];
        return [
          [
            item.pricing.method,
            {
              value: item.id,
              label: transportMethods[item.pricing.method],
              count:
                item.pricing.method === "fixed-transfer"
                  ? item.pricing.routes.length
                  : item.pricing.method === "local-package"
                    ? item.pricing.packages.length
                    : item.pricing.vehicles.length,
            },
          ] as const,
        ];
      }),
    ).values(),
  ];
  return (
    <div className="vendors-stack vendors-prices">
      {methods.length > 1 && <SegmentedControl
        aria-label="Pricing method"
        size="md"
        value={card.id}
        options={methods}
        onValueChange={(id) => {
          const next = peers.find((item) => item.id === id);
          if (next && next.id !== card.id) openCard(next);
        }}
      />}
      <MethodSettings pricing={pricing} editing={props.editing} onChange={props.onChange} />
      {specs.map((spec, index) => (
        <PriceMatrix
          key={spec.id}
          card={card}
          spec={spec}
          {...props}
          title={methods.length === 1 && index === 0 ? methods[0].label + " · " + methods[0].count : spec.title}
          showGroups={spec.groups.length > 1}
          actions={
            props.editing && (spec.id === "routes" || spec.id === "packages") && rows.length ? add : undefined
          }
          emptyAction={props.editing && (spec.id === "routes" || spec.id === "packages") ? add : undefined}
          header={
            props.editing && (spec.id === "routes" || spec.id === "packages") && rows.length ? (
              <div className="vendors-panel-fields vendors-section-bar">
                <SelectField
                  label={"Manage " + noun}
                  options={itemOptions(rows)}
                  value={selected}
                  placeholder={"Choose a " + noun}
                  onValueChange={setSelected}
                />
                {row && (
                  <>
                    <Button onClick={() => setEdit(row)}>Edit {noun}</Button>
                    <Button variant="link" onClick={() => setRemove(row)}>
                      Remove {noun}
                    </Button>
                  </>
                )}
              </div>
            ) : undefined
          }
        />
      ))}
      {edit && (
        <TransportRowDialog
          entry={edit}
          isRoute={isRoute}
          close={() => setEdit(undefined)}
          save={(fields, addReturn) => {
            const id = edit.id ?? newId();
            props.onChange(({ pricing }) => {
              if (pricing.kind !== "transport") return;
              if (pricing.method === "fixed-transfer") {
                const detail = {
                  from: fields.from.trim(),
                  to: fields.to.trim(),
                  distanceKm: fields.distanceKm,
                  minutes: fields.minutes,
                };
                if (edit.id)
                  pricing.routes = pricing.routes.map((route) =>
                    route.id === edit.id ? { ...route, ...detail } : route,
                  );
                else {
                  pricing.routes.push({ id, ...detail, prices: {} });
                  if (addReturn)
                    pricing.routes.push({
                      id: newId(),
                      ...detail,
                      from: detail.to,
                      to: detail.from,
                      prices: {},
                    });
                }
              }
              if (pricing.method === "local-package") {
                const detail = {
                  name: fields.hours + " h / " + fields.km + " km",
                  hours: fields.hours,
                  km: fields.km,
                };
                if (edit.id)
                  pricing.packages = pricing.packages.map((row) =>
                    row.id === edit.id ? { ...row, ...detail } : row,
                  );
                else pricing.packages.push({ id, ...detail, prices: {} });
              }
            });
            setSelected(id);
            setEdit(undefined);
          }}
        />
      )}
      {remove && (
        <ConfirmDialog
          open
          title={"Remove " + remove.name + "?"}
          description="Its prices will be removed when you save."
          confirmLabel={"Remove " + noun}
          onOpenChange={(open) => {
            if (!open) setRemove(undefined);
          }}
          onConfirm={() => {
            props.onChange((draft) => {
              const { pricing } = draft;
              if (pricing.kind === "transport" && pricing.method === "fixed-transfer")
                pricing.routes = pricing.routes.filter((route) => route.id !== remove.id);
              if (pricing.kind === "transport" && pricing.method === "local-package")
                pricing.packages = pricing.packages.filter((pkg) => pkg.id !== remove.id);
            });
            setSelected("");
            setRemove(undefined);
          }}
        />
      )}
    </div>
  );
}
