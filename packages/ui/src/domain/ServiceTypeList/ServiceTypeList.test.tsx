import { render, screen, within } from "@testing-library/react";
import { ServiceTypeList } from "./ServiceTypeList";
import { ServiceTypeLabel } from "../ServiceTypeLabel/ServiceTypeLabel";
import { SERVICE_TYPES, SERVICE_TYPE_IDS } from "../serviceTypes";
import { ICON_NAMES } from "../../icons";

describe("ServiceTypeLabel", () => {
  it("renders the canonical icon and label", () => {
    const { container } = render(<ServiceTypeLabel type="accommodation" size="sm" />);
    expect(screen.getByText("Accommodation")).toBeInTheDocument();
    const icon = container.querySelector("svg")!;
    expect(icon).toHaveAttribute("data-icon", "hotel");
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveClass("pt-icon--sm");
  });

  it("maps every service type to a real icon", () => {
    for (const id of SERVICE_TYPE_IDS) expect(ICON_NAMES).toContain(SERVICE_TYPES[id].icon);
  });
});

describe("ServiceTypeList", () => {
  it("shows up to max labels and collapses the rest into +N", () => {
    render(
      <ServiceTypeList
        types={["accommodation", "transport", "activity", "flight", "visa"]}
        aria-label="Services offered by Trailmakers"
      />,
    );
    const list = screen.getByRole("list", { name: "Services offered by Trailmakers" });
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(4);
    expect(within(list).getByText("Accommodation")).toBeInTheDocument();
    expect(within(list).getByText("Activities")).toBeInTheDocument();
    expect(within(list).queryByText("Flights")).toBeNull();

    const more = screen.getByTestId("service-type-overflow");
    expect(more).toHaveTextContent("+2");
    expect(more).toHaveAttribute("tabindex", "0");
    expect(within(more).getByText("and 2 more: Flights, Visa")).toHaveClass("pt-visually-hidden");
  });

  it("stays on one line: last visible label shrinks first, the +N pill never shrinks", async () => {
    render(<ServiceTypeList types={["accommodation", "transport", "activity", "flight", "visa"]} size="sm" />);
    const list = screen.getByRole("list");
    const items = within(list).getAllByRole("listitem");
    expect(items[0]).not.toHaveAttribute("data-last-visible");
    expect(items[2]).toHaveAttribute("data-last-visible");
    expect(within(items[2]).getByText("Activities").parentElement).toHaveAttribute("title", "Activities");
    expect(items[3]).toHaveClass("pt-service-type-list__overflow");

    // jsdom cannot lay out (and the test config stubs CSS), so read the stylesheet and assert the contract.
    // The UI tsconfig has no Node types, hence the untyped dynamic import.
    // Vitest runs from packages/ui.
    const fs: { readFileSync: (path: string, encoding: "utf8") => string } = await import(/* @vite-ignore */ "node:fs" as string);
    const css = fs.readFileSync("src/domain/ServiceTypeList/ServiceTypeList.css", "utf8");
    const block = (selector: string) => css.slice(css.indexOf(`${selector} {`), css.indexOf("}", css.indexOf(`${selector} {`)));
    expect(block(".pt-service-type-list")).toMatch(/flex-wrap:\s*nowrap/);
    expect(block(".pt-service-type-list")).toMatch(/overflow:\s*hidden/);
    expect(block(".pt-service-type-list > li.pt-service-type-list__overflow")).toMatch(/flex:\s*none/);
    expect(block(".pt-service-type-list > li[data-last-visible]")).toMatch(/flex-shrink:\s*100/);
  });

  it("respects a custom max and de-duplicates", () => {
    render(<ServiceTypeList types={["flight", "flight", "visa", "rail"]} max={1} size="sm" />);
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
    expect(screen.getByTestId("service-type-overflow")).toHaveTextContent("+2");
  });

  it("renders no overflow when everything fits", () => {
    render(<ServiceTypeList types={["accommodation", "transport"]} />);
    expect(screen.queryByTestId("service-type-overflow")).toBeNull();
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("renders an em dash with screen-reader text when empty", () => {
    render(<ServiceTypeList types={[]} />);
    expect(screen.getByText("No service types")).toBeInTheDocument();
    expect(screen.queryByRole("list")).toBeNull();
  });
});
