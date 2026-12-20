import type { IconName } from "../../icons";
import type { StatusTone } from "../../primitives";

/**
 * One board column (a workflow stage). Stages are configurable per workspace/record type,
 * so they carry their own label and tone instead of a StatusBadge domain key.
 */
export interface KanbanColumn {
  id: string;
  label: string;
  /** Dot colour of the StageLabel. Default "neutral". */
  tone?: StatusTone;
  /** Win probability 0–100 (sales pipelines): drives the weighted value in `columnSummary="forecast"`. */
  probability?: number;
  /** Soft work-in-progress limit: the count turns danger and a hint shows when exceeded. Never blocks a drop. */
  wipLimit?: number;
  /** Show the header "+" quick add (when the board has `onQuickAdd`). Default true; false for e.g. Unassigned or closed stages. */
  quickAdd?: boolean;
}

/** A drop-only target docked under the board (Won / Lost). Items whose column is a zone id are counted, not rendered. */
export interface KanbanDropZone {
  id: string;
  label: string;
  tone: "success" | "danger";
  icon: IconName;
  /** Shown while a card is dragged, e.g. "Drop to mark as lost". Default "Drop here". */
  hint?: string;
}

/** A requested move. `beforeId` = the card it now sits above (null = end of the column). */
export interface KanbanMove {
  id: string;
  from: string;
  to: string;
  beforeId: string | null;
  /** How the move was made: pointer/touch drag, keyboard drag, or the card's "Move to" menu. */
  source: "drag" | "keyboard" | "menu";
}

/**
 * `false` (or a Promise resolving to false) rejects the move: the card returns to where it was and the
 * rejection is announced. A Promise keeps the card at its new place (pending) until it settles — use it
 * for a confirm dialog ("Lost reason") or a server round-trip.
 */
export type KanbanMoveResult = boolean | void | Promise<boolean | void>;
