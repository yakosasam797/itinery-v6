// Standalone customer page (scripts/build-standalone.mjs): the build sets `base` to this sentinel, so every public
// file the page asks for (photos, logos, brand fonts) starts with it. The page swaps each one for the data URI bundled
// with it, so a double-clicked file never touches the network or the disk.
export const standaloneBase = "/__standalone__/";
/** Keeps a rewritten `src`'s public path, so CSS that selects on the file name still matches (see standaloneCss). */
export const standaloneSourceAttribute = "data-standalone-src";

/** Makes every `[src…="…"]` attribute selector also match the kept public path. Run on the page's CSS at build time. */
export function standaloneCss(css: string) {
  return css.replace(/\[src([~|^$*]?=)("[^"]*"|'[^']*'|[^\]\s]+)\]/g,
    (_, operator: string, value: string) => `:is([src${operator}${value}],[${standaloneSourceAttribute}${operator}${value}])`);
}

// The sentinel path, optionally already resolved against a file: or http(s): page, plus any query or hash.
const assetUrl = /(?:file:\/\/\/(?:[A-Za-z]:)?|https?:\/\/[^/\s"'(),]+)?\/__standalone__\/([^\s"'(),?#]+)(?:[?#][^\s"'(),]*)?/g;

/** A 1×1 transparent GIF: shown for a file the build did not bundle, so a gap is visible in checks, not a broken request. */
export const blankImage = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";

/** Replaces every sentinel URL in `value` (a src, srcset, style or stylesheet text) with its bundled data URI. */
export function rewriteAssetUrls(value: string, media: Readonly<Record<string, string>>, onMissing?: (path: string) => void) {
  if (!value.includes(standaloneBase)) return value;
  return value.replace(assetUrl, (_, raw: string) => {
    let path = raw;
    try { path = decodeURIComponent(raw); } catch { /* Keep the raw path. */ }
    const data = media[path];
    if (data) return data;
    onMissing?.(path);
    return blankImage;
  });
}
