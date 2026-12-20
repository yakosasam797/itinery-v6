import { useEffect } from "react";
import { Tooltip } from "@paryatech/ui";
import type { RateCardFor } from "../supply";
import { matrixCells, stayMatrices } from "./matrix-model";
import type { EditorCard } from "./model";
import { PriceMatrix, type CardChange } from "./PriceMatrix";
import { SeasonsPanel } from "./SeasonsPanel";

export interface PricesProps {
  baseline?: EditorCard;
  editing: boolean;
  onChange: CardChange;
  focus?: string;
  onInvalid: (message: string) => void;
}

export function StayPrices({ card, ...props }: PricesProps & { card: RateCardFor<"stay"> & EditorCard }) {
  const specs = stayMatrices(card.pricing);
  useEffect(() => {
    if (props.focus !== "seasons") return;
    const panel = document.getElementById("card-seasons");
    (panel?.querySelector<HTMLElement>('button[id]') ?? panel)?.focus();
  }, [props.focus]);
  return (
    <div className="vendors-stack vendors-prices">
      <SeasonsPanel
        title="Seasons"
        editing={props.editing}
        seasons={card.pricing.seasons}
        validity={{ from: card.validFrom, to: card.validTo }}
        countPrices={(id) =>
          specs.reduce(
            (total, spec) =>
              total +
              matrixCells(spec).filter(
                ({ row, group, column }) => group.id === id && spec.get(row.id, group.id, column.id) != null,
              ).length,
            0,
          )
        }
        onChange={(seasons) =>
          props.onChange((draft) => {
            if (draft.pricing.kind === "stay") draft.pricing.seasons = seasons;
          })
        }
        onRemove={(id) =>
          props.onChange((draft) => {
            if (draft.pricing.kind !== "stay") return;
            const pricing = draft.pricing;
            const removed = stayMatrices(pricing).flatMap((spec) =>
              matrixCells(spec)
                .filter(({ group }) => group.id === id)
                .map((cell) => cell.availableKey),
            );
            pricing.seasons = pricing.seasons.filter((season) => season.id !== id);
            for (const matrix of [
              pricing.prices,
              pricing.singleOccupancyPrices,
              pricing.netRoomNightValues,
            ]) {
              for (const plans of Object.values(matrix ?? {}))
                for (const bands of Object.values(plans)) delete bands[id];
            }
            for (const bands of Object.values(pricing.weekendUplifts ?? {})) delete bands[id];
            pricing.guestRules = pricing.guestRules.filter((rule) => rule.seasonId !== id);
            draft.notOffered = draft.notOffered?.filter((key) => !removed.includes(key));
          })
        }
      />
      {specs.map((spec) => (
        <PriceMatrix key={spec.id} card={card} spec={spec} {...props}
          header={props.editing && spec.id === "rooms" ? <div className="vendors-panel-fields vendors-range">
            {card.pricing.mealPlans.map((meal) => <Tooltip key={meal.id} content={meal.name}>
              <span tabIndex={0} className="vendors-muted">{meal.id}</span>
            </Tooltip>)}
          </div> : undefined} />
      ))}
    </div>
  );
}
