import { inflateSync } from "node:zlib";

// A small reader for the PDFs Chrome writes (page.pdf): counts pages and extracts each page's text through the fonts'
// ToUnicode maps. Enough for test assertions ("the title is there", "no supplier names"), not a general PDF parser.

type PdfObject = { dict: string; stream?: Buffer };

function objects(pdf: Buffer) {
  const text = pdf.toString("latin1");
  const found = new Map<number, PdfObject>();
  for (const match of text.matchAll(/(\d+) 0 obj\b/g)) {
    const start = match.index! + match[0].length;
    const end = text.indexOf("endobj", start);
    const body = text.slice(start, end);
    const streamAt = body.search(/stream\r?\n/);
    if (streamAt < 0) { found.set(Number(match[1]), { dict: body }); continue; }
    const dict = body.slice(0, streamAt);
    const length = Number(/\/Length (\d+)(?! \d+ R)/.exec(dict)?.[1]);
    const dataStart = start + streamAt + /stream\r?\n/.exec(body.slice(streamAt))![0].length;
    let stream = pdf.subarray(dataStart, Number.isFinite(length) ? dataStart + length : start + body.lastIndexOf("endstream"));
    if (/\/FlateDecode/.test(dict)) {
      try { stream = inflateSync(stream); } catch { /* images and fonts can stay compressed */ }
    }
    found.set(Number(match[1]), { dict, stream });
  }
  return found;
}

const hexUnits = (hex: string, size: number) => {
  const units: number[] = [];
  for (let index = 0; index + size <= hex.length; index += size) units.push(parseInt(hex.slice(index, index + size), 16));
  return units;
};
const utf16 = (hex: string) => String.fromCharCode(...hexUnits(hex, 4));

function toUnicode(cmap: string) {
  const map = new Map<number, string>();
  for (const block of cmap.matchAll(/beginbfchar([\s\S]*?)endbfchar/g))
    for (const [, src, dst] of block[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) map.set(parseInt(src, 16), utf16(dst));
  for (const block of cmap.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const [, from, to, dst, list] of block[1].matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*(?:<([0-9a-f]+)>|\[([^\]]*)\])/gi)) {
      const first = parseInt(from, 16), last = parseInt(to, 16);
      const listed = list ? [...list.matchAll(/<([0-9a-f]+)>/gi)].map(([, value]) => utf16(value)) : [];
      for (let code = first; code <= last; code++) {
        if (list) { if (listed[code - first] !== undefined) map.set(code, listed[code - first]); continue; }
        const base = hexUnits(dst!, 4);
        base[base.length - 1] += code - first;
        map.set(code, String.fromCharCode(...base));
      }
    }
  }
  return map;
}

const refs = (dict: string, key: string) => {
  const inner = new RegExp(`/${key}\\s*<<([\\s\\S]*?)>>`).exec(dict)?.[1] ?? "";
  return new Map([...inner.matchAll(/\/([\w.+-]+)\s+(\d+) 0 R/g)].map(([, name, id]) => [name, Number(id)]));
};

export function readPdf(pdf: Buffer) {
  const all = objects(pdf);
  type Font = { map: Map<number, string>; size: number };
  const fonts = new Map<number, Font>();
  const fontMap = (id: number): Font => {
    if (!fonts.has(id)) {
      const dict = all.get(id)?.dict ?? "";
      const unicode = /\/ToUnicode (\d+) 0 R/.exec(dict)?.[1];
      // Type0 (CID) fonts use two-byte codes; simple TrueType fonts one byte.
      fonts.set(id, { map: toUnicode(unicode ? all.get(Number(unicode))?.stream?.toString("latin1") ?? "" : ""), size: /\/Subtype\s*\/Type0/.test(dict) ? 4 : 2 });
    }
    return fonts.get(id)!;
  };
  const resourcesOf = (dict: string) => {
    const indirect = /\/Resources (\d+) 0 R/.exec(dict)?.[1];
    return indirect ? all.get(Number(indirect))?.dict ?? "" : dict;
  };

  function contentText(content: string, resources: string, depth = 0): string {
    const fontRefs = refs(resources, "Font");
    const forms = refs(resources, "XObject");
    let font: Font = { map: new Map(), size: 4 };
    let out = "";
    const show = (hex: string) => { for (const code of hexUnits(hex, font.size)) out += font.map.get(code) ?? ""; };
    for (const token of content.matchAll(/\/([\w.+-]+)\s+[\d.]+\s+Tf|\[((?:[^\]\\]|\\.)*)\]\s*TJ|<([0-9a-f]*)>\s*Tj|\/([\w.+-]+)\s+Do|(T\*|Td|TD|Tm|ET)\b/gi)) {
      const [, fontName, array, single, form, move] = token;
      if (fontName) font = fontMap(fontRefs.get(fontName) ?? -1);
      else if (array !== undefined) {
        for (const part of array.matchAll(/<([0-9a-f]*)>|(-?[\d.]+)/gi)) {
          if (part[1] !== undefined) show(part[1]);
          else if (Number(part[2]) < -200) out += " ";
        }
      } else if (single !== undefined) show(single);
      else if (form && depth < 4) {
        const object = all.get(forms.get(form) ?? -1);
        if (object?.stream && /\/Subtype\s*\/Form/.test(object.dict))
          out += contentText(object.stream.toString("latin1"), /\/Resources/.test(object.dict) ? resourcesOf(object.dict) : resources, depth + 1);
      } else if (move) out += move === "ET" ? "\n" : " ";
    }
    return out;
  }

  const pages = [...all.values()].filter(({ dict }) => /\/Type\s*\/Page\b(?!s)/.test(dict)).map(({ dict }) => {
    const contents = /\/Contents\s*(?:(\d+) 0 R|\[([^\]]*)\])/.exec(dict);
    const ids = contents?.[1] ? [Number(contents[1])] : [...(contents?.[2] ?? "").matchAll(/(\d+) 0 R/g)].map(([, id]) => Number(id));
    const content = ids.map((id) => all.get(id)?.stream?.toString("latin1") ?? "").join("\n");
    return contentText(content, resourcesOf(dict)).replace(/[ \t]+/g, " ");
  });
  const text = pages.join("\n\f\n");
  /** Chrome places many glyphs one by one, so word spaces are unreliable: compare against `compact` (no whitespace). */
  return { pages, text, compact: text.replace(/\s+/g, "") };
}
