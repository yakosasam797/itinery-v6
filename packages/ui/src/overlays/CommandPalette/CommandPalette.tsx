import { useEffect, useId, useMemo, useState } from "react";
import type { KeyboardEvent, ReactNode } from "react";
import { Dialog } from "radix-ui";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Kbd } from "../../primitives";
import { cx } from "../../utils/cx";
import { useReturnFocus } from "../shared/focus";

export interface CommandItem {
  id: string;
  label: string;
  description?: string;
  icon?: IconName;
  /** Extra search terms (synonyms, codes) matched case-insensitively. */
  keywords?: string[];
  /** Mono reference before the label ("Q-1079"); also matched. */
  code?: string;
  /** Key hint at the row end ("C", "G Q", "Ctrl 2"); space-separated parts render as separate keys. */
  shortcut?: string;
  /** Verb shown on the active row. Default "Open". */
  hint?: string;
  /** Ctrl/⌘ + Enter (or Ctrl/⌘ + click): the alternative action, e.g. open in the background. */
  onSelectAlt?: () => void;
  onSelect: () => void;
}

export type CommandGroup = { id: string; label: string; items: CommandItem[] };

export interface CommandScope {
  value: string;
  label: string;
  icon?: IconName;
  /** Records in the scope the viewer can open. */
  count?: number;
}

export interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  groups: CommandGroup[];
  /** Default "Search vendors, pages, or settings". Also the accessible name of the input. */
  placeholder?: string;
  /** Controlled query (build `groups` from it, e.g. an empty state vs results). Uncontrolled when omitted. */
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Filter `groups` by the query in the palette. Default true; pass false when `groups` are already the results. */
  filter?: boolean;
  /** Scope chips under the input (All · Queries · Customers …). Tab / Shift+Tab cycle; Backspace on an empty query returns to the first. */
  scopes?: CommandScope[];
  scope?: string;
  onScopeChange?: (scope: string) => void;
  /** Right-hand preview of the active row (≥ 820px wide), e.g. a record summary. Return null for none. */
  renderPreview?: (item: CommandItem) => ReactNode;
  /** Results are loading: placeholder rows instead of "No results". */
  loading?: boolean;
  className?: string;
}

