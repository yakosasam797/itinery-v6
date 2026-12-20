import { createFormatters } from "@paryatech/format";
import { Icon } from "@paryatech/ui";
import type { CustomerMove } from "../v4b/contracts";
import { copy, journeyCopy } from "./customer-copy";
import { isVariantC } from "../variant";
import { TransportC } from "./stays-transport-c";

const format = createFormatters();

export function TransportList({ moves, selectedDay, scoped }: { moves: CustomerMove[]; selectedDay?: number; scoped?: boolean }) {
  if (!moves.length) return null;
  if (scoped || isVariantC()) return <TransportC moves={moves} selectedDay={selectedDay} scoped={scoped} />;
  return <section id="transport" className="cx-b-transport cx-section cx-bound" aria-labelledby="cx-transport-heading">
    {/* paryatech-ignore-next-line no-raw-heading -- Customer document heading follows the agency brand. */}
    <h2 id="cx-transport-heading">{journeyCopy.moves}</h2>
    <ol className="cx-b-moves">{moves.map((move) => {
      const filtered = Boolean(selectedDay && move.day !== selectedDay);
      const when = [copy.day(move.day), move.date && format.dayLabel(move.date).replace(",", "")].filter(Boolean).join(" · ");
      return <li key={move.id} className="cx-b-move" aria-hidden={filtered || undefined} data-filtered={filtered || undefined}>
        <p className="cx-b-when">{when}{move.time && <>
          <span className="cx-b-time-separator" aria-hidden="true"> · </span><span className="cx-b-move-time">{move.time}</span>
        </>}</p>
        <div className="cx-b-move-route">
          <span className="cx-b-move-icon"><Icon name={move.type === "Flight" ? "plane" : "car"} /></span>
          <strong>{move.title}</strong>
        </div>
        <div className="cx-b-move-detail">
          {move.detail && <p>{move.detail}</p>}
          {(move.description || move.type === "Flight" && !move.time) && <p>{move.description || journeyCopy.flightTimes}</p>}
          {move.participants && <p>{move.participants}</p>}
        </div>
      </li>;
    })}</ol>
  </section>;
}
