/**
 * V4 · M Services kinds (designer 2026-11-28: "bring that toggle design you made for standard, premium tier … place it
 * in the center"): one segmented pill in the tier pill's exact design (`mb-tiers` / `mb-tier`), centred under the
 * main tab row. Still tabs for the panel below — role tablist, the selected kind filled, arrow keys / Home / End move
 * and select, one tab stop. Scrolls sideways on a narrow row instead of wrapping.
 */
import { useEffect, useRef, type KeyboardEvent } from "react";
import { SegmentedControl } from "@paryatech/ui";

export interface KindPillItem<T extends string> { value: T; label: string }

export function KindPill<T extends string>({ items, value, onValueChange, idPrefix, label }: {
  items: KindPillItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  idPrefix: string;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  // On a narrow row the selected kind is always scrolled into the pill's view.
  useEffect(() => {
    const scroller = list.current?.parentElement;
    const tab = list.current?.querySelector<HTMLElement>(`#${idPrefix}-${value}`);
    if (!scroller || !tab || scroller.scrollWidth <= scroller.clientWidth) return;
    const left = tab.offsetLeft - scroller.offsetLeft, right = left + tab.offsetWidth;
    if (left < scroller.scrollLeft) scroller.scrollLeft = left - 8;
    else if (right > scroller.scrollLeft + scroller.clientWidth) scroller.scrollLeft = right - scroller.clientWidth + 8;
  }, [idPrefix, value]);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const at = items.findIndex((item) => item.value === value);
    const next = event.key === "ArrowRight" ? at + 1 : event.key === "ArrowLeft" ? at - 1 : event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    const item = items[(next + items.length) % items.length];
    onValueChange(item.value);
    list.current?.querySelector<HTMLButtonElement>(`#${idPrefix}-${item.value}`)?.focus();
  };
  return <div className="mb-kinds-scroll">
    <div ref={list} className="mb-tiers mb-kinds" role="tablist" aria-label={label} onKeyDown={onKeyDown}>
      {items.map((item) => {
        const selected = item.value === value;
        return <button key={item.value} type="button" role="tab" id={`${idPrefix}-${item.value}`} className="mb-tier"
          aria-selected={selected} aria-controls="jb-section-panel" tabIndex={selected ? 0 : -1}
          onClick={() => onValueChange(item.value)}>{item.label}</button>;
      })}
    </div>
  </div>;
}

/** Keep long option labels and the service filters within their own horizontal viewport. */
export function ScrollableSegments<T extends string>({ items, value, onValueChange, label, className }: {
  items: KindPillItem<T>[];
  value: T;
  onValueChange: (value: T) => void;
  label: string;
  className: string;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = viewport.current;
    if (!scroller || scroller.scrollWidth <= scroller.clientWidth) return;
    const active = scroller.querySelector('[aria-checked="true"]');
    if (!active) return;
    const visible = scroller.getBoundingClientRect();
    const selected = active.getBoundingClientRect();
    if (selected.left < visible.left) scroller.scrollLeft += selected.left - visible.left;
    else if (selected.right > visible.right) scroller.scrollLeft += selected.right - visible.right;
  }, [value]);

  return <div ref={viewport} className={className}>
    <SegmentedControl className="mb-segment-track" aria-label={label} options={items} value={value}
      onValueChange={(next) => {
        const item = items.find(({ value }) => value === next);
        if (item) onValueChange(item.value);
      }} />
  </div>;
}
