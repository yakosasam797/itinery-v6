import { useLayoutEffect, useRef, useState } from "react";
import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import { defaultRenderLink } from "../shared/types";
import type { Breadcrumb, RenderLink } from "../shared/types";

export interface BreadcrumbsProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** [Module, Page] on lists; [Module, List, Record] on records. The last item is the current page. */
  items: Breadcrumb[];
  renderLink?: RenderLink;
}

/**
 * "CRM › Vendors". Rendered by AppShell's topbar — pages pass `breadcrumbs` to AppShell
 * instead of rendering this.
 *
 * When the trail does not fit, crumbs collapse from the FRONT into a "…" button that opens
 * a menu of the hidden crumbs: "… › Vendors › Trailmakers Experiences". The current page
 * gets the most room: the parent is dropped too ("… › Trailmakers Experiences") before
 * the current page is truncated, and only then does the current page ellipsize.
 */
export function Breadcrumbs({ items, renderLink = defaultRenderLink, className, ...rest }: BreadcrumbsProps) {
  const lastIndex = items.length - 1;
  const navRef = useRef<HTMLElement>(null);
  const measureRef = useRef<HTMLOListElement>(null);
  const crumbRefs = useRef<(HTMLLIElement | null)[]>([]);
  const [hiddenCount, setHiddenCount] = useState(0);
  const labelsKey = items.map((item) => item.label).join("\u0000");

  useLayoutEffect(() => {
    const nav = navRef.current;
    const measure = measureRef.current;
    if (!nav || !measure) return;

    const update = () => {
      const available = nav.clientWidth;
      const cells = Array.from(measure.children) as HTMLElement[];
      const [overflowCell, ...crumbCells] = cells;
      const count = crumbCells.length;
      // Not laid out (hidden, jsdom): show everything.
      if (available <= 0 || count < 2 || !overflowCell) {
        setHiddenCount(0);
        return;
      }
      const gap = parseFloat(getComputedStyle(measure).columnGap) || 0;
      const widths = crumbCells.map((cell) => cell.getBoundingClientRect().width);
      const overflowWidth = overflowCell.getBoundingClientRect().width;

      // Smallest number of leading crumbs to hide so the rest fits in full; if even the
      // current page alone (after "…") does not fit, hide every ancestor and let it ellipsize.
      let next = count - 1;
      for (let hide = 0; hide < count; hide += 1) {
        let total = hide > 0 ? overflowWidth + gap : 0;
        for (let i = hide; i < count; i += 1) total += widths[i] + (i > hide ? gap : 0);
        if (total <= available + 0.5) {
          next = hide;
          break;
        }
      }
      setHiddenCount((current) => (current === next ? current : next));
    };

    update();
    if (typeof ResizeObserver === "undefined") return;
    // The nav resizes with the topbar; the measuring copy resizes when web fonts arrive.
    const observer = new ResizeObserver(update);
    observer.observe(nav);
    observer.observe(measure);
    return () => observer.disconnect();
  }, [labelsKey]);

  const hidden = Math.min(hiddenCount, Math.max(0, lastIndex));

  // Activate a collapsed crumb through the same element the product rendered (router link
  // or button), so client-side routing keeps working from the "…" menu.
  const activate = (index: number) => {
    const item = items[index];
    const target = crumbRefs.current[index]?.querySelector<HTMLElement>("a, button");
    if (target) target.click();
    else item?.onClick?.();
  };

  const overflowItems: MenuItem[] = items.slice(0, hidden).map((item, index) => ({
    id: `crumb-${index}`,
    label: item.label,
    disabled: !item.href && !item.onClick,
    onSelect: () => activate(index),
  }));

  const separator = <Icon name="chevron-right" size="xs" className="pt-breadcrumbs__separator" />;

  return (
    <nav ref={navRef} aria-label="Breadcrumb" className={cx("pt-breadcrumbs", className)} {...rest}>
      <ol className="pt-breadcrumbs__list">
        {hidden > 0 && (
          <li className="pt-breadcrumbs__crumb pt-breadcrumbs__overflow">
            <Menu
              align="start"
              aria-label="Hidden breadcrumbs"
              items={overflowItems}
              trigger={
                <button
                  type="button"
                  className="pt-breadcrumbs__item pt-breadcrumbs__link pt-breadcrumbs__more"
                  aria-label={hidden === 1 ? `Show hidden breadcrumb: ${items[0].label}` : `Show ${hidden} hidden breadcrumbs`}
                >
                  …
                </button>
              }
            />
          </li>
        )}
        {items.map((item, index) => {
          const current = index === lastIndex;
          let content;
          if (current) {
            content = (
              <span className="pt-breadcrumbs__item pt-breadcrumbs__item--current" aria-current="page" title={item.label}>
                {item.label}
              </span>
            );
          } else if (item.href) {
            content = renderLink({ href: item.href, className: "pt-breadcrumbs__item pt-breadcrumbs__link", children: item.label, onClick: item.onClick });
          } else if (item.onClick) {
            content = (
              <button type="button" className="pt-breadcrumbs__item pt-breadcrumbs__link" onClick={item.onClick}>
                {item.label}
              </button>
            );
          } else {
            content = <span className="pt-breadcrumbs__item">{item.label}</span>;
          }

          return (
            <li
              key={`${index}-${item.label}`}
              ref={(node) => {
                crumbRefs.current[index] = node;
              }}
              className={cx("pt-breadcrumbs__crumb", current && "pt-breadcrumbs__crumb--current")}
              hidden={index < hidden || undefined}
            >
              {index > 0 && separator}
              {content}
            </li>
          );
        })}
      </ol>

      {/* Invisible, unconstrained copy used only to measure natural widths. Labels are drawn
          with CSS attr() so the copy adds no duplicate text to the DOM (find, tests, AT). */}
      <ol ref={measureRef} className="pt-breadcrumbs__list pt-breadcrumbs__measure" aria-hidden="true">
        <li className="pt-breadcrumbs__crumb">
          <span className="pt-breadcrumbs__item pt-breadcrumbs__more pt-breadcrumbs__measure-text" data-label="…" />
        </li>
        {items.map((item, index) => (
          <li key={`${index}-${item.label}`} className="pt-breadcrumbs__crumb">
            {index > 0 && separator}
            <span
              className={cx("pt-breadcrumbs__item pt-breadcrumbs__measure-text", index === lastIndex && "pt-breadcrumbs__item--current")}
              data-label={item.label}
            />
          </li>
        ))}
      </ol>
    </nav>
  );
}
