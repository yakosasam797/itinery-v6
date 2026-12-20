import { execFileSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Download directly from the foundry for this preview's local use.
const output = new URL("../site/public/fonts/", import.meta.url);
const work = new URL("../../../.shots/templates-build/fonts/", import.meta.url);
const families = [
  { slug: "clash-display", directory: "ClashDisplay", weights: ["Medium", "Semibold"] },
  { slug: "satoshi", directory: "Satoshi", weights: ["Regular", "Medium", "Bold"] },
];

await Promise.all([mkdir(output, { recursive: true }), mkdir(work, { recursive: true })]);
await Promise.all(families.map(async ({ slug, directory, weights }) => {
  const response = await fetch(`https://api.fontshare.com/v2/fonts/download/${slug}`);
  if (!response.ok) throw new Error(`Fontshare returned HTTP ${response.status} for ${slug}.`);
  const archive = fileURLToPath(new URL(`${slug}.zip`, work));
  await writeFile(archive, Buffer.from(await response.arrayBuffer()));
  for (const weight of weights) {
    const name = `${directory}-${weight}.woff2`;
    const bytes = execFileSync("tar", ["-xOf", archive, `${directory}_Complete/Fonts/WEB/fonts/${name}`]);
    if (bytes.subarray(0, 4).toString() !== "wOF2") throw new Error(`Invalid WOFF2 file: ${name}`);
    await writeFile(new URL(name, output), bytes);
  }
}));
