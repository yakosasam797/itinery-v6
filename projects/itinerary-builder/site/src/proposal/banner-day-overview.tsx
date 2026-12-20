import { useState, type ReactNode } from "react";
import "./banner-day-overview.css";

export function BannerDayOverview({
  image,
  overlay,
  dayNumber,
  children,
}: {
  image?: string;
  overlay: boolean;
  dayNumber: number;
  children: ReactNode;
}) {
  const [failedImage, setFailedImage] = useState("");
  if (!overlay || !image)
    return (
      <>
        {image ? (
          <img
            className="pi-day-cover"
            src={image}
            alt={`Cover photo for day ${dayNumber}`}
          />
        ) : null}
        {children}
      </>
    );
  const unavailable = failedImage === image;
  return (
    <section
      className={`pk-day-banner${unavailable ? " is-image-unavailable" : ""}`}
      aria-label={`Day ${dayNumber} banner overview`}
    >
      {!unavailable ? (
        <img
          className="pk-banner-image"
          src={image}
          alt={`Cover photo for day ${dayNumber}`}
          onError={() => setFailedImage(image)}
        />
      ) : (
        <p className="pk-banner-unavailable">
          Cover photo unavailable. Choose another photo in Edit day.
        </p>
      )}
      <div className="pk-banner-content">{children}</div>
    </section>
  );
}
