import { useId, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createFormatters } from "@paryatech/format";
import { Button, DataTable, DateCell, EmptyState, FormFooter, FormGrid, Menu, Modal, Money, Panel, QuantityField, SelectField, TextField, TextLink, type MenuItem } from "@paryatech/ui";
import { useMediaQuery } from "../../../../../src/hooks";
import { addDays, daysBetween, isCivilDate } from "../../../supply/dates";
import type { SupplyData } from "../../../supply";
import { dateAt, type PlannerDay } from "../../direction-model";
import type { OperationalProposal } from "../../l-types";
import type { Service } from "../../model";
import { routeDayContext } from "../model";
import { isRouteHire } from "../transport";
import { MAX_VEHICLE_QUANTITY, VEHICLE_OPTIONS } from "../vehicles";
import { commercialSummary, describeStayMealPlan } from "../../v4o/commercial";
import { qRajasthanHotelRoomTypes } from "../../v4q/hotels";
import { findItineraryStay, hotelRoomTypes } from "../../v4q/catalogue";
import type { JHotel } from "../../v4j/hotel-directory";
import { isVariantAL, isVariantAM } from "../../variant";
import { SupplierAmountField, validSupplierAmount } from "../../v4r/supplier-amount";
import { transportDefinition, transportModeLabel, transportModeOf } from "../transport-mode";
import { FlightFields, flightPlaceErrors, newFlightChoice, type FlightChoice } from "../../v4l/l-flight-panel";
import { accommodationWorksheet, saveTransportWorksheet, transportVehicleDraft, transportWorksheet, worksheetTransportCost, worksheetVehicleGroups, type AccommodationRow, type AccommodationWindow, type TransportDraft, type TransportRow } from "./arrangement-model";
import { catalogVehicle, editAccommodationCell, editTransportCell, MAX_WORKSHEET_ROOMS, worksheetMealOptions, type StayColumn, type TransportColumn } from "./inline-arrangement-model";
import { HotelCellMedia, VehicleCellMedia, WorksheetCell, WorksheetCellButton, WorksheetEditing } from "./inline-arrangement-cell";
import { WorksheetVehicleOptions } from "./vehicle-picker.gap";
import "./arrangements.css";

const format = createFormatters();
const displayDate = (date: string) => isCivilDate(date) ? format.date(date) : "Date not set";
const mealPlanChoices = worksheetMealOptions.map(({ value, label, description }) => ({
  value, label, description: description === label ? undefined : description,
}));
const transportTypeChoices = [
  { value: "private-transfer", label: "Private transfer" },
  { value: "flight", label: "Flight" },
];

function WorksheetDate({ date, end }: { date: string; end?: string }) {
  return isCivilDate(date) ? <DateCell value={date} to={end && isCivilDate(end) ? end : undefined} /> : "—";
}

function WorksheetUnits({ value }: { value?: number }) {
  return <span className="journey-worksheet__quantity">{value === undefined ? "—" : format.number(value)}</span>;
}

function WorksheetMealPlan({ value }: { value?: string }) {
  const plan = describeStayMealPlan(value);
  const code = plan?.supplierCode?.split(" / ")[0];
  return code ? <abbr title={plan?.label}>{code}</abbr> : <span className="journey-worksheet__text">{plan?.label || "—"}</span>;
}

type ServiceActions = {
  disabled: boolean;
  onEdit: (dayId: string, service: Service) => void;
  onRemove: (dayId: string, service: Service) => void;
};

type CellControl = Pick<Parameters<typeof WorksheetCell>[0], "type" | "align" | "picker" | "maxLength" | "suggestions">;

function roomCategoryOptions(row: AccommodationRow, supply?: SupplyData) {
  const normalize = (name: string) => name.trim().replaceAll("’", "'").toLowerCase();
  const name = row.service?.title ?? "";
  const categories = [
    ...qRajasthanHotelRoomTypes(name),
    ...(supply?.suppliers.flatMap((supplier) => supplier.kind === "stay" && normalize(supplier.name) === normalize(name)
      ? supplier.roomTypes.map(({ name }) => name) : []) ?? []),
    ...(row.roomCategory?.split(",") ?? []),
  ];
  const unique = new Map<string, string>();
  for (const category of categories) {
    const key = normalize(category);
    if (key && !unique.has(key)) unique.set(key, category.trim());
  }
  return [...unique.values()].map((value) => ({ value, label: value }));
}

export function afterWorksheetMenuCloses(action: () => void) {
  const menu = document.activeElement?.closest('[role="menu"]') ?? document.querySelector('[role="menu"][data-state="open"]');
  if (!menu) { action(); return; }
  // The menu keeps its modal layer during the exit animation.
  requestAnimationFrame(() => {
    void Promise.allSettled(menu.getAnimations().map(({ finished }) => finished))
      .then(() => requestAnimationFrame(action));
  });
}

