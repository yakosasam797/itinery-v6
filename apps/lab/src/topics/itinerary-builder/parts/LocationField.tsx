import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Icon, TextField } from "@paryatech/ui";
import "../variations/v6/route/route-locations.css";

interface Destination { id: string; name: string; kind: string; parentId?: string | null }

const MIN_SEARCH_LENGTH = 2;
const MAX_SUGGESTIONS = 5;

function suggestionsFor(places: readonly Destination[], input: string, citiesOnly: boolean) {
  const search = input.trim().toLowerCase();
  if (search.length < MIN_SEARCH_LENGTH) return [];

  const prefixes: Destination[] = [];
  const matches: Destination[] = [];
  for (const place of places) {
    if (citiesOnly && place.kind !== "city") continue;
    const name = place.name.toLowerCase();
    if (name.startsWith(search)) prefixes.push(place);
    else if (name.includes(search)) matches.push(place);
  }
  return [...prefixes, ...matches].slice(0, MAX_SUGGESTIONS);
}

function placeContext(place: Destination, placesById: ReadonlyMap<string, Destination>) {
  const parent = place.parentId ? placesById.get(place.parentId) : undefined;
  const region = parent?.parentId ? placesById.get(parent.parentId) : undefined;
  return [parent?.name, region?.name].filter(Boolean).join(", ");
}

function revealLocationOptions(input: HTMLInputElement, panel: HTMLDivElement) {
  const workspace = input.closest("main");
  if (!workspace) return;

  const workspaceBounds = workspace.getBoundingClientRect();
  const inputBounds = input.getBoundingClientRect();
  const viewport = window.visualViewport;
  const viewportTop = viewport?.offsetTop ?? 0;
  const viewportBottom = viewportTop + (viewport?.height ?? window.innerHeight);
  const footer = input.form?.querySelector('[data-region="footer"] > :first-child');
  const footerTop = footer?.getBoundingClientRect().top ?? workspaceBounds.bottom;
  const visibleTop = Math.max(workspaceBounds.top, viewportTop);
  const visibleBottom = Math.min(workspaceBounds.bottom, viewportBottom, footerTop);
  const distanceToReveal = panel.getBoundingClientRect().bottom - visibleBottom;
  const roomAboveInput = Math.max(0, inputBounds.top - visibleTop);

  if (distanceToReveal > 0 && roomAboveInput > 0) {
    workspace.scrollTop += Math.min(distanceToReveal, roomAboveInput);
  }
}

interface LocationFieldProps {
  label: string;
  labelContent?: ReactNode;
  placeholder: string;
  value: string;
  error?: string;
  optional?: boolean;
  citiesOnly?: boolean;
  inDialog?: boolean;
  emptyText?: string;
  places: readonly Destination[];
  placesById: ReadonlyMap<string, Destination>;
  onValueChange: (value: string) => void;
}

// DS-GAP: Combobox uses a select-only trigger and separate search input. Destination needs
// a TextField with recommendations so existing and custom place names stay editable.
export function LocationField({ label, labelContent, placeholder, value, error, optional = false, citiesOnly = false, inDialog, emptyText = "No suggestions. You can use this name.", places, placesById, onValueChange }: LocationFieldProps) {
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [searching, setSearching] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const results = suggestionsFor(places, value, citiesOnly);
  const showPanel = searching && value.trim().length >= MIN_SEARCH_LENGTH;
  const expanded = showPanel && results.length > 0;
  const active = expanded ? results[activeIndex] : undefined;
  const optionId = (place: Destination) => `${listId}-${place.id}`;
  const activeId = active ? optionId(active) : undefined;

  useLayoutEffect(() => {
    const input = inputRef.current;
    const panel = panelRef.current;
    if (!showPanel || !input || !panel) return;

    const reveal = () => {
      if (inDialog) panel.scrollIntoView({ block: "nearest" });
      else revealLocationOptions(input, panel);
    };
    reveal();
    const resize = new ResizeObserver(reveal);
    resize.observe(panel);
    const viewport = window.visualViewport;
    viewport?.addEventListener("resize", reveal);
    return () => {
      resize.disconnect();
      viewport?.removeEventListener("resize", reveal);
    };
  }, [inDialog, showPanel]);

  useEffect(() => {
    const list = listRef.current;
    const option = activeId ? document.getElementById(activeId) : null;
    if (!list || !option) return;

    const listBounds = list.getBoundingClientRect();
    const optionBounds = option.getBoundingClientRect();
    if (optionBounds.top < listBounds.top) list.scrollTop += optionBounds.top - listBounds.top;
    if (optionBounds.bottom > listBounds.bottom) list.scrollTop += optionBounds.bottom - listBounds.bottom;
  }, [activeId]);

  function close() {
    setSearching(false);
    setActiveIndex(-1);
  }

  function select(place: Destination) {
    onValueChange(place.name);
    close();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.nativeEvent.isComposing) return;
    if ((event.key === "ArrowDown" || event.key === "ArrowUp") && results.length > 0) {
      event.preventDefault();
      setSearching(true);
      setActiveIndex((current) => {
        const step = event.key === "ArrowDown" ? 1 : -1;
        if (current < 0) return step === 1 ? 0 : results.length - 1;
        return (current + step + results.length) % results.length;
      });
    } else if (event.key === "Enter" && showPanel) {
      event.preventDefault();
      if (active) select(active);
      else close();
    } else if (event.key === "Escape" && showPanel) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  }

  return (
    <div className="proposal-v6-location">
      <TextField
        ref={inputRef}
        label={labelContent ?? label}
        placeholder={placeholder}
        value={value}
        error={error}
        required={!optional}
        optional={optional}
        autoComplete="off"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={activeId}
        data-pt-owns-escape={inDialog && showPanel ? "true" : undefined}
        onValueChange={(next) => {
          onValueChange(next);
          setSearching(true);
          setActiveIndex(-1);
        }}
        onKeyDown={handleKeyDown}
        onBlur={close}
      />
      {showPanel && (
        <div className="proposal-v6-location-panel" ref={panelRef}>
          {expanded ? (
            <ul ref={listRef} className="proposal-v6-location-list" id={listId} role="listbox" aria-label={`${label} suggestions`}>
              {results.map((place) => {
                const context = placeContext(place, placesById);
                return (
                  <li
                    className="proposal-v6-location-option"
                    id={optionId(place)}
                    key={place.id}
                    role="option"
                    aria-selected={active === place}
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => select(place)}
                  >
                    <Icon name="map-pin" size="sm" />
                    <span className="proposal-v6-location-name">
                      <span>{place.name}</span>
                      {context && <span className="proposal-v6-location-context">{context}</span>}
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="proposal-v6-location-empty" role="status">{emptyText}</div>
          )}
        </div>
      )}
    </div>
  );
}
