// Builds the V4 · F customer proposal page as one self-contained HTML file per template, in the Travel Munk brand:
//   dist-standalone/<layout>-travel-munk.html
// Each file opens by double-click, offline: JS, CSS, fonts and every photo are inlined (photos as data URIs).
// Usage: npm run build:standalone [-- trip-guide heritage-atlas ...]   (default: all four templates)
//
// How: site/standalone.html → src/proposal/standalone/standalone-main.tsx renders only the customer page. The build
// uses the sentinel base "/__standalone__/"; a virtual module bundles the template's public files as data URIs and
// standalone-env.ts swaps every sentinel URL for its data URI at runtime (srcset, styles, @font-face text included).
// CSS url()s to public files are inlined here at build time, and `[src$="..."]` selectors also match the public path
// the runtime keeps in data-standalone-src.
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { basename, dirname, extname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build, createServer } from "vite";

const project = join(dirname(fileURLToPath(import.meta.url)), "..");
const site = join(project, "site");
const publicDir = join(site, "public");
const outRoot = join(project, "dist-standalone");
const base = "/__standalone__/";
const brand = "travel-munk";
const layouts = ["trip-guide", "heritage-atlas", "journey-rajasthan", "journey-bali"];
const maxWidth = 1600;
const fontFiles = ["ClashDisplay-Medium", "ClashDisplay-Semibold", "Satoshi-Regular", "Satoshi-Medium", "Satoshi-Bold"];
const localBrandFonts = fontFiles.every((name) => existsSync(join(publicDir, "fonts", `${name}.woff2`)));
const mime = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif",
  ".gif": "image/gif", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".woff": "font/woff" };

const requested = process.argv.slice(2).filter((value) => !value.startsWith("-"));
const targets = requested.length ? requested : layouts;
for (const layout of targets) if (!layouts.includes(layout)) throw new Error(`Unknown template "${layout}". Use one of: ${layouts.join(", ")}`);

/** Width of a JPEG, PNG or WebP from its header, or undefined. */
function imageWidth(bytes) {
  if (bytes[0] === 0x89 && bytes.toString("ascii", 1, 4) === "PNG") return bytes.readUInt32BE(16);
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunk = bytes.toString("ascii", 12, 16);
    if (chunk === "VP8 ") return bytes.readUInt16LE(26) & 0x3fff;
    if (chunk === "VP8L") return 1 + (((bytes[22] & 0x3f) << 8) | bytes[21]);
    if (chunk === "VP8X") return 1 + bytes.readUIntLE(24, 3);
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let at = 2; at < bytes.length - 9;) {
      if (bytes[at] !== 0xff) { at++; continue; }
      const marker = bytes[at + 1];
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) return bytes.readUInt16BE(at + 7);
      at += 2 + bytes.readUInt16BE(at + 2);
    }
  }
}

let browser;
/** Downscales an image wider than maxWidth in headless Chromium (Playwright is already a dev dependency). */
async function downscale(bytes, type) {
  try {
    browser ??= await (await import("playwright")).chromium.launch();
  } catch (error) {
    console.warn(`  ! could not start Chromium to downscale (${error.message.split("\n")[0]}); keeping full size`);
    return bytes;
  }
  const page = await browser.newPage();
  try {
    const data = await page.evaluate(async ({ source, limit, type }) => {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = limit;
      canvas.height = Math.round(image.naturalHeight * limit / image.naturalWidth);
      canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
      return canvas.toDataURL(type === "image/png" ? "image/png" : "image/jpeg", 0.86);
    }, { source: `data:${type};base64,${bytes.toString("base64")}`, limit: maxWidth, type });
    return Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
  } finally {
    await page.close();
  }
}

const dataUris = new Map();
async function dataUri(path) {
  if (dataUris.has(path)) return dataUris.get(path);
  const file = join(publicDir, path);
  const type = mime[extname(path).toLowerCase()];
  if (!type || !existsSync(file)) return undefined;
  let bytes = await readFile(file);
  const width = type.startsWith("image/") && type !== "image/svg+xml" ? imageWidth(bytes) : undefined;
  // Photos only: logos keep their pixels (the page sizes them from their intrinsic size).
  const resize = Boolean(width && width > maxWidth && path.startsWith("proposal-media/"));
  if (resize) {
    console.log(`  downscaling ${path} (${width}px → ${maxWidth}px)`);
    bytes = await downscale(bytes, type);
  }
  const uri = `data:${resize && type !== "image/png" ? "image/jpeg" : type};base64,${bytes.toString("base64")}`;
  dataUris.set(path, uri);
  return uri;
}

/** The responsive siblings the pages build from a photo's stem (`amber.jpg` → `amber-640.webp`, `amber-960.webp`). */
function siblings(path) {
  const folder = join(publicDir, dirname(path));
  const stem = basename(path, extname(path));
  if (!existsSync(folder)) return [];
  return readdirSync(folder).filter((name) => new RegExp(`^${stem.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}-\\d+\\.webp$`).test(name))
    .map((name) => relative(publicDir, join(folder, name)).replaceAll("\\", "/"));
}

