import { useEffect, useRef, type RefObject } from "react";
import { Button, Icon } from "@paryatech/ui";
import { copy, familyCopy, optionCopy, readyCopy } from "./customer-copy";
import { money } from "./customer-itinerary";
import { WhatsAppLink } from "./whatsapp";
import { isVariantE } from "../variant";
import type { CustomerAcceptance } from "../customer-proposal-preview";

export interface TripDecisionProps {
  title: string;
  option?: string;
  total?: number;
  whatsapp?: string;
  whatsappChanges?: string;
  planner: string;
  lead: string;
  families: number;
  accepted?: boolean;
  acceptedDate?: string;
  expired?: boolean;
  onAccept?: () => void;
}

export function AcceptanceSummary({ selection }: { selection: CustomerAcceptance }) {
  const { tier, families } = selection;
  if (!tier) return null;
  // V4 · E: payment is for the whole trip, so the dialog shows the trip's first payment, not each family's share.
  const e = isVariantE() && tier.payments.billing !== "per-family";
  const shares = e ? undefined : tier.priceBreakdown.familyShares;
  const first = tier.payments.payers.flatMap(({ steps }) => steps[0] ? [steps[0]] : []);
  const due = first[0]?.dueText.toLowerCase();
  const sameDue = due && first.every(({ dueText }) => dueText.toLowerCase() === due);
  return <>
    {families.length > 1 && <>
      <p>You're accepting for {families.length === 2 ? "both families" : `all ${families.length} families`}.</p>
      {shares?.length ? <ul className="cx-accept-family-list">{families.map(({ id, name }) => {
        const share = shares.find((entry) => entry.familyId === id);
        return share && <li key={id}>{name} · {money(share.total)}</li>;
      })}</ul> : null}
    </>}
    {first.length > 0 && <p>First payment: {new Intl.ListFormat("en-IN").format(first.map(({ pays, dueText }) =>
      [money(pays), !sameDue && dueText].filter(Boolean).join(" · ")))}{sameDue ? `, due ${due}` : ""}.</p>}
  </>;
}

function DecisionActions({ trip, compact = false }: { trip: TripDecisionProps; compact?: boolean }) {
  const href = trip.expired ? trip.whatsappChanges ?? trip.whatsapp : trip.whatsapp;
  const canAccept = trip.total !== undefined && trip.onAccept && !trip.accepted && !trip.expired;
  const accept = canAccept ? <Button variant="primary" className="cx-control cx-primary" data-cta="accept"
    onClick={trip.onAccept}>{optionCopy.accept(trip.option)}</Button> : null;
  const chat = href && <WhatsAppLink filled href={href} className={compact ? "cx-b-decision-chat" : undefined}
    label={compact ? copy.whatsappAria(trip.planner) : undefined}>
    {compact || (!trip.expired && trip.total !== undefined) ? copy.whatsapp
      : trip.expired ? readyCopy.askFresh(trip.planner) : copy.whatsappAria(trip.planner)}
  </WhatsAppLink>;
  return <div className="cx-b-decision-actions">{compact ? <>{chat}{accept}</> : <>{accept}{chat}</>}</div>;
}

export function ReadyToGo({ trip }: { trip: TripDecisionProps }) {
  const title = trip.accepted ? readyCopy.accepted : trip.expired ? readyCopy.expired : readyCopy.title;
  const lede = trip.accepted ? readyCopy.acceptedLede(trip.lead, trip.planner, trip.option, trip.acceptedDate)
    : !trip.expired && trip.total !== undefined ? readyCopy.lede(trip.planner, trip.option) : undefined;
  return <section id="ready" className="cx-b-ready cx-screen" aria-labelledby="cx-ready-heading">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-ready-heading">{title}</h2>
    {lede && <p>{lede}</p>}
    <DecisionActions trip={trip} />
    {!trip.accepted && !trip.expired && trip.total !== undefined && trip.families > 1
      && <p className="cx-b-ready-note">{familyCopy.leadNote(isVariantE() ? trip.lead : trip.lead.split(" ")[0], trip.families)}</p>}
  </section>;
}

