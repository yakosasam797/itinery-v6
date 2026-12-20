import { useId, type ReactNode } from "react";
import { Icon, type IconName } from "@paryatech/ui";
import type { ProposalDraft, ProposalErrors } from "./intake-model";
import "./new-proposal-form.css";

const SECTION_ICONS = {
  Contact: "id-card",
  Destination: "map-pin",
  Trip: "calendar",
  Travellers: "users",
  Rooms: "bed",
  Route: "route",
  Assignment: "user",
  Transport: "car",
} as const;
export type SectionTitle = keyof typeof SECTION_ICONS;

// DS-GAP: FormSection has fixed gutters and an intro rail; the proposal needs compact, labelled field groups.
type ProposalSectionProps = { children: ReactNode; showIcon?: boolean } &
  ({ title: SectionTitle; icon?: undefined } | { title: string; icon: IconName });

export function ProposalSection({ title, icon, children, showIcon = false }: ProposalSectionProps) {
  const id = useId();
  const headingIcon = icon ?? (showIcon ? SECTION_ICONS[title] : undefined);
  return <section className="proposal-v5-section" aria-labelledby={id}>
    <h2 id={id} className={headingIcon ? "type-section-title proposal-v6-section-heading" : "type-section-title"}>
      {headingIcon && <Icon name={headingIcon} />}
      {title}
    </h2>
    <div className="proposal-v5-section-content">{children}</div>
  </section>;
}

export type QuantityKey = "adults" | "children" | "infants" | "rooms" | "adultExtraBeds" | "childExtraBeds" | "childrenWithoutBed";

export interface ProposalDetailsProps {
  draft: ProposalDraft;
  errors: ProposalErrors;
  update: (draft: ProposalDraft) => void;
  quantity: (key: QuantityKey) => {
    value: number;
    error?: string;
    onValueChange: (value: number) => void;
    max: number;
    required: boolean;
  };
  assigneeField: ReactNode;
  familyIntake?: boolean;
  practicalIntake?: boolean;
  submitted?: boolean;
}
