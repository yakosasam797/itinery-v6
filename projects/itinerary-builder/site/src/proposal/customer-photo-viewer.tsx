import { IconButton, Modal, TextLink } from "@paryatech/ui";
import "./customer-photo-viewer.css";

export type CustomerPhoto = { src: string; caption: string; credit?: string; creditUrl?: string; kind?: "photo" | "video"; poster?: string; placeId?: string };
export const customerPhotoKey = ({ src, placeId }: CustomerPhoto) => placeId ? `place:${placeId}` : src;

export function PhotoCredit({ photo }: { photo: CustomerPhoto }) {
  if (!photo.credit) return null;
  return photo.creditUrl
    ? <TextLink href={photo.creditUrl}>Photo by {photo.credit}</TextLink>
    : <span>Photo by {photo.credit}</span>;
}

export function CustomerPhotoViewer({ photos, selected, onSelect, title, wrap = false }: {
  photos: CustomerPhoto[];
  selected: string | undefined;
  onSelect: (key: string | undefined) => void;
  title?: string;
  wrap?: boolean;
}) {
  const index = photos.findIndex((item) => customerPhotoKey(item) === selected);
  const photo = photos[index];
  if (!photo) return null;
  const multiple = photos.length > 1;
  const previous = multiple && (wrap || index > 0);
  const next = multiple && (wrap || index < photos.length - 1);
  const step = (by: number) => onSelect(customerPhotoKey(photos[(index + by + photos.length) % photos.length]));
  return (
    <Modal open size="lg" data-theme="light" title={title || photo.caption} aria-describedby={undefined}
      onOpenChange={(open) => { if (!open) onSelect(undefined); }}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft" && previous) step(-1);
        if (event.key === "ArrowRight" && next) step(1);
      }}
      footer={<div className="customer-photo-viewer__controls">
        <PhotoCredit photo={photo} />
        {multiple && <>
          <span aria-live="polite">{index + 1} of {photos.length}</span>
          <IconButton icon="arrow-left" label="Previous photo" disabled={!previous} onClick={() => step(-1)} />
          <IconButton icon="arrow-right" label="Next photo" disabled={!next} onClick={() => step(1)} />
        </>}
      </div>}>
      {photo.kind === "video" ? <video key={photo.src} className="customer-photo-viewer__image" src={photo.src} poster={photo.poster}
        aria-label={photo.caption} controls playsInline muted preload="metadata" /> :
        <img className="customer-photo-viewer__image" src={photo.src} alt={photo.caption} />}
    </Modal>
  );
}
