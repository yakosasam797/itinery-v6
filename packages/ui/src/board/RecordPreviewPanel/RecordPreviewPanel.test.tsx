import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RecordPreviewPanel, RecordPreviewSection } from "./RecordPreviewPanel";
import { Button } from "../../primitives";

function Harness({ onOpenRecord = () => {} }: { onOpenRecord?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Goa beach escape
      </button>
      <RecordPreviewPanel
        open={open}
        onOpenChange={setOpen}
        title="Goa beach escape for the Jain family"
        reference="QRY-2118"
        referenceLabel="Query reference"
        status={<span>Quoting</span>}
        onOpenRecord={onOpenRecord}
        actions={<Button variant="primary">Build proposal</Button>}
      >
        <RecordPreviewSection title="Summary">Facts</RecordPreviewSection>
        <RecordPreviewSection title="Activity" flush>
          Timeline
        </RecordPreviewSection>
      </RecordPreviewPanel>
    </>
  );
}

describe("RecordPreviewPanel", () => {
  it("opens as a drawer dialog with identity, sections and footer actions; Escape returns focus", async () => {
    const user = userEvent.setup();
    const onOpenRecord = vi.fn();
    render(<Harness onOpenRecord={onOpenRecord} />);
    const trigger = screen.getByRole("button", { name: "Goa beach escape" });
    trigger.focus();
    await user.keyboard("{Enter}");

    const dialog = screen.getByRole("dialog", { name: "Goa beach escape for the Jain family" });
    expect(within(dialog).getByText("QRY-2118")).toBeInTheDocument();
    expect(within(dialog).getByRole("heading", { level: 3, name: "Summary" })).toBeInTheDocument();
    expect(within(dialog).getByRole("region", { name: "Activity" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Build proposal" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Open full record" }));
    expect(onOpenRecord).toHaveBeenCalledTimes(1);

    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
