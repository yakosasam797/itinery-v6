import { useId, useState, type ReactNode } from "react";
import { Button, DateText, EmptyState, Icon, TextLink } from "@paryatech/ui";
import { addDays } from "../supply/dates";
import type { PlannerDay, PlannerProposal } from "./direction-model";
import { CustomerPhotoViewer, type CustomerPhoto } from "./customer-photo-viewer";
import "./travel-editorial.css";

function EditorialImage({ photo, className, showCaption = true, lead, onOpen, onError }: {
  photo: CustomerPhoto;
  className: string;
  showCaption?: boolean;
  lead?: boolean;
  onOpen: (src: string) => void;
  onError: (src: string) => void;
}) {
  return (
    <figure className={className}>
      <Button variant="link" aria-label={`View photo: ${photo.caption}`} onClick={() => onOpen(photo.src)}>
        <img src={photo.src} alt="" loading={lead ? "eager" : "lazy"} fetchPriority={lead ? "high" : undefined}
          decoding="async" onError={() => onError(photo.src)} />
      </Button>
      {showCaption && <figcaption>{photo.caption}</figcaption>}
    </figure>
  );
}

export function TravelEditorial({ proposal, planId, title, intro, quote, photos, photoForDay, renderServices }: {
  proposal: PlannerProposal;
  planId: string;
  title: ReactNode;
  intro: ReactNode;
  quote: ReactNode;
  photos: CustomerPhoto[];
  photoForDay: (day: PlannerDay) => CustomerPhoto | undefined;
  renderServices: (day: PlannerDay, featuredImage: string | undefined) => ReactNode;
}) {
  const headingId = useId();
  const [selected, setSelected] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  const [cover, inset] = photos.filter(({ src }) => !failed.includes(src));
  const days = proposal.days.map((day) => {
    const photo = photoForDay(day);
    return { day, photo: photo && !failed.includes(photo.src) ? photo : undefined };
  });
  const gallery = new Map<string, CustomerPhoto>();
  for (const photo of [cover, inset, ...days.map(({ photo }) => photo)]) {
    if (photo && !gallery.has(photo.src)) gallery.set(photo.src, photo);
  }
  const removePhoto = (src: string) => setFailed((items) => items.includes(src) ? items : [...items, src]);

  return (
    <>
      <header className="customer-trip__cover travel-editorial__cover"
        data-has-cover={Boolean(cover)} data-has-inset={Boolean(inset)}>
        <div className="travel-editorial__headline">
          {title}
          {!cover && <TextLink href={`#${planId}`}>Explore the itinerary</TextLink>}
        </div>
        {cover && <div className="travel-editorial__feature">
          <EditorialImage photo={cover} className="travel-editorial__main-image" showCaption={false} lead
            onOpen={setSelected} onError={removePhoto} />
          <div className="travel-editorial__feature-note">
            <p>{cover.caption}</p>
            <TextLink href={`#${planId}`} className="customer-trip__anchor">Explore the itinerary <Icon name="arrow-down" size="sm" /></TextLink>
          </div>
        </div>}
        {inset && <EditorialImage photo={inset} className="travel-editorial__inset" onOpen={setSelected} onError={removePhoto} />}
      </header>
      <div className="travel-editorial__summary">
        {intro}
        {quote}
      </div>
      <section id={planId} className="travel-editorial__journey" aria-labelledby={headingId}>
        <h2 id={headingId}>Day-by-day itinerary</h2>
        {!days.length ? <EmptyState title="Itinerary to come" size="sm" /> : (
          <div className="travel-editorial__days">
            {days.map(({ day, photo }, index) => (
              <article key={day.id} className="travel-editorial__day">
                <div className="travel-editorial__spread">
                  <div className="travel-editorial__day-text">
                    <p className="travel-editorial__date"><strong>Day {index + 1}</strong><DateText value={addDays(proposal.start, index)} /></p>
                    <h3>{day.title || day.location || "Your plans"}</h3>
                    {day.location && day.location !== day.title && (
                      <p className="travel-editorial__location"><Icon name="map-pin" size="sm" />{day.location}</p>
                    )}
                    {day.description && <p className="travel-editorial__description">{day.description}</p>}
                  </div>
                  {photo && <EditorialImage photo={photo} className="travel-editorial__day-image"
                    onOpen={setSelected} onError={removePhoto} />}
                </div>
                {renderServices(day, photo?.src)}
              </article>
            ))}
          </div>
        )}
      </section>
      <CustomerPhotoViewer photos={[...gallery.values()]} selected={selected} onSelect={setSelected} />
    </>
  );
}
