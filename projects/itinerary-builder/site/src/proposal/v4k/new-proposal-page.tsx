/**
 * V4 · K "New proposal": H's create page with the designer's 2026-11-27 changes — travellers are rooms (adults 12
 * and over, children up to 11 with a direct age), families only when staff split them, "Assigned to" (default: the
 * signed-in user), and no Simple / Advanced builder choice. The route and "Start from" stay as in H.
 */
import { useMemo, useRef, useState } from "react";
import {
  Button, Combobox, DateField, FormFooter, FormGrid, FormPageTemplate, FormSection, Icon, PageHeader, PhoneField,
  QuantityField, RadioGroup, TextField,
} from "@paryatech/ui";
import { useDraft } from "../l-panels";
import { operations } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { uid } from "../model";
import { routeFor } from "../proposal-route-model";
import { currentUser, team } from "../team";
import { AssigneeField } from "../v4-assignee";
import {
  daysMismatch, lengthLabel, routeDays, routeDraftFrom, routeTotalNights, type FormErrors,
} from "../v4h/new-proposal-model";
import { PickTraveller, RouteEditor } from "../v4h/new-proposal-page";
import { TravellersEditor } from "./travellers-editor";
import { newParty, partyFromProposal } from "./travellers-model";
import { buildKProposal, validateKForm, type KNewProposalForm } from "./new-proposal-model";
import "../v4h/new-proposal.css";

type SourceKind = "Template" | "Past proposal";

function initialForm(p: OperationalProposal): KNewProposalForm {
  const fromQuery = !!p.queryId;
  const route = routeDraftFrom(p.route);
  if (!route.stops.length && fromQuery && p.days.length > 1 && p.days[0].location.trim())
    route.stops = [{ id: uid(), place: p.days[0].location.trim(), nights: p.days.length - 1 }];
  const owner = operations(p).owner;
  return {
    title: p.title, customer: p.client, email: "", countryCode: "+91", phone: "",
    start: fromQuery ? p.start : "", days: null,
    party: p.l?.travellers.length ? partyFromProposal(p) : newParty(),
    owner: team.some(({ name }) => name === owner) ? owner : currentUser.name,
    route, source: "blank",
  };
}

