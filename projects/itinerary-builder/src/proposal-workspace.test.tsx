import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ProposalWorkspace } from "../site/src/proposal/workspace";

vi.mock("../site/src/proposal/l-studio", () => ({
  default: ({ round4, variantB }: { round4?: boolean; variantB?: boolean }) => (
    <p>Studio receives round4={String(round4)} and variantB={String(variantB)}</p>
  ),
}));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }));
});

afterEach(() => {
  vi.unstubAllGlobals();
  history.replaceState(null, "", "/");
});

it.each([
  { version: "m", variantB: false },
  { version: "n", variantB: true },
])("routes version $version to the V4 studio with variantB=$variantB", async ({ version, variantB }) => {
  history.replaceState(null, "", `/proposal.html?version=${version}`);
  render(<ProposalWorkspace />);
  expect(await screen.findByText(`Studio receives round4=true and variantB=${variantB}`)).toBeVisible();
  expect(new URLSearchParams(location.search).get("version")).toBe(version);
});
