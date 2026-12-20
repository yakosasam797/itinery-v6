import { useEffect, useState } from "react";
import {
  BackButton, Button, DataTable, DateCell, EmptyState, EntityCell, FormGrid, ListToolbar, Modal, MoneyCell,
  Pagination, SegmentedControl, StackCell, Switch, Tag, TextArea, TextField, TimeField, type DataTableColumn, type IconName,
} from "@paryatech/ui";
import { addDays, isCivilDate } from "../supply/dates";
import { uid, type Service } from "./model";
import type { VendorOfferingQuote } from "./v4-offering-quotes";
import { isVariantR, useVariant } from "./variant";

type Offering = { service: Service; quote: VendorOfferingQuote; existingDay?: number };

export function V4ServicePicker({ description, types, type, initialType, onType, source, onSource, query, onQuery,
  allLocations, onAllLocations, showLocations, onClose, onChoose, onReviewRooms, draftKey, results, showOptionNote }: {
  description: string;
  types: { value: string; label: string; icon: IconName }[];
  type: string;
  initialType: string;
  onType: (value: string) => void;
  source: "inventory" | "custom";
  onSource: (value: "inventory" | "custom") => void;
  query: string;
  onQuery: (value: string) => void;
  allLocations: boolean;
  onAllLocations: (value: boolean) => void;
  showLocations: boolean;
  onClose: () => void;
  onChoose: (service: Service) => void;
  onReviewRooms?: (service: Service) => void;
  draftKey: string;
  results: Offering[];
  showOptionNote?: boolean;
}) {
  const [page, setPage] = useState(1);
  const [compact, setCompact] = useState(() => window.matchMedia?.("(max-width: 640px)").matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 640px)");
    if (!media) return;
    const update = () => { setCompact(media.matches); setPage(1); };
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  const perPage = compact ? 3 : 6;
  const pages = Math.max(1, Math.ceil(results.length / perPage));
  const index = Math.min(page, pages);
  const category = types.find(({ value }) => value === type);
  const r = isVariantR();
  const actions = ({ service, quote, existingDay }: Offering) => {
    // V4 · G rate-card hotels open Find a stay, where the price comes from the rooms.
    const action = service.id.startsWith("g-hotel:") ? "Find rooms" : !r && quote.sellingPrice === null ? "Add to draft" : existingDay ? "Add again" : "Add service";
    const reviewRooms = !r && quote.needsRoomReview && onReviewRooms;
    return <div className="v4-picker-actions">
      {reviewRooms && <Button variant="secondary" size="sm" aria-label={`Review rooms for ${service.title}`} onClick={() => reviewRooms(service)}>Review rooms</Button>}
      <Button variant={reviewRooms ? "tertiary" : "secondary"} size="sm" aria-label={`${action}: ${service.title}`} onClick={() => onChoose(service)}>{action}</Button>
    </div>;
  };
  const columns: DataTableColumn<Offering>[] = [
    { id: "service", header: "Service", width: "minmax(13rem, 2fr)", cell: ({ service, quote, existingDay }) => <EntityCell title={service.title}
      subtitle={[service.vendorName, quote.location].filter(Boolean).join(" · ")}
      media={{ src: service.image || undefined, icon: category?.icon || "ticket" }}
      tags={existingDay ? <Tag size="sm">Already on day {existingDay}</Tag> : undefined} /> },
    { id: "rating", header: "Rating", width: "minmax(4.5rem, .7fr)", cell: ({ quote }) => quote.starRating ? `${quote.starRating} stars` : "—" },
    { id: "dates", header: "Dates", width: "minmax(8rem, 1fr)", cell: ({ quote }) => {
      const request = quote.request;
      if (!request || !("date" in request) || !request.date || !isCivilDate(request.date)) return "—";
      return <DateCell value={request.date} to={request.kind === "stay" ? addDays(request.date, request.nights) : undefined} />;
    } },
    ...(!r ? [{ id: "selling", header: "Selling price", width: "minmax(9rem, 1.4fr)", align: "end", cell: ({ service, quote }) => {
      const stay = quote.request?.kind === "stay" ? quote.request : undefined;
      const spec = [stay && `${stay.nights} ${stay.nights === 1 ? "night" : "nights"} · ${stay.rooms} ${stay.rooms === 1 ? "room" : "rooms"}`,
        quote.option !== service.title && quote.option, quote.mealPlan].filter(Boolean).join(" · ");
      if (service.id.startsWith("g-hotel:")) return <StackCell primary="Rate card" secondary={quote.reason} />;
      return quote.sellingPrice === null ? <StackCell primary="Price pending" secondary={<span title={quote.reason}>{quote.reason}</span>} />
        : <MoneyCell className="v4-picker-money" amount={quote.sellingPrice} currency={quote.currency}
          note={spec ? <span title={spec}>{spec}</span> : undefined} />;
    } } satisfies DataTableColumn<Offering>] : []),
    { id: "actions", header: "Actions", headerHidden: true, width: "minmax(9rem, 1.3fr)", align: "end", cell: actions },
  ];
  const compactColumns: DataTableColumn<Offering>[] = [{ id: "offering", header: "Service", cell: (row) =>
    <div className="v4-picker-mobile-row">
      {columns[0].cell(row)}
      <div className="v4-picker-mobile-price">{!r && columns[3].cell(row)}{actions(row)}</div>
    </div> }];
  const formId = "v4-manual-service";
  const sharedNote = useVariant() === "B" && showOptionNote
    ? <small>Adds to every option. Use “Make different” to change one option.</small> : null;
  return <Modal open size="lg" title="Add a service" className="v4-picker-modal" description={description}
    titleAction={type && initialType === "All types" ? <BackButton label="Service types" onClick={() => onType("")} /> : undefined}
    onOpenChange={(open) => { if (!open) onClose(); }}
    footer={type && source === "custom" ? <>{sharedNote}<Button onClick={onClose}>Cancel</Button><Button variant="primary" type="submit" form={formId}>Add service</Button></>
      : type && pages > 1 ? <>{sharedNote}<Pagination page={index} pageCount={pages} onPageChange={setPage} /></> : sharedNote}>
    {!type ? <div className="v4-picker-types">
      {types.map(({ value, label, icon }) => <Button key={value} variant="secondary" leadingIcon={icon} onClick={() => onType(value)}>{label}</Button>)}
    </div> : <div className="v4-picker-content">
      <div className="v4-picker-toolbar">
        <SegmentedControl aria-label="Service source" size="toolbar" value={source} onValueChange={(value) => { onSource(value as typeof source); setPage(1); }}
          options={[{ value: "inventory", label: "Vendor services" }, { value: "custom", label: r ? "Add manually" : "Manual quote" }]} />
        {source === "inventory" && <ListToolbar className="v4-picker-search" aria-label="Service picker controls"
          search={{ value: query, onValueChange: (value) => { onQuery(value); setPage(1); }, placeholder: "Search services" }}
          actions={<div className="v4-picker-actions">
            {showLocations && <Switch label="All locations" checked={allLocations} onCheckedChange={(checked) => { onAllLocations(checked); setPage(1); }} />}
            <span role="status">{results.length} {results.length === 1 ? "service" : "services"}</span>
          </div>} />}
      </div>
      {source === "inventory" ? <DataTable label="Vendor offerings" rows={results.slice((index - 1) * perPage, index * perPage)}
        getRowId={({ service }) => service.id} columns={compact ? compactColumns : columns}
        layout={compact ? "fit" : "scroll"} density={compact ? "compact" : "default"} bleed={false}
        empty={<EmptyState title="No services found" description={r ? "Try a different name or place, or add a service manually." : "Try a different name or place, or enter a manual quote."} />} />
        : <ManualService key={draftKey} id={formId} type={type} draftKey={draftKey} onChoose={onChoose} />}
    </div>}
  </Modal>;
}

