// V4 · M Undo / Redo (top-left of the builder's content) and the header's actions (designer feedback 2026-11-28). Every edit made through the studio's
// update() records the proposal as it was, per proposal; Undo restores it and Redo steps forward again. Ctrl/Cmd+Z
// and Shift+Ctrl/Cmd+Z (or Ctrl+Y) work anywhere except inside a text field, where the browser's own undo applies.
// DS-GAP: the icon set has rotate-ccw but no clockwise twin, so Redo mirrors it. Proposed DS addition: "rotate-cw".
import { useCallback, useEffect, useRef, useState } from "react";
import { Button, Icon, IconButton, Menu, Tooltip, type MenuItem } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { isVariantN, isVariantQ, isVariantR } from "../variant";

const limit = 50;
interface Stacks { past: OperationalProposal[]; future: OperationalProposal[] }

/** Pure stack steps (unit-tested): record an edit, undo it, redo it. */
export function recordStep(stacks: Stacks, before: OperationalProposal): Stacks {
  return { past: [...stacks.past, before].slice(-limit), future: [] };
}
export function undoStep(stacks: Stacks, current: OperationalProposal): { stacks: Stacks; restore?: OperationalProposal } {
  const restore = stacks.past.at(-1);
  if (!restore) return { stacks };
  return { stacks: { past: stacks.past.slice(0, -1), future: [...stacks.future, current] }, restore };
}
export function redoStep(stacks: Stacks, current: OperationalProposal): { stacks: Stacks; restore?: OperationalProposal } {
  const restore = stacks.future.at(-1);
  if (!restore) return { stacks };
  return { stacks: { past: [...stacks.past, current].slice(-limit), future: stacks.future.slice(0, -1) }, restore };
}

const typing = (target: EventTarget | null) => target instanceof HTMLElement
  && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

export function useMHistory(p: OperationalProposal, restore: (proposal: OperationalProposal) => void, workspaceId = p.id, enabled = true) {
  const stacks = useRef(new Map<string, Stacks>());
  const [, bump] = useState(0);
  const current = useRef(p);
  current.current = p;
  const activeWorkspace = useRef(workspaceId);
  activeWorkspace.current = workspaceId;
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const of = (id: string) => stacks.current.get(id) ?? { past: [], future: [] };
  const record = useCallback((before: OperationalProposal) => {
    const key = activeWorkspace.current;
    stacks.current.set(key, recordStep(of(key), before));
    bump((n) => n + 1);
  }, []);
  const step = useCallback((kind: "undo" | "redo") => {
    const now = current.current;
    const key = activeWorkspace.current;
    const result = (kind === "undo" ? undoStep : redoStep)(of(key), now);
    if (!result.restore) return;
    stacks.current.set(key, result.stacks);
    restoreRef.current(result.restore);
    bump((n) => n + 1);
  }, []);
  const undo = useCallback(() => step("undo"), [step]);
  const redo = useCallback(() => step("redo"), [step]);
  useEffect(() => {
    if (!enabled) return;
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || typing(event.target)) return;
      if (isVariantN()) {
        const params = new URLSearchParams(location.search);
        const tab = params.get("tab");
        const isServices = isVariantQ(params) && ["stay", "flights", "places", "activities", "meals", "transport", "notes"].some((kind) => kind === tab);
        if (params.get("section") !== "Itinerary" || (tab !== "itinerary" && !isServices) || current.current.operations?.archived) return;
      }
      const key = event.key.toLowerCase();
      if (key === "z" && !event.shiftKey) { event.preventDefault(); undo(); }
      else if ((key === "z" && event.shiftKey) || key === "y") { event.preventDefault(); redo(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [undo, redo, enabled]);
  const mine = of(workspaceId);
  return { record, undo, redo, canUndo: mine.past.length > 0, canRedo: mine.future.length > 0 };
}

const mac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);
const mod = mac ? "⌘" : "Ctrl+";

/** Undo · Redo (designer 2026-11-28): a quiet pair of round buttons at the top-left of the builder's content, under
 *  the tab row, beside the itinerary they change. Earlier versions use round app-owned buttons. */
export function MHistoryButtons({ canUndo, canRedo, onUndo, onRedo, disabled }: {
  canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void; disabled: boolean;
}) {
  const undoShortcut = mac ? "Meta+Z" : "Control+Z";
  const redoShortcut = mac ? "Shift+Meta+Z" : "Shift+Control+Z";
  if (isVariantR()) return <div className="mb-history" role="group" aria-label="Undo and redo">
    <Tooltip content={`Undo (${mod}Z)`}><IconButton size="sm" label="Undo" icon="rotate-ccw" tooltip={false}
      aria-keyshortcuts={undoShortcut} disabled={disabled || !canUndo} onClick={onUndo} /></Tooltip>
    <Tooltip content={`Redo (${mac ? "⇧⌘" : "Shift+Ctrl+"}Z)`}><IconButton size="sm" label="Redo" icon="rotate-ccw" tooltip={false}
      className="mb-history-redo" aria-keyshortcuts={redoShortcut} disabled={disabled || !canRedo} onClick={onRedo} /></Tooltip>
  </div>;
  return <div className="mb-history" role="group" aria-label="Undo and redo">
    <Tooltip content={`Undo (${mod}Z)`}><button type="button" className="mb-history-btn" aria-label="Undo" aria-keyshortcuts={undoShortcut}
      disabled={disabled || !canUndo} onClick={onUndo}><Icon name="rotate-ccw" size="sm" /></button></Tooltip>
    <Tooltip content={`Redo (${mac ? "⇧⌘" : "Shift+Ctrl+"}Z)`}><button type="button" className="mb-history-btn mb-history-redo" aria-label="Redo"
      aria-keyshortcuts={redoShortcut} disabled={disabled || !canRedo} onClick={onRedo}><Icon name="rotate-ccw" size="sm" /></button></Tooltip>
  </div>;
}

/** Header actions beside ⋯: Preview · Share. */
export function MHeaderActions({ previewHref, onPreview, share, save }: {
  previewHref: string; onPreview?: () => void; share?: MenuItem[];
  save?: { onClick: () => void; disabled: boolean };
}) {
  return <div className="v4m-head-actions" data-save-action={Boolean(save) || undefined}>
    <Button size="sm" variant="secondary" leadingIcon="eye" aria-label="Preview"
      onClick={onPreview ?? (() => window.open(previewHref, "_blank", "noopener,noreferrer"))}><span className="v4m-preview-label">Preview</span></Button>
    {share && <Menu trigger={<Button size="sm" variant="primary" leadingIcon="share" trailingIcon="chevron-down">Share</Button>} items={share} width="md" />}
    {save && <Button size="sm" variant="primary" disabled={save.disabled} onClick={save.onClick}>Save proposal</Button>}
  </div>;
}
