// V4 · J live customer view: the real customer page (template, brand kit and selected option) beside the builder.
// It follows what staff edit: it scrolls to and outlines the section or day being edited, and re-renders a moment
// after typing stops. Phone and Desktop render the page at 390px and 1280px and scale it to the panel.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Button, Icon, IconButton, Menu, SegmentedControl, TextLink } from "@paryatech/ui";
import { CustomerProposalPreview } from "../customer-proposal-preview";
import { customerPreviewLayouts, type CustomerPreviewLayout } from "../customer-preview-layouts";
import type { CoverDraft } from "../customer/cover-content";
import { customerDocument, quoteFor } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { staffPreviewDocument } from "../v4-preview-document";
import { notifyV4BSelection } from "../v4b/v4b-tier-switcher";

export type LiveDevice = "phone" | "desktop";
const widths: Record<LiveDevice, number> = { phone: 390, desktop: 1280 };
export const liveWidth = { min: 340, max: 760, initial: 420 };
/** A first width that leaves the editor room on smaller laptops. */
export const initialLiveWidth = () => innerWidth < 1360 ? 380 : liveWidth.initial;

function useDebounced<T>(value: T, delay: number) {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return settled;
}

export interface JLiveViewProps {
  source: OperationalProposal;
  layout: CustomerPreviewLayout;
  onLayout?: (layout: CustomerPreviewLayout) => void;
  templateDisabled?: boolean;
  tierId: string;
  optionName?: string;
  /** Selector of the customer page part being edited, e.g. "#day-2" or "#stays". */
  target: string;
  /** What the outlined part is called, for the "not on the page yet" hint. */
  targetLabel: string;
  cover?: CoverDraft;
  device: LiveDevice;
  onDevice: (device: LiveDevice) => void;
  fullPreviewHref: string;
  onClose: () => void;
  /** "panel": beside the builder (resizable); "overlay": full screen on narrow windows. */
  mode: "panel" | "overlay";
  width?: number;
  onResize?: (width: number) => void;
}