export function V4KNewProposal({ initial, packages, pastProposals, customers, copy, onCancel, onCreate }: {
  initial: OperationalProposal;
  packages: OperationalProposal[];
  pastProposals: OperationalProposal[];
  customers: string[];
  copy: (source: OperationalProposal, kind: SourceKind) => OperationalProposal;
  onCancel: () => void;
  onCreate: (proposal: OperationalProposal) => void;
}) {
  const key = `parya.k.new-proposal.${initial.id}`;
  const [form, setForm, storageError] = useDraft<KNewProposalForm>(key, () => initialForm(initial));
  const [tried, setTried] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const patch = (value: Partial<KNewProposalForm>) => setForm((current) => ({ ...current, ...value }));

  const sources = form.source === "package" ? packages : form.source === "past" ? pastProposals : [];
  const sourceRecord = sources.find(({ id }) => id === form.sourceId);
  const base = useMemo(() => sourceRecord ? copy(sourceRecord, form.source === "package" ? "Template" : "Past proposal") : undefined,
    // A fresh copy only when the chosen source changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [sourceRecord?.id]);
  const errors: FormErrors = tried ? validateKForm(form, base?.days) : {};
  const errorCount = Object.keys(errors).length;

  const chooseSource = (sourceId: string) => {
    const record = sources.find(({ id }) => id === sourceId);
    if (!record) return;
    setForm((current) => ({
      ...current, sourceId,
      title: current.title.trim() ? current.title : record.title,
      route: current.route.stops.length ? current.route : routeDraftFrom(routeFor(record)),
    }));
  };

  function submit() {
    const found = validateKForm(form, base?.days);
    if (Object.keys(found).length) {
      setTried(true);
      // The first problem is focused and scrolled to the middle, clear of the sticky footer (see .k-age scroll-margin).
      requestAnimationFrame(() => {
        const first = formRef.current?.querySelector<HTMLElement>("[data-k-error], [aria-invalid='true'], [data-h-error]");
        first?.focus({ preventScroll: true });
        first?.scrollIntoView({ block: "center" });
      });
      return;
    }
    onCreate(buildKProposal(base ?? initial, form));
    try { localStorage.removeItem(key); } catch { /* the draft is only a convenience */ }
  }

  const derived = routeDays(form.route);
  const days = form.days ?? derived ?? initial.days.length;
  const mismatch = daysMismatch(form);

  return <div ref={formRef} className="h-np">
    <FormPageTemplate header={<PageHeader title="New proposal" />} formLabel="New proposal" onSubmit={submit}
      banner={storageError || errorCount > 0 ? <p className="h-np-banner" role="alert">
        <Icon name="alert-circle" size="sm" />
        {storageError || `Check ${errorCount === 1 ? "the highlighted field" : `the ${errorCount} highlighted fields`} before creating the proposal.`}
      </p> : undefined}
      footer={<FormFooter start={!storageError && <span className="h-np-muted">Draft saved on this browser</span>}>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="primary" type="submit">Create proposal</Button>
      </FormFooter>}>

      <FormSection title="Proposal" description="Who it is for, and who prepares it." icon="file-text">
        <FormGrid columns={2}>
          <TextField label="Title" required placeholder="Goa beach escape" value={form.title} error={errors.title}
            onValueChange={(title) => patch({ title })} />
          <AssigneeField value={form.owner} onChange={(owner) => patch({ owner })} />
          <TextField label="Customer" optional placeholder="Rahul Mehta" value={form.customer} onValueChange={(customer) => patch({ customer })} />
          <TextField label="Email" optional type="email" placeholder="name@example.com" value={form.email} error={errors.email}
            onValueChange={(email) => patch({ email })} />
          <PhoneField label="Phone" optional countryCode={form.countryCode} onCountryCodeChange={(countryCode) => patch({ countryCode })}
            value={form.phone} onValueChange={(phone) => patch({ phone })} placeholder="81234 56789" error={errors.phone} />
        </FormGrid>
        <PickTraveller customers={customers} onPick={(customer) => patch({ customer })} />
      </FormSection>

      <FormSection title="Trip" description="Dates and travellers. Beds are chosen when you add a hotel, from its rate card." icon="calendar">
        <FormGrid columns={2}>
          <DateField label="Start date" optional value={form.start} onValueChange={(start) => patch({ start })}
            hint={form.start ? undefined : "Leave empty while the dates are open; you can set them later."} />
          <QuantityField label="Days" value={days} min={1} max={60} unit={{ one: "day", other: "days" }} error={errors.days}
            hint={derived !== undefined && !mismatch ? `Follows the route: ${lengthLabel(routeTotalNights(form.route))}` : undefined}
            onValueChange={(value) => patch({ days: value })} />
        </FormGrid>
        {mismatch && <p className="h-np-warning" role="status">
          <Icon name="alert-triangle" size="sm" /><span>{mismatch}</span>
          <Button size="xs" variant="link" onClick={() => patch({ days: null })}>Use the route’s days</Button>
        </p>}
        <div className="k-np-travellers">
          <TravellersEditor party={form.party} customer={form.customer} errors={errors} onChange={(party) => patch({ party })} />
        </div>
      </FormSection>

      <FormSection title="Route" description="Optional: the stops in order set the days and each day’s place." icon="route">
        <RouteEditor route={form.route} errors={errors} onChange={(route) => patch({ route })} />
      </FormSection>

      <FormSection title="Start from" description="What the itinerary starts from." icon="copy">
        <div className="h-np-group">
          <RadioGroup aria-label="Start from" orientation="horizontal" value={form.source}
            options={[
              { value: "blank", label: "Blank itinerary", description: "Days from the route or the day count." },
              { value: "package", label: "Package", description: packages.length ? "Copy a reusable itinerary." : "No packages saved yet.", disabled: !packages.length },
              { value: "past", label: "Past proposal", description: pastProposals.length ? "Copy a proposal and adapt it." : "No past proposals yet.", disabled: !pastProposals.length },
            ]}
            onValueChange={(source) => patch({ source: source as KNewProposalForm["source"], sourceId: undefined })} />
          {form.source !== "blank" && <div className="h-np-source">
            <Combobox label={form.source === "package" ? "Package" : "Past proposal"} value={form.sourceId ?? ""}
              placeholder={form.source === "package" ? "Choose a package" : "Choose a proposal"} searchPlaceholder="Search title or destination"
              options={sources.map((p) => ({ value: p.id, label: p.title || "Untitled", description: `${p.destination || "No destination"} · ${p.days.length} days` }))}
              onValueChange={chooseSource} error={errors.source}
              hint="The original stays unchanged. Its days keep their content; the route sets each day’s place." />
          </div>}
        </div>
      </FormSection>
    </FormPageTemplate>
  </div>;
}
