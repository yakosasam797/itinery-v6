import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { V4Itinerary } from "../site/src/proposal/v4-itinerary";
import { applyBaliPlan, initialOperationalProposal, type OperationalProposal } from "../site/src/proposal/l-model";
import { LCosting } from "../site/src/proposal/l-panels";
import { activateV4Rates, rateCardTestHref, reconcileV4Rates } from "../site/src/proposal/v4-rate-quotes";
import { ItineraryV3Shell } from "../site/src/proposal/itinerary-v3-shell";
import { getRateCard, getSupplySnapshot, listRateCards, listSuppliers, listVendors, resetSupply, saveRateCard } from "../site/src/supply";

const lakeId = "rc-acc-2627";
const route = (view: string, query = "") =>
  "/proposal.html?version=m&module=vendors&vendorView=" + view + query;

function useWorkspace(url: string, proposal?: OperationalProposal) {
  history.replaceState(null, "", url);
  const onNavigate = vi.fn();
  const user = userEvent.setup();
  render(
    <ItineraryV3Shell
      proposal={proposal}
      activeNavId="queries"
      onNavigate={onNavigate}
      breadcrumbs={[{ label: "Queries" }]}
      account={undefined}
      records={[]}
      activeRecordId={null}
      onOpenRecord={() => {}}
      onCloseRecord={() => {}}
      onSearch={() => {}}
    >
      <h1>Proposal studio</h1>
    </ItineraryV3Shell>,
  );
  return { user, onNavigate };
}

function setDate(label: string, date: string) {
  const input = screen.getByRole("textbox", { name: label });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value: date } });
  fireEvent.blur(input);
}
function setQuantity(label: string, value: string) {
  const input = screen.getByRole("spinbutton", { name: label });
  fireEvent.focus(input);
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
}

async function openSelect(user: ReturnType<typeof userEvent.setup>, label: string) {
  screen.getByRole("combobox", { name: label }).focus();
  await user.keyboard("{ArrowDown}");
}

beforeEach(() => {
  resetSupply();
});
beforeAll(() => {
  if (!window.matchMedia) vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  if (!HTMLElement.prototype.scrollIntoView)
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { configurable: true, value: vi.fn() });
});
afterEach(() => {
  history.replaceState(null, "", "/");
});

