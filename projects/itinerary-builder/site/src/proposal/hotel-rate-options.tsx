import { useEffect, useState } from "react";
import { Button } from "../../../src/index";
import { OperationField as Field } from "./operations-panels";
import { dateAt, dateLabel } from "./direction-model";
import type { Service } from "./model";
import { operations, type OperationalProposal } from "./operations-model";
import {
  accommodationMeals,
  accommodationRooms,
  supplierMoney,
} from "./service-rate-cards";
import {
  calculateVendorCost,
  hotelRooms,
  mealPlans,
  vendorCards,
  type VendorCosting,
} from "./vendor-rates";
import {
  changeHotelOptions,
  hotelRatePatch,
  initialHotelRate,
} from "./hotel-rate-model";
import { DetailedCalculation } from "./operational-cost-editor";
import "./hotel-rate-options.css";

const mealLabels: Record<string, string> = {
  EP: "Room only",
  CP: "Breakfast",
  MAP: "Breakfast + one meal",
  AP: "All meals",
};

export function HotelRateOptions({
  p,
  s,
  day,
  disabled,
  onPatch,
  onDirtyChange,
}: {
  p: OperationalProposal;
  s: Service;
  day: number;
  disabled: boolean;
  onPatch: (patch: Partial<OperationalProposal>, title?: string) => void;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const saved = operations(p).costings?.[s.id];
  const [draft, setDraft] = useState<VendorCosting | undefined>(() =>
    saved ? structuredClone(saved) : undefined,
  );
  const [dirty, setDirty] = useState(false);
  useEffect(() => () => onDirtyChange(false), [onDirtyChange]);
  const card = vendorCards.find(
    (c) => c.id === draft?.cardId && c.type === "Stay",
  );
  const result = draft ? calculateVendorCost(p, s, draft) : undefined;
  const patch = (values: Parameters<typeof changeHotelOptions>[1]) => {
    setDraft((config) =>
      config ? changeHotelOptions(config, values) : config,
    );
    setDirty(true);
    onDirtyChange(true);
  };
  return (
    <section
      className="ph-hotel-options"
      aria-label={`Hotel rate options for ${s.title}`}
    >
      <fieldset disabled={operations(p).archived || (disabled && !dirty)}>
        <div className="ph-hotel-fields">
          <Field label="Hotel rate card">
            <select
              value={draft?.cardId || ""}
              onChange={(e) => {
                const selected = vendorCards.find(
                  (c) => c.id === e.target.value,
                );
                setDraft(
                  selected ? initialHotelRate(p, s, day, selected) : undefined,
                );
                setDirty(true);
                onDirtyChange(true);
              }}
            >
              <option value="">Choose the vendor's rate card</option>
              {vendorCards
                .filter((c) => c.type === "Stay")
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.vendor} · {c.code} · v{c.version}
                  </option>
                ))}
            </select>
          </Field>
          {card && draft ? (
            <>
              <Field label="Room category">
                <select
                  value={draft.roomType}
                  onChange={(e) => patch({ roomType: e.target.value })}
                >
                  {(card.detailed ? accommodationRooms : hotelRooms).map(
                    (room) => (
                      <option key={room}>{room}</option>
                    ),
                  )}
                </select>
              </Field>
              <Field label="Hotel meal plan">
                <select
                  value={draft.mealPlan}
                  onChange={(e) => patch({ mealPlan: e.target.value })}
                >
                  {(card.detailed ? accommodationMeals : mealPlans).map(
                    (meal) => (
                      <option key={meal} value={meal}>
                        {meal} · {mealLabels[meal]}
                      </option>
                    ),
                  )}
                </select>
              </Field>
              <Field label="Hotel check-in">
                <select
                  value={draft.startDay}
                  onChange={(e) => {
                    const startDay = Number(e.target.value);
                    patch({
                      startDay,
                      endDay: Math.min(
                        p.days.length,
                        Math.max(startDay + 1, draft.endDay),
                      ),
                    });
                  }}
                >
                  {p.days.map((d, i) => (
                    <option key={d.id} value={i + 1}>
                      Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Hotel checkout">
                <select
                  value={draft.endDay}
                  onChange={(e) => patch({ endDay: Number(e.target.value) })}
                >
                  {p.days.map((d, i) => (
                    <option
                      key={d.id}
                      value={i + 1}
                      disabled={i + 1 <= draft.startDay}
                    >
                      Day {i + 1} · {dateLabel(dateAt(p.start, i))}
                    </option>
                  ))}
                </select>
              </Field>
            </>
          ) : null}
        </div>
        {card && draft && result ? (
          <>
            <div className="ph-hotel-context">
              <span>
                {p.rooms || 1} {(p.rooms || 1) === 1 ? "room" : "rooms"} ×{" "}
                {Math.max(0, draft.endDay - draft.startDay)} nights
              </span>
              <span>
                {p.travelers - (p.children || 0) - (p.infants || 0)} adults
                {p.children ? `, ${p.children} children` : ""}
                {p.infants ? `, ${p.infants} infants` : ""}
              </span>
              <span>
                Supplier subtotal{" "}
                <strong>{supplierMoney(result.subtotal)}</strong>
              </span>
            </div>
            <details>
              <summary>Room, meal and guest charges</summary>
              <DetailedCalculation result={result} />
            </details>
            {dirty ? (
              <p className="ph-hotel-hint">
                The selected tariff is recalculated for every night. Changing
                options clears prior rate overrides and requires supplier
                confirmation again.
              </p>
            ) : null}
          </>
        ) : (
          <p className="ph-hotel-hint">
            Choose a saved vendor rate card to select its room categories and
            meal plans.
          </p>
        )}
        {dirty ? (
          <footer>
            <Button
              size="sm"
              onClick={() => {
                setDraft(saved ? structuredClone(saved) : undefined);
                setDirty(false);
                onDirtyChange(false);
              }}
            >
              Cancel options
            </Button>
            <Button
              size="sm"
              variant="primary"
              disabled={!draft}
              onClick={() => {
                if (!draft) return;
                onPatch(
                  hotelRatePatch(p, s, draft),
                  `Updated hotel options: ${s.title}`,
                );
                setDirty(false);
                onDirtyChange(false);
              }}
            >
              Apply hotel options
            </Button>
          </footer>
        ) : null}
      </fieldset>
    </section>
  );
}