function serviceActions({
  disabled, onEdit, onRemove, dayId, service, noun, showEdit = true,
}: ServiceActions & { dayId: string; service: Service; noun: string; showEdit?: boolean }): MenuItem[] {
  return [
    ...(showEdit ? [{ id: "edit", label: `Edit ${noun}`, icon: "pencil" as const, disabled, onSelect: () => afterWorksheetMenuCloses(() => onEdit(dayId, service)) }] : []),
    { id: "remove", label: `Remove ${noun}`, icon: "trash", disabled, destructive: true, onSelect: () => afterWorksheetMenuCloses(() => onRemove(dayId, service)) },
  ];
}

export function WorksheetHeaderActions({ controls, children }: { controls: ReactNode; children: ReactNode }) {
  if (!controls) return <>{children}</>;
  return <div className="journey-worksheet-actions">
    {controls}
    {children && <div className="journey-worksheet-add-actions">{children}</div>}
  </div>;
}

// DS-GAP: Panel offers actions at the end of the header; this worksheet also has controls beside its heading.
function ArrangementPanel({ title, titleControls, actions, children }: {
  title: string; titleControls?: ReactNode; actions?: ReactNode; children: ReactNode;
}) {
  const id = useId();
  if (!titleControls) return <Panel title={title} className="journey-worksheet" padding="none" actions={actions}>{children}</Panel>;
  return <Panel className="journey-worksheet" aria-labelledby={id} padding="none">
    <header className="journey-arrangement-header">
      <div className="journey-arrangement-header__start">
        <h2 id={id} className="journey-arrangement-header__heading">{title}</h2>
        {titleControls}
      </div>
      {actions && <div className="journey-arrangement-header__actions">{actions}</div>}
    </header>
    {children}
  </Panel>;
}

