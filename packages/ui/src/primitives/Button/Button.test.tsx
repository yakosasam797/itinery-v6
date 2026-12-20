import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./Button";

describe("Button", () => {
  it("defaults to type=button and fires onClick", async () => {
    const onClick = vi.fn();
    render(<Button onClick={onClick}>Save</Button>);
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toHaveClass("pt-button--secondary", "pt-button--sm");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("loading disables the button, sets aria-busy and blocks clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button variant="primary" loading onClick={onClick}>
        Create vendor
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Create vendor" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(button.querySelector(".pt-spinner")).not.toBeNull();
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("keeps tertiary detail actions keyboard accessible with or without an icon", async () => {
    const edit = vi.fn();
    render(<><Button variant="tertiary" onClick={edit}>Edit details</Button><Button variant="tertiary" leadingIcon="pencil">Edit contact</Button></>);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Edit details" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(edit).toHaveBeenCalledTimes(1);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Edit contact" })).toHaveFocus();
  });

  it("renders named icons", () => {
    render(<Button leadingIcon="plus" trailingIcon="chevron-down">Add</Button>);
    const button = screen.getByRole("button", { name: "Add" });
    expect(button.querySelector('[data-icon="plus"]')).not.toBeNull();
    expect(button.querySelector('[data-icon="chevron-down"]')).not.toBeNull();
  });

  it("supports the input companion size with keyboard activation and normal form semantics", async () => {
    const onClick = vi.fn();
    render(<Button size="input" leadingIcon="plus" onClick={onClick}>Create customer</Button>);
    const button = screen.getByRole("button", { name: "Create customer" });
    expect(button).toHaveClass("pt-button--input");
    expect(button).toHaveAttribute("type", "button");
    expect(button.querySelector('[data-icon="plus"]')).toHaveClass("pt-icon--md");
    button.focus();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("blocks an input-size loading action and keeps its accessible name", async () => {
    const onClick = vi.fn();
    render(<Button size="input" loading onClick={onClick}>Create customer</Button>);
    const button = screen.getByRole("button", { name: "Create customer" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });
});
