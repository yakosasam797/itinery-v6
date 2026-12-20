/**
 * V4 · J "Contact" on a hotel: Call, WhatsApp and Email with a prefilled enquiry (hotel, dates, rooms by occupancy,
 * meal plan; never customer details), plus Copy enquiry. Staff-only. After a message, staff can mark the stay
 * "Asked hotel" in one click.
 */
import { useState } from "react";
import { Button, Icon, Popover, TextLink, toast } from "@paryatech/ui";
import type { HotelContact } from "./hotel-directory";
import { contactLinks, enquirySubject, enquiryText, phoneDisplay, type Enquiry } from "./enquiry";
import "./v4j.css";

export interface HotelContactButtonProps {
  hotelName: string;
  contact: HotelContact;
  enquiry: Enquiry;
  /** Shown after Call, WhatsApp, Email or Copy: one click records "Asked hotel" on the stay. */
  onAsked?: () => void;
  /** "Asked hotel" is already recorded, so the shortcut is hidden. */
  asked?: boolean;
  size?: "xs" | "sm";
  variant?: "secondary" | "ghost";
  disabled?: boolean;
  /** V4 · M: the trigger's words (default “Contact”), e.g. “Contact hotel”. */
  triggerLabel?: string;
}

export function HotelContactButton({ hotelName, contact, enquiry, onAsked, asked, size = "sm", variant = "ghost", disabled, triggerLabel = "Contact" }: HotelContactButtonProps) {
  const [open, setOpen] = useState(false);
  const [contacted, setContacted] = useState(false);
  const text = enquiryText(enquiry);
  const links = contactLinks(contact, text, enquirySubject(enquiry));
  const used = () => setContacted(true);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      toast({ title: "Enquiry copied", description: "Paste it into any chat or email.", tone: "success" });
      used();
    } catch {
      toast({ title: "Couldn't copy", description: "Your browser blocked the clipboard. Select the text and copy it.", tone: "warning" });
    }
  };
  const phone = contact.phones[0];
  return <Popover open={open} onOpenChange={(next) => { setOpen(next); if (!next) setContacted(false); }} width="md" align="start"
    title={`Contact ${hotelName}`} description={contact.name}
    trigger={<Button size={size} variant={variant} leadingIcon="phone" disabled={disabled} aria-label={`Contact ${hotelName}`}>{triggerLabel}</Button>}
    footer={onAsked && !asked && contacted ? <div className="j-contact-footer">
      <span className="j-muted">Sent the enquiry?</span>
      <Button size="sm" variant="primary" onClick={() => { onAsked(); setOpen(false); }}>Mark as Asked hotel</Button>
    </div> : undefined}>
    <div className="j-contact">
      {!phone && !contact.email && <p className="j-muted">No phone or email on the vendor record. Copy the enquiry, or add contacts in Vendors.</p>}
      <ul className="j-contact-list">
        {links.call && <li>
          <a className="j-contact-row" href={links.call} onClick={used}>
            <Icon name="phone" size="sm" /><span><strong>Call</strong><small className="j-mono">{phone && phoneDisplay(phone)}</small></span>
          </a>
        </li>}
        {links.whatsapp && <li>
          <a className="j-contact-row" href={links.whatsapp} target="_blank" rel="noreferrer" onClick={used} data-testid="j-whatsapp">
            <Icon name="whatsapp" size="sm" /><span><strong>WhatsApp</strong><small>Opens a chat with the enquiry filled in</small></span>
          </a>
        </li>}
        {links.email && <li>
          <a className="j-contact-row" href={links.email} onClick={used} data-testid="j-email">
            <Icon name="mail" size="sm" /><span><strong>Email</strong><small>{contact.email}</small></span>
          </a>
        </li>}
        <li>
          <button type="button" className="j-contact-row" onClick={copy}>
            <Icon name="copy" size="sm" /><span><strong>Copy enquiry</strong><small>Hotel, dates, rooms and meal plan</small></span>
          </button>
        </li>
      </ul>
      {contact.phones.length > 1 && <p className="j-muted">Also: {contact.phones.slice(1).map((other) =>
        <TextLink key={other} href={`tel:${other.replace(/[^\d+]/g, "")}`}>{phoneDisplay(other)}</TextLink>)}</p>}
    </div>
  </Popover>;
}
