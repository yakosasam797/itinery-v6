// V4 · H day editor (full page). Every field maps to one part of the customer day that all four templates render:
// title → heading, place → "where the day ends" beside the date, intro → the paragraph under the title,
// plan lines → the timed entry list, photos → the day gallery (main photo first), tonight → "Tonight" line.
// The right column renders this day with the proposal's own template, so staff see what the customer gets.
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import {
  Button, Combobox, FormFooter, FormPageTemplate, FormSection, Icon, IconButton, Modal, PageHeader, SegmentedControl,
  Tag, TextArea, TextField, TextLink, TimeField,
} from "@paryatech/ui";
import { useBrandKit } from "../../brand/brand-storage";
import { customerItinerary, type CustomerVariant } from "../customer/customer-itinerary";
import { customerPreviewLayout, customerPreviewLayouts, type CustomerPreviewLayout } from "../customer-preview-layouts";
import { dateAt, type DayPlanItem, type PlannerDay } from "../direction-model";
import { journeyPhotos } from "../example-journey-atlas";
import { customerDocument, type OperationalProposal } from "../l-model";
import { MediaInventory } from "../media-inventory";
import { uid, type Service } from "../model";
import { continuingStays, dayDateLabel, stayDetails } from "../v4-itinerary";
import { proposalForTier, recommendedTierOf } from "../v4b/tiers-model";
import { dayDraftFrom, dayFromDraft, maxDayPhotos, parsePlanText, planId, type DayDraft } from "./day-plan";
import { TemplateDayPreview } from "./template-day-preview";
import "./h-day-editor.css";

const variants: Record<CustomerPreviewLayout, CustomerVariant> = {
  "trip-guide": "guide", "heritage-atlas": "heritage", "journey-rajasthan": "rajasthan", "journey-bali": "bali",
};
const noop = () => undefined;
const desktopWidth = 1024;
const phoneWidth = 390;

export interface HDayEditorProps {
  proposal: OperationalProposal;
  day: PlannerDay;
  /** Position of the day (a new day is added at this index). */
  index: number;
  isNew: boolean;
  /** "+ Block": open with an empty plan line ready to type in. */
  addLine?: boolean;
  /** Activities staff can add as sightseeing (vendor inventory). */
  activities: Service[];
  disabled: boolean;
  onCancel: () => void;
  onSave: (day: PlannerDay) => void;
  /** Saves the day, then opens Find a stay for it. */
  onSaveAndFindStay: (day: PlannerDay) => void;
}