describe("V4 vendor workspace", () => {
  it("opens Vendors from the sidebar, lists seeded businesses, and filters by family", async () => {
    const { user } = useWorkspace("/proposal.html?version=m");
    const nav = screen.getByRole("navigation", { name: "Main" });
    await user.click(within(nav).getByRole("button", { name: "Vendors" }));
    expect(screen.getByRole("heading", { name: "Vendors" })).toBeInTheDocument();
    expect(screen.getByText("Example Hospitality")).toBeInTheDocument();
    expect(screen.getByText("Atlas Visa Services")).toBeInTheDocument();

    await user.click(screen.getByRole("tab", { name: /accommodation/i }));
    expect(screen.getByText("Example Hospitality")).toBeInTheDocument();
    expect(screen.queryByText("Atlas Visa Services")).not.toBeInTheDocument();
    expect(location.search).toContain("family=stay");
  });

  it("opens a vendor and its rate cards, then returns via the record Back action", async () => {
    const { user } = useWorkspace(route("vendors"));
    await user.click(screen.getByText("Example Hospitality"));
    expect(screen.getByRole("heading", { name: "Example Hospitality" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: /^rate cards/i }));
    await user.click(screen.getByText("Example Lake Resort 2026–27"));
    expect(screen.getByRole("table", { name: "Room prices" })).toBeInTheDocument();
    expect(location.search).toContain("id=rc-acc-2627");
    await user.click(screen.getByRole("button", { name: "Back to rate cards" }));
    expect(screen.getByRole("tab", { name: /^rate cards/i })).toHaveAttribute("aria-selected", "true");
  });

  it("loads the Lake Resort matrix, saves an edited cell, and shows its history entry", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=prices"));
    const first = getRateCard(lakeId)!;
    const matrix = screen.getByRole("table", { name: "Room prices" });
    expect(within(matrix).getByRole("rowheader", { name: /Garden View/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Edit prices" }));
    const cell = within(screen.getByRole("grid", { name: "Room prices · Low" })).getAllByRole("gridcell")[0];
    fireEvent.doubleClick(cell);
    const input = within(cell).getByRole("textbox");
    fireEvent.change(input, { target: { value: "6310" } });
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(getRateCard(lakeId)?.revision).toBe(first.revision + 1);
    await user.click(screen.getByRole("tab", { name: /history/i }));
    expect(screen.getByText("Vimal Joseph saved prices")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "History" })).getByText("₹6,310")).toBeInTheDocument();
  });

  it("guards unsaved prices and keeps them when the discard prompt is cancelled", async () => {
    const { user, onNavigate } = useWorkspace(route("rate-card", "&id=" + lakeId + "&editing=1"));
    const first = getRateCard(lakeId)!;
    const cell = within(screen.getByRole("grid", { name: "Room prices · Low" })).getAllByRole("gridcell")[0];
    fireEvent.doubleClick(cell);
    fireEvent.change(within(cell).getByRole("textbox"), { target: { value: "6310" } });
    await user.keyboard("{Enter}");
    const nav = screen.getByRole("navigation", { name: "Main" });
    await user.click(within(nav).getByRole("button", { name: "Queries" }));
    expect(screen.getByRole("alertdialog", { name: "Discard 1 change?" })).toBeInTheDocument();
    await user.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Cancel" }));
    expect(cell).toHaveTextContent("₹6,310");
    expect(onNavigate).not.toHaveBeenCalled();
    await user.click(within(nav).getByRole("button", { name: "Queries" }));
    await user.click(screen.getByRole("button", { name: "Discard changes" }));
    expect(screen.getByRole("heading", { name: "Proposal studio" })).toBeInTheDocument();
    expect(getRateCard(lakeId)?.revision).toBe(first.revision);
  });

  it("duplicates the card for 2027–28", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=prices"));
    await user.click(screen.getByRole("button", { name: /^More actions for Example Lake Resort/ }));
    await user.click(screen.getByRole("menuitem", { name: "Duplicate for next year" }));
    expect(screen.getByRole("dialog", { name: "Duplicate for 2027–28" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Create 2027–28 card" }));
    const copy = listRateCards().find((card) => card.clonedFrom?.cardId === lakeId);
    expect(copy).toMatchObject({
      validFrom: "2027-04-01",
      validTo: "2028-03-31",
      yearLabel: "2027–28",
      revision: 1,
    });
    expect(screen.getByRole("heading", { name: copy!.name })).toBeInTheDocument();
  });

  it("creates a vendor, links an accommodation supplier, and opens a new empty card for it", async () => {
    const { user } = useWorkspace(route("vendor-new"));
    await user.type(screen.getByRole("textbox", { name: "Vendor name" }), "Coconut Cove Partners");
    await user.type(screen.getByRole("textbox", { name: "City" }), "Kochi");
    await user.click(screen.getByRole("button", { name: "Create vendor" }));
    expect(screen.getByRole("heading", { name: "Coconut Cove Partners" })).toBeInTheDocument();
    await user.click(screen.getByRole("tab", { name: "Suppliers" }));
    await user.click(screen.getByRole("button", { name: "Add supplier" }));
    await user.click(screen.getByRole("menuitem", { name: /^Accommodation/ }));
    await user.type(screen.getByRole("textbox", { name: "Property name" }), "Coconut Cove");
    await user.type(screen.getByRole("textbox", { name: "Room name" }), "Cottage");
    await user.click(screen.getByRole("button", { name: "Add supplier" }));
    expect(screen.getByRole("heading", { name: "Coconut Cove" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New rate card" }));
    await user.click(screen.getByRole("button", { name: "Create card" }));
    const supplier = listSuppliers().find((item) => item.name === "Coconut Cove");
    const vendor = listVendors().find((item) => item.name === "Coconut Cove Partners");
    const card = listRateCards().find((item) => item.supplierId === supplier?.id);
    expect(card).toMatchObject({ vendorId: vendor?.id, pricing: { kind: "stay", prices: {} } });
    expect(screen.getByRole("grid", { name: "Room prices" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeInTheDocument();
  });

  it("persists not offered separately from free prices", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&editing=1"));
    const grid = () => screen.getByRole("grid", { name: "Room prices · Low" });
    const [notOffered, free] = within(grid()).getAllByRole("gridcell");
    fireEvent.doubleClick(notOffered);
    fireEvent.change(within(notOffered).getByRole("textbox"), { target: { value: "NA" } });
    await user.keyboard("{Enter}");
    fireEvent.doubleClick(free);
    fireEvent.change(within(free).getByRole("textbox"), { target: { value: "0" } });
    await user.keyboard("{Enter}");
    await user.click(screen.getByRole("button", { name: "Save" }));
    const cells = within(screen.getByRole("table", { name: "Room prices" })).getAllByRole("cell")
      .filter((cell) => cell.hasAttribute("data-rate-state"));
    expect(cells[0]).toHaveTextContent("N/A");
    expect(cells[1]).toHaveTextContent("Free");
    expect(getRateCard(lakeId)).toMatchObject({ notOffered: expect.arrayContaining([expect.any(String)]) });
  });

  it("prices Garden View CP with and without an extra bed for a child aged eight", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=test"));
    setDate("Check-in", "12/10/2026");
    setQuantity("Nights", "3");
    await openSelect(user, "Meal plan");
    await user.click(screen.getByRole("option", { name: /^CP ·/ }));
    await user.click(screen.getByRole("button", { name: /guests/i }));
    await user.click(screen.getByRole("button", { name: "More children" }));
    await openSelect(user, "Child 1 age");
    await user.click(screen.getByRole("option", { name: /^8/ }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    const supplierPrice = screen.getByText("Supplier price").closest("li");
    expect(supplierPrice).toHaveTextContent("₹24,300");

    await user.click(screen.getByRole("button", { name: "Guests" }));
    await user.click(screen.getByRole("button", { name: "More extra beds" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(supplierPrice).toHaveTextContent("₹26,400");

    await user.click(screen.getByRole("button", { name: "Guests" }));
    await user.click(screen.getByRole("button", { name: "More extra beds" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    expect(screen.getByRole("link", { name: "Choose no more than one extra bed per child." }))
      .toHaveAttribute("href", "#test-price-inputs");
    expect(screen.queryByText("Selling price")).not.toBeInTheDocument();
  });

  it("quotes ₹16,800 in UAE visa fees for two tourist applicants", () => {
    useWorkspace(route("rate-card", "&id=rc-visa-uae&tab=test"));
    setDate("Application date", "15/05/2026");
    const supplierPrice = screen.getByText("Supplier price").closest("li");
    expect(supplierPrice).toHaveTextContent("₹16,800");
    expect(screen.getByText("Your cost").closest("li")).toHaveTextContent("₹17,700");
  });

  it("uses the saved Indian billing rules when fixtures spell out the country", () => {
    useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=taxes"));
    expect(screen.getByText("GST included in prices")).toBeInTheDocument();
    expect(screen.getByText("Room price up to ₹7,500 per night")).toBeInTheDocument();
  });

  it("restores browser history and keeps V3 Vendors outside the preview", async () => {
    const { user } = useWorkspace("/proposal.html?version=l");
    await user.click(
      within(screen.getByRole("navigation", { name: "Main" })).getByRole("button", { name: "Vendors" }),
    );
    expect(screen.getByRole("dialog", { name: "Vendors" })).toHaveTextContent(
      "outside this itinerary preview",
    );
    expect(location.search).not.toContain("module=vendors");
  });

  it("restores a vendor record on browser Back from its rate card tab", async () => {
    const { user } = useWorkspace(route("vendors"));
    await user.click(screen.getByText("Example Hospitality"));
    await user.click(screen.getByRole("tab", { name: /^rate cards/i }));
    history.back();
    await waitFor(() =>
      expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true"),
    );
  });
});

function baliProposal() {
  const supply = getSupplySnapshot();
  return activateV4Rates(reconcileV4Rates(applyBaliPlan(initialOperationalProposal()), supply, "2026-11-23T10:00:00Z"), supply);
}

function renderBaliItinerary(proposal: OperationalProposal) {
  return render(<V4Itinerary p={proposal} disabled={false} onDay={vi.fn()} onTitle={vi.fn()}
    onCopyDay={vi.fn()} onMoveDay={vi.fn()} onRemoveDay={vi.fn()}
    onAddDay={vi.fn()} onAdd={vi.fn()} onEdit={vi.fn()} onRefreshRate={vi.fn()} onImage={vi.fn()} onRemove={vi.fn()} />);
}

describe("Round 4 critique regressions", () => {
  it("shows one family tab bar and an honest empty state for the Upcoming status filter", async () => {
    const { user } = useWorkspace(route("rate-cards"));
    expect(screen.getAllByRole("tablist")).toHaveLength(1);
    expect(screen.getByRole("tab", { name: /all families/i })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Filters" }));
    await user.click(screen.getByRole("radio", { name: /upcoming/i }));
    const apply = screen.queryByRole("button", { name: /apply filters|show results/i });
    if (apply) await user.click(apply);
    expect(screen.getByText("No upcoming rate cards")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Clear filters" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Open Ending soon" })).toBeInTheDocument();
  });

  it("uses supplier names and actual validity for the seeded card titles", () => {
    useWorkspace(route("rate-cards"));
    expect(screen.getByText("UAE Tourist Visa Apr–Sep 2026")).toBeInTheDocument();
    expect(screen.getByText("Kochi local sightseeing Oct 26–Mar 27")).toBeInTheDocument();
  });

  it("shows GST before cost and selling price while keeping the source warning outside the blocker alert", () => {
    const card = getRateCard(lakeId)!;
    saveRateCard({ ...card, source: { ...card.source, confirmed: false } });
    useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=test"));
    setDate("Check-in", "12/10/2026");
    const receipt = screen.getByRole("region", { name: "Price breakdown" });
    const text = receipt.textContent ?? "";
    const positions = ["Supplier price", "GST", "Your cost", "Markup", "Selling price"].map((label) => text.indexOf(label));
    expect(positions[0]).toBeGreaterThanOrEqual(0);
    expect(positions.every((position, index) => index === 0 || position > positions[index - 1])).toBe(true);
    expect(screen.getByText("Supplier rates are unverified.")).toBeInTheDocument();
    expect(within(receipt).queryByRole("alert")).not.toBeInTheDocument();
    setDate("Check-in", "05/04/2027");
    const alert = within(receipt).getByRole("alert");
    expect(alert).toHaveTextContent("Can't price this yet");
    expect(within(alert).getByRole("link", { name: /outside its validity/i })).toHaveAttribute("href", "#test-price-inputs");
    expect(alert).not.toHaveTextContent("Supplier rates are unverified");
    expect(within(receipt).queryByText("Selling price")).not.toBeInTheDocument();
    expect(within(receipt).getByText("Known so far")).toBeInTheDocument();
  });

  it("links from the Bali blocker into the exact blank adult cell, preserving proposal context", async () => {
    const proposal = baliProposal();
    sessionStorage.setItem("parya.m.itinerary-tab", "activity");
    const { unmount } = renderBaliItinerary(proposal);
    const link = screen.getByRole("link", { name: /add the adult price on butterfly garden/i });
    const target = new URL(link.getAttribute("href")!, location.href);
    expect(target.searchParams.get("tab")).toBe("prices");
    expect(target.searchParams.get("editing")).toBe("1");
    expect(target.searchParams.get("focus")).toContain("activity-person:");
    expect(target.searchParams.get("proposal")).toBe(proposal.id);
    unmount();
    const { user } = useWorkspace(target.pathname + target.search, proposal);
    const cell = within(screen.getByRole("grid", { name: "Per person by age" }))
      .getAllByRole("gridcell").find((item) => item.getAttribute("data-rate-state") === "blank");
    await waitFor(() => expect(cell).toHaveFocus());
    expect(cell).toHaveAttribute("data-vendor-focus", "true");
    expect(screen.getByRole("link", { name: "Back to proposal" })).toHaveAttribute("href", expect.stringContaining("section=Itinerary"));
    await user.keyboard("{Enter}1200{Enter}");
    await user.click(screen.getByRole("button", { name: "Save and return to proposal" }));
    expect(screen.getByRole("heading", { name: "Proposal studio" })).toBeInTheDocument();
    expect(getRateCard("rc-family-butterfly")?.revision).toBe(2);
    sessionStorage.removeItem("parya.m.itinerary-tab");
  });

  it("prefills Test price from the proposal's check-in, nights and party", () => {
    const proposal = baliProposal();
    const stay = proposal.days[0].services.find(({ type }) => type === "Stay")!;
    useWorkspace("/proposal.html" + rateCardTestHref(proposal, stay, "rc-sem-resort"), proposal);
    expect(screen.getByRole("textbox", { name: "Check-in" })).toHaveValue("17 Jan 2027");
    expect(screen.getByRole("spinbutton", { name: "Nights" })).toHaveValue("3");
    expect(screen.getByRole("button", { name: /guests/i })).toHaveTextContent(/3 adults.*1 child/i);
    const receipt = within(screen.getByRole("region", { name: "Price breakdown" }));
    expect(receipt.getByText("Supplier price").closest("li")).toHaveTextContent("₹38,400");
    expect(receipt.getByText("Child (8) · extra bed")).toBeInTheDocument();
    expect(receipt.getAllByText("Deluxe · CP · Low")).toHaveLength(2);
    expect(receipt.queryByText(/deluxe-child/)).not.toBeInTheDocument();
  });

  it("groups two rooms across three nights and expands the individual nights", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=test"));
    setDate("Check-in", "12/10/2026");
    setQuantity("Nights", "3");
    setQuantity("Rooms", "2");
    expect(screen.getByText("Garden View · EP · Shoulder")).toBeInTheDocument();
    expect(screen.getByText(/2 rooms × 3 nights/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show nightly lines" }));
    expect(screen.getAllByText("Garden View · EP")).toHaveLength(6);
    expect(screen.getByRole("button", { name: "Hide nightly lines" })).toHaveAttribute("aria-expanded", "true");
  });

  it("shows missing Bali rates in the day subtotal and links to them in Costing", () => {
    const proposal = baliProposal();
    const itinerary = renderBaliItinerary(proposal);
    const day = screen.getByRole("article", { name: /^Day 6,/ });
    expect(within(day).getByRole("link", { name: /1 rate needed.*butterfly/i })).toHaveAttribute("href", expect.stringContaining("focus=activity-person"));
    expect(within(day).getByText("₹6,720")).toBeInTheDocument();
    itinerary.unmount();
    render(<LCosting p={activateV4Rates(proposal, getSupplySnapshot())} onPatch={vi.fn()} onTab={vi.fn()} onDirtyChange={vi.fn()} />);
    expect(screen.getByText("Awaiting rates")).toBeInTheDocument();
    const missing = within(screen.getByLabelText("Rates needed"));
    expect(missing.getByText("Butterfly garden family visit")).toBeInTheDocument();
    expect(missing.getByRole("link", { name: "Add adult price" })).toHaveAttribute("href", expect.stringContaining("section=Costing"));
  });

  it("offers a room action for a specific capacity blocker", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=" + lakeId + "&tab=test"));
    setDate("Check-in", "12/10/2026");
    await user.click(screen.getByRole("button", { name: "Guests" }));
    await user.click(screen.getByRole("button", { name: "More adults" }));
    await user.click(screen.getByRole("button", { name: "More adults" }));
    await user.click(screen.getByRole("button", { name: "Done" }));
    const alert = within(screen.getByRole("alert"));
    expect(alert.getByRole("link", { name: "Garden View sleeps up to 3. 4 guests need 2 rooms." })).toHaveAttribute("href", "#test-price-inputs");
    await user.click(alert.getByRole("button", { name: "Add a room" }));
    expect(screen.getByRole("spinbutton", { name: "Rooms" })).toHaveValue("2");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("focuses the dates field for a required supplement with no dates", async () => {
    const { user } = useWorkspace(route("rate-card", "&id=rc-hill-2627&tab=test"));
    await user.click(screen.getByRole("link", { name: /heating charge/i }));
    const dates = within(screen.getByRole("dialog")).getByRole("button", { name: /^Dates/ });
    await waitFor(() => expect(dates).toHaveFocus());
    expect(dates).toHaveAttribute("data-vendor-focus", "true");
  });

  it("carries a three-night stay through Day plan and Stays without adding a second booking", async () => {
    sessionStorage.removeItem("parya.m.itinerary-tab");
    const user = userEvent.setup();
    renderBaliItinerary(baliProposal());
    const day = screen.getByRole("article", { name: /^Day 2,/ });
    await user.click(within(day).getByRole("button", { name: /Seminyak Family Resort · Staying · night 2 of 3/ }));
    expect(within(day).getByText("Staying · night 2 of 3")).toBeInTheDocument();
    expect(within(day).getByText("Seminyak Family Resort")).toBeInTheDocument();
    expect(within(day).queryByRole("button", { name: /add.*stay/i })).not.toBeInTheDocument();
    expect(within(screen.getByRole("article", { name: /^Day 1,/ })).getByText("3 nights · 2 rooms")).toBeInTheDocument();
    sessionStorage.removeItem("parya.m.itinerary-tab");
  });

  it("labels the itinerary days when a draft has no start date", () => {
    renderBaliItinerary({ ...baliProposal(), start: "" });
    expect(screen.getByRole("article", { name: "Day 1, Date not set" })).toBeInTheDocument();
  });
});