export function JourneyAccommodation({ proposal, view, supply, directory, disabled, editingId, onAdd, onEdit, onRemove, inline, headerControls, titleControls, onCellSave }: ServiceActions & {
  proposal: OperationalProposal;
  view: OperationalProposal;
  supply?: SupplyData;
  directory?: readonly JHotel[];
  editingId?: string;
  onAdd: (window: AccommodationWindow) => void;
  inline?: boolean;
  headerControls?: ReactNode;
  titleControls?: ReactNode;
  onCellSave: (row: AccommodationRow, field: StayColumn, value: string) => string | undefined;
}) {
  const practical = isVariantAL();
  const { windows, rows } = accommodationWorksheet(proposal, view);
  const tripEnd = dateAt(proposal.start, proposal.days.length - 1);
  const addAccommodation = (window: AccommodationWindow) => () => onAdd(window);
  const canAdd = !disabled && windows.length > 0;
  const stopItems: MenuItem[] = windows.map((window) => ({
    id: window.dayId, label: window.city, description: displayDate(window.checkIn), onSelect: () => afterWorksheetMenuCloses(addAccommodation(window)),
  }));
  const addStayButton = <Button size="sm" variant={practical ? "secondary" : "primary"} leadingIcon="plus" id="journey-accommodation-add"
    disabled={!canAdd} onClick={windows.length === 1 ? addAccommodation(windows[0]) : undefined}>Add accommodation</Button>;
  const addAction = windows.length > 0 && (windows.length === 1 || disabled ? addStayButton
    : <Menu trigger={addStayButton} items={stopItems} align="end" />);
  const cell = (row: AccommodationRow, column: StayColumn, label: string, value: string, content: ReactNode,
    props?: CellControl) =>
    inline && row.service && !disabled
      ? <WorksheetCell {...props} rowId={row.id} rowLabel={row.service.title} column={column} label={label}
        value={value} onSave={(draft) => onCellSave(row, column, draft)}>{content}</WorksheetCell>
      : content;
  const stayName = (row: AccommodationRow) => {
    const { service } = row;
    if (!service) return <span className="journey-worksheet__text">{disabled ? "—" : practical
      ? <Button id={`journey-add-${row.dayId}`} size="sm" variant="secondary" onClick={addAccommodation(row)}>Add accommodation</Button>
      : <TextLink id={`journey-add-${row.dayId}`} onClick={addAccommodation(row)}>Add accommodation</TextLink>}</span>;
    const media = inline ? <HotelCellMedia service={service} hotelKey={proposal.jHotels?.[service.id]?.hotelKey} /> : service.title;
    if (inline && !disabled) return <WorksheetCellButton label={`${practical ? "Edit" : "Change"} accommodation for ${service.title}`}
      serviceId={service.id} onClick={() => onEdit(row.dayId, service)}>{media}</WorksheetCellButton>;
    return <span className="journey-worksheet__text" data-service-id={service.id}>{media}</span>;
  };
  const categoryCell = (row: AccommodationRow) => {
    const content = <span className="journey-worksheet__text">{row.roomCategory || "—"}</span>;
    if (!practical || !row.service) return cell(row, "category", "Room category", row.roomCategory ?? "", content,
      { picker: { kind: "choices", custom: true, options: roomCategoryOptions(row, supply) } });

    const name = row.service.title;
    const hotelKey = proposal.jHotels?.[row.service.id]?.hotelKey;
    const catalogueStay = directory?.find(({ key }) => key === hotelKey) ?? findItineraryStay(name);
    const categories = hotelRoomTypes({ name, city: catalogueStay?.city ?? row.city, hotelKey }, supply, directory);
    const custom = hotelKey?.startsWith("ls:own:") || (!hotelKey && !catalogueStay && categories.length === 0);
    return categories.length || custom ? cell(row, "category", "Room category", row.roomCategory ?? "", content,
      { picker: { kind: "choices", custom, options: categories.map((label) => ({ value: label, label })) } }) : content;
  };

  return <ArrangementPanel title="Accommodation" titleControls={titleControls}
    actions={headerControls ? <WorksheetHeaderActions controls={headerControls}>{addAction}</WorksheetHeaderActions> : addAction}>
    <WorksheetEditing>
    <DataTable<AccommodationRow> label="Trip accommodation" rows={rows} getRowId={({ id }) => id}
      getRowLabel={({ city, service }) => service?.title ?? `${city} accommodation`}
      activeRowId={editingId} bleed={false} density="compact" mobileLayout="cards" loading={false}
      columns={[
        { id: "destination", header: "Destination", width: inline ? "minmax(106px, 1.05fr)" : "minmax(98px, 1.05fr)", cell: (row) => cell(row, "destination", "Destination", row.city,
          <strong className="journey-worksheet__name">{row.city || "—"}</strong>, { maxLength: 80 }) },
        { id: "check-in", header: "Check-in", width: inline ? "minmax(130px, 1.16fr)" : "minmax(112px, 1.16fr)",
          cell: (row) => cell(row, "check-in", "Check-in", row.checkIn, <WorksheetDate date={row.checkIn} />,
            { picker: { kind: "calendar", min: proposal.start, max: isCivilDate(row.checkOut) ? addDays(row.checkOut, -1) : tripEnd } }) },
        { id: "check-out", header: "Check-out", width: inline ? "minmax(130px, 1.16fr)" : "minmax(112px, 1.16fr)",
          cell: (row) => cell(row, "check-out", "Check-out", row.checkOut, <WorksheetDate date={row.checkOut} />,
            { picker: { kind: "calendar", min: isCivilDate(row.checkIn) ? addDays(row.checkIn, 1) : proposal.start, max: tripEnd } }) },
        { id: "accommodation", header: "Accommodation", width: inline ? "minmax(154px, 1.85fr)" : "minmax(128px, 1.85fr)", cell: stayName },
        { id: "category", header: "Room category", width: "minmax(118px, 1.45fr)", cell: categoryCell },
        { id: "meal-plan", header: "Meal plan", width: "minmax(96px, 0.86fr)", cell: (row) => cell(row, "meal-plan", "Meal plan",
          worksheetMealOptions.find(({ description }) => description === describeStayMealPlan(row.mealPlan)?.label)?.value ?? "",
          <WorksheetMealPlan value={row.mealPlan} />, { picker: { kind: "choices", options: mealPlanChoices } }) },
        { id: "nights", header: "Nights", width: inline ? "minmax(72px, 0.75fr)" : "minmax(76px, 0.75fr)", align: "end",
          cell: (row) => cell(row, "nights", "Nights", String(row.nights), <WorksheetUnits value={row.nights} />,
            { align: "end", picker: { kind: "quantity", max: Math.max(1, isCivilDate(row.checkIn) && isCivilDate(tripEnd) ? daysBetween(row.checkIn, tripEnd) : proposal.days.length - 1) } }) },
        { id: "rooms", header: "Rooms", width: inline ? "minmax(72px, 0.75fr)" : "minmax(80px, 0.75fr)", align: "end",
          cell: (row) => cell(row, "rooms", "Rooms", String(row.rooms ?? ""), <WorksheetUnits value={row.rooms} />,
            { align: "end", picker: { kind: "quantity", max: MAX_WORKSHEET_ROOMS } }) },
      ]}
      rowActions={!disabled ? (row) => row.service
        ? serviceActions({ disabled, onEdit, onRemove, dayId: row.dayId, service: row.service, noun: "accommodation", showEdit: !inline || practical })
        : [{ id: "add", label: "Add accommodation", icon: "plus", onSelect: () => afterWorksheetMenuCloses(addAccommodation(row)) }] : undefined}
      empty={<EmptyState size="sm" icon="bed" title={windows.length ? "No accommodation planned" : "No overnight stays on this trip"} />} />
    </WorksheetEditing>
  </ArrangementPanel>;
}

type TransportEditor = { dayId: string; existing?: TransportRow; addFlight?: boolean };
type TransportWorksheetProps = ServiceActions & {
  proposal: OperationalProposal;
  view: OperationalProposal;
  activeDayId?: string;
  optionId: string;
  onPatch: (patch: Partial<OperationalProposal>, message: string) => void;
  onAddFlight: (dayId: string) => void;
  onSaveFlight: (choice: FlightChoice, supplierAmount?: number) => void;
  inline?: boolean;
  textPickers?: boolean;
  editorRequest?: { dayId: string; serviceId?: string; addFlight?: boolean };
  onEditorRequestOpened?: () => void;
  headerControls?: ReactNode;
  titleControls?: ReactNode;
};

