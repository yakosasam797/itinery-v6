import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Steps } from "./Steps";

describe("Steps", () => {
  it("marks one current step and announces completed predecessors", () => {
    render(<Steps variant="progress" currentStep={1} steps={[{title:"Download"},{title:"Upload"},{title:"Review"}]} />);
    const rows = screen.getAllByRole("listitem");
    expect(rows[0]).toHaveAttribute("data-state", "complete");
    expect(rows[0]).toHaveTextContent("Step 1, complete:");
    expect(rows[1]).toHaveAttribute("aria-current", "step");
    expect(rows[2]).toHaveAttribute("data-state", "upcoming");
  });
  it("defaults to the selected checklist and keeps its current upload action available", () => {
    const { container } = render(<Steps currentStep={1} steps={[{title:"Download",content:<button>Get template</button>},{title:"Upload",description:"Choose one file",content:<button>Choose file</button>},{title:"Review"}]} />);
    expect(container.querySelector(".pt-steps-view--cards")).toBeInTheDocument();
    expect(screen.getByText("1 of 3 complete")).toBeInTheDocument();
    expect(screen.getByRole("button",{name:"Choose file"})).toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Get template"})).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")[1]).toHaveAttribute("aria-current", "step");
  });
  it("starts the default checklist at its first actionable step when currentStep is omitted", () => {
    render(<Steps steps={[{title:"Download",content:<button>Get template</button>},{title:"Upload",content:<button>Choose file</button>}]} />);
    expect(screen.getAllByRole("listitem")[0]).toHaveAttribute("aria-current", "step");
    expect(screen.getByRole("button",{name:"Get template"})).toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Choose file"})).not.toBeInTheDocument();
  });
  it("honours explicit state and retains instruction controls", () => {
    render(<Steps variant="instructions" currentStep={0} steps={[{title:"Confirm",state:"complete",content:<button>View report</button>}]} />);
    expect(screen.getByRole("listitem")).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("button", {name:"View report"})).toBeInTheDocument();
  });
  it.each(["progress","cards"] as const)("exposes only the current action in %s", (variant) => {
    render(<Steps variant={variant} currentStep={1} steps={[{title:"Download",content:<button>Get template</button>},{title:"Upload",content:<button>Choose file</button>},{title:"Review",content:<button>Import now</button>}]} />);
    expect(screen.getByRole("button",{name:"Choose file"})).toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Get template"})).not.toBeInTheDocument();
    expect(screen.queryByRole("button",{name:"Import now"})).not.toBeInTheDocument();
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
  });
});
