import { periodConflicts } from "./dates";
import { isAmount } from "./engine/shared";
import type { CardDateStatus, RateCard } from "./types";

function hasMissingPrices({ pricing }: RateCard): boolean {
  switch (pricing.kind) {
    case "stay": {
      const { seasons, roomTypes, mealPlans } = pricing;
      return (
        !seasons.length ||
        !roomTypes.length ||
        !mealPlans.length ||
        periodConflicts(seasons).length > 0 ||
        seasons.some(
          ({ id, ranges }) =>
            !ranges.length ||
            roomTypes.some((room) =>
              mealPlans.some(
                (meal) => !isAmount(pricing.prices[room.id]?.[meal.id]?.[id]),
              ),
            ),
        ) ||
        [
          pricing.weekendUplifts,
          ...Object.values(pricing.singleOccupancyPrices ?? {}),
        ].some((matrix) =>
          Object.values(matrix ?? {}).some((cells) =>
            Object.values(cells).some((amount) => !isAmount(amount)),
          ),
        ) ||
        pricing.guestRules.some(({ amount }) => !isAmount(amount)) ||
        pricing.supplements.some(
          (row) =>
            row.required && (!isAmount(row.amount) || row.ranges?.length === 0),
        )
      );
    }
    case "transport": {
      if (
        !pricing.vehicles.length ||
        pricing.charges.some(
          (row) =>
            row.treatment === "unconfirmed" ||
            (row.treatment === "fixed" && !isAmount(row.amount)),
        )
      )
        return true;
      return pricing.vehicles.some(({ id }) => {
        switch (pricing.method) {
          case "fixed-transfer":
            return (
              !pricing.routes.length ||
              pricing.routes.some((route) => !isAmount(route.prices[id]))
            );
          case "local-package":
            return (
              !pricing.packages.length ||
              pricing.packages.some((row) => !isAmount(row.prices[id])) ||
              missingExcess()
            );
          case "outstation-km":
            return (
              !isAmount(pricing.rates[id]?.ratePerKm) ||
              !isAmount(pricing.rates[id]?.driverPerDay) ||
              (pricing.minimumRule !== "none" &&
                pricing.rates[id]?.minKmPerDay == null)
            );
          case "daily-hire":
            return (
              !isAmount(pricing.rates[id]?.pricePerDay) ||
              (!pricing.plannedUsageIncluded &&
                (pricing.rates[id]?.includedKmPerDay == null ||
                  pricing.rates[id]?.includedHoursPerDay == null ||
                  missingExcess()))
            );
        }
        function missingExcess(): boolean {
          if (pricing.kind !== "transport" || !("excessRates" in pricing))
            return false;
          const rates = pricing.excessRates[id];
          return (
            (pricing.excessRule !== "hour-only" && !isAmount(rates?.extraKm)) ||
            (pricing.excessRule !== "km-only" && !isAmount(rates?.extraHour))
          );
        }
      });
    }
    case "activity":
      return (
        !pricing.options.length ||
        pricing.options.some(
          (option) =>
            !option.rates.length ||
            option.minCharge === null ||
            option.rates.some((rate) => !isAmount(rate.amount)) ||
            option.extras?.some((row) => row.required && !isAmount(row.amount)),
        )
      );
    case "visa":
      return (
        !pricing.products.length ||
        pricing.products.some(
          (product) =>
            !product.periods.length ||
            periodConflicts(product.periods).length > 0 ||
            product.periods.some(
              (period) =>
                !period.ranges.length ||
                !period.fees.length ||
                period.fees.some(({ amount, unit }) =>
                  typeof amount !== "object" || amount === null
                    ? !isAmount(amount)
                    : unit === "case"
                      ? !isAmount(amount.all)
                      : (["adult", "child", "infant"] as const).some(
                          (category) =>
                            !isAmount(
                              amount[category] === undefined
                                ? amount.all
                                : amount[category],
                            ),
                        ),
                ),
            ),
        )
      );
  }
}

export function rateCardStatus(
  card: RateCard,
  today = new Date().toISOString().slice(0, 10),
): { status: CardDateStatus; incomplete: boolean } {
  return {
    status:
      today < card.validFrom
        ? "Upcoming"
        : today > card.validTo
          ? "Expired"
          : "Active",
    incomplete: hasMissingPrices(card),
  };
}
