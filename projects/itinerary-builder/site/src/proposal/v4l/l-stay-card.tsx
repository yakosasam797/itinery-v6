/**
 * V4 · L stay card on the Stay tab: the hotel as staff recognise it — its photo, name, which night of how many, the
 * room and meal plan — and exactly one booking status: "Booked · RJ-48213" or "Needs booking". No hotel-status select,
 * no "Price on request" pill beside it (stays are priced on request in L; that is said once, in the stay step).
 * Booked / not booked and the other actions sit in the card's menu.
 */
import { Icon, IconButton, Menu, Tag, type IconName, type MenuItem } from "@paryatech/ui";
import type { Service } from "../model";
import type { LBooking } from "./l-proposal";
import { lStays } from "./stays";
import "./l-stay-card.css";

/** The one status a stay shows. Not recorded yet counts as needing booking. */
export function stayStatus(booking: LBooking | undefined): { label: string; icon: IconName; booked: boolean } {
  if (booking?.booked) return { label: booking.confirmation ? `Booked · ${booking.confirmation}` : "Booked", icon: "check-circle", booked: true };
  return { label: "Needs booking", icon: "circle-dashed", booked: false };
}

/** The stay's photo: its own, or the photo of the listed hotel with the same name. */
export function stayPhoto(service: Pick<Service, "title" | "image" | "photo">): string | undefined {
  return service.image || service.photo || lStays.find(({ name }) => name.toLowerCase() === service.title.trim().toLowerCase())?.image;
}

export function StayRow({ service, night, nights, fromDay, booking, disabled, menu, onBooked }: {
  service: Service;
  night: number;
  nights: number;
  /** "from Day 1" when this night continues a stay that started earlier. */
  fromDay?: number;
  booking?: LBooking;
  disabled: boolean;
  menu: MenuItem[];
  onBooked: (booked: boolean) => void;
}) {
  const status = stayStatus(booking);
  const photo = stayPhoto(service);
  const facts = [service.customerStay?.roomType, service.customerStay?.mealPlan].filter(Boolean).join(" · ");
  const toggle: MenuItem = status.booked
    ? { id: "unbook", label: "Mark as not booked", icon: "circle-dashed", disabled, onSelect: () => onBooked(false) }
    : { id: "book", label: "Mark as booked", icon: "check-circle", disabled, onSelect: () => onBooked(true) };
  const items: MenuItem[] = [...menu.slice(0, 1), toggle, ...menu.slice(1)];
  return <li className="ls-stay" data-booked={status.booked || undefined} data-service-id={service.id} tabIndex={-1} aria-label={`${service.title}, ${status.label}`}>
    <span className="ls-stay-photo">{photo ? <img src={photo} alt="" loading="lazy" /> : <Icon name="bed" size="lg" />}</span>
    <span className="ls-stay-text">
      <strong className="ls-stay-name">{service.title}</strong>
      <span className="ls-stay-line">Night {night} of {nights}{fromDay ? ` · from Day ${fromDay}` : ""}{facts ? ` · ${facts}` : ""}</span>
    </span>
    <span className="ls-stay-status"><Tag size="sm" icon={status.icon}>{status.label}</Tag></span>
    <span className="ls-stay-menu">
      <Menu trigger={<IconButton icon="more-horizontal" size="sm" variant="ghost" label={`More for ${service.title}`} disabled={disabled} />} items={items} />
    </span>
  </li>;
}
