/**
 * V4 · G public API: the standard rate-card template, the real supplier hotels, and the stay finder.
 * Everything here is G-only. Import from "proposal/v4g".
 */
export type * from "./rate-card-types";
export { mealPlanNames, basisLabels } from "./rate-card-types";
export type * from "./stay-types";
export {
  findStays, resolveOffer, resolveRoom, stayNights, inAgeBand, supplementAmount, withAlternative, freezeStay,
} from "./find-stays";
export { gRateCards, gVendors } from "./hotels";
