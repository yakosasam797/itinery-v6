import { Button, Combobox, DateField, FormGrid, IconButton, Panel, PaxSelector, SelectField } from "@paryatech/ui";
import type { Supplier } from "../supply";
import { cardName } from "../vendors/model";
import { itemOptions, NumberField } from "../vendors/supplier-fields";
import type { StayCard, StayLine } from "./stays";

export function StayEditor({
  line,
  index,
  cards,
  suppliers,
  error,
  update,
  duplicate,
  remove,
}: {
  line: StayLine;
  index: number;
  cards: StayCard[];
  suppliers: Supplier[];
  error?: string;
  update: (line: StayLine) => void;
  duplicate: () => void;
  remove?: () => void;
}) {
  const card = cards.find(({ id }) => id === line.cardId);
  const put = <K extends keyof StayLine>(key: K, value: StayLine[K]) => update({ ...line, [key]: value });
  return (
    <Panel title={`Room block ${index + 1}`} id={`room-block-${line.id}`} tabIndex={-1}>
      <FormGrid columns={3}>
        <Combobox
          label="Hotel rate card"
          span="full"
          value={line.cardId}
          options={cards.map((item) => ({
            value: item.id,
            label: cardName(
              item,
              suppliers.find(({ id }) => id === item.supplierId),
            ),
            description: item.currency + " · " + item.yearLabel,
          }))}
          onValueChange={(id) => {
            const next = cards.find((item) => item.id === id);
            if (next)
              update({
                ...line,
                cardId: id,
                roomTypeId: next.pricing.roomTypes[0]?.id ?? "",
                mealPlanId:
                  next.pricing.mealPlans.find((meal) => meal.id === line.mealPlanId)?.id ??
                  next.pricing.mealPlans[0]?.id ??
                  "",
              });
          }}
        />
        <DateField label="Check-in" value={line.from} onValueChange={(date) => put("from", date)} required />
        <DateField label="Check-out" value={line.to} onValueChange={(date) => put("to", date)} required />
        <NumberField
          label="Rooms"
          min={1}
          max={30}
          value={line.rooms}
          onValueChange={(count) => put("rooms", count)}
        />
        <SelectField
          label="Room type"
          options={itemOptions(card?.pricing.roomTypes ?? [])}
          value={line.roomTypeId}
          onValueChange={(id) => put("roomTypeId", id)}
        />
        <SelectField
          label="Meal plan"
          options={
            card?.pricing.mealPlans.map((plan) => ({ value: plan.id, label: plan.id + " · " + plan.name })) ??
            []
          }
          value={line.mealPlanId}
          onValueChange={(id) => put("mealPlanId", id)}
        />
        <PaxSelector
          label="Guests in each room"
          value={line.guests}
          fields={["children", "childAges", "infants", "extraBeds"]}
          onValueChange={(guests) => put("guests", guests)}
        />
      </FormGrid>
      {error && (
        <p className="vendors-warning" role="alert">
          {error}
        </p>
      )}
      <div className="pricing-actions">
        <Button variant="tertiary" size="xs" leadingIcon="duplicate" onClick={duplicate}>
          Duplicate block
        </Button>
        {remove && (
          <IconButton
            label={"Remove room block " + (index + 1)}
            variant="ghost"
            size="xs"
            icon="trash"
            onClick={remove}
          />
        )}
      </div>
    </Panel>
  );
}
