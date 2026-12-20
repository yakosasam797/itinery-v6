// Inlines relative @imports of src/styles.css into dist/styles.css; copies tokens.css, fonts.css and the Tailwind bridge.
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { transform } from "lightningcss";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const seen = new Set();
function inline(file) {
  if (seen.has(file)) return "";
  seen.add(file);
  const css = readFileSync(file, "utf8");
  return css.replace(/@import\s+"(\.[^"]+)";/g, (_, rel) => inline(resolve(dirname(file), rel)));
}
mkdirSync(resolve(root, "dist"), { recursive: true });
const bundled = inline(resolve(root, "src/styles.css"));
// Minify, but keep modern syntax (container queries, :has, nesting) untouched: no lowering.
const { code } = transform({ filename: "styles.css", code: Buffer.from(bundled), minify: true });
writeFileSync(resolve(root, "dist/styles.css"), code);
writeFileSync(resolve(root, "dist/tokens.css"), readFileSync(resolve(root, "src/tokens/tokens.css"), "utf8"));
writeFileSync(resolve(root, "dist/fonts.css"), readFileSync(resolve(root, "src/fonts.css"), "utf8"));
// Tailwind v4 bridge: copied verbatim (Tailwind directives must reach the consumer's Tailwind build untouched).
writeFileSync(resolve(root, "dist/tailwind.css"), readFileSync(resolve(root, "src/tailwind/tailwind.css"), "utf8"));
console.log("css: dist/styles.css, dist/tokens.css, dist/fonts.css, dist/tailwind.css");
