import { PARYATECH_NAV, paryatechNav } from "./nav";

describe("paryatechNav", () => {
  it("matches the prototype sidebar order", () => {
    expect(PARYATECH_NAV.map((g) => g.items.map((i) => i.label))).toEqual([
      ["Home", "Inbox", "News", "Tasks"],
      ["Queries", "Packages", "Bookings"],
      ["Customers", "Vendors"],
      ["Finance", "Team", "Automations", "Insights", "Settings"],
    ]);
  });

  it("applies counts, hides modules and drops empty groups without mutating the source", () => {
    const onSelect = vi.fn();
    const nav = paryatechNav({
      counts: { tasks: 4, inbox: 0 },
      hide: ["customers", "vendors", "news"],
      href: (id) => `/${id}`,
      onSelect,
    });
    expect(nav.map((g) => g.id)).toEqual(["workspace", "sales", "operations"]);
    const tasks = nav[0]!.items.find((i) => i.id === "tasks")!;
    expect(tasks.count).toBe(4);
    expect(tasks.href).toBe("/tasks");
    expect(nav[0]!.items.find((i) => i.id === "inbox")!.count).toBeUndefined();
    expect(nav[0]!.items.map((i) => i.id)).not.toContain("news");
    tasks.onSelect!();
    expect(onSelect).toHaveBeenCalledWith("tasks");
    expect(PARYATECH_NAV[0]!.items[3]!.count).toBeUndefined();
  });
});


describe("configured sidebar children", () => {
  it("preserves explicit child destinations and callbacks while canonical routing remains unchanged", () => {
    const selectChild = vi.fn(), selectParent = vi.fn(), expandChild = vi.fn();
    const href = vi.fn((id: string) => `/${id}`);
    const nav = paryatechNav({ href, onSelect: selectParent, counts: { queries: 12, "queries-mine": 3 }, children: {
      queries: [{ id: "queries-mine", label: "My queries", icon: "queries", href: "/queries?owner=me", onSelect: selectChild, expanded: false, onExpandedChange: expandChild }],
    } });
    const queries = nav.find((group) => group.id === "sales")!.items[0]!;
    expect(queries.href).toBe("/queries");
    expect(queries.count).toBe(12);
    const child = queries.children![0]!;
    expect(child.href).toBe("/queries?owner=me");
    expect(child.count).toBe(3);
    expect(child.expanded).toBe(false);
    expect(child.onExpandedChange).toBe(expandChild);
    child.onSelect!();
    expect(selectChild).toHaveBeenCalledOnce();
    expect(selectParent).not.toHaveBeenCalled();
    queries.onSelect!();
    expect(selectParent).toHaveBeenCalledWith("queries");
    expect(href.mock.calls.some(([id]) => id === "queries-mine")).toBe(false);
  });

  it("recursively hides child IDs and hiding a canonical parent omits the whole subtree", () => {
    const children = { queries: [{ id: "queries-shared", label: "Shared", icon: "queries" as const, children: [
      { id: "queries-team", label: "Team", icon: "team" as const },
      { id: "queries-private", label: "Private", icon: "queries" as const },
    ] }] };
    const nav = paryatechNav({ children, hide: ["queries-private"] });
    expect(nav.find((group) => group.id === "sales")!.items[0]!.children![0]!.children!.map((child) => child.id)).toEqual(["queries-team"]);
    const hidden = paryatechNav({ children, hide: ["queries"] });
    expect(hidden.flatMap((group) => group.items).some((item) => item.id === "queries")).toBe(false);
    expect(children.queries[0]!.children).toHaveLength(2);
  });

  it("returns independent trees and updates child counts without mutating supplied configuration", () => {
    const child = { id: "queries-mine", label: "My queries", icon: "queries" as const, count: 5, children: [{ id: "queries-local", label: "Local", icon: "queries" as const }] };
    const first = paryatechNav({ children: { queries: [child] }, counts: { "queries-mine": 0 } });
    const second = paryatechNav({ children: { queries: [child] } });
    const node = first.find((group) => group.id === "sales")!.items[0]!.children![0]!;
    expect(node.count).toBeUndefined();
    node.label = "Changed";
    node.children![0]!.label = "Also changed";
    const other = second.find((group) => group.id === "sales")!.items[0]!.children![0]!;
    expect(other.label).toBe("My queries");
    expect(other.count).toBe(5);
    expect(other.children![0]!.label).toBe("Local");
    expect(child.label).toBe("My queries");
    expect(child.children[0]!.label).toBe("Local");
    expect(PARYATECH_NAV.flatMap((group) => group.items).every((item) => !item.children)).toBe(true);
  });

  it("preserves controlled and initial false values and scopes expansion callbacks to canonical parents", () => {
    const onExpandedChange = vi.fn(), childChange = vi.fn();
    const nav = paryatechNav({ children: { queries: [{ id: "queries-team", label: "Team", icon: "team", defaultExpanded: true, onExpandedChange: childChange }] }, expanded: { queries: false }, defaultExpanded: { queries: false }, onExpandedChange });
    const queries = nav.find((group) => group.id === "sales")!.items[0]!;
    expect(queries.expanded).toBe(false);
    expect(queries.defaultExpanded).toBe(false);
    queries.onExpandedChange!(true);
    expect(onExpandedChange).toHaveBeenCalledWith("queries", true);
    queries.children![0]!.onExpandedChange!(false);
    expect(childChange).toHaveBeenCalledWith(false);
    expect(onExpandedChange).toHaveBeenCalledOnce();
  });
});