function matches(item: CommandItem, query: string): boolean {
  if (!query) return true;
  const haystack = [item.label, item.code ?? "", item.description ?? "", ...(item.keywords ?? [])].join(" ").toLowerCase();
  return query
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/**
 * Universal search / Cmd+K: a dialog near the top with a search input and grouped results.
 * ↑/↓ move, Enter runs the active row (and closes the palette), Ctrl/⌘ Enter its alternative action,
 * Tab cycles scopes, Esc closes. Rows can carry a mono code, a key hint and a verb; an optional preview
 * pane describes the active row.
 */
export function CommandPalette({
  open,
  onOpenChange,
  groups,
  placeholder = "Search vendors, pages, or settings",
  query: queryProp,
  onQueryChange,
  filter = true,
  scopes,
  scope,
  onScopeChange,
  renderPreview,
  loading = false,
  className,
}: CommandPaletteProps) {
  const baseId = useId();
  const listId = `${baseId}-list`;
  const [ownQuery, setOwnQuery] = useState("");
  const query = queryProp ?? ownQuery;
  const setQuery = (next: string) => {
    if (queryProp === undefined) setOwnQuery(next);
    onQueryChange?.(next);
  };
  const [activeIndex, setActiveIndex] = useState(0);
  const returnFocus = useReturnFocus(open);

  useEffect(() => {
    if (!open) {
      if (queryProp === undefined) setOwnQuery("");
      setActiveIndex(0);
    }
  }, [open, queryProp]);

  const normalized = query.trim().toLowerCase();
  const visibleGroups = useMemo(
    () =>
      groups
        .map((group) => ({ ...group, items: filter ? group.items.filter((item) => matches(item, normalized)) : group.items }))
        .filter((group) => group.items.length > 0),
    [groups, normalized, filter],
  );
  const flat = useMemo(() => visibleGroups.flatMap((group) => group.items), [visibleGroups]);
  const active = Math.min(activeIndex, Math.max(flat.length - 1, 0));
  const optionId = (index: number) => `${baseId}-option-${index}`;

  useEffect(() => {
    if (!open || flat.length === 0) return;
    document.getElementById(`${baseId}-option-${active}`)?.scrollIntoView({ block: "nearest" });
  }, [open, active, flat.length, baseId]);

  const choose = (item: CommandItem, alt = false) => {
    onOpenChange(false);
    if (alt && item.onSelectAlt) item.onSelectAlt();
    else item.onSelect();
  };
  const scopeIndex = scopes ? Math.max(0, scopes.findIndex((s) => s.value === scope)) : 0;
  const hasAlt = flat.some((item) => item.onSelectAlt);
  const activeItem: CommandItem | undefined = flat[active];
  const preview = renderPreview && activeItem ? renderPreview(activeItem) : null;

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (scopes?.length && onScopeChange) {
      if (event.key === "Tab") {
        event.preventDefault();
        const next = (scopeIndex + (event.shiftKey ? -1 : 1) + scopes.length) % scopes.length;
        onScopeChange(scopes[next].value);
        setActiveIndex(0);
        return;
      }
      if (event.key === "Backspace" && query === "" && scopeIndex !== 0) {
        event.preventDefault();
        onScopeChange(scopes[0].value);
        return;
      }
    }
    if (flat.length === 0) return;
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActiveIndex((active + 1) % flat.length);
        break;
      case "ArrowUp":
        event.preventDefault();
        setActiveIndex((active - 1 + flat.length) % flat.length);
        break;
      case "Home":
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          setActiveIndex(0);
        }
        break;
      case "End":
        if (event.ctrlKey || event.metaKey) {
          event.preventDefault();
          setActiveIndex(flat.length - 1);
        }
        break;
      case "Enter":
        event.preventDefault();
        choose(flat[active], event.ctrlKey || event.metaKey);
        break;
    }
  };

  let offset = 0;
  const rendered = visibleGroups.map((group) => {
    const start = offset;
    offset += group.items.length;
    return { group, start };
  });

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="pt-command-overlay">
          <Dialog.Content className={cx("pt-command", renderPreview && "pt-command--wide", className)} onCloseAutoFocus={returnFocus}>
            <Dialog.Title className="pt-visually-hidden">Search</Dialog.Title>
            <div className="pt-command__input-row">
              <Icon name="search" size="lg" className="pt-command__search-icon" />
              <input
                className="pt-command__input"
                type="text"
                role="combobox"
                aria-label={placeholder}
                aria-autocomplete="list"
                aria-expanded={flat.length > 0}
                aria-controls={flat.length ? listId : undefined}
                aria-activedescendant={flat.length ? optionId(active) : undefined}
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                placeholder={placeholder}
                value={query}
                onChange={(event) => {
                  setQuery(event.target.value);
                  setActiveIndex(0);
                }}
                onKeyDown={onKeyDown}
              />
              <span className="pt-command__esc" aria-hidden="true">
                <Kbd>Esc</Kbd>
              </span>
            </div>

            {scopes && scopes.length > 0 && (
              <div className="pt-command__scopes" role="radiogroup" aria-label="Search in">
                {scopes.map((s) => {
                  const on = (scope ?? scopes[0].value) === s.value;
                  return (
                    <button
                      key={s.value}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      tabIndex={-1}
                      className={cx("pt-command__scope", on && "pt-command__scope--on")}
                      onMouseDown={(event) => event.preventDefault()}
                      onClick={() => {
                        onScopeChange?.(s.value);
                        setActiveIndex(0);
                      }}
                    >
                      {s.icon && <Icon name={s.icon} size="sm" />}
                      {s.label}
                      {s.count !== undefined && <span className="pt-command__scope-count">{s.count}</span>}
                    </button>
                  );
                })}
              </div>
            )}

            <div className={cx("pt-command__main", renderPreview && "pt-command__main--split")}>
            {loading && flat.length === 0 ? (
              <div className="pt-command__loading" role="status" aria-label="Loading results">
                {[0, 1, 2, 3].map((i) => (
                  <span key={i} className="pt-command__loading-row" />
                ))}
              </div>
            ) : flat.length === 0 ? (
              <p className="pt-command__empty" role="status">
                {normalized ? `No results for “${query.trim()}”` : "Nothing to search yet"}
              </p>
            ) : (
              <div id={listId} role="listbox" aria-label="Results" className="pt-command__results">
                {rendered.map(({ group, start }) => (
                  <div
                    key={group.id}
                    role="group"
                    aria-labelledby={`${baseId}-group-${group.id}`}
                    className="pt-command__group"
                  >
                    <div id={`${baseId}-group-${group.id}`} className="pt-command__group-label">
                      {group.label}
                    </div>
                    {group.items.map((item, i) => {
                      const itemIndex = start + i;
                      const isActive = itemIndex === active;
                      return (
                        <div
                          key={item.id}
                          id={optionId(itemIndex)}
                          role="option"
                          aria-selected={isActive}
                          aria-keyshortcuts={item.shortcut}
                          data-active={isActive || undefined}
                          className="pt-command__item"
                          onMouseMove={() => {
                            if (!isActive) setActiveIndex(itemIndex);
                          }}
                          // keep focus in the input
                          onMouseDown={(event) => event.preventDefault()}
                          onClick={(event) => choose(item, event.ctrlKey || event.metaKey)}
                        >
                          {item.icon && (
                            <span className="pt-command__item-tile" aria-hidden="true">
                              <Icon name={item.icon} size="md" />
                            </span>
                          )}
                          <span className="pt-command__item-copy">
                            <span className="pt-command__item-line">
                              {item.code && <span className="pt-command__item-code">{item.code}</span>}
                              <span className="pt-command__item-label">{item.label}</span>
                            </span>
                            {item.description && (
                              <span className="pt-command__item-description">{item.description}</span>
                            )}
                          </span>
                          {item.shortcut && (
                            <span className="pt-command__item-keys" aria-hidden="true">
                              {item.shortcut.split(" ").map((k, n) => (
                                <Kbd key={n}>{k}</Kbd>
                              ))}
                            </span>
                          )}
                          <span className="pt-command__item-hint" aria-hidden="true">
                            {item.hint ?? "Open"}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
            {renderPreview && (
              <aside className="pt-command__preview" aria-label="Preview" aria-live="polite">
                {preview}
              </aside>
            )}
            </div>

            <div className="pt-command__footer" aria-hidden="true">
              <span className="pt-command__hint">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd>
                Navigate
              </span>
              <span className="pt-command__hint">
                <Kbd>Enter</Kbd>
                {activeItem?.hint ?? "Open"}
              </span>
              {hasAlt && (
                <span className="pt-command__hint">
                  <Kbd>Ctrl</Kbd>
                  <Kbd>Enter</Kbd>
                  Background
                </span>
              )}
              {scopes && scopes.length > 0 && onScopeChange && (
                <span className="pt-command__hint">
                  <Kbd>Tab</Kbd>
                  Scope
                </span>
              )}
              <span className="pt-command__hint">
                <Kbd>Esc</Kbd>
                Close
              </span>
            </div>
          </Dialog.Content>
        </Dialog.Overlay>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
