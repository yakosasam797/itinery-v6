import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PhoneField } from "./PhoneField";
describe("PhoneField", () => {
  function Harness() { const [code, setCode] = useState("+91"); return <PhoneField label="Phone" countryCode={code} onCountryCodeChange={setCode} value="98765 43210" onValueChange={() => {}} />; }
  it("searches country names and dial codes, then selects with Enter", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(screen.getByRole("combobox", { name: "Country code" }));
    const search = screen.getByRole("combobox", { name: "Search country or code" });
    await user.type(search, "united arab");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.clear(search); await user.type(search, "+971"); await user.keyboard("{Enter}");
    expect(screen.getByRole("combobox", { name: "Country code" })).toHaveTextContent("+971");
    expect(screen.getByLabelText("Phone")).toHaveValue("98765 43210");
  });
  it("shows a no-matches state and closes with Escape", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(screen.getByRole("combobox", { name: "Country code" }));
    await user.type(screen.getByRole("combobox", { name: "Search country or code" }), "xyz");
    expect(screen.getByText("No countries found")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });
});