function ManualService({ id, type, draftKey, onChoose }: { id: string; type: string; draftKey: string; onChoose: (service: Service) => void }) {
  const [saved] = useState<Record<string, string>>(() => {
    try { return JSON.parse(localStorage.getItem(draftKey) || "{}"); } catch { return {}; }
  });
  const [time, setTime] = useState(saved.time || "09:00");
  const [tried, setTried] = useState(false);
  const [title, setTitle] = useState(saved.title || "");
  const [description, setDescription] = useState(saved.description || "");
  return <form id={id} noValidate className="v4-picker-content" onChange={(event) => {
    localStorage.setItem(draftKey, JSON.stringify({ ...Object.fromEntries(new FormData(event.currentTarget)), time }));
  }} onSubmit={(event) => {
    event.preventDefault();
    setTried(true);
    if (!title.trim() || !description.trim()) return;
    const data = new FormData(event.currentTarget);
    onChoose({ id: uid(), type, title: title.trim(), description: description.trim(), vendorName: String(data.get("vendor") ?? "").trim(),
      time, price: 0, cost: 0, image: "", layout: "image-left", internalNote: "", optional: false });
    localStorage.removeItem(draftKey);
  }}>
    <FormGrid columns={2}>
      <TextField label="Service title" name="title" value={title} maxLength={160} error={tried && !title.trim() ? "Enter a service title." : undefined} onChange={(event) => setTitle(event.target.value)} />
      <TextField label="Vendor / supplier" name="vendor" defaultValue={saved.vendor || ""} maxLength={160} />
      <TimeField label="Service time" value={time} onValueChange={setTime} />
      <TextArea label="Client description" name="description" span="full" rows={2} value={description} error={tried && !description.trim() ? "Describe the service." : undefined} onChange={(event) => setDescription(event.target.value)} />
    </FormGrid>
  </form>;
}
