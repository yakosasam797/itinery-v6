import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { KanbanCard } from "./KanbanCard";
import { KanbanItemContext } from "../shared/itemContext";
import type { KanbanItemContextValue } from "../shared/itemContext";
import { captureKanbanCardDragGeometry } from "./captureKanbanCardDragGeometry";
import type { KanbanCardDragGeometry } from "./captureKanbanCardDragGeometry";

describe("private drag geometry snapshot", () => {
  it("reads the current DOM every invocation rather than an old cached rect", () => {
    const { container } = render(<div role="listitem"><KanbanCard title="Check which option the customer prefers and book the hotel" /></div>);
    const slot = container.firstElementChild as HTMLElement, card = screen.getByRole("article"), preview = card.querySelector(".pt-kanban-card__preview")!;
    const cardRect = vi.spyOn(card, "getBoundingClientRect").mockReturnValue(new DOMRect(10,20,250,130.25));
    const slotRect = vi.spyOn(slot, "getBoundingClientRect").mockReturnValue(new DOMRect(10,20,250,130.25));
    const titleRect = vi.spyOn(preview, "getBoundingClientRect").mockReturnValue(new DOMRect(21,53,228,28.25));
    const first = captureKanbanCardDragGeometry(slot)!;
    cardRect.mockReturnValue(new DOMRect(10,20,250,137.75));
    slotRect.mockReturnValue(new DOMRect(10,20,250,137.75));
    titleRect.mockReturnValue(new DOMRect(21,53,228,35.75));
    expect(captureKanbanCardDragGeometry(slot)).toMatchObject({ cardHeight:137.75, previewHeight:35.75, slotRect:{height:137.75} });
    expect(first).toMatchObject({ cardHeight:130.25, previewHeight:28.25, slotRect:{height:130.25} });
  });

  it("freezes only active standard source/overlay preview and releases ordinary flow on cancel", () => {
    const geometry: KanbanCardDragGeometry={cardWidth:250,cardHeight:137.75,previewHeight:35.75,slotRect:{left:10,top:20,width:250,height:137.75}};
    const context: KanbanItemContextValue & {dragGeometry?:KanbanCardDragGeometry}={id:"task-12",columnId:"open",label:"Hotel preferences",overlay:false,selected:false,pending:false,dragging:true,setActivatorRef:vi.fn(),moveTargets:[],moveTo:vi.fn(),dragGeometry:geometry};
    const title="Check which option the customer prefers and book the hotel";
    const {container,rerender}=render(<KanbanItemContext.Provider value={context}><KanbanCard title={title}/></KanbanItemContext.Provider>);
    expect(container.querySelector<HTMLElement>(".pt-kanban-card__preview")?.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("35.75px");
    expect(container.querySelector(".pt-kanban-card__preview")).toHaveAttribute("data-drag-frozen","true");
    rerender(<KanbanItemContext.Provider value={{...context,overlay:true}}><KanbanCard title={title}/></KanbanItemContext.Provider>);
    expect(container.querySelector<HTMLElement>(".pt-kanban-card__preview")?.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("35.75px");
    const cancelled: typeof context = {...context,dragging:false,dragGeometry:undefined};
    rerender(<KanbanItemContext.Provider value={cancelled}><KanbanCard title={title}/></KanbanItemContext.Provider>);
    expect(container.querySelector(".pt-kanban-card__preview")).not.toHaveAttribute("data-drag-frozen");
    expect(container.querySelector<HTMLElement>(".pt-kanban-card__preview")?.style.getPropertyValue("--pt-kanban-preview-drag-height")).toBe("");
    expect(screen.getByRole("article",{name:title})).toBeInTheDocument();
  });

  it("refuses missing, disconnected and unmeasurable card nodes", () => {
    expect(captureKanbanCardDragGeometry(document.createElement("div"))).toBeNull();
    const {container}=render(<div role="listitem"><KanbanCard title="Hotel options" /></div>);
    expect(captureKanbanCardDragGeometry(container.firstElementChild as HTMLElement)).toBeNull();
  });
});
