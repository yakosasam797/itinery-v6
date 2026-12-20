import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FileDropzone } from "./FileDropzone";

describe("FileDropzone", () => {
  it("calls onFile with a chosen file", async () => {
    const onFile = vi.fn();
    render(<FileDropzone accept=".xlsx,.csv" hint="XLSX or CSV · maximum 10 MB" onFile={onFile} />);
    expect(screen.getByText("XLSX or CSV · maximum 10 MB")).toBeInTheDocument();
    const file = new File(["name,city\nTrailmakers,Kochi"], "vendors.csv", { type: "text/csv" });
    await userEvent.upload(screen.getByLabelText("Choose file"), file);
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("calls onFile for a dropped file and rejects unsupported types", () => {
    const onFile = vi.fn();
    const { container } = render(<FileDropzone accept=".xlsx,.csv" onFile={onFile} />);
    const target = container.querySelector(".pt-file-dropzone__target")!;
    const bad = new File(["x"], "photo.png", { type: "image/png" });
    fireEvent.drop(target, { dataTransfer: { files: [bad] } });
    expect(onFile).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("photo.png is not a supported file type.");
    const good = new File(["x"], "vendors.xlsx");
    fireEvent.drop(target, { dataTransfer: { files: [good] } });
    expect(onFile).toHaveBeenCalledWith(good);
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("shows the ready state with size, Replace and remove", async () => {
    const onClear = vi.fn();
    render(<FileDropzone file={{ name: "sample.csv", size: 12_700 }} onFile={() => {}} onClear={onClear} />);
    expect(screen.getByText("sample.csv")).toBeInTheDocument();
    expect(screen.getByText("Ready to import · 12.4 KB")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Replace" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remove sample.csv" }));
    expect(onClear).toHaveBeenCalled();
  });
});
