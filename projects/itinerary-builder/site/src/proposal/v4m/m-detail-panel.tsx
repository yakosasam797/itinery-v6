/**
 * V4 · M detail view (designer feedback 2026-11-28): an added item, read-only, in the same right-column panel — the
 * photo big, the name, the day and its facts; for a stay its booking status, Contact hotel and the proposal's
 * Requirement. One pencil in the header ("Edit …") opens the existing edit flow, where the hotel or place can change.
 */
import { useEffect } from "react";
import { Icon, IconButton, Tag } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import { isRouteFirst, isVariantR } from "../variant";
import { roomPlanOf } from "../v4e/rooms-model";
import { SidePanel } from "../v4l/l-side-panel.gap";
import { stayStatus } from "../v4l/l-stay-card";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { stayRoomLabels } from "../v4r/rooming";
import { editLabel } from "./m-edit-model";
import type { Detail } from "./m-detail-model";
import { kindIcon } from "./m-items";
import { RequirementList, StayContact, StayHero } from "./m-stay-facts";

const kindTitle: Record<string, string> = { place: "Place", activity: "Activity", stay: "Stay", meal: "Meal", flight: "Flight", transport: "Transfer" };

export function DetailPanel({ p, detail, mode, disabled, onEdit, onClose }: {
  p: OperationalProposal; detail: Detail; mode: "panel" | "inline"; disabled: boolean; onEdit: () => void; onClose: () => void;
}) {
  // Focus moves to the panel's title (no tooltip pops up), so Esc closes it and Tab goes on to the Edit pencil.
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const title = document.getElementById("mb-detail-title");
      title?.setAttribute("tabindex", "-1");
      title?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, []);
  const r = isVariantR();
  const hotel = detail.kind === "stay" && isRouteFirst();
  const status = !r && detail.booking ? stayStatus(detail.booking) : undefined;
  const statusTag = status && <Tag size="sm" icon={status.icon}>{status.label}</Tag>;
  const edit = <IconButton icon="pencil" size="sm" variant="ghost" label={hotel ? "Edit hotel" : editLabel[detail.kind]} disabled={disabled} onClick={onEdit} />;
  const plan = r && detail.stay ? roomPlanOf(p, { id: detail.stay.serviceId }) : undefined;
  const ask = detail.stay && {
    dayId: detail.stay.dayId,
    nights: detail.stay.nights,
    city: detail.stay.stay.city,
    roomTypeName: detail.stay.roomTypeName,
    mealPlan: detail.stay.mealPlan,
    ...(r && {
      rooms: plan ? stayInquiryRooms(p, plan) : [],
      roomLabels: plan ? stayRoomLabels(p, plan) : new Map<string, string>(),
      compactRooms: true,
      stayOnly: true,
    }),
  };
  return <SidePanel mode={mode} title={hotel ? "Hotel" : kindTitle[detail.kind] ?? "Details"} description={detail.dayLine} onClose={onClose} actions={edit} labelId="mb-detail-title">
    <div className="ls-details ms-details mb-detail" data-kind={detail.kind}>
      {detail.stay && ask ? <>
        <StayHero stay={{ ...detail.stay.stay, image: detail.photo ?? detail.stay.stay.image }}>
          <div className="ms-hero-actions">{statusTag}<StayContact p={p} stay={detail.stay.stay} ask={ask} /></div>
        </StayHero>
        <Facts detail={detail} />
        <RequirementList p={p} ask={ask} />
      </> : <>
        <div className="ms-hero">
          <span className="ms-hero-photo">{detail.photo ? <img src={detail.photo} alt="" /> : <Icon name={kindIcon[detail.kind]} size="lg" />}</span>
          <div className="ms-hero-text">
            <h3 className="ms-hero-name">{detail.title}</h3>
            {detail.description && <p className="mb-detail-desc">{detail.description}</p>}
            {statusTag && <div className="ms-hero-actions">{statusTag}</div>}
          </div>
        </div>
        <Facts detail={detail} />
      </>}
    </div>
  </SidePanel>;
}

function Facts({ detail }: { detail: Detail }) {
  if (!detail.facts.length) return null;
  return <dl className="ms-req-list mb-detail-facts">
    {detail.facts.map((fact) => <div key={fact.label} className="ms-req-line"><dt>{fact.label}</dt><dd>{fact.value}</dd></div>)}
  </dl>;
}
