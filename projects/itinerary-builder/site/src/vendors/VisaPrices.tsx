import {
  Button,
  DateText,
  FormGrid,
  ItemList,
  Money,
  Popover,
  SelectField,
  TextField,
} from "@paryatech/ui";
import type { RateCardFor, VisaFee, VisaFeeRole } from "../supply";
import { newId, type EditorCard } from "./model";
import { matrixCells, visaFeesByPeriod, visaMatrices } from "./matrix-model";
import { standardFees } from "./card-creation";
import { PriceMatrix } from "./PriceMatrix";
import { SeasonsPanel } from "./SeasonsPanel";
import type { PricesProps } from "./StayPrices";

const feeRoles = [
  { value: "government", label: "Embassy" },
  { value: "centre", label: "Visa centre" },
  { value: "service", label: "Service fee" },
  { value: "biometrics", label: "Biometrics" },
  { value: "other", label: "Other" },
] satisfies { value: VisaFeeRole; label: string }[];

export function VisaPrices({ card, ...props }: PricesProps & { card: RateCardFor<"visa"> & EditorCard }) {
  const specs = visaMatrices(card.pricing);
  return (
    <div className="vendors-stack vendors-prices">
      {card.pricing.products.map((product, index) => {
        const spec = specs[index];
        const editProduct = (mutate: (draft: typeof product) => void) =>
          props.onChange(({ pricing }) => {
            if (pricing.kind !== "visa") return;
            const next = pricing.products.find(({ id }) => id === product.id);
            if (next) mutate(next);
          });
        const changeFee = (id: string, fields: Partial<VisaFee>) =>
          editProduct((draft) => {
            for (const period of draft.periods) {
              const fee = period.fees.find((row) => row.id === id);
              if (fee) Object.assign(fee, fields);
            }
          });
        const fees = [
          ...new Map(
            product.periods.flatMap((period) => period.fees.map((fee) => [fee.id, fee] as const)),
          ).values(),
        ];
        const feeRows = props.editing ? (
          <Popover title="Fee rows" trigger={<Button>Fee rows</Button>}>
            <div className="vendors-stack">
              {fees.map((fee) => (
                <FormGrid key={fee.id} columns={2}>
                  <TextField
                    label={"Name for " + fee.name}
                    value={fee.name}
                    onValueChange={(name) => changeFee(fee.id, { name })}
                  />
                  <SelectField
                    label={"Role for " + fee.name}
                    options={feeRoles}
                    value={fee.role}
                    onValueChange={(value) => {
                      const role = feeRoles.find((row) => row.value === value)?.value;
                      if (role) changeFee(fee.id, { role });
                    }}
                  />
                </FormGrid>
              ))}
              <div>
                <Button
                  leadingIcon="plus"
                  onClick={() =>
                    editProduct((draft) => {
                      const id = newId();
                      draft.periods.forEach((period) =>
                        period.fees.push({
                          id,
                          name: "New fee",
                          role: "other",
                          unit: "applicant",
                          amount: null,
                        }),
                      );
                    })
                  }
                >
                  Add fee row
                </Button>
              </div>
            </div>
          </Popover>
        ) : undefined;
        const totals = product.periods.map((period) => {
          const amounts = period.fees
            .filter(({ unit }) => unit === "applicant")
            .map(({ amount }) =>
              typeof amount === "object" && amount !== null
                ? amount.adult === undefined
                  ? amount.all
                  : amount.adult
                : amount,
            );
          const missing = amounts.filter((amount) => amount == null).length;
          return {
            id: period.id,
            label: period.name + " total per adult",
            meta: period.ranges.length > 0 ? (
              <span className="vendors-range">{period.ranges.map(({ from, to }) => (
                <span key={from}><DateText value={from} /> – <DateText value={to} /></span>
              ))}</span>
            ) : undefined,
            value: missing ? (
              <span className="vendors-warning">
                — ({missing} {missing === 1 ? "fee" : "fees"} missing)
              </span>
            ) : (
              <Money
                value={amounts.reduce<number>((total, amount) => total + (amount ?? 0), 0)}
                currency={card.currency}
              />
            ),
          };
        });
        return (
          <div className="vendors-stack" key={product.id}>
            {props.editing && (
              <SeasonsPanel
                title={product.name + " fee periods"}
                itemLabel="fee period"
                seasons={product.periods}
                editing={props.editing}
                validity={{ from: card.validFrom, to: card.validTo }}
                allowOverride
                onChange={(seasons) =>
                  editProduct((draft) => {
                    draft.periods = seasons.flatMap((season) => {
                      const old = draft.periods.find(({ id }) => id === season.id);
                      return old ? [{ ...old, ...season }] : [];
                    });
                  })
                }
                onAdd={() =>
                  editProduct((draft) => {
                    const first = draft.periods[0];
                    draft.periods.push({
                      id: newId(),
                      name: "New fee period",
                      ranges: [],
                      fees: first ? first.fees.map((fee) => ({ ...fee, amount: null })) : standardFees(),
                      expressSupplement: first?.expressSupplement
                        ? { ...first.expressSupplement, amount: null }
                        : undefined,
                    });
                  })
                }
                countPrices={(id) =>
                  matrixCells(spec).filter(
                    ({ row, group, column }) =>
                      group.id === id && spec.get(row.id, group.id, column.id) != null,
                  ).length
                }
              />
            )}
            <PriceMatrix card={card} spec={visaFeesByPeriod(spec)} title={product.name + " fees"} {...props}
              actions={feeRows} footer={totals.length > 0 ? <ItemList items={totals} /> : undefined} />
          </div>
        );
      })}
    </div>
  );
}
