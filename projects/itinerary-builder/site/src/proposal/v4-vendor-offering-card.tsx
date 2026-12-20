import { Button, DateCell, Icon, Money, Tag, type IconName } from "@paryatech/ui";
import { addDays } from "../supply/dates";
import type { Service } from "./model";
import type { VendorOfferingQuote } from "./v4-offering-quotes";

export function VendorOfferingCard({
  service,
  quote,
  icon,
  add,
  reviewRooms,
  existingDay,
}: {
  service: Service;
  quote: VendorOfferingQuote;
  icon: IconName;
  add: () => void;
  reviewRooms?: () => void;
  existingDay?: number;
}) {
  const stay = quote.request?.kind === "stay" ? quote.request : undefined;
  const count = stay
    ? `${stay.nights} ${stay.nights === 1 ? "night" : "nights"} · ${stay.rooms} ${stay.rooms === 1 ? "room" : "rooms"}`
    : undefined;
  const vendor = [service.vendorName, quote.location].filter(Boolean).join(" · ");
  const setup = [quote.option === service.title ? undefined : quote.option, quote.mealPlan]
    .filter(Boolean)
    .join(" · ");
  const addLabel = quote.sellingPrice === null ? "Add to draft" : existingDay ? "Add again" : "Add service";
  return (
    <article className="v4-offering-card">
      {service.type === "Stay" && (service.image
        ? <img className="v4-offering-photo" src={service.image} alt="" loading="lazy" />
        : <span className="v4-offering-photo v4-offering-photo--empty"><Icon name={icon} size="lg" /></span>)}
      <div className="v4-offering-summary">
        <div className="v4-offering-heading">
          <span className="v4-offering-symbol">
            <Icon name={icon} />
          </span>
          <div>
            <h3>{service.title}</h3>
            {vendor && <p>{vendor}</p>}
          </div>
        </div>
        {service.type === "Stay" && (
          <span className="v4-offering-rating">
            {quote.starRating ? <><Icon name="star" size="sm" />{quote.starRating}-star hotel</> : "Unrated"}
          </span>
        )}
        {stay && stay.nights > 0 && <DateCell value={stay.date} to={addDays(stay.date, stay.nights)} />}
        {existingDay && <div><Tag size="sm">Already on day {existingDay}</Tag></div>}
        {service.description && <p className="v4-offering-description">{service.description}</p>}
      </div>
      <div className="v4-offering-checkout">
        <div className="v4-offering-price">
          {quote.sellingPrice === null ? (
            <>
              <strong>Price pending</strong>
              <small>{quote.reason || "Confirm the price in Costing."}</small>
            </>
          ) : (
            <>
              <Money value={quote.sellingPrice} currency={quote.currency} size="xl" />
              <small>Total selling price{count ? " for " + count : ""}</small>
              {setup && <small>{setup}</small>}
            </>
          )}
        </div>
        <div className="v4-offering-actions">
          {quote.needsRoomReview && reviewRooms && (
            <Button variant="secondary" size="sm" aria-label={`Review rooms for ${service.title}`} onClick={reviewRooms}>Review rooms</Button>
          )}
          <Button
            variant={quote.needsRoomReview && reviewRooms ? "tertiary" : "secondary"}
            size="sm"
            aria-label={`${addLabel}: ${service.title}${service.vendorName ? " from " + service.vendorName : ""}`}
            onClick={add}
          >
            {addLabel}
          </Button>
        </div>
      </div>
    </article>
  );
}
