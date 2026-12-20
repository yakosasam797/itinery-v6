import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TextField } from "../TextField/TextField";

describe("TextField", () => {
  it("labels the input and wires hint via aria-describedby", () => {
    render(<TextField label="Vendor name" hint="As on the GST certificate" />);
    const input = screen.getByLabelText("Vendor name");
    expect(input).not.toHaveAttribute("aria-invalid");
    expect(input).toHaveAccessibleDescription("As on the GST certificate");
  });

  it("marks the input invalid and describes it with the error (replacing the hint)", () => {
    render(<TextField label="Email" hint="Work email" error="Enter a valid email" required />);
    const input = screen.getByLabelText("Email");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAttribute("aria-required", "true");
    expect(input).toHaveAccessibleDescription("Enter a valid email");
    expect(screen.queryByText("Work email")).not.toBeInTheDocument();
  });

  it("renders (optional) and keeps caller aria-describedby", () => {
    render(
      <>
        <span id="extra">Extra</span>
        <TextField label="Website" optional aria-describedby="extra" hint="Include https://" />
      </>,
    );
    expect(screen.getByText("(optional)")).toBeInTheDocument();
    expect(screen.getByRole("textbox")).toHaveAccessibleDescription("Extra Include https://");
  });
});
