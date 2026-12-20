import { useState } from "react";
import type { FormEvent } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "../../primitives";
import { Combobox } from "../../forms/Combobox/Combobox";
import { FormSection } from "../../forms/FormSection/FormSection";
import { SearchField } from "../../forms/SearchField/SearchField";
import { TextField } from "../../forms/TextField/TextField";
import { Modal } from "./Modal";
import { Sheet } from "../Sheet/Sheet";

describe("Modal / Sheet as a form", () => {
  it("submits on Enter in a field and from a footer submit button", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn((event: FormEvent<HTMLFormElement>) => event.currentTarget);
    const outerSubmit = vi.fn();
    render(
      // A page form around the dialog must not receive the dialog's submit (portal bubbling).
      <form onSubmit={outerSubmit}>
        <Modal
          open
          onOpenChange={() => {}}
          title="Edit vendor"
          onSubmit={onSubmit}
          footer={
            <Button variant="primary" type="submit">
              Save changes
            </Button>
          }
        >
          <TextField label="Vendor name" defaultValue="Trailmakers" />
        </Modal>
      </form>,
    );

    const dialog = screen.getByRole("dialog", { name: "Edit vendor" });
    const form = dialog.querySelector("form");
    expect(form).toHaveAttribute("novalidate");
    expect(form).toContainElement(screen.getByRole("button", { name: "Save changes" }));

    await user.type(screen.getByLabelText("Vendor name"), "{Enter}");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.results[0].value).toBe(form);

    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(outerSubmit).not.toHaveBeenCalled();
  });

  it("renders no form without onSubmit", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="New rate card" footer={<Button>Close</Button>}>
        <TextField label="Name" />
      </Sheet>,
    );
    expect(screen.getByRole("dialog").querySelector("form")).toBeNull();
  });

  it("Sheet submits too", async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <Sheet open onOpenChange={() => {}} title="New customer" onSubmit={onSubmit} footer={<Button type="submit">Add</Button>}>
        <TextField label="Full name" />
      </Sheet>,
    );
    await user.click(screen.getByRole("button", { name: "Add" }));
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });
});

describe("Modal / Sheet section headings", () => {
  it("FormSection titles are h2 on pages unless headingLevel says otherwise", () => {
    render(
      <>
        <FormSection title="Page section">
          <p>fields</p>
        </FormSection>
        <FormSection title="Forced" headingLevel={3}>
          <p>fields</p>
        </FormSection>
      </>,
    );
    expect(screen.getByRole("heading", { name: "Page section" }).tagName).toBe("H2");
    expect(screen.getByRole("heading", { name: "Forced" }).tagName).toBe("H3");
  });

  it("FormSection titles default to h3 inside a Modal", () => {
    render(
      <Modal open onOpenChange={() => {}} title="Edit vendor">
        <FormSection title="Identity">
          <p>fields</p>
        </FormSection>
      </Modal>,
    );
    expect(screen.getByRole("heading", { name: "Edit vendor" }).tagName).toBe("H2");
    expect(screen.getByRole("heading", { name: "Identity" }).tagName).toBe("H3");
  });

  it("Sheet provides h3 as well", () => {
    render(
      <Sheet open onOpenChange={() => {}} title="New customer">
        <FormSection title="Customer">
          <p>fields</p>
        </FormSection>
      </Sheet>,
    );
    expect(screen.getByRole("heading", { name: "Customer" }).tagName).toBe("H3");
  });
});

describe("Escape inside a dialog", () => {
  function SearchHarness({ onOpenChange }: { onOpenChange: (open: boolean) => void }) {
    const [query, setQuery] = useState("kochi");
    return (
      <Modal open onOpenChange={onOpenChange} title="Pick a vendor">
        <SearchField value={query} onValueChange={setQuery} placeholder="Search vendors" />
      </Modal>
    );
  }

  it("clears a non-empty SearchField first, then closes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<SearchHarness onOpenChange={onOpenChange} />);
    const search = screen.getByRole("searchbox", { name: "Search vendors" });
    search.focus();

    await user.keyboard("{Escape}");
    expect(search).toHaveValue("");
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("closes an open Combobox list first, then the dialog", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Sheet open onOpenChange={onOpenChange} title="New customer">
        <Combobox
          label="City"
          options={[
            { value: "kochi", label: "Kochi" },
            { value: "goa", label: "Goa" },
          ]}
          onValueChange={() => {}}
        />
      </Sheet>,
    );
    const trigger = screen.getByRole("combobox", { name: "City" });
    await user.click(trigger);
    expect(await screen.findByRole("listbox")).toBeInTheDocument();

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
