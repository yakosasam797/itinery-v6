import { createFormatters } from "@paryatech/format";

type Formatters = ReturnType<typeof createFormatters>;

const cache = new Map<string, Formatters>();

/** Shared Indian-default formatters; one instance per currency. */
export function formatters(currency?: string): Formatters {
  const key = currency ?? "";
  let value = cache.get(key);
  if (!value) {
    value = createFormatters(currency ? { currency } : {});
    cache.set(key, value);
  }
  return value;
}
