// Module-scoped declaration: the package does not depend on @types/node. Bundlers
// statically replace `process.env.NODE_ENV`; the typeof guard keeps browsers safe.
declare const process: { env: { NODE_ENV?: string } } | undefined;

/** True in development and tests; false in production builds. Used for anatomy warnings. */
export function isDev(): boolean {
  try {
    if (typeof process !== "undefined" && process.env.NODE_ENV) return process.env.NODE_ENV !== "production";
  } catch {
    /* no process shim */
  }
  const meta = import.meta as ImportMeta & { env?: { DEV?: boolean } };
  return meta.env?.DEV === true;
}

/** console.warn once per message in development. */
const warned = new Set<string>();
export function devWarn(message: string): void {
  if (!isDev() || warned.has(message)) return;
  warned.add(message);
  console.warn(`[@paryatech/ui] ${message}`);
}

/** Test-only: forget which warnings were shown. */
export function resetDevWarnings(): void {
  warned.clear();
}