const vehicleSuggestions = VEHICLE_OPTIONS.map(({ label }) => label);

export function JourneyTransportWorksheet({ proposal, view, optionId, activeDayId, disabled, onPatch, onEdit, onRemove, onAddFlight, onSaveFlight, inline, textPickers, editorRequest, onEditorRequestOpened, headerControls, titleControls }: TransportWorksheetProps) {
  const practical = isVariantAL();
  const v6 = isVariantAM();
  const [editor, setEditor] = useState<TransportEditor>();
  const [costEditor, setCostEditor] = useState<Service>();
  const addButton = useRef<HTMLButtonElement>(null);
  const tripEnd = dateAt(proposal.start, proposal.days.length - 1);
  const rows = transportWorksheet(view, optionId);
  const costs = practical ? new Map(commercialSummary(proposal, optionId).services.map(({ service, supplierCost }) => [service.id, supplierCost])) : undefined;
  const targetDay = proposal.days.find(({ id }) => id === activeDayId) ?? proposal.days[0];
  useLayoutEffect(() => {
    if (!editorRequest) return;
    const { dayId, serviceId, addFlight } = editorRequest;
    const existing = serviceId ? rows.find(({ service }) => service.id === serviceId) : undefined;
    if (!disabled && proposal.days.some(({ id }) => id === dayId) && (!serviceId || existing)) setEditor({ dayId, existing, addFlight });
    onEditorRequestOpened?.();
  }, [disabled, editorRequest, onEditorRequestOpened, proposal.days, rows]);
  const start = () => { if (targetDay) setEditor({ dayId: targetDay.id }); };
  const focusAfterEditor = () => requestAnimationFrame(() => {
    const id = editor?.existing?.service.id;
    const trigger = id && document.querySelector<HTMLButtonElement>(
      `.journey-worksheet [role="row"]:has([data-service-id="${CSS.escape(id)}"]) [aria-haspopup="menu"]`,
    );
    (trigger || addButton.current)?.focus({ preventScroll: true });
  });
  const edit: ServiceActions["onEdit"] = (dayId, service) => {
    if (service.type === "Flight") {
      onEdit(dayId, service);
      return;
    }
    const existing = rows.find((row) => row.service.id === service.id);
    if (existing) setEditor({ dayId, existing });
  };
  const add = <Button ref={addButton} id="journey-transport-add" size="sm" variant={practical ? "secondary" : "primary"} leadingIcon="plus" disabled={disabled || !targetDay}
    aria-haspopup={inline ? "dialog" : undefined}
    onClick={start}>Add transport</Button>;
  const addFlight = !(practical && inline) && targetDay && <Button id="journey-transport-add-flight" size="sm" variant="secondary" disabled={disabled}
    aria-haspopup={inline ? "dialog" : undefined} onClick={() => onAddFlight(targetDay.id)}>Add flight</Button>;
  const cell = (row: TransportRow, column: TransportColumn, label: string, value: string, content: ReactNode,
    props?: CellControl) =>
    inline && !disabled
      ? <WorksheetCell {...props} rowId={row.service.id} rowLabel={row.service.title} column={column} label={label}
        value={value} onSave={(draft, fleet) => {
          const result = editTransportCell(proposal, optionId, row, column, draft, fleet);
          if (result) onPatch(result.proposal, `Edited ${label.toLowerCase()}: ${row.service.title}`);
          return result?.id;
        }}>{content}</WorksheetCell>
      : content;

  return <ArrangementPanel title="Transport" titleControls={titleControls}
    actions={inline || !editor ? <WorksheetHeaderActions controls={headerControls}>{addFlight}{add}</WorksheetHeaderActions> : undefined}>
    {!disabled && editor && <TransportForm key={editor.existing?.service.id ?? editor.dayId} proposal={proposal} editor={editor} inline={inline} fleetPicker={textPickers}
      practical={practical} currentCost={editor.existing && costs?.get(editor.existing.service.id)}
      onCancel={() => { setEditor(undefined); focusAfterEditor(); }}
      onSaveFlight={(choice, supplierAmount) => {
        onSaveFlight(choice, supplierAmount);
        setEditor(undefined);
      }}
      onSave={(draft) => {
        const catalog = inline && !draft.fleet ? catalogVehicle(draft.vehicle) : undefined;
        const next = saveTransportWorksheet(proposal, optionId, catalog ? { ...draft, vehicle: catalog.label } : draft, editor.existing, catalog);
        if (next) onPatch(next, `${editor.existing ? "Edited" : "Added"} transport: ${draft.title || draft.route || transportModeLabel({ type: "Transfer", transportMode: draft.mode })}`);
        setEditor(undefined);
        focusAfterEditor();
      }} />}
    {!disabled && costEditor && <TransportCostForm service={costEditor} initial={costs?.get(costEditor.id) ?? null}
      onClose={() => setCostEditor(undefined)} onSave={(amount) => {
        onPatch(worksheetTransportCost(proposal, optionId, costEditor.id, amount), `Saved supplier cost for ${costEditor.title}`);
        setCostEditor(undefined);
      }} />}
    <WorksheetEditing>
    <DataTable<TransportRow> label="Trip transport" rows={rows} getRowId={({ service }) => service.id}
      getRowLabel={({ service }) => service.title} activeRowId={editor?.existing?.service.id}
      bleed={false} layout={inline ? undefined : "fit"} density="compact" mobileLayout="cards" loading={false}
      columns={[
        ...(practical ? [{
          id: "type", header: "Transport type", width: v6 ? "minmax(128px, 1fr)" : "minmax(104px, 1fr)",
          cell: (row: TransportRow) => transportModeLabel(row.service),
        }] : []),
        { id: "route", header: "Route / leg", width: practical ? "minmax(148px, 2fr)" : inline ? "minmax(174px, 2.3fr)" : "2.3fr", cell: (row) => <div data-service-id={row.service.id}>
          {cell(row, "route", "Route / leg", row.route, <strong className="journey-worksheet__name">{row.route || row.service.title}</strong>,
            textPickers ? { picker: { kind: "text", maxLength: 160,
              layout: row.service.type === "Flight" ? "endpoints" : "paragraph", optional: practical && row.service.type !== "Flight" } }
              : { maxLength: 160, type: row.service.type === "Flight" ? "route" : "text" })}
        </div> },
        { id: "vehicle", header: practical ? "Vehicle / service" : inline ? "Vehicle / flight" : "Vehicle name", width: practical ? "minmax(144px, 1.65fr)" : inline ? "minmax(160px, 1.65fr)" : "1.65fr",
          cell: (row) => cell(row, "vehicle", row.service.type === "Flight" ? "Flight number"
            : practical && row.service.type !== "Transfer" ? "Service name" : "Vehicle name", row.vehicle,
            inline ? <VehicleCellMedia service={row.service} name={row.vehicle} catalogue={textPickers} />
              : <span className="journey-worksheet__text">{row.vehicle || "—"}</span>,
            textPickers ? { picker: row.service.type === "Flight" || practical && row.service.type !== "Transfer" ? { kind: "text", maxLength: 80, optional: true }
              : { kind: "vehicle", service: row.service, fleet: worksheetVehicleGroups(row) } }
              : { maxLength: 80, suggestions: row.service.type === "Transfer" ? vehicleSuggestions : undefined }) },
        { id: "date", header: "Date", width: v6 ? "minmax(136px, 1.05fr)" : practical ? "minmax(118px, 1.05fr)" : inline ? "minmax(130px, 1.05fr)" : "1.3fr",
          cell: (row) => cell(row, "date", "Date", row.checkIn, <WorksheetDate date={row.checkIn} end={inline ? undefined : row.checkOut} />,
            { picker: { kind: "calendar", min: proposal.start, max: row.checkOut ?? tripEnd } }) },
        ...(inline ? [{
          id: "end-date", header: "End date", width: v6 ? "minmax(136px, 1.05fr)" : practical ? "minmax(118px, 1.05fr)" : "minmax(130px, 1.05fr)",
          cell: (row: TransportRow) => row.service.type === "Flight" ? "—"
            : cell(row, "end-date", "End date", row.checkOut ?? "", row.checkOut ? <WorksheetDate date={row.checkOut} /> :
              <><span aria-hidden="true">—</span><span className="jb-sr">Single day</span></>,
              { picker: { kind: "calendar", min: row.checkIn, max: tripEnd, clearLabel: "Use start date only" } }),
        }] : []),
        { id: "units", header: "Units", width: practical ? "minmax(70px, 0.6fr)" : inline ? "minmax(80px, 0.6fr)" : "0.55fr", align: "end",
          cell: (row) => cell(row, "units", "Units", String(row.units), <WorksheetUnits value={row.units} />,
            { align: "end", picker: row.service.vehicle?.fleet?.length
              ? { kind: "vehicle", service: row.service, fleet: worksheetVehicleGroups(row) }
              : { kind: "quantity", max: MAX_VEHICLE_QUANTITY } }) },
        ...(practical ? [{
          id: "supplier-cost", header: "Supplier cost", width: "minmax(108px, 1fr)", align: "end" as const,
          cell: (row: TransportRow) => {
            const value = costs?.get(row.service.id);
            if (disabled) return value == null ? "Pending" : <Money value={value} />;
            return <Button variant="tertiary" size="xs" leadingIcon={value == null ? "plus" : "pencil"}
              aria-label={`${value == null ? "Enter" : "Edit"} supplier cost for ${row.service.title}`}
              onClick={() => setCostEditor(row.service)}>{value == null ? "Enter cost" : <Money value={value} />}</Button>;
          },
        }] : []),
      ]}
      rowActions={!disabled ? ({ service, dayId }) => serviceActions({ disabled, onEdit: edit, onRemove, dayId, service,
        noun: service.type === "Flight" ? "flight" : "transport" }) : undefined}
      empty={<EmptyState size="sm" icon="car" title="No transport planned"
        description={inline ? undefined : "Add a vehicle or flight to the trip."} />} />
    </WorksheetEditing>
  </ArrangementPanel>;
}

