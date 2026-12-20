import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RateVersionBar, type RateVersion } from "./RateVersionBar";

const versions: RateVersion[] = [
  { id: "v5", label: "v5", status: "draft", at: "2026-09-26T11:00:00+05:30", note: "Peak revision" },
  { id: "v4", label: "v4", status: "published", at: "2026-08-12", note: "Peak +6%" },
  { id: "v3", label: "v3", status: "archived", at: "2026-06-02" },
];

describe("RateVersionBar", () => {
  it("shows the selected version, its status and summary", () => {
    render(<RateVersionBar versions={versions} value="v4" onValueChange={() => {}} />);
    expect(screen.getByRole("group", { name: "Rate card version" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Version v4/ })).toBeInTheDocument();
    expect(screen.getByText("Published", { selector: ".pt-status-chip *, .pt-status-chip" })).toBeInTheDocument();
    expect(screen.getByText(/Published 12 Aug 2026 · Peak \+6%/)).toBeInTheDocument();
  });

  it("marks an older version as superseded", () => {
    render(<RateVersionBar versions={versions} value="v3" onValueChange={() => {}} />);
    expect(screen.getByText(/Superseded by v4/)).toBeInTheDocument();
  });

  it("switches versions from the menu", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<RateVersionBar versions={versions} value="v4" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("button", { name: /Version v4/ }));
    await user.click(await screen.findByRole("menuitemradio", { name: /v3 · Archived/ }));
    expect(onValueChange).toHaveBeenCalledWith("v3");
  });

  it("summarises changes and issues and wires Discard / Publish", async () => {
    const user = userEvent.setup();
    const onDiscard = vi.fn();
    const onPublish = vi.fn();
    render(<RateVersionBar versions={versions} value="v5" onValueChange={() => {}} changes={3} issues={{ errors: 1, warnings: 2 }} onDiscard={onDiscard} onPublish={onPublish} publishDisabled />);
    expect(screen.getByText("3 unsaved changes")).toBeInTheDocument();
    expect(screen.getByText("1 error")).toBeInTheDocument();
    expect(screen.getByText("2 warnings")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(onDiscard).toHaveBeenCalled();
  });

  it("hides Discard without changes and Publish without a handler", () => {
    render(<RateVersionBar versions={versions} value="v4" onValueChange={() => {}} onDiscard={() => {}} />);
    expect(screen.queryByRole("button", { name: "Discard changes" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Publish" })).toBeNull();
  });
});
