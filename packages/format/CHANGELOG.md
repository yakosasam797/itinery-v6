# @paryatech/format

## 2.1.0

No changes in this release.

## 2.0.0

### Minor Changes

- d61e45f: Add MinorRateMatrix for exact bigint minor-unit money, currency-aware decimal editing, price/NA/free/blank states, atomic paste, fill, exact percentage adjustments and command undo. Preserve the legacy numeric RateMatrix API.
  
  Add an explicit currencyMinorDigits formatter configuration so authoritative ISO exponents retain exact display precision when ICU defaults differ.

## 1.1.0

No changes in this release.

## 1.0.0

### Minor Changes

- b437533: Accept exact canonical decimal major-unit strings in `createFormatters().money`, alongside existing number and bigint inputs. Validate precision against the configured currency exponent (including JPY and KWD), preserve amounts beyond the safe-integer range without float coercion, and keep zero-fraction trimming. Use native Intl decimal-string formatting when supported, with an exact BigInt fallback for older engines.
  
  This closes the formatter DS gap identified by Paryatech v2 ADR 0017: bigint minor-unit amounts can be converted to decimal major-unit strings for display without dropping fractional units or converting to floating numbers. UI money props and compact formatting retain their existing input types.
