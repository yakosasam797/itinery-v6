/**
 * V4 · K party wording, one formatter for every surface (Trip, Overview, the travellers editor, the customer view):
 * "4 adults · 2 children (4, 6)". Children include infants (a child of 0 or 1); ages sort ascending; parts are
 * joined with " · ". Pure, no imports, so the customer page can use it without staff code.
 */
const plural = (n: number, one: string, other = one + "s") => `${n} ${n === 1 ? one : other}`;

/**
 * `ages` holds one entry per child (`null` = age not set yet). Staff surfaces flag a missing age ("age needed");
 * `flagMissing: false` (customer pages) lists the ages only when every child has one.
 */
export function peopleWords(adults: number, ages: readonly (number | null | undefined)[], { flagMissing = true } = {}): string {
  const known = ages.filter((age): age is number => typeof age === "number" && Number.isInteger(age) && age >= 0).sort((a, b) => a - b);
  const missing = ages.length - known.length;
  const details = flagMissing
    ? [...known.map(String), ...(missing ? [missing === 1 ? "age needed" : `${missing} ages needed`] : [])]
    : missing ? [] : known.map(String);
  return [adults > 0 && plural(adults, "adult"),
    ages.length > 0 && `${plural(ages.length, "child", "children")}${details.length ? ` (${details.join(", ")})` : ""}`]
    .filter(Boolean).join(" · ");
}

/** "4 adults · 2 children (4, 6) · 2 families · 2 rooms" */
export function partyWordsOf(adults: number, ages: readonly (number | null | undefined)[], rooms: number, families = 0, infants = 0): string {
  return [peopleWords(adults, ages), infants > 0 && plural(infants, "infant"),
    families > 1 && plural(families, "family", "families"), rooms > 0 && plural(rooms, "room")]
    .filter(Boolean).join(" · ");
}
