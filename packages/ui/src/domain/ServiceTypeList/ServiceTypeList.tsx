import { useLayoutEffect, useRef, useState, type HTMLAttributes } from "react";
import { Tooltip } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { ServiceTypeLabel, type ServiceTypeSize } from "../ServiceTypeLabel/ServiceTypeLabel";
import { SERVICE_TYPES, type ServiceType } from "../serviceTypes";

export interface ServiceTypeListProps extends Omit<HTMLAttributes<HTMLUListElement>, "children"> {
  types: readonly ServiceType[];
  /** Maximum labels shown before collapsing the rest into a "+N" pill. Default 3. */
  max?: number;
  /** `sm` in table cells, `md` elsewhere. Default `md`. */
  size?: ServiceTypeSize;
  /** Accessible name of the list, e.g. "Services offered by Trailmakers". Default "Service types". */
  "aria-label"?: string;
}

/**
 * Inline, de-duplicated list of service types on ONE line (never wraps). Shows as many
 * WHOLE labels as fit (at most `max`); the rest collapse into a muted "+N" pill whose
 * tooltip (and screen-reader text) names them. Only a lone remaining label ellipsises.
 * Recommended table column width at size sm: ≥ 260px for 3 labels.
 * Renders an em dash when empty.
 */
export function ServiceTypeList({
  types,
  max = 3,
  size = "md",
  className,
  "aria-label": ariaLabel = "Service types",
  ...rest
}: ServiceTypeListProps) {
  const unique = types.filter((type, index) => types.indexOf(type) === index);
  const limit = Math.max(1, Math.min(max, unique.length));
  const [fit, setFit] = useState(limit);
  const listRef = useRef<HTMLUListElement>(null);
  const widths = useRef<number[]>([]);
  const key = `${unique.join(",")}|${limit}|${size}`;

  // Fit whole labels. Label widths are measured while every label is shown (first layout
  // or after the types change) and cached; on resize, labels move into "+N" until
  // labels + pill fit. Zero-width layouts (jsdom, hidden tabs) keep `max`.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    widths.current = [];
    setFit(limit);
    const compute = () => {
      // Measure with the list stretched to its container and labels unshrunk, so the
      // result does not depend on how many labels are currently shown.
      list.dataset.measuring = "true";
      const available = list.clientWidth;
      const labels = (Array.from(list.children) as HTMLElement[]).filter(
        (item) => !item.classList.contains("pt-service-type-list__overflow"),
      );
      if (available && widths.current.length < limit && labels.length >= limit) {
        widths.current = labels.map((item) => item.getBoundingClientRect().width);
      }
      delete list.dataset.measuring;
      if (!available || widths.current.length < limit) return;
      const gap = parseFloat(getComputedStyle(list).columnGap) || 0;
      const pill = 30; // "+N" pill allowance; keeps the layout stable
      let count = limit;
      while (count > 1) {
        const needed = widths.current.slice(0, count).reduce((sum, width) => sum + width, 0) + gap * (count - 1) + (count < unique.length ? gap + pill : 0);
        if (needed <= available) break;
        count -= 1;
      }
      setFit(count);
    };
    compute();
    const observer = new ResizeObserver(compute);
    observer.observe(list);
    if (list.parentElement) observer.observe(list.parentElement);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (unique.length === 0) {
    return (
      <span className={cx("pt-service-type-list__empty", className)}>
        <span aria-hidden="true">—</span>
        <VisuallyHidden>No service types</VisuallyHidden>
      </span>
    );
  }

  const visible = unique.slice(0, Math.min(fit, limit));
  const hidden = unique.slice(visible.length);
  const hiddenLabels = hidden.map((type) => SERVICE_TYPES[type].label).join(", ");

  return (
    <ul ref={listRef} className={cx("pt-service-type-list", `pt-service-type-list--${size}`, className)} aria-label={ariaLabel} {...rest}>
      {visible.map((type, index) => {
        const last = index === visible.length - 1;
        return (
          <li key={type} data-last-visible={last || undefined}>
            {/* The last label is the one that ellipsises; its native title reveals the full name. */}
            <ServiceTypeLabel type={type} size={size} title={last ? SERVICE_TYPES[type].label : undefined} />
          </li>
        );
      })}
      {hidden.length > 0 && (
        <li className="pt-service-type-list__overflow">
          <Tooltip content={hiddenLabels}>
            {/* Focusable so keyboard users can reach the tooltip; the hidden text carries the names for screen readers. */}
            <span className="pt-service-type-list__more" tabIndex={0} data-testid="service-type-overflow">
              <span aria-hidden="true">+{hidden.length}</span>
              <VisuallyHidden>{`and ${hidden.length} more: ${hiddenLabels}`}</VisuallyHidden>
            </span>
          </Tooltip>
        </li>
      )}
    </ul>
  );
}
