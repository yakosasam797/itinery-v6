/** Private capture protocol shared with Board. Never exported from the area barrel. */
export interface KanbanCardDragGeometry {
  cardWidth: number;
  cardHeight: number;
  previewHeight?: number;
  slotRect: { left: number; top: number; width: number; height: number };
}

/** Read the current DOM at pickup; cached dnd-kit active.rect is not a live getter. */
export function captureKanbanCardDragGeometry(slot: HTMLElement): KanbanCardDragGeometry | null {
  const card = slot.querySelector<HTMLElement>(".pt-kanban-card");
  if (!slot.isConnected || !card) return null;
  const rect = card.getBoundingClientRect();
  const slotRect = slot.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0 || slotRect.width <= 0 || slotRect.height <= 0) return null;
  const preview = card.querySelector<HTMLElement>(".pt-kanban-card__preview");
  const previewHeight = preview?.getBoundingClientRect().height;
  return { cardWidth: rect.width, cardHeight: rect.height,
    ...(previewHeight && previewHeight > 0 ? { previewHeight } : {}),
    slotRect: { left: slotRect.left, top: slotRect.top, width: slotRect.width, height: slotRect.height } };
}
