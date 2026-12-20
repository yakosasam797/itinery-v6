import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Modal } from "../../overlays/Modal/Modal";
import { Combobox } from "../Combobox/Combobox";
import { MultiSelect } from "../MultiSelect/MultiSelect";
import { PhoneField } from "../PhoneField/PhoneField";
import { SelectField } from "../SelectField/SelectField";

// Load the real stylesheet: the bug was a selector keyed on any [data-state="open"] ancestor
// (the open Modal), which flipped every closed chevron inside dialogs. Vitest runs with
// `css: false` (imports and ?raw come back empty), so read the file through Node directly.
type NodeFs = { readFileSync(path: string, encoding: "utf8"): string };
type NodeUrl = { URL: typeof URL; fileURLToPath(url: URL): string };
const nodeProcess = (globalThis as unknown as { process: { getBuiltinModule(id: "node:fs"): NodeFs; getBuiltinModule(id: "node:url"): NodeUrl } }).process;
// Use Node's constructor to avoid Vite rewriting a static new URL asset into a browser URL.
const nodeUrl = nodeProcess.getBuiltinModule("node:url");
const cssPath = nodeUrl.fileURLToPath(new nodeUrl.URL("./control.css", import.meta.url));
const css = nodeProcess
  .getBuiltinModule("node:fs")
  .readFileSync(cssPath, "utf8");
let style: HTMLStyleElement;
beforeAll(() => {
  style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);
});
afterAll(() => style.remove());

const flipped = (el: Element) => getComputedStyle(el).transform === "rotate(180deg)";
const chevronOf = (el: Element) => el.querySelector(".pt-control__chevron")!;
const options = [
  { value: "kochi", label: "Kochi" },
  { value: "goa", label: "Goa" },
];

describe("dropdown chevrons", () => {
  it("point down inside an open Modal until their own list opens", async () => {
    const user = userEvent.setup();
    render(
      <Modal open onOpenChange={() => {}} title="Edit vendor">
        <SelectField label="Type" options={options} />
        <Combobox label="City" options={options} onValueChange={() => {}} />
        <MultiSelect label="Regions" options={options} value={[]} onValueChange={() => {}} />
        <PhoneField label="Phone" countryCode="+91" onCountryCodeChange={() => {}} value="" onValueChange={() => {}} />
      </Modal>,
    );
    const select = screen.getByRole("combobox", { name: "Type" });
    const city = screen.getByRole("combobox", { name: "City" });
    const regions = screen.getByRole("combobox", { name: "Regions" });
    const code = screen.getByRole("combobox", { name: "Country code" });
    for (const trigger of [select, city, regions, code]) expect(flipped(chevronOf(trigger))).toBe(false);

    await user.click(city);
    expect(city).toHaveAttribute("data-state", "open");
    expect(flipped(chevronOf(city))).toBe(true);
    for (const trigger of [select, regions, code]) expect(flipped(chevronOf(trigger))).toBe(false);
  });
});
