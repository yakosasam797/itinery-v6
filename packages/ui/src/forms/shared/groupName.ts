/**
 * Accessible name of a control group (ChoiceChips, SegmentedControl): `aria-label`, or `aria-labelledby`
 * pointing at a visible label (e.g. a Field's `labelId`). At least one is required; when both are set,
 * aria-labelledby wins (ARIA name computation).
 */
export type GroupNameProps =
  | {
      /** Accessible name of the group, e.g. "Service categories". */
      "aria-label": string;
      /** Point at a visible label instead (e.g. a Field's `labelId`). */
      "aria-labelledby"?: string;
    }
  | {
      "aria-label"?: string;
      /** id of a visible label (e.g. a Field's `labelId`). */
      "aria-labelledby": string;
    };
