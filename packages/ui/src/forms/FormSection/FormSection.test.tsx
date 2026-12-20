import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { FormGrid } from "../FormGrid/FormGrid";
import { FormSection } from "../FormSection/FormSection";
import { TextField } from "../TextField/TextField";

describe("FormSection + FormGrid", () => {
  it("labels the section by its title and spans full-width fields", () => {
    render(
      <FormSection title="Identity" description="Name the business." icon="store">
        <FormGrid columns={2}>
          <TextField label="Name" />
          <TextField label="Notes" span="full" />
        </FormGrid>
      </FormSection>,
    );
    expect(screen.getByRole("region", { name: "Identity" })).toBeInTheDocument();
    const notesField = screen.getByLabelText("Notes").closest(".pt-field");
    expect(notesField).toHaveAttribute("data-span", "full");
  });
});