export function JLiveView(props: JLiveViewProps) {
  const { source, layout, tierId, target, device, mode } = props;
  const scroller = useRef<HTMLDivElement>(null);
  const page = useRef<HTMLDivElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const [missing, setMissing] = useState(false);
  const [scale, setScale] = useState(1);
  const touched = useRef(false);
  const lastScrolled = useRef("");
  const settled = useDebounced(source, 250);
  const cover = useDebounced(props.cover, 150);
  const shown = useMemo(() => staffPreviewDocument({
    proposal: customerDocument(settled, layout), source: settled, layout, complete: quoteFor(settled).complete, cover, editingCover: true,
  }), [settled, layout, cover]);
  const docKey = `${tierId}/${layout}`;
  const template = customerPreviewLayouts.find(({ value }) => value === layout)?.label;

  // Fit the page (390 or 1280 wide) to the panel.
  useLayoutEffect(() => {
    const element = scroller.current;
    if (!element) return;
    const fit = () => {
      const room = element.clientWidth - (device === "phone" ? 32 : 24);
      const next = Math.min(1, Math.max(0.2, room / widths[device]));
      page.current?.style.setProperty("--jb-live-width", `${widths[device]}px`);
      page.current?.style.setProperty("--jb-live-scale", String(next));
      setScale(next);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    fit();
    return () => observer.disconnect();
  }, [device]);

  // Outline the part being edited and bring it into view when the target or the page changes.
  useLayoutEffect(() => {
    const root = page.current;
    const box = scroller.current;
    if (!root || !box) return;
    const element = root.querySelector<HTMLElement>(target);
    for (const node of root.querySelectorAll("[data-jb-focus]")) if (node !== element) node.removeAttribute("data-jb-focus");
    setMissing(!element);
    if (!element) return;
    // Parts as wide as the page are outlined inside their box; cards and days just outside theirs.
    const full = element.getBoundingClientRect().width >= root.getBoundingClientRect().width - 2;
    element.setAttribute("data-jb-focus", full ? "inset" : "outset");
    const key = `${target}|${docKey}|${device}`;
    if (lastScrolled.current === key) return;
    lastScrolled.current = key;
    touched.current = false;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bring = (behavior: ScrollBehavior) => {
      // Days in a sideways rail (Journey atlas · Bali) scroll their rail first.
      for (let parent = element.parentElement; parent && parent !== root; parent = parent.parentElement) {
        if (parent.scrollWidth > parent.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(parent).overflowX)) {
          const offset = (element.getBoundingClientRect().left - parent.getBoundingClientRect().left) / scale;
          parent.scrollTo({ left: parent.scrollLeft + offset, behavior: "auto" });
          break;
        }
      }
      // The outlined part starts just under the pane header, so no half-cut line of what comes before shows above it.
      // Room for the outline drawn just outside cards and days (4px).
      const gap = (parseFloat(getComputedStyle(box).paddingBlockStart) || 0) + 4;
      const top = box.scrollTop + element.getBoundingClientRect().top - box.getBoundingClientRect().top - gap;
      box.scrollTo({ top: Math.max(0, top), behavior });
    };
    bring(reduce ? "auto" : "smooth");
    // Photos above the target can still be loading; settle once more unless staff scrolled the view themselves.
    const timer = setTimeout(() => { if (!touched.current) bring("auto"); }, 450);
    return () => clearTimeout(timer);
  }, [target, shown, docKey, device, scale]);

  useEffect(() => {
    if (mode === "overlay") closeButton.current?.focus();
  }, [mode]);

  const onOverlayKey = (event: KeyboardEvent<HTMLElement>) => {
    if (mode !== "overlay") return;
    if (event.key === "Escape") { event.preventDefault(); props.onClose(); return; }
    if (event.key !== "Tab") return;
    const focusable = [...event.currentTarget.querySelectorAll<HTMLElement>("button:not([disabled]), a[href], [tabindex='0']")]
      .filter((node) => node.offsetParent !== null);
    const first = focusable[0];
    const last = focusable.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  };

  const startResize = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!props.onResize || !props.width) return;
    event.preventDefault();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const startX = event.clientX;
    const startWidth = props.width;
    const move = (moveEvent: PointerEvent) => props.onResize?.(clampWidth(startWidth + startX - moveEvent.clientX));
    const end = () => { handle.removeEventListener("pointermove", move); handle.removeEventListener("pointerup", end); handle.removeEventListener("pointercancel", end); };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };
  const resizeKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!props.onResize || !props.width) return;
    const steps: Record<string, number> = { ArrowLeft: 24, ArrowRight: -24 };
    if (event.key in steps) { event.preventDefault(); props.onResize(clampWidth(props.width + steps[event.key])); }
    if (event.key === "Home") { event.preventDefault(); props.onResize(liveWidth.max); }
    if (event.key === "End") { event.preventDefault(); props.onResize(liveWidth.min); }
  };

  return <aside className="jb-live" data-mode={mode} aria-label="Customer view" role={mode === "overlay" ? "dialog" : undefined}
    aria-modal={mode === "overlay" ? true : undefined} onKeyDown={onOverlayKey}>
    {mode === "panel" && props.onResize && <div className="jb-live-resize" role="separator" aria-orientation="vertical" tabIndex={0}
      aria-label="Resize customer view" aria-valuemin={liveWidth.min} aria-valuemax={liveWidth.max} aria-valuenow={props.width}
      onPointerDown={startResize} onKeyDown={resizeKey} />}
    <header className="jb-live-head">
      <div className="jb-live-title" data-template-picker={Boolean(props.onLayout) || undefined}>
        {props.onLayout ? <Menu align="start" aria-label="Proposal templates"
          trigger={<Button size="sm" variant="secondary" trailingIcon="chevron-down" className="jb-live-template"
            aria-label={template ? `Proposal template: ${template}` : "Choose proposal template"}
            title={template} disabled={props.templateDisabled}>
            <span className="jb-live-template-current">{template ?? "Choose template"}</span>
            <span className="jb-live-template-short">Template</span>
          </Button>}
          items={[{
            type: "radio-group", id: "proposal-template", value: layout,
            items: customerPreviewLayouts.map(({ value, label }) => ({ value, label })),
            onValueChange: (value) => {
              const next = customerPreviewLayouts.find((option) => option.value === value);
              if (next && next.value !== layout) props.onLayout?.(next.value);
            },
          }]} /> : <>
          <h2>Customer view</h2>
          <p>{[template, props.optionName].filter(Boolean).join(" · ")}</p>
        </>}
      </div>
      <SegmentedControl aria-label="Customer view width" size="sm" value={device} onValueChange={(value) => props.onDevice(value as LiveDevice)}
        options={[{ value: "phone", label: "Phone" }, { value: "desktop", label: "Desktop" }]} />
      <IconButton ref={closeButton} icon="x" size="sm" variant="ghost" label={mode === "overlay" ? "Back to the builder" : "Close customer view"} onClick={props.onClose} />
    </header>
    <div ref={scroller} className="jb-live-scroll" data-live-device={device}
      onScroll={(event) => { event.currentTarget.toggleAttribute("data-scrolled", event.currentTarget.scrollTop > 0); }}
      onWheel={() => { touched.current = true; }} onPointerDown={() => { touched.current = true; }}
      // The customer page writes its own option choice to the URL; tell the builder so both show the same option.
      onClick={() => notifyV4BSelection()}>
      {/* The template has no section for what is being edited: say so in full, in the pane, not in a clipped subtitle. */}
      {missing && <p className="jb-note jb-live-note" role="status">
        <Icon name="info" size="sm" />
        <span>{template ?? "This template"} has no “{props.targetLabel}” section, so customers don't see it. {props.onLayout
          ? !props.templateDisabled && "Choose another template above to show it."
          : "Switch the template in Trip to show it."}</span>
      </p>}
      <div className="jb-live-page" ref={page}>
        <CustomerProposalPreview key={docKey} proposal={shown.document} complete={shown.complete} layout={layout} showPdfControl={false} />
      </div>
    </div>
    <footer className="jb-live-foot">
      <span>Updates as you type</span>
      <TextLink href={props.fullPreviewHref} external>Open full preview</TextLink>
    </footer>
  </aside>;
}

export const clampWidth = (value: number) => Math.round(Math.min(liveWidth.max, Math.max(liveWidth.min, value)));
