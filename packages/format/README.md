# `@paryatech/format`

Display formatters for ParyatechOS. Defaults are English as used in India (`en-IN`), Indian rupees (`INR`), and India Standard Time (`Asia/Kolkata`). Workspace settings can override each value.

```ts
import { createFormatters } from "@paryatech/format";

const format = createFormatters();
format.number(1234567); // "12,34,567"
format.money(1234567.8); // "₹12,34,567.80"
format.money("1234.56"); // "₹1,234.56", exact decimal major units
format.money("9007199254740993.01"); // "₹9,00,71,99,25,47,40,993.01", no float coercion
format.date("2026-09-24"); // "24 Sept 2026" in every timezone
format.dateTime("2026-09-24T00:00:00Z"); // "24 Sept 2026, 05:30"

const tenantFormat = createFormatters({ locale: "en-IN", currency: "INR", timeZone: "Asia/Kolkata" });
```

`date("YYYY-MM-DD")` handles a calendar date such as a trip departure or due date; it never shifts that date through a timezone. `date(Date | epochMilliseconds | offsetTimestamp)` displays an instant in the configured timezone. `dateTime` only accepts instants; ISO timestamp strings need seconds and `Z` or an explicit `±HH:mm` offset. Ambiguous local timestamp strings and invalid inputs throw. Do not use these display strings as stored values or for arithmetic.

`money` accepts major units as `number`, `bigint` or an exact decimal string. Strings use ASCII digits with an optional minus and fraction (`"0"`, `"1234.5"`, `"-0.01"`). Leading zeros, plus signs, whitespace, grouping, scientific notation, incomplete decimals and negative zero throw `TypeError`. Fractions cannot exceed the configured currency exponent: INR/USD allow two digits, JPY none, KWD three. Excess digits are rejected even when they are zeros; shorter fractions are padded. Existing number/bigint behavior is unchanged.

```ts
format.money("1234.00", { minimumFractionDigits: 0 }); // "₹1,234"
format.money("1234.50", { minimumFractionDigits: 0 }); // "₹1,234.50"
createFormatters({ locale: "en-US", currency: "JPY" }).money("1234"); // "¥1,234"
createFormatters({ locale: "en-US", currency: "KWD" }).money("1.234"); // "KWD 1.234"
```

Convert bigint minor units into a decimal major-unit string by the currency exponent in the domain money module, then pass that string to `money`; never convert the amount to a floating number. `minimumFractionDigits: 0` drops only an entirely zero fraction. Omitted or `2` uses the currency's default digits, including zero for JPY and three for KWD. This string overload applies to `money` only; `compactMoney` and UI money props retain their current input types.

The native [ECMA-402 decimal-string path](https://tc39.es/ecma402/#sec-tointlmathematicalvalue) preserves exact digits. It was verified on the repository's Node 22.23.3 runtime and Bun 1.2.18. A precision probe selects that path at runtime; older engines use Intl BigInt parts and localized fractional digits instead. Values beyond Intl's finite magnitude also use the exact fallback. Both paths preserve grouping, currency placement and negative sub-unit signs without floating amount conversion. Tests run the same vectors against native Intl and a simulated older engine; this is not a claim of witnessed browser support.

For the public contract, see [API.md](../../docs/contracts/API.md#format-packagesformat-createformattersconfig).

When the domain currency metadata differs from the runtime ICU defaults, pass `currencyMinorDigits` (integer 0–4) to `createFormatters`. For example `createFormatters({ currency: "IDR", currencyMinorDigits: 2 }).money("1.01")` preserves both ISO minor-unit digits. This override controls display and decimal-string validation; omitted configuration keeps the existing runtime defaults.
