// Pin the Sidebar implementation shipped by the user-supplied design system.
// Keep its component bodies intact; only bind host React/primitives and assets.
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import postcss from "postcss";
const base = "https://pr-27-paryatech-studio.vimaksh.workers.dev/ds/assets/";
const destination = path.resolve("site/src/proposal/vendor");
await fs.mkdir(destination, { recursive: true });
async function get(name) {
  const response = await fetch(base + name, {
    headers: { "User-Agent": "Mozilla/5.0" },
  });
  if (!response.ok) throw new Error(`${name}: ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}
const [moduleBytes, cssBytes, lockup, mark] = await Promise.all(
  [
    "AppShell-E42fqLxC.js",
    "index-L7LVNSwl.css",
    "paryatech-lockup-BAdmOEel.png",
    "paryatech-mark-B_W90-XG.png",
  ].map(get),
);
const source = moduleBytes.toString();
const body = source.slice(
  source.indexOf("function P("),
  source.indexOf("function U("),
);
if (!body.includes("function I(") || !body.includes("pt-sidebar__brand"))
  throw new Error(
    "The pinned component shape changed. Inspect it before updating.",
  );
const prefix = `/* Paryatech UI v2 Sidebar, copied from the supplied deployed design system.\n * Source and hashes: sidebar-v2.provenance.json. Component bodies below are unchanged.\n * Host React and primitive adapters prevent a second React runtime. */\nimport * as E from 'react';\nimport * as k from 'react/jsx-runtime';\nimport { cx as n, Icon as r } from '../../../../src/index';\nimport { V2Tooltip as s, V2IconButton as c, V2CountBadge as o, V2Menu as v, V2Popover as T, V2Hidden as x, V2Meter as C } from './sidebar-v2-adapters';\nimport D from './paryatech-lockup.png';\nimport O from './paryatech-mark.png';\nconst A = ({href, className, children, onClick, ...props}) => k.jsx('a',{href,className,onClick,...props,children});\nconst j = E.createContext(null);\nconst N = i();\nfunction M(){return E.useContext(j);}\nfunction i(){return {number:value=>new Intl.NumberFormat('en-IN').format(value)}}\n`;
await fs.writeFile(
  path.join(destination, "sidebar-v2.js"),
  prefix + body + "\nexport { I as SidebarV2 };\n",
);
await fs.writeFile(path.join(destination, "paryatech-lockup.png"), lockup);
await fs.writeFile(path.join(destination, "paryatech-mark.png"), mark);
const root = postcss.parse(cssBytes.toString());
const rules = [];
const variables = new Map();
const darkTokens = postcss.rule({
  selector: "[data-theme=dark] .pf-native-sidebar",
});
root.walkRules((rule) => {
  if (rule.selector.includes(":root"))
    rule.walkDecls(/^--pt-/, (declaration) =>
      variables.set(declaration.prop, declaration.value),
    );
  if (rule.selector === "[data-theme=dark]")
    rule.walkDecls(/^--pt-/, (declaration) =>
      darkTokens.append(declaration.clone()),
    );
  if (
    !/\.pt-(sidebar|nav-item|visually-hidden|notes-strip|credits|count-badge)(?:[\s.:#\[>{,+_-]|$)/.test(
      rule.selector,
    )
  )
    return;
  const clone = rule.clone();
  clone.selector = clone.selectors
    .map((selector) =>
      selector.startsWith("[data-theme=dark]")
        ? selector.replace(
            "[data-theme=dark]",
            "[data-theme=dark] .pf-native-sidebar",
          )
        : `.pf-native-sidebar ${selector}`,
    )
    .join(",");
  const ancestors = [];
  let ancestor = rule.parent;
  while (ancestor && ancestor.type !== "root") {
    if (ancestor.type === "atrule") ancestors.unshift(ancestor);
    ancestor = ancestor.parent;
  }
  let node = clone;
  for (const item of ancestors.reverse()) {
    const wrapper = item.clone({ nodes: [] });
    wrapper.append(node);
    node = wrapper;
  }
  rules.push(node);
});
const text =
  darkTokens.toString() +
  "\n" +
  rules.map((rule) => rule.toString()).join("\n");
const used = new Set(
  [...text.matchAll(/var\((--[\w-]+)/g)].map((match) => match[1]),
);
let prior = -1;
while (used.size !== prior) {
  prior = used.size;
  for (const name of [...used])
    for (const match of (variables.get(name) || "").matchAll(
      /var\((--[\w-]+)/g,
    ))
      used.add(match[1]);
}
const tokenRule = postcss.rule({ selector: ".pf-native-sidebar" });
for (const name of used)
  if (variables.has(name))
    tokenRule.append({
      prop: name,
      value: variables
        .get(name)
        .replace(/Onest Variable/g, "Onest")
        .replace(/Public Sans Variable/g, "Public Sans"),
    });
await fs.writeFile(
  path.join(destination, "sidebar-v2.css"),
  "/* Scoped, original Sidebar styles and token dependency closure. */\n" +
    tokenRule.toString() +
    "\n" +
    text +
    "\n",
);
await fs.writeFile(
  path.join(destination, "sidebar-v2.provenance.json"),
  JSON.stringify(
    {
      reference: base.replace("/assets/", "/explorer/components/Sidebar"),
      module: base + "AppShell-E42fqLxC.js",
      stylesheet: base + "index-L7LVNSwl.css",
      sha256: {
        module: crypto.createHash("sha256").update(moduleBytes).digest("hex"),
        stylesheet: crypto.createHash("sha256").update(cssBytes).digest("hex"),
      },
      integration:
        "Original Sidebar component bodies, pinned local brand assets, scoped original CSS, host React and primitive adapters; host font family aliases refer to the same loaded font files.",
    },
    null,
    2,
  ),
);
process.stdout.write(
  "Pinned the deployed v2 Sidebar implementation, brand assets, original styles, and provenance.\n",
);