// 1. Ask the example modules (loaded through Vite, in the V4 · F query) which public files each template refers to.
globalThis.location = new URL(`http://standalone.local/?version=r&customerPreview=1&brand=${brand}`);
const server = await createServer({
  configFile: false, root: site, logLevel: "error", appType: "custom", plugins: [react()],
  server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true, include: [] },
  resolve: { dedupe: ["react", "react-dom"] },
});
const manifests = {};
let standaloneCss;
try {
  ({ standaloneCss } = await server.ssrLoadModule("/src/proposal/standalone/standalone-urls.ts"));
  const { standaloneMediaRefs } = await server.ssrLoadModule("/src/proposal/standalone/standalone-document.ts");
  for (const layout of targets) {
    globalThis.location = new URL(`http://standalone.local/?version=r&customerPreview=1&examplePreview=${layout}&brand=${brand}`);
    manifests[layout] = standaloneMediaRefs(layout);
  }
} finally {
  await server.close();
}

const escapeHtml = (value) => value.replace(/[&<>"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[char]);
const publicUrl = /\/__standalone__\/([^\s"'(),?#]+)(?:[?#][^\s"'(),]*)?/g;

await mkdir(outRoot, { recursive: true });
const results = [];
for (const layout of targets) {
  const { title, agency, refs } = manifests[layout];
  console.log(`\n${layout}: ${title} · ${agency}`);
  const paths = new Set([...refs, ...fontFiles.map((name) => `fonts/${name}.woff2`)]);
  for (const path of [...paths]) for (const sibling of siblings(path)) paths.add(sibling);
  const media = {};
  for (const path of [...paths].sort()) {
    const uri = await dataUri(path);
    if (uri) media[path] = uri;
    else console.warn(`  ! missing public file ${path}`);
  }

  const outDir = join(outRoot, ".build", layout);
  await build({
    configFile: false, root: site, base, publicDir: false, logLevel: "warn", mode: "production",
    plugins: [react(), {
      name: "standalone-media",
      resolveId: (id) => (id === "virtual:standalone-media" ? "\0virtual:standalone-media" : undefined),
      load: (id) => (id === "\0virtual:standalone-media" ? `export default ${JSON.stringify(media)};` : undefined),
      transformIndexHtml: (html) => html.replace("%STANDALONE_TITLE%", escapeHtml(`${title} · ${agency}`)),
    }],
    define: {
      "import.meta.env.VITE_LOCAL_CUSTOMER_FONTS": JSON.stringify(localBrandFonts),
      "import.meta.env.VITE_STANDALONE": "true",
      "import.meta.env.VITE_STANDALONE_LAYOUT": JSON.stringify(layout),
    },
    resolve: { dedupe: ["react", "react-dom"] },
    build: {
      outDir, emptyOutDir: true, assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false, modulePreload: false,
      reportCompressedSize: false, chunkSizeWarningLimit: Number.MAX_SAFE_INTEGER, sourcemap: false,
      rolldownOptions: { input: join(site, "standalone.html"), output: { codeSplitting: false } },
    },
  });

  // 2. Inline the script and stylesheet into the page; inline public files the CSS refers to.
  let html = await readFile(join(outDir, "standalone.html"), "utf8");
  const assetFile = (href) => join(outDir, href.slice(base.length));
  const inlined = [];
  const scripts = [];
  html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>\s*/g, (_, src) => {
    scripts.push(readFileSync(assetFile(src), "utf8").replace(/<\/script/gi, "<\\/script"));
    inlined.push(src);
    return "";
  });
  const styles = [];
  for (const [tag, href] of html.matchAll(/<link\b[^>]*\brel="stylesheet"[^>]*\bhref="([^"]+)"[^>]*>/g)) {
    styles.push(readFileSync(assetFile(href), "utf8"));
    inlined.push(href);
    html = html.replace(tag, "");
  }
  const missingCss = new Set();
  const css = [];
  for (const sheet of styles) {
    const parts = [];
    let last = 0;
    for (const match of sheet.matchAll(publicUrl)) {
      parts.push(sheet.slice(last, match.index));
      const uri = await dataUri(decodeURIComponent(match[1]));
      if (!uri) missingCss.add(match[1]);
      parts.push(uri ?? match[0]);
      last = match.index + match[0].length;
    }
    parts.push(sheet.slice(last));
    css.push(standaloneCss(parts.join("")).replace(/<\/style/gi, "<\\/style"));
  }
  if (missingCss.size) console.warn(`  ! CSS refers to files that are not in public/: ${[...missingCss].join(", ")}`);
  html = html.replace("</head>", () => `<style>${css.join("\n")}</style>\n</head>`)
    .replace("</body>", () => `${scripts.map((code) => `<script type="module">${code}</script>`).join("\n")}\n</body>`);
  const leftovers = [...html.matchAll(/(?:src|href)="(\/__standalone__\/[^"]+)"/g)].map(([, href]) => href);
  if (leftovers.length) throw new Error(`${layout}: the page still links ${leftovers.join(", ")}`);
  const emitted = readdirSync(join(outDir, "assets")).filter((name) => !inlined.some((href) => href.endsWith(`/${name}`)));
  if (emitted.length) throw new Error(`${layout}: the build emitted files that were not inlined: ${emitted.join(", ")}`);

  const file = join(outRoot, `${layout}-${brand}.html`);
  await writeFile(file, html);
  const size = Buffer.byteLength(html);
  results.push({ file: relative(project, file), size, media: Object.keys(media).length });
  console.log(`  ${Object.keys(media).length} files inlined → ${relative(project, file)} (${(size / 1024 / 1024).toFixed(1)} MB)`);
  if (size > 15 * 1024 * 1024) console.warn("  ! larger than the 15 MB target");
}
await rm(join(outRoot, ".build"), { recursive: true, force: true });
await browser?.close();
console.log(`\nBuilt ${results.length} standalone page(s) in ${relative(project, outRoot)}/`);
