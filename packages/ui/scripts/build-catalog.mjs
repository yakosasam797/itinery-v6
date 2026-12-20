// Merges src/<area>/catalog.json fragments into dist/catalog.json and checks every entry is exported.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const areas = ["icons", "domain", "primitives", "forms", "overlays", "shell", "data", "content", "patterns", "templates", "charts", "pricing", "board", "calendar"];
const entries = [];
for (const area of areas) {
  const file = resolve(root, "src", area, "catalog.json");
  if (!existsSync(file)) continue;
  for (const entry of JSON.parse(readFileSync(file, "utf8"))) entries.push({ area, ...entry });
}
// Lifecycle (docs/contracts/BUILDING.md): status defaults to "stable"; `since` is the version it first shipped in.
const STATUSES = new Set(["experimental", "stable"]);
for (const e of entries) {
  if (e.status === undefined) e.status = "stable";
  if (!STATUSES.has(e.status)) {
    console.error(`catalog entry ${e.name} (${e.area}): invalid status "${e.status}" — use "experimental" or "stable"`);
    process.exitCode = 1;
  }
  if (e.since !== undefined && (typeof e.since !== "string" || !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(e.since))) {
    console.error(`catalog entry ${e.name} (${e.area}): invalid since "${e.since}" — use the @paryatech/ui version, e.g. "1.1.0"`);
    process.exitCode = 1;
  }
}
const exported = new Set();
const dts = resolve(root, "dist/index.js");
if (existsSync(dts)) {
  const mod = await import(pathToFileURL(dts).href);
  for (const key of Object.keys(mod)) exported.add(key);
}
const missing = entries.filter((e) => e.kind !== "guideline" && exported.size && !exported.has(e.name));
if (missing.length) {
  console.error("catalog entries without a matching export:", missing.map((e) => e.name).join(", "));
  process.exitCode = 1;
}
const names = new Set();
for (const e of entries) {
  if (names.has(e.name)) { console.error("duplicate catalog entry:", e.name); process.exitCode = 1; }
  names.add(e.name);
}
writeFileSync(resolve(root, "dist/catalog.json"), JSON.stringify({ version: JSON.parse(readFileSync(resolve(root, "package.json"), "utf8")).version, entries }, null, 2));
const experimental = entries.filter((e) => e.status === "experimental").length;
console.log(`catalog: ${entries.length} entries${experimental ? ` (${experimental} experimental)` : ""}`);
