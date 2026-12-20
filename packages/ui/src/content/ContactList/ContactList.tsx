import { useState } from "react";
import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Avatar, Tag } from "../../primitives";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export interface Contact {
  id: string;
  name: string;
  /** Role or team, e.g. "Partnerships". */
  role?: string;
  /** Dialable number, e.g. "+91 98470 12345". Renders a Call pill (tel:). */
  phone?: string;
  /** Renders an Email pill (mailto:). */
  email?: string;
  /** WhatsApp number with country code. Renders a WhatsApp pill (https://wa.me/). */
  whatsapp?: string;
  avatarSrc?: string;
  /** The first person to contact. Shown first with a "Primary" tag. */
  primary?: boolean;
}

export interface ContactListProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  contacts: Contact[];
  /** Show this many, then a "View all N contacts" disclosure. Default: show all. */
  max?: number;
  /**
   * Called by "View all N contacts" (e.g. switch to a Contacts tab). When omitted,
   * the disclosure expands the list in place.
   */
  onViewAll?: () => void;
}

function digits(value: string): string {
  return value.replace(/[^\d]/g, "");
}

function ContactAction({ href, icon, label, name, external }: { href: string; icon: IconName; label: string; name: string; external?: boolean }) {
  return (
    <a
      className="pt-contact-list__action"
      href={href}
      aria-label={`${label} ${name}`}
      {...(external ? { target: "_blank", rel: "noreferrer" } : {})}
    >
      <Icon name={icon} size="sm" />
      {label}
    </a>
  );
}

/** People to reach for a record: avatar, name, role and Call / Email / WhatsApp pills. */
export function ContactList({ contacts, max, onViewAll, className, ...rest }: ContactListProps) {
  const [expanded, setExpanded] = useState(false);
  const ordered = [...contacts].sort((a, b) => Number(Boolean(b.primary)) - Number(Boolean(a.primary)));
  const limited = max != null && ordered.length > max;
  const visible = limited && !expanded ? ordered.slice(0, max) : ordered;
  const total = formatters().number(ordered.length);

  return (
    <div className={cx("pt-contact-list", className)} {...rest}>
      <ul className="pt-contact-list__list" role="list">
        {visible.map((contact) => (
          <li key={contact.id} className="pt-contact-list__item">
            <div className="pt-contact-list__who">
              <Avatar name={contact.name} src={contact.avatarSrc} size="sm" aria-hidden="true" />
              <div className="pt-contact-list__copy">
                <span className="pt-contact-list__name-row">
                  <span className="pt-contact-list__name">{contact.name}</span>
                  {contact.primary && (
                    <Tag size="sm" tone="work">
                      Primary
                    </Tag>
                  )}
                </span>
                {contact.role && <span className="pt-contact-list__role">{contact.role}</span>}
              </div>
            </div>
            {(contact.phone || contact.email || contact.whatsapp) && (
              <div className="pt-contact-list__actions">
                {contact.phone && (
                  <ContactAction href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`} icon="phone" label="Call" name={contact.name} />
                )}
                {contact.email && (
                  <ContactAction href={`mailto:${contact.email}`} icon="mail" label="Email" name={contact.name} />
                )}
                {contact.whatsapp && (
                  <ContactAction
                    href={`https://wa.me/${digits(contact.whatsapp)}`}
                    icon="whatsapp"
                    label="WhatsApp"
                    name={contact.name}
                    external
                  />
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {limited && (
        <div className="pt-contact-list__disclosure">
          {onViewAll ? (
            <button type="button" className="pt-contact-list__toggle" onClick={onViewAll}>
              View all {total} contacts
              <Icon name="chevron-right" size="sm" />
            </button>
          ) : (
            <button
              type="button"
              className="pt-contact-list__toggle"
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? "Show fewer contacts" : `View all ${total} contacts`}
              <Icon name={expanded ? "chevron-up" : "chevron-down"} size="sm" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