function transportDayLabel(proposal: OperationalProposal, day: PlannerDay, index: number) {
  const location = day.location || routeDayContext(proposal, day.id);
  return [`Day ${index + 1}`, displayDate(dateAt(proposal.start, index)), location].filter(Boolean).join(" · ");
}

function TransportForm({ proposal, editor, onCancel, onSave, onSaveFlight, inline, fleetPicker, practical, currentCost }: {
  proposal: OperationalProposal;
  editor: TransportEditor;
  onCancel: () => void;
  onSave: (draft: TransportDraft) => void;
  onSaveFlight: (choice: FlightChoice, supplierAmount?: number) => void;
  inline?: boolean;
  fleetPicker?: boolean;
  practical?: boolean;
  currentCost?: number | null;
}) {
  const titleId = useId();
  const title = editor.existing ? "Edit transport" : editor.addFlight ? "Add flight" : "Add transport";
  const dayOptions = proposal.days.map((day, index) => ({ value: day.id, label: transportDayLabel(proposal, day, index) }));
  const initialEndDay = editor.existing?.checkOut
    ? proposal.days.find(({ id }, index) => id !== editor.dayId && dateAt(proposal.start, index) === editor.existing?.checkOut)?.id
    : undefined;
  const [dayId, setDayId] = useState(editor.dayId);
  const [endDayId, setEndDayId] = useState(initialEndDay);
  const [route, setRoute] = useState(editor.existing?.route ?? "");
  const mode = transportModeOf(editor.existing?.service);
  const canChooseType = practical && inline && !editor.existing && !editor.addFlight;
  const typeControl = useRef<HTMLButtonElement>(null);
  const [addingFlight, setAddingFlight] = useState(Boolean(editor.addFlight));
  const [flight, setFlight] = useState<FlightChoice | undefined>(() => editor.addFlight
    ? newFlightChoice(proposal, editor.dayId, proposal.days.find(({ id }) => id === editor.dayId)?.location ?? "") : undefined);
  const [flightAmount, setFlightAmount] = useState<number | null>(null);
  const [flightSubmitted, setFlightSubmitted] = useState(false);
  const definition = transportDefinition(mode);
  const initialService = editor.existing?.service;
  const [customTitle, setCustomTitle] = useState(() => initialService && initialService.title !== transportModeLabel(initialService) ? initialService.title : "");
  const [showTitle, setShowTitle] = useState(Boolean(customTitle));
  const titleInput = useRef<HTMLInputElement>(null);
  const [amount, setAmount] = useState(currentCost ?? null);
  const [costChanged, setCostChanged] = useState(false);
  const [vehicle, setVehicle] = useState(editor.existing?.vehicle ?? "");
  const [units, setUnits] = useState(String(editor.existing?.units ?? 1));
  const [fleet, setFleet] = useState(() => editor.existing && fleetPicker && (!practical || initialService?.type === "Transfer")
    ? worksheetVehicleGroups(editor.existing) : []);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");
  const [fleetStep, setFleetStep] = useState(false);
  const fleetButton = useRef<HTMLButtonElement>(null);
  const [tripDetails, setTripDetails] = useState(false);
  const tripDetailsButton = useRef<HTMLButtonElement>(null);
  const narrow = useMediaQuery("(max-width: 863px), (max-height: 639px)");
  const tripHire = editor.existing ? isRouteHire(editor.existing.service) : false;
  const dayIndex = dayOptions.findIndex(({ value }) => value === dayId);
  const quantity = Number(units);
  const road = !practical || definition.serviceType === "Transfer";
  const shortPhone = useMediaQuery("(max-width: 639px) and (max-height: 740px)");
  const compactTrip = Boolean(practical && inline && shortPhone);
  const showingTripDetails = compactTrip && tripDetails;
  const showFleet = road && fleetPicker;
  const compactFleet = practical && narrow && showFleet;
  const pickingFleet = compactFleet && fleetStep;
  const routeMissing = !practical && !route.trim();
  const vehicleMissing = road && (showFleet ? fleet.length === 0 : !vehicle.trim());
  const invalidUnits = !showFleet && (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_VEHICLE_QUANTITY);
  const unitsError = submitted && invalidUnits ? `Enter a whole number from 1 to ${format.number(MAX_VEHICLE_QUANTITY)}.` : undefined;
  const amountError = practical && amount !== null && !validSupplierAmount(amount) ? "Enter a supplier cost of zero or more." : undefined;
  const flightErrors = flight && flightPlaceErrors(flight);
  const flightAmountError = flightAmount !== null && !validSupplierAmount(flightAmount) ? "Enter a supplier cost of zero or more." : undefined;
  const closeFleet = () => {
    setFleetStep(false);
    requestAnimationFrame(() => fleetButton.current?.focus());
  };
  const closeTripDetails = () => {
    setTripDetails(false);
    requestAnimationFrame(() => tripDetailsButton.current?.focus());
  };

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    setError("");
    if (compactFleet && vehicleMissing && !amountError) {
      setFleetStep(true);
      return;
    }
    if (compactTrip && invalidUnits) {
      setTripDetails(true);
      return;
    }
    if (routeMissing || vehicleMissing || invalidUnits || amountError) return;
    try {
      onSave({ dayId, route: route.trim(), ...(showFleet ? transportVehicleDraft(fleet) : { vehicle: vehicle.trim(), units: quantity }),
        endDayId: inline && (fleetPicker || dayId !== editor.existing?.dayId || endDayId !== initialEndDay) ? endDayId ?? dayId : undefined,
        ...(practical && { mode, title: customTitle, supplierAmount: costChanged ? amount : undefined }) });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The transport could not be saved.");
    }
  }

  function submitFlight() {
    setFlightSubmitted(true);
    if (!flight || flightErrors?.from || flightErrors?.to || flightAmountError) return;
    try {
      onSaveFlight(flight, flightAmount ?? undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The flight could not be saved.");
    }
  }

  const typeField = canChooseType
    ? <SelectField ref={typeControl} label="Transport type" value={addingFlight ? "flight" : "private-transfer"} options={transportTypeChoices} onValueChange={(next) => {
      setError("");
      setAddingFlight(next === "flight");
      if (next === "flight" && !flight) {
        const near = proposal.days.find(({ id }) => id === dayId)?.location ?? "";
        setFlight(newFlightChoice(proposal, dayId, near));
      }
      requestAnimationFrame(() => typeControl.current?.focus());
    }} />
    : <TextField label="Transport type" value={addingFlight ? "Flight" : definition.label} readOnly />;

  const titleField = <TextField ref={titleInput} label="Title" value={customTitle} placeholder={definition.label} maxLength={120} onValueChange={(value) => {
    setCustomTitle(value);
    if (value) setShowTitle(true);
  }} />;
  const quantityField = inline && !showFleet && <QuantityField label={road ? "Units" : "Travellers"} min={1} max={MAX_VEHICLE_QUANTITY} value={quantity} error={unitsError}
    onValueChange={(next) => setUnits(String(next))} />;
  const dates = <>
    {(inline || !tripHire) && <SelectField label={inline ? "Start day" : "Day"} value={dayId} onValueChange={(next) => {
      setDayId(next);
      if (endDayId && dayOptions.findIndex(({ value }) => value === next) >= dayOptions.findIndex(({ value }) => value === endDayId)) {
        setEndDayId(undefined);
      }
    }} options={dayOptions} />}
    {inline && <SelectField label="End day" value={endDayId ?? dayId} onValueChange={(next) => setEndDayId(next === dayId ? undefined : next)}
      options={[{ value: dayId, label: "Same day" }, ...dayOptions.slice(dayIndex + 1)]} />}
  </>;
  const fields = <FormGrid columns={2} className={compactTrip ? "journey-worksheet__short-trip-fields" : undefined}>
    {practical && typeField}
    {practical && !compactTrip && (showTitle
      ? titleField
      : <div className="journey-worksheet__title-action">
        <Button variant="tertiary" size="sm" leadingIcon="pencil" onClick={() => {
          setShowTitle(true);
          requestAnimationFrame(() => titleInput.current?.focus());
        }}>Edit title</Button>
      </div>)}
    <TextField autoFocus={!practical} label="Route / leg" placeholder="e.g. Jaipur airport → Hotel" required={!practical} maxLength={160} span={inline ? "full" : undefined}
      value={route} onValueChange={setRoute} error={submitted && routeMissing ? "Enter a route or leg." : undefined} />
    {!showFleet && <TextField label={road ? "Vehicle name" : "Service name"} placeholder={road ? "e.g. Private sedan" : undefined} required={road} maxLength={80}
      value={vehicle} onValueChange={setVehicle} list={inline && road ? `${titleId}-vehicles` : undefined}
      error={submitted && vehicleMissing ? "Enter the vehicle name." : undefined} />}
    {inline && road && !showFleet && <datalist id={`${titleId}-vehicles`}>{vehicleSuggestions.map((name) => <option key={name} value={name} />)}</datalist>}
    {!compactTrip && <>{quantityField}{dates}</>}
    {practical && <SupplierAmountField label="Supplier cost" value={amount} hint="Total for this leg. Leave blank if pending."
      error={submitted ? amountError : undefined} onValueChange={(next) => {
        setCostChanged(true);
        setAmount(next);
      }} />}
    {compactTrip && <div className="journey-worksheet__vehicle-choice">
      <Button ref={tripDetailsButton} variant="secondary" size="sm" onClick={() => setTripDetails(true)}>Edit trip details</Button>
      <span className="journey-worksheet__text">
        {dayOptions[dayIndex]?.label}{endDayId && ` → Day ${dayOptions.findIndex(({ value }) => value === endDayId) + 1}`}
      </span>
    </div>}
    {!inline && <TextField label="Units" type="number" inputMode="numeric" min={1} max={MAX_VEHICLE_QUANTITY} step={1} required mono
        value={units} onValueChange={setUnits} error={unitsError} />}
  </FormGrid>;
  const feedback = error && <p className="journey-worksheet__error" role="alert">{error}</p>;
  const fleetFields = showFleet && <div className="journey-worksheet__fleet-fields">
    <WorksheetVehicleOptions service={editor.existing?.service} fleet={fleet} onChange={setFleet} autoFocus={pickingFleet} />
    {!pickingFleet && submitted && vehicleMissing && <p className="journey-worksheet__error" role="alert">Set units for at least one vehicle.</p>}
  </div>;
  const footer = <>
    <Button variant="secondary" type="button" onClick={onCancel}>Cancel</Button>
    <Button variant="primary" type="submit">{editor.existing ? "Save changes" : addingFlight ? "Add flight" : inline ? "Add transport" : "Add to transport"}</Button>
  </>;
  if (inline) return <Modal open title={pickingFleet ? "Choose vehicles" : showingTripDetails ? "Transport trip details" : title}
    size={practical && showFleet && !narrow && !addingFlight ? "lg" : "md"}
    description={practical ? undefined : "Set the days and vehicles for this leg."}
    onOpenChange={(open) => { if (!open) (pickingFleet ? closeFleet : showingTripDetails ? closeTripDetails : onCancel)(); }}
    onSubmit={pickingFleet ? () => { if (fleet.length) closeFleet(); } : showingTripDetails ? closeTripDetails : addingFlight ? submitFlight : submit}
    footer={showingTripDetails ? <Button variant="primary" type="submit">Done</Button> : pickingFleet ? <>
      <Button variant="secondary" type="button" onClick={closeFleet}>Back</Button>
      <Button variant="primary" type="submit" disabled={!fleet.length}>Done</Button>
    </> : footer}>
    {addingFlight && flight ? <div className="ls-details">
      <FormGrid columns={2}>{typeField}</FormGrid>
      <FlightFields proposal={proposal} form={flight} onChange={setFlight} errors={flightSubmitted ? flightErrors : undefined} />
      <FormGrid columns={2}><SupplierAmountField label="Supplier cost" value={flightAmount} placeholder="Price pending"
        error={flightSubmitted ? flightAmountError : undefined} onValueChange={setFlightAmount} /></FormGrid>
      {feedback}
    </div> : showingTripDetails ? <FormGrid columns={2}>{dates}{quantityField}{titleField}</FormGrid>
      : pickingFleet ? fleetFields : <div className="journey-worksheet__editor-fields" data-transport-form={practical && showFleet && !narrow || undefined}>
      {fields}
      {compactFleet ? <div className="journey-worksheet__vehicle-choice">
        <Button ref={fleetButton} variant="secondary" leadingIcon="car" onClick={() => setFleetStep(true)}>
          {fleet.length ? "Edit vehicles" : "Choose vehicles"}
        </Button>
        {fleet.length > 0 && <span className="journey-worksheet__text">{fleet.map(({ units, name }) => `${units} × ${name}`).join(", ")}</span>}
      </div> : fleetFields}
      {feedback}
    </div>}
  </Modal>;

  return <form className="journey-worksheet__editor" aria-labelledby={titleId} onSubmit={submit} noValidate
    onKeyDown={(event) => { if (event.key === "Escape" && !event.defaultPrevented) onCancel(); }}>
    <h3 id={titleId}>{title}</h3>
    {fields}{feedback}
    <FormFooter sticky={false}>{footer}</FormFooter>
  </form>;
}

function TransportCostForm({ service, initial, onClose, onSave }: {
  service: Service; initial: number | null; onClose: () => void; onSave: (amount: number | null) => void;
}) {
  const [amount, setAmount] = useState(initial);
  const [error, setError] = useState<string>();
  return <Modal open size="sm" title="Transport cost" description={service.title}
    onOpenChange={(open) => { if (!open) onClose(); }}
    onSubmit={() => {
      try {
        onSave(amount);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Couldn’t save the supplier cost.");
      }
    }}
    footer={<>
      <Button variant="secondary" onClick={onClose}>Cancel</Button>
      <Button variant="primary" type="submit" disabled={amount === initial}>Save cost</Button>
    </>}>
    <SupplierAmountField label="Supplier cost" value={amount} hint="Total for this leg. Leave blank if pending."
      error={error} onValueChange={(next) => { setAmount(next); setError(undefined); }} />
  </Modal>;
}
