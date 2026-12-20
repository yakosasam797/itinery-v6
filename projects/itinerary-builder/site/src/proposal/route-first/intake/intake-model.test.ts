import { afterEach, describe, expect, it, vi } from "vitest";
import { customerDocument } from "../../l-model";
import { isOperationalProposal } from "../../operations-model";
import { proposalAssignees, proposalTeam } from "../../team";
import { proposalFromRouteFirst } from "../model";
import type { RouteFirstIntake } from "../handoff";
import { setProposalFamilies, validateProposalDraft, withTripAgeBands, type ProposalDraft } from "./intake-model";

const draft: ProposalDraft = {
  leadName: "Sample Traveller", phone: "9000000000", email: "traveller@example.test",
  destination: "Rajasthan", startingLocation: "Delhi", route: "Jaipur", startDate: "2026-12-16", endDate: "2026-12-21",
  adults: "2", children: "4", childAges: ["1", "2", "11", "12"], infants: "1",
  rooms: "0", adultExtraBeds: "0", childExtraBeds: "0", childrenWithoutBed: "0", assignee: "Ravi Verma",
};

describe("V5 L proposal intake", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("seeds the trip age bands without changing the source party size", () => {
    const next = withTripAgeBands(draft);
    expect(next).toMatchObject({ adults: "3", children: "2", childAges: ["2", "11"], infants: "2" });
    expect(validateProposalDraft(next, "endpoints", true)).toEqual({});
    expect(validateProposalDraft(draft, "endpoints")).toEqual({});
    expect(validateProposalDraft(draft, "endpoints", true).childAges).toContain("2–11");
  });

  it("applies the same child age validation within each family", () => {
    const next = setProposalFamilies(draft, [{
      ...draft, id: "family-1", name: "First family", childAges: ["11"],
    }, {
      ...draft, id: "family-2", name: "Second family", childAges: ["1"],
    }]);
    expect(validateProposalDraft(next, "endpoints")).toEqual({});
    expect(validateProposalDraft(next, "endpoints", true)).toMatchObject({
      childAges: expect.stringContaining("2–11"),
      families: expect.any(String),
    });
  });

  it("keeps all selected team members, retains the selected primary and allows unassigned", () => {
    const request: RouteFirstIntake["request"] = { ...withTripAgeBands(draft), vehicles: "", assignees: ["Asha Sharma", "Ravi Verma", "Priya Nair"] };
    const create = (assignees: string[]) => proposalFromRouteFirst({
      id: "proposal", queryId: "query", request: { ...request, assignees },
    }).operations!;
    expect(proposalAssignees(create(request.assignees!))).toEqual(["Ravi Verma", "Asha Sharma", "Priya Nair"]);
    expect(proposalAssignees(create(["Asha Sharma", "Priya Nair"]))).toEqual(["Asha Sharma", "Priya Nair"]);
    expect(proposalAssignees(create([]))).toEqual([]);
  });

  it("keeps the intake roster available to staff without adding it to the customer document", () => {
    vi.stubGlobal("localStorage", { getItem: () => null });
    vi.stubGlobal("location", { search: "?version=al" });
    const assignmentRoster = ["Asha Sharma", "Priya Nair", "Ravi Verma"];
    const proposal = proposalFromRouteFirst({ id: "proposal", queryId: "query", request: {
      ...withTripAgeBands(draft), vehicles: "", assignmentRoster, assignees: ["Ravi Verma"],
    } });
    expect(isOperationalProposal(proposal)).toBe(true);
    const record = proposal.operations!;
    expect(proposalTeam(proposalAssignees(record), record.assignmentRoster).map(({ name }) => name)).toEqual(assignmentRoster);
    const customerContent = JSON.stringify(customerDocument(proposal, undefined, { variantB: true }));
    expect(customerContent).not.toContain("assignmentRoster");
    expect(customerContent).not.toContain("Asha Sharma");
    expect(customerContent).not.toContain("Priya Nair");
  });
});
