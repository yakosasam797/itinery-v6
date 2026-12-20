import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "../../primitives";
import { PersonInline } from "../PersonInline/PersonInline";
import { ItemList } from "./ItemList";

describe("ItemList", () => {
  it("renders label, meta, value (with — for blanks), mono values and a trailing action", async () => {
    const onEdit = vi.fn();
    const { container } = render(
      <ItemList
        items={[
          { id: "birthday", icon: "cake", label: "Birthday", value: "14 Jun 1988", mono: true, action: <IconButton icon="pencil" label="Edit birthday" size="xs" variant="ghost" onClick={onEdit} /> },
          { id: "custom", icon: "calendar", label: "Custom date", meta: "Reminder 7 days before", value: null },
          { id: "linked", label: "BK-2026-0412" },
        ]}
      />,
    );
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Birthday14 Jun 1988");
    expect(screen.getByText("14 Jun 1988")).toHaveClass("pt-item-list__value--mono");
    expect(rows[1]).toHaveTextContent("Reminder 7 days before");
    expect(rows[1]!.querySelector(".pt-item-list__value")).toHaveTextContent("—");
    expect(rows[2]!.querySelector(".pt-item-list__value")).toBeNull();
    expect(container.querySelectorAll(".pt-item-list__icon")).toHaveLength(2);
    await userEvent.click(screen.getByRole("button", { name: "Edit birthday" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
  });

  it("keeps the label readable next to a long value (value column capped, value wraps)", async () => {
    render(<ItemList items={[{ id: "iban", icon: "landmark", label: "Account number", value: "GB82WEST12345698765432GB82WEST12345698765432", mono: true }]} />);
    expect(screen.getByText("Account number")).toHaveClass("pt-item-list__label");
    // jsdom cannot lay out grids (and the test config stubs CSS), so assert the stylesheet contract.
    // The UI tsconfig has no Node types, hence the untyped dynamic import. Vitest runs from packages/ui.
    const fs: { readFileSync: (path: string, encoding: "utf8") => string } = await import(/* @vite-ignore */ "node:fs" as string);
    const css = fs.readFileSync("src/content/ItemList/ItemList.css", "utf8");
    const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
    // Both row layouts (with and without an icon): label column 1fr, value column fit-content(60%) — never `auto`.
    expect(block(".pt-item-list__row")).toMatch(/grid-template-columns:\s*auto minmax\(0, 1fr\) fit-content\(60%\) auto;/);
    expect(block(".pt-item-list__row:not(:has(> .pt-item-list__icon))")).toMatch(/grid-template-columns:\s*minmax\(0, 1fr\) fit-content\(60%\) auto;/);
    expect(block(".pt-item-list__value")).toMatch(/overflow-wrap:\s*anywhere/);
  });

  it("renders the empty slot instead of an empty list", () => {
    render(<ItemList items={[]} empty={<p>No dates yet</p>} />);
    expect(screen.queryByRole("list")).toBeNull();
    expect(screen.getByText("No dates yet")).toBeInTheDocument();
  });
});

describe("PersonInline", () => {
  it("shows a decorative avatar, the name and subtitle", () => {
    const { container } = render(<PersonInline name="Meera Joseph" subtitle="Relationship owner" size="xs" />);
    expect(screen.getByText("Meera Joseph")).toBeInTheDocument();
    expect(screen.getByText("Relationship owner")).toBeInTheDocument();
    const avatar = container.querySelector(".pt-avatar")!;
    expect(avatar).toHaveAttribute("aria-hidden", "true");
    expect(avatar).toHaveClass("pt-avatar--xs", "pt-avatar--person");
  });
});
