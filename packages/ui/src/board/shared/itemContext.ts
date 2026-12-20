import { createContext, useContext } from "react";
import type { KeyboardEvent } from "react";
import type { KanbanCardDragGeometry } from "../KanbanCard/captureKanbanCardDragGeometry";

/** What KanbanBoard tells the KanbanCard it renders (drag activator, selection, Move to targets). */
export interface KanbanItemContextValue {
  id: string;
  columnId: string;
  /** "query QRY-2118, Goa beach escape…" */
  label: string;
  /** Static copy inside the drag overlay. */
  overlay: boolean;
  selected: boolean;
  /** Waiting for an async onMove to settle. */
  pending: boolean;
  /** Saved-view metadata; pinning never changes the workflow column. */
  pinned?: boolean;
  togglePin?: () => void;
  /** The card left behind while it is dragged. */
  dragging: boolean;
  /** Current DOM footprint captured before activation; shared by source and overlay. */
  dragGeometry?: KanbanCardDragGeometry;
  /** Read-only board: the card opens but is not draggable and gets no Move to. */
  readOnly?: boolean;
  /** Keyboard drag activator (the card itself). */
  setActivatorRef: (element: HTMLElement | null) => void;
  describedBy?: string;
  onActivatorKeyDown?: (event: KeyboardEvent<HTMLElement>) => void;
  /** Open / select the record. Suppressed right after a drop. */
  open?: () => void;
  moveTargets: { value: string; label: string }[];
  moveTo: (to: string) => void;
}

export const KanbanItemContext = createContext<KanbanItemContextValue | null>(null);

export function useKanbanItem(): KanbanItemContextValue | null {
  return useContext(KanbanItemContext);
}
