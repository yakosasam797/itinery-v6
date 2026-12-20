// Module-scoped declaration: the package does not depend on @types/node. Bundlers replace
// `process.env.NODE_ENV`; the typeof guard keeps browsers safe. (Mirrors content/shared/dev.)
declare const process: { env: { NODE_ENV?: string } } | undefined;

function isDev(): boolean {
  try {
    if (typeof process !== "undefined" && process.env.NODE_ENV) return process.env.NODE_ENV !== "production";
  } catch {
    /* no process shim */
  }
  const meta = import.meta as ImportMeta & { env?: { DEV?: boolean } };
  return meta.env?.DEV === true;
}

const warned = new Set<string>();

/** console.warn once per message in development. */
export function chartWarn(message: string): void {
  if (!isDev() || warned.has(message)) return;
  warned.add(message);
  console.warn(`[@paryatech/ui] ${message}`);
}
