import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Button } from "@paryatech/ui";
import { copy } from "./customer-copy";
import { Picture, type OpenPictures } from "./customer-days";
import type { CustomerItinerary, CustomerPicture } from "./customer-itinerary";

export function PastGuestsStrip({ guests, open }: { guests: CustomerItinerary["guests"]; open: OpenPictures }) {
  const viewport = useRef<HTMLDivElement>(null);
  const group = useRef<HTMLUListElement>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [visible, setVisible] = useState(false);
  const [pause, setPause] = useState(false);
  const [touch, setTouch] = useState(false);
  const [travel, setTravel] = useState(0);
  useEffect(() => {
    const element = viewport.current;
    if (!element || !("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [guests.length]);
  useEffect(() => {
    const element = viewport.current;
    const track = group.current;
    if (!element || !track || !("ResizeObserver" in window)) return;
    const observer = new ResizeObserver(() => setTravel(Math.max(0, track.offsetWidth - element.clientWidth)));
    observer.observe(element);
    observer.observe(track);
    return () => observer.disconnect();
  }, [guests.length]);
  useEffect(() => () => clearTimeout(timeout.current), []);
  if (guests.length < 4) return null;
  const photos: CustomerPicture[] = guests.map(({ src, alt }) => ({ kind: "photo", src, caption: alt }));
  function release() {
    clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setTouch(false), 2000);
  }
  return <section className="cx-guests cx-bound" aria-label="Photos from past guests">
    <div className="cx-guests-heading"><div><h2>{copy.guests}</h2>
      {guests.some(({ sample }) => sample) && <p className="cx-meta">Sample photos</p>}</div>
      {travel > 0 && <Button className="cx-control cx-screen" variant="ghost" onClick={() => setPause(!pause)}>{pause ? copy.play : copy.pause}</Button>}
    </div>
    <div className="cx-guests-viewport" ref={viewport} data-paused={pause || touch || !visible || undefined}
      onPointerDown={(event) => { if (event.pointerType === "touch") { clearTimeout(timeout.current); setTouch(true); } }}
      onPointerUp={release} onPointerCancel={release}>
      <div className="cx-guests-track" style={{ "--cx-guests-duration": `${Math.max(1, travel / 20)}s`, "--cx-guests-travel": `-${travel}px`, "--cx-guests-count": guests.length } as CSSProperties}>
        <ul ref={group}>{guests.map(({ src, firstName, month }, index) => <li key={src}><figure>
          <Picture photos={photos} index={index} open={open} />
          {firstName && month && <figcaption>{firstName} · {month}</figcaption>}
        </figure></li>)}</ul>
      </div>
    </div>
  </section>;
}
