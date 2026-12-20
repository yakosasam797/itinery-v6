// DS-GAP: TabBar (secondary) cannot mark a tab that still misses something. Its `count` is a neutral chip, so
// "Stays 2" reads as two stays rather than two nights without one. These section tabs keep TabBar's anatomy
// (40px secondary row, pink underline, icons, arrow keys with automatic activation) and add what is missing as
// text after the name ("Stays · 2 missing"), never a colour-only mark; the tooltip and the spoken name carry the
// full sentence ("2 nights without a stay"). Proposed DS addition: TabBarItem.status = { tone: "warning"; label; short }.
// DS-GAP: TabBar scrolls when its tabs don't fit, which can cut the last label mid-word. Here only whole tabs show:
// the ones that don't fit move into a "More" menu, and the selected tab always stays in the row.
// Proposed DS addition: TabBar overflow="menu".
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Button, Icon, Menu, Tooltip, type IconName } from "@paryatech/ui";

export interface SectionTab<T extends string> {
  value: T;
  label: string;
  icon: IconName;
  /** What this section still misses, e.g. "2 nights without a stay". */
  issue?: string;
  /** The same, short, shown on the tab: "2 missing". */
  issueShort?: string;
}

/** Which tabs fit in `room`, in order, keeping the selected one (it replaces the last tab that fits when needed). */
export function visibleTabs(widths: number[], selected: number, room: number, more: number): number[] {
  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total <= room) return widths.map((_, index) => index);
  const shown: number[] = [];
  let used = more;
  for (let index = 0; index < widths.length; index++) {
    if (used + widths[index] > room) break;
    shown.push(index);
    used += widths[index];
  }
  if (selected >= 0 && !shown.includes(selected)) {
    used += widths[selected];
    while (shown.length && used > room) used -= widths[shown.pop()!];
    shown.push(selected);
  }
  return shown;
}

export function SectionTabs<T extends string>({ items, value, onValueChange, idPrefix, label }: {
  items: SectionTab<T>[];
  value: T | undefined;
  onValueChange: (value: T) => void;
  idPrefix: string;
  label: string;
}) {
  const list = useRef<HTMLDivElement>(null);
  const measure = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<number[] | null>(null);
  const selectedIndex = items.findIndex((item) => item.value === value);
  const signature = items.map((item) => `${item.label}|${item.issueShort ?? item.issue ?? ""}`).join("/");

  // Measure every tab in a hidden copy of the row, then show as many whole tabs as fit.
  useLayoutEffect(() => {
    // The whole row (tabs + "More") is the room; the tab list itself shrinks once "More" shows.
    const row = list.current?.parentElement;
    const ruler = measure.current;
    if (!row || !ruler) return;
    const fit = () => {
      const tabs = [...ruler.querySelectorAll<HTMLElement>("[data-measure-tab]")];
      const widths = tabs.map((tab) => tab.getBoundingClientRect().width + 2);
      const more = ruler.querySelector<HTMLElement>("[data-measure-more]")?.getBoundingClientRect().width ?? 0;
      const next = visibleTabs(widths, selectedIndex, row.clientWidth, more + 8);
      setShown((current) => current && current.join() === next.join() ? current : next);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(row);
    fit();
    return () => observer.disconnect();
  }, [signature, selectedIndex]);

  const visible = shown ? items.filter((_, index) => shown.includes(index)) : items;
  const hidden = shown ? items.filter((_, index) => !shown.includes(index)) : [];
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const index = visible.findIndex((item) => item.value === (event.target as HTMLElement).dataset.value);
    const next = event.key === "ArrowRight" ? (index + 1) % visible.length
      : event.key === "ArrowLeft" ? (index - 1 + visible.length) % visible.length
      : event.key === "Home" ? 0 : event.key === "End" ? visible.length - 1 : -1;
    if (index < 0 || next < 0) return;
    event.preventDefault();
    list.current?.querySelector<HTMLElement>(`[data-value="${visible[next].value}"]`)?.focus();
    onValueChange(visible[next].value);
  };
  const content = (item: SectionTab<T>) => <>
    <Icon name={item.icon} size="sm" />
    <span>{item.label}</span>
    {item.issue && <span className="jb-tab-issue" aria-hidden="true">· {item.issueShort ?? item.issue}</span>}
  </>;
  const hiddenIssues = hidden.filter((item) => item.issue).length;

  return <div className="jb-tabs-wrap">
    <div ref={list} className="jb-tabs" role="tablist" aria-label={label} onKeyDown={onKeyDown} data-overflow={hidden.length ? "menu" : undefined}>
      {visible.map((item) => {
        const selected = item.value === value;
        const tab = <button key={item.value} type="button" role="tab" id={`${idPrefix}-${item.value}`} data-value={item.value}
          aria-selected={selected} aria-controls={`${idPrefix}-panel`}
          tabIndex={selected || (value === undefined && visible[0] === item) ? 0 : -1} className="jb-tab"
          onClick={() => onValueChange(item.value)}>
          {content(item)}
          {item.issue && <span className="jb-sr">, {item.issue}</span>}
        </button>;
        return item.issue ? <Tooltip key={item.value} content={item.issue} side="bottom">{tab}</Tooltip> : tab;
      })}
    </div>
    {hidden.length > 0 && <Menu trigger={<Button size="sm" variant="tertiary" trailingIcon="chevron-down" className="jb-tabs-more"
      aria-label={`More sections: ${hidden.map((item) => item.issue ? `${item.label}, ${item.issue}` : item.label).join("; ")}`}>
      More{hiddenIssues > 0 && <span className="jb-tab-issue" aria-hidden="true"> · {hiddenIssues} to check</span>}</Button>}
      items={hidden.map((item) => ({ id: item.value, label: item.issueShort ? `${item.label} · ${item.issueShort}` : item.label,
        icon: item.icon, onSelect: () => onValueChange(item.value) }))} />}
    <div ref={measure} className="jb-tabs-ruler" aria-hidden="true" inert>
      {items.map((item) => <span key={item.value} className="jb-tab" data-measure-tab>{content(item)}</span>)}
      <span data-measure-more className="jb-tab">More · 9 to check <Icon name="chevron-down" size="sm" /></span>
    </div>
  </div>;
}