export function DecisionBar({ trip, root, hidden }: { trip: TripDecisionProps; root: RefObject<HTMLElement | null>; hidden?: boolean }) {
  const bar = useRef<HTMLElement>(null);
  const canAccept = Boolean(trip.onAccept && trip.total !== undefined && !trip.accepted && !trip.expired);
  const hasChat = Boolean(trip.expired ? trip.whatsappChanges ?? trip.whatsapp : trip.whatsapp);
  const enabled = !hidden && (canAccept || hasChat);
  useEffect(() => {
    const container = root.current;
    const element = bar.current;
    const cover = container?.querySelector(".cx-cover");
    const ready = container?.querySelector("#ready");
    if (!container || !cover || !ready || !element) return;
    const readyAccept = ready.querySelector("[data-cta=accept]");
    const readyChat = ready.querySelector(".cx-whatsapp-button");
    const scrollports: HTMLElement[] = [];
    for (let parent = container.parentElement; parent && parent !== document.body; parent = parent.parentElement) {
      if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(parent).overflowY)) scrollports.push(parent);
    }
    const updateVisibility = () => {
      let top = 0;
      let bottom = innerHeight;
      for (const scrollport of scrollports) {
        const bounds = scrollport.getBoundingClientRect();
        top = Math.max(top, bounds.top);
        bottom = Math.min(bottom, bounds.bottom);
      }
      const inView = (action: Element | null) => {
        const bounds = action?.getBoundingClientRect();
        return Boolean(top < bottom && bounds && bounds.bottom > top && bounds.top < bottom && bounds.height > 0);
      };
      const acceptInView = inView(readyAccept);
      const chatInView = inView(readyChat);
      const show = enabled && top < bottom && cover.getBoundingClientRect().bottom <= top
        && ((canAccept && !acceptInView) || (hasChat && !chatInView));
      element.toggleAttribute("data-ready-accept-visible", acceptInView);
      element.toggleAttribute("data-ready-chat-visible", chatInView);
      if (show === element.hasAttribute("data-visible")) return;
      element.toggleAttribute("data-visible", show);
      element.inert = !show;
      element.setAttribute("aria-hidden", String(!show));
    };
    // Update before paint on scroll, and catch layout shifts such as loaded images.
    const visibility = new IntersectionObserver(updateVisibility);
    visibility.observe(cover);
    if (readyAccept) visibility.observe(readyAccept);
    if (readyChat) visibility.observe(readyChat);
    window.addEventListener("scroll", updateVisibility, { passive: true, capture: true });
    window.addEventListener("resize", updateVisibility, { passive: true });
    updateVisibility();
    let frame = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        updateVisibility();
        const height = `${element.offsetHeight}px`;
        if (container.style.getPropertyValue("--cx-b-bar-height") !== height)
          container.style.setProperty("--cx-b-bar-height", height);
      });
    });
    observer.observe(element);
    scrollports.forEach((scrollport) => observer.observe(scrollport));
    const revealFocus = (event: FocusEvent) => {
      const target = event.target;
      if (element.inert || !(target instanceof HTMLElement) || element.contains(target)) return;
      if (target.getBoundingClientRect().bottom <= element.getBoundingClientRect().top) return;
      target.scrollIntoView({ block: "nearest" });
      const overlap = target.getBoundingClientRect().bottom - element.getBoundingClientRect().top;
      const scroller = scrollports.find((port) => /auto|scroll/.test(getComputedStyle(port).overflowY)
        && port.scrollHeight > port.clientHeight);
      if (overlap > 0) (scroller ?? window).scrollBy({ top: overlap + 12 });
    };
    container.addEventListener("focusin", revealFocus);
    return () => {
      observer.disconnect();
      visibility.disconnect();
      window.removeEventListener("scroll", updateVisibility, true);
      window.removeEventListener("resize", updateVisibility);
      cancelAnimationFrame(frame);
      container.style.removeProperty("--cx-b-bar-height");
      container.removeEventListener("focusin", revealFocus);
    };
  }, [root, enabled, canAccept, hasChat]);
  return <aside ref={bar} className="cx-b-decision cx-screen" aria-label="Trip decision"
    aria-hidden inert>
    {trip.accepted ? <strong className="cx-b-decision-status"><Icon name="check" />{trip.option ? `Accepted · ${trip.option}` : "Trip accepted"}</strong>
      : trip.expired ? <strong>Offer expired</strong>
      : trip.total === undefined ? <strong>{readyCopy.pricePending}</strong>
      : <div className="cx-b-decision-price">
        <span className="cx-b-decision-mobile-label">{readyCopy.barPrice(trip.option)}</span>
        <span className="cx-b-decision-desktop-label">{[trip.title, trip.option].filter(Boolean).join(" · ")}</span>
        <data value={trip.total}>{money(trip.total)}</data>
      </div>}
    <DecisionActions trip={trip} compact />
  </aside>;
}