export function HDayEditor({ proposal, day, index, isNew, addLine, activities, disabled, onCancel, onSave, onSaveAndFindStay }: HDayEditorProps) {
  const [draft, setDraft] = useState<DayDraft>(() => {
    const start = dayDraftFrom(day);
    return addLine ? { ...start, plan: [...start.plan, { id: planId(), time: "", title: "", description: "" }] } : start;
  });
  const [original] = useState(() => day.description ?? "");
  const [tried, setTried] = useState(false);
  const [photoPicker, setPhotoPicker] = useState(false);
  const [device, setDevice] = useState<"desktop" | "phone">("phone");
  const page = useRef<HTMLDivElement>(null);
  const layout = customerPreviewLayout(proposal.customerLayout);
  const template = customerPreviewLayouts.find(({ value }) => value === layout)!;
  const date = dateAt(proposal.start, index);
  const title = `Day ${index + 1} · ${dayDateLabel(date, ", ")}`;

  useEffect(() => {
    if (addLine) {
      const last = draft.plan.at(-1);
      requestAnimationFrame(() => document.getElementById(`h-line-title-${last?.id}`)?.focus());
    } else page.current?.querySelector<HTMLElement>("#h-day-title")?.focus();
    // Focus once on open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (patch: Partial<DayDraft>) => setDraft((current) => ({ ...current, ...patch }));
  const service = (id?: string) => id ? draft.services.find((s) => s.id === id) : undefined;
  const editLine = (line: DayPlanItem, patch: Partial<Pick<DayPlanItem, "time" | "title" | "description">>) => {
    const linked = service(line.serviceId);
    if (linked) change({ services: draft.services.map((s) => s.id === linked.id ? { ...s, ...patch } : s) });
    else change({ plan: draft.plan.map((item) => item.id === line.id ? { ...item, ...patch } : item) });
  };
  const moveLine = (from: number, to: number) => {
    if (to < 0 || to >= draft.plan.length) return;
    const plan = [...draft.plan];
    const [line] = plan.splice(from, 1);
    plan.splice(to, 0, line);
    change({ plan });
    requestAnimationFrame(() => document.getElementById(`h-line-${line.id}`)?.focus());
  };
  const removeLine = (line: DayPlanItem) => change({
    plan: draft.plan.filter(({ id }) => id !== line.id),
    services: line.serviceId ? draft.services.filter(({ id }) => id !== line.serviceId) : draft.services,
  });
  const addLineRow = () => {
    const line = { id: planId(), time: "", title: "", description: "" };
    change({ plan: [...draft.plan, line] });
    requestAnimationFrame(() => document.getElementById(`h-line-title-${line.id}`)?.focus());
  };
  const addActivity = (inventoryId: string) => {
    const source = activities.find(({ id }) => id === inventoryId);
    if (!source) return;
    const added: Service = { ...structuredClone(source), id: uid() };
    change({ services: [...draft.services, added], plan: [...draft.plan, { id: planId(), time: "", title: "", description: "", serviceId: added.id }] });
  };
  const movePhoto = (from: number, to: number) => {
    if (to < 0 || to >= draft.photos.length) return;
    const photos = [...draft.photos];
    const [photo] = photos.splice(from, 1);
    photos.splice(to, 0, photo);
    change({ photos });
  };

  // The live preview: this draft inside the whole proposal, through the same customer document and template.
  const deferred = useDeferredValue(draft);
  const savedKit = useBrandKit();
  const preview = useMemo(() => {
    const next = dayFromDraft(day, deferred);
    const days = isNew ? [...proposal.days.slice(0, index), next, ...proposal.days.slice(index)]
      : proposal.days.map((d) => d.id === day.id ? next : d);
    const document = customerDocument({ ...proposal, days }, layout);
    const tier = document.tiers?.find(({ recommended }) => recommended) ?? document.tiers?.[0];
    const trip = customerItinerary({ ...document, brandKit: document.brandKit ?? savedKit }, document.brandKit ?? savedKit, false,
      journeyPhotos, "", variants[layout], undefined, { tier, locked: false, onTierSelect: noop, onFamilySelect: noop });
    return { trip, day: trip.days[index] };
  }, [deferred, day, isNew, proposal, index, layout, savedKit]);

  // Tonight's stay, read-only: the stay the recommended option has for the night after this day.
  const tonight = useMemo(() => {
    if (isNew || index >= proposal.days.length - 1) return null;
    const view = proposalForTier(proposal, recommendedTierOf(proposal).id);
    const starting = view.days[index]?.services.find((s) => s.type === "Stay" && !s.optional);
    if (starting) return { service: starting, night: 1, nights: stayDetails(view, starting).nights };
    return continuingStays(view)[index]?.[0] ?? null;
  }, [proposal, index, isNew]);
  const lastDay = !isNew && index === proposal.days.length - 1;

  const submit = () => {
    setTried(true);
    if (!draft.location.trim()) {
      page.current?.querySelector<HTMLElement>("#h-day-place")?.focus();
      return;
    }
    onSave(dayFromDraft(day, draft));
  };
  const keepOriginal = () => {
    const parsed = parsePlanText(original);
    const parsedIds = new Set(draft.plan.slice(0, parsed.items.length).map(({ id }) => id));
    change({ intro: original, plan: draft.plan.filter(({ id, serviceId }) => serviceId || !parsedIds.has(id)), migrated: false });
  };

  const options = activities.map((activity) => ({ value: activity.id, label: activity.title,
    description: [activity.vendorName, activity.time].filter(Boolean).join(" · ") }));

  return <div ref={page} className="h-editor" aria-label={title}
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented && event.target === event.currentTarget) onCancel(); }}>
    <FormPageTemplate formLabel={title} onSubmit={submit}
      header={<PageHeader title={isNew ? `New day · ${title}` : title} description={`What the customer reads for this day in ${template.label}`}
        actions={<Button variant="ghost" leadingIcon="arrow-left" onClick={onCancel}>Back to itinerary</Button>} />}
      footer={<FormFooter start={<span className="h-muted">Saved days update the customer page and the next shared version.</span>}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit" disabled={disabled}>{isNew ? "Add day" : "Save day"}</Button>
      </FormFooter>}>
      <div className="h-editor-grid">
        <div className="h-editor-fields">
          <FormSection title="The day" icon="calendar" description="The heading, place and intro the customer reads first.">
            <div className="h-field-stack">
              <TextField id="h-day-title" label="Day title" value={draft.title} placeholder="A morning at Tsomgo Lake"
                hint="Shows as the day's heading" onValueChange={(value) => change({ title: value })} />
              <TextField id="h-day-place" label="Place" leadingIcon="map-pin" required value={draft.location}
                hint="Where the day ends · shows beside the date"
                error={tried && !draft.location.trim() ? "Enter where the day ends." : undefined}
                onValueChange={(value) => change({ location: value })} />
              <TextArea label="Intro" rows={3} value={draft.intro} placeholder="One or two sentences that set the scene."
                hint="Shows under the title · plain text" onValueChange={(value) => change({ intro: value })} />
              {draft.migrated && <p className="h-note" role="status">
                <Icon name="info" size="sm" />
                <span>We split this day's old text into an intro and timed plan lines. Check them before you save.</span>
                <TextLink onClick={keepOriginal}>Keep the original text</TextLink>
              </p>}
            </div>
          </FormSection>

          <FormSection title="Day plan" icon="clock" description="Shows as the timed list, in this order. Activities keep their vendor rate.">
            <div className="h-field-stack">
              {draft.plan.length === 0 && <p className="h-muted">No plan lines yet. Add a line, or add sightseeing from your vendors.</p>}
              <ol className="h-lines" aria-label="Plan lines">
                {draft.plan.map((line, n) => {
                  const linked = service(line.serviceId);
                  const value = linked ?? line;
                  return <li key={line.id} id={`h-line-${line.id}`} tabIndex={-1} className="h-line" data-linked={linked ? true : undefined}>
                    <div className="h-line-head">
                      <span className="h-line-number">{n + 1}</span>
                      {linked ? <Tag size="sm" icon="compass">Activity{linked.vendorName ? ` · ${linked.vendorName}` : ""}</Tag> : <span className="h-muted">Plan line</span>}
                      <span className="h-line-tools">
                        <IconButton icon="arrow-up" size="xs" variant="ghost" label={`Move line ${n + 1} up`} disabled={n === 0} onClick={() => moveLine(n, n - 1)} />
                        <IconButton icon="arrow-down" size="xs" variant="ghost" label={`Move line ${n + 1} down`} disabled={n === draft.plan.length - 1} onClick={() => moveLine(n, n + 1)} />
                        <IconButton icon="trash" size="xs" variant="ghost" label={linked ? `Remove ${linked.title} from this day` : `Remove line ${n + 1}`} onClick={() => removeLine(line)} />
                      </span>
                    </div>
                    <div className="h-line-fields">
                      <TimeField label="Time" optional value={value.time} onValueChange={(time) => editLine(line, { time })} />
                      <TextField id={`h-line-title-${line.id}`} label="Title" value={value.title} placeholder="Hawa Mahal and Bapu Bazaar"
                        onValueChange={(text) => editLine(line, { title: text })} />
                      <TextArea className="h-line-description" label="Short line" rows={2} value={value.description}
                        placeholder="One line on what happens." onValueChange={(text) => editLine(line, { description: text })} />
                    </div>
                  </li>;
                })}
              </ol>
              <div className="h-line-add">
                <Button leadingIcon="plus" onClick={addLineRow}>Add a plan line</Button>
                <div className="h-sightseeing">
                  <Combobox label="Add sightseeing" leadingIcon="search" options={options} value=""
                    placeholder={`A tour, a trek, an entry ticket${draft.location ? ` · ${draft.location}` : ""}`}
                    searchPlaceholder="Search your vendors' activities" emptyText="No activity matches. Add a plan line instead."
                    hint="Adds the activity with its vendor rate" onValueChange={addActivity} />
                </div>
              </div>
            </div>
          </FormSection>

          <FormSection title="Photos" icon="image" description={`${draft.photos.length} of ${maxDayPhotos} · shown in this day's customer gallery. The first is the main photo.`}>
            <div className="h-field-stack">
              {draft.photos.length > 0 && <ol className="h-photo-grid" aria-label="Day photos">
                {draft.photos.map((photo, n) => <li key={photo.src}>
                  <img src={photo.kind === "photo" ? photo.src : photo.poster} alt={photo.caption || `Photo ${n + 1}`} />
                  {n === 0 && <span className="h-photo-main">Main photo</span>}
                  <span className="h-photo-tools">
                    <IconButton icon="arrow-left" size="xs" variant="ghost" label={`Move photo ${n + 1} earlier`} disabled={n === 0} onClick={() => movePhoto(n, n - 1)} />
                    <IconButton icon="arrow-right" size="xs" variant="ghost" label={`Move photo ${n + 1} later`} disabled={n === draft.photos.length - 1} onClick={() => movePhoto(n, n + 1)} />
                    <IconButton icon="trash" size="xs" variant="ghost" label={`Remove photo ${n + 1}`} onClick={() => change({ photos: draft.photos.filter((_, i) => i !== n) })} />
                  </span>
                </li>)}
              </ol>}
              <Button leadingIcon="image" className="h-photo-add" disabled={draft.photos.length >= maxDayPhotos} onClick={() => setPhotoPicker(true)}>
                {draft.photos.length >= maxDayPhotos ? "Ten photos is the most a day shows" : "Add a photo"}
              </Button>
            </div>
          </FormSection>

          <FormSection title="Tonight" icon="bed" description="Comes from the stay on this day, so it always matches the booking.">
            <div className="h-tonight-row">
              {lastDay ? <p className="h-muted">Last day · no stay needed.</p>
                : tonight ? <p><strong>{tonight.service.title}</strong>
                  {tonight.nights > 1 && <span className="h-muted"> · Night {tonight.night} of {tonight.nights}</span>}</p>
                : <p className="h-muted">No stay tonight yet.</p>}
              {!lastDay && <Button leadingIcon="bed" disabled={disabled || !draft.location.trim()}
                onClick={() => { setTried(true); if (draft.location.trim()) onSaveAndFindStay(dayFromDraft(day, draft)); }}>
                {tonight ? "Save and change stay" : "Save and find a stay"}
              </Button>}
            </div>
          </FormSection>
        </div>

        <aside className="h-preview" aria-label="Customer preview">
          <div className="h-preview-head">
            <div>
              <h2>Customer preview</h2>
              <p className="h-muted">{template.label} · updates as you type</p>
            </div>
            <SegmentedControl aria-label="Preview width" size="sm" value={device} onValueChange={(value) => setDevice(value as "desktop" | "phone")}
              options={[{ value: "phone", label: "Phone" }, { value: "desktop", label: "Desktop" }]} />
          </div>
          <PreviewFrame device={device}>
            {preview.day ? <TemplateDayPreview trip={preview.trip} day={preview.day} layout={layout} />
              : <p className="h-muted">Add a place to preview this day.</p>}
          </PreviewFrame>
        </aside>
      </div>
    </FormPageTemplate>
    {photoPicker && <Modal open title="Add a photo" description="Upload a photo or choose one from your media."
      onOpenChange={(open) => { if (!open) setPhotoPicker(false); }}
      footer={<Button onClick={() => setPhotoPicker(false)}>Close</Button>}>
      <MediaInventory label="Day photo" value="" onChange={(src) => {
        if (src && !draft.photos.some((photo) => photo.src === src)) change({ photos: [...draft.photos, { kind: "photo" as const, src }].slice(0, maxDayPhotos) });
        setPhotoPicker(false);
      }} />
    </Modal>}
  </div>;
}

/** Renders the customer day at a real desktop or phone width, scaled to fit the column. */
function PreviewFrame({ device, children }: { device: "desktop" | "phone"; children: React.ReactNode }) {
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const fit = () => {
      const width = device === "desktop" ? desktopWidth : phoneWidth;
      const scale = Math.min(1, element.clientWidth / width);
      element.style.setProperty("--h-preview-width", `${width}px`);
      element.style.setProperty("--h-preview-scale", String(scale));
    };
    const observer = new ResizeObserver(fit);
    observer.observe(element);
    fit();
    return () => observer.disconnect();
  }, [device]);
  return <div ref={frame} className="h-preview-frame" data-device={device}>
    <div className="h-preview-page">{children}</div>
  </div>;
}
