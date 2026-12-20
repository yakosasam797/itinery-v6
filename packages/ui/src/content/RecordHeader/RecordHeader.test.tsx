import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, IdChip } from "../../primitives";
import { IconText } from "../IconText/IconText";
import { RecordHeader } from "./RecordHeader";

describe("RecordHeader", () => {
  it("opens additional actions with the keyboard, invokes selection and restores trigger focus", async () => {
    const onSelect = vi.fn();
    render(<RecordHeader title="Jain Family" actions={<Button variant="tertiary">Edit profile</Button>} moreActions={[{id:"activity",label:"View activity",onSelect}]} />);
    const trigger = screen.getByRole("button", {name:"More actions for Jain Family"});
    trigger.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("menuitem", {name:"View activity"})).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledOnce();
    expect(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}{Escape}");
    expect(trigger).toHaveFocus();
  });

  it("omits a kebab when no enabled additional action exists", () => {
    const {rerender} = render(<RecordHeader title="Jain Family" moreActions={[]} />);
    expect(screen.queryByRole("button", {name:"More actions for Jain Family"})).not.toBeInTheDocument();
    rerender(<RecordHeader title="Jain Family" moreActions={[{type:"label",id:"label",label:"More"},{id:"disabled",label:"Unavailable",disabled:true,onSelect:vi.fn()}]} />);
    expect(screen.queryByRole("button", {name:"More actions for Jain Family"})).not.toBeInTheDocument();
  });
  it("renders the title as h1 with region context, joins meta with hidden separators and shows actions", () => {
    const { container } = render(
      <RecordHeader
        title="Trailmakers Experiences"
        region="Kochi"
        parentRegion="Kerala"
        meta={[
          <IconText key="loc" icon="map-pin">Kochi, India</IconText>,
          <IdChip key="id" value="V-TRAILMAKERS" label="Vendor code" />,
          null,
          "Since 2019",
        ]}
        actions={<Button variant="tertiary" leadingIcon="pencil">Edit vendor</Button>}
      />,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Trailmakers Experiences" })).toBeInTheDocument();
    expect(screen.getByText("Kochi")).toBeInTheDocument();
    expect(screen.getByText("Kerala")).toBeInTheDocument();
    const separators = container.querySelectorAll(".pt-record-header__separator");
    expect(separators).toHaveLength(4); // region, parent and three non-empty items
    separators.forEach((separator) => {
      expect(separator).toHaveAttribute("aria-hidden", "true");
      expect(separator).toHaveTextContent("·");
    });
    expect(screen.getByText("Kochi, India")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit vendor" })).toBeInTheDocument();
  });

  it("attaches each separator to the item it precedes so wrapped lines never end in a dot", () => {
    const { container } = render(<RecordHeader title="Jain Family" meta={["B2C", "Gold", "Hyderabad"]} />);
    const items = container.querySelectorAll(".pt-record-header__meta-item");
    expect(items).toHaveLength(3);
    expect(items[0]!.querySelector(".pt-record-header__separator")).toBeNull();
    expect(items[1]!.firstElementChild).toHaveClass("pt-record-header__separator");
    expect(items[2]!.firstElementChild).toHaveClass("pt-record-header__separator");
    expect(container.querySelector(".pt-record-header__meta > .pt-record-header__separator")).toBeNull();
  });

  it("tones the initials tile: work by default, person for people", () => {
    const { container, rerender } = render(<RecordHeader title="Trailmakers" media={{ name: "Trailmakers Experiences" }} />);
    expect(container.querySelector(".pt-avatar")).toHaveClass("pt-avatar--work");
    rerender(<RecordHeader title="Jain Family" media={{ name: "Jain Family", tone: "person" }} />);
    expect(container.querySelector(".pt-avatar")).toHaveClass("pt-avatar--person");
  });

  it("renders a decorative 70px image when media.src is set and no meta row without meta", () => {
    const { container } = render(<RecordHeader title="Taj Exotica Resort & Spa" media={{ src: "/taj.jpg" }} />);
    const img = container.querySelector("img.pt-record-header__media");
    expect(img).toHaveAttribute("alt", "");
    expect(container.querySelector(".pt-record-header__meta")).toBeNull();
  });

  it("keeps a complete long identity, party and working actions in the narrow-card composition", async () => {
    const long = "Kerala backwaters and Munnar tea estates — Jain family anniversary";
    const party = "4 adults · 3 children · 1 infant · 4 rooms";
    const edit = vi.fn();
    render(<RecordHeader title={long} media={{ icon: 'bookings' }} tags={<span>Preferred</span>} meta={[<IconText key="party" icon="users">{party}</IconText>]} actions={<Button variant="tertiary" onClick={edit}>Edit trip</Button>} />);
    expect(screen.getByRole("heading", { level: 1, name: long })).toHaveAttribute("title", long);
    expect(screen.getByText(party)).toBeInTheDocument();
    expect(screen.getByText('Preferred')).toBeInTheDocument();
    screen.getByRole('button', { name: 'Edit trip' }).focus();
    await userEvent.keyboard('{Enter}');
    expect(edit).toHaveBeenCalledOnce();
    // jsdom cannot evaluate container queries (and the test config stubs CSS), so assert the stylesheet contract.
    // The UI tsconfig has no Node types, hence the untyped dynamic import. Vitest runs from packages/ui.
    const fs: { readFileSync: (path: string, encoding: "utf8") => string } = await import(/* @vite-ignore */ "node:fs" as string);
    const css = fs.readFileSync("src/content/RecordHeader/RecordHeader.css", "utf8");
    const wide = css.slice(css.indexOf(".pt-record-header__title {"), css.indexOf("}", css.indexOf(".pt-record-header__title {")));
    expect(wide).toMatch(/white-space:\s*nowrap/);
    expect(wide).toMatch(/text-overflow:\s*ellipsis/);
    const narrowStart = css.indexOf("@container pt-record-header (max-width: 520px)");
    expect(narrowStart).toBeGreaterThan(-1);
    const narrow = css.slice(narrowStart);
    const title = narrow.slice(narrow.indexOf(".pt-record-header__title {"), narrow.indexOf("}", narrow.indexOf(".pt-record-header__title {")));
    expect(narrow).toMatch(/grid-column:\s*1\s*\/\s*-1/);
    expect(title).not.toMatch(/line-clamp/);
    expect(title).toMatch(/overflow:\s*visible/);
    expect(title).toMatch(/white-space:\s*normal/);
  });
});
