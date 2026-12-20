import { useId, useState, type ReactNode } from "react";
import { Button, DateText, EmptyState, Icon } from "@paryatech/ui";
import { addDays } from "../supply/dates";
import type { PlannerDay, PlannerProposal } from "./direction-model";
import { CustomerPhotoViewer, type CustomerPhoto } from "./customer-photo-viewer";
import "./postcard-album.css";

function PostcardPhoto({ photo, lead = false, onOpen, onError }: {
  photo: CustomerPhoto;
  lead?: boolean;
  onOpen: (src: string) => void;
  onError: (src: string) => void;
}) {
  return (
    <figure className="postcard-album__picture">
      <Button variant="link" aria-label={`View photo: ${photo.caption}`} onClick={() => onOpen(photo.src)}>
        <img src={photo.src} alt="" loading={lead ? "eager" : "lazy"} fetchPriority={lead ? "high" : undefined}
          decoding="async" onError={() => onError(photo.src)} />
        <span className="postcard-album__photo-icon"><Icon name="image" size="sm" /></span>
      </Button>
      <figcaption>{photo.caption}</figcaption>
    </figure>
  );
}

export function PostcardAlbum({ proposal, id, title, intro, quote, photos, photoForDay, renderServices }: {
  proposal: PlannerProposal;
  id: string;
  title: ReactNode;
  intro: ReactNode;
  quote: ReactNode;
  photos: CustomerPhoto[];
  photoForDay: (day: PlannerDay) => CustomerPhoto | undefined;
  renderServices: (day: PlannerDay, featuredImage: string | undefined) => ReactNode;
}) {
  const uid = useId();
  const [selected, setSelected] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  const days = proposal.days.map((day) => {
    const photo = photoForDay(day);
    return { day, photo: photo && !failed.includes(photo.src) ? photo : undefined };
  });
  const coverPhotos = photos.filter(({ src }) => !failed.includes(src));
  const album = new Map(coverPhotos.map((photo) => [photo.src, photo]));
  for (const { photo } of days) if (photo && !album.has(photo.src)) album.set(photo.src, photo);
  const removePhoto = (src: string) => setFailed((current) => current.includes(src) ? current : [...current, src]);

  return (
    <>
      <header className="customer-trip__cover postcard-album__cover">{title}</header>
      {coverPhotos.length > 0 && (
        <section className="postcard-album__mosaic" aria-label="Trip photos" data-photo-count={coverPhotos.length}>
          {coverPhotos.map((photo, index) => <PostcardPhoto key={photo.src} photo={photo} lead={index === 0}
            onOpen={setSelected} onError={removePhoto} />)}
        </section>
      )}
      <div className="postcard-album__summary">
        {intro}
        {quote}
      </div>
      <section id={id} className="postcard-album__plan" aria-labelledby={`${uid}-title`}>
        <h2 id={`${uid}-title`}>Day-by-day itinerary</h2>
        {days.length ? <>
          <nav className="postcard-album__navigation" aria-label="Itinerary days">
            {days.map(({ day }, index) => <a key={day.id} href={`#${uid}-${index}`} data-tone={index % 4}>Day {index + 1}</a>)}
          </nav>
          <div className="postcard-album__days">
            {days.map(({ day, photo }, index) => (
              <article key={day.id} id={`${uid}-${index}`} tabIndex={-1} className="postcard-album__day" data-tone={index % 4}>
                <div className="postcard-album__day-intro">
                  <div>
                    <p className="postcard-album__date"><strong>Day {index + 1}</strong> <DateText value={addDays(proposal.start, index)} /></p>
                    <h3>{day.title || day.location || "Your plans"}</h3>
                    {day.location && day.location !== day.title && <p className="postcard-album__location"><Icon name="map-pin" size="sm" />{day.location}</p>}
                    {day.description && <p className="postcard-album__description">{day.description}</p>}
                  </div>
                  {photo && <PostcardPhoto photo={photo} onOpen={setSelected} onError={removePhoto} />}
                </div>
                {renderServices(day, photo?.src)}
              </article>
            ))}
          </div>
        </> : <EmptyState title="Itinerary to come" size="sm" />}
      </section>
      <CustomerPhotoViewer photos={[...album.values()]} selected={selected} onSelect={setSelected} />
    </>
  );
}
