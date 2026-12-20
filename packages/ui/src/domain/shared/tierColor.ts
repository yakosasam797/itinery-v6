/** Agency record colour, restricted to a literal full hexadecimal value before entering CSS. */
export function normalizeTierHex(value: unknown): `#${string}` | undefined {
  if (typeof value !== "string") return undefined;
  const clean = value.trim();
  return /^#[0-9a-f]{6}$/i.test(clean) ? clean.toLowerCase() as `#${string}` : undefined;
}
