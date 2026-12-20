import { Button, EmptyState, FormGrid, Panel, Popover } from "@paryatech/ui";
import type { RateCardFor } from "../supply";
import { activityMatrices } from "./matrix-model";
import type { EditorCard } from "./model";
import { PriceMatrix } from "./PriceMatrix";
import type { PricesProps } from "./StayPrices";
import { NumberField } from "./supplier-fields";

export function ActivityPrices({
  card,
  ...props
}: PricesProps & { card: RateCardFor<"activity"> & EditorCard }) {
  const specs = activityMatrices(card.pricing);
  return (
    <div className="vendors-stack vendors-prices">
      {specs.length ? (
        specs.map((spec) => (
          <PriceMatrix
            key={spec.id}
            card={card}
            spec={spec}
            {...props}
            actions={
              props.editing && spec.id === "activity-group" ? (
                <Popover title="Group sizes" trigger={<Button>Group sizes</Button>}>
                  <div className="vendors-stack">
                    {card.pricing.options.flatMap((option) =>
                      option.rates.map((rate) =>
                        rate.method === "group" ? (
                          <FormGrid key={rate.id} columns={2}>
                            <NumberField
                              label={option.name + " minimum"}
                              min={1}
                              max={rate.maxGroup}
                              value={rate.minGroup}
                              onValueChange={(minGroup) =>
                                props.onChange(({ pricing }) => {
                                  if (pricing.kind !== "activity") return;
                                  const found = pricing.options
                                    .find((row) => row.id === option.id)
                                    ?.rates.find((row) => row.id === rate.id);
                                  if (found?.method === "group") found.minGroup = minGroup;
                                })
                              }
                            />
                            <NumberField
                              label={option.name + " maximum"}
                              min={rate.minGroup}
                              value={rate.maxGroup}
                              onValueChange={(maxGroup) =>
                                props.onChange(({ pricing }) => {
                                  if (pricing.kind !== "activity") return;
                                  const found = pricing.options
                                    .find((row) => row.id === option.id)
                                    ?.rates.find((row) => row.id === rate.id);
                                  if (found?.method === "group") found.maxGroup = maxGroup;
                                })
                              }
                            />
                          </FormGrid>
                        ) : null,
                      ),
                    )}
                  </div>
                </Popover>
              ) : undefined
            }
          />
        ))
      ) : (
        <Panel title="Activity prices">
          <EmptyState
            size="sm"
            title="No activity prices yet"
            description="Add options to the supplier before setting prices."
          />
        </Panel>
      )}
    </div>
  );
}
