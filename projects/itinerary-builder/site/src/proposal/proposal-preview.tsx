import { Button, Icon } from "../../../src/index";
import { FormGrid, TabBar, TextField } from "@paryatech/ui";
import { OperationField as Field } from "./operations-panels";
import { ReferencePresentation } from "./reference-presentation";
import type { OperationalProposal } from "./operations-model";
import type { PlannerProposal } from "./direction-model";
import { CustomerProposalPreview } from "./customer-proposal-preview";
import { customerPreviewLayouts, type CustomerPreviewLayout } from "./customer-preview-layouts";
import { publicCustomerContact, type PlannerContactDetails } from "./customer-contact";
import { StaffPreviewCanvas } from "./staff-preview-canvas";
import "./proposal-preview.css";

export function ProposalPreviewPage({
  p,
  document,
  complete,
  suggestions,
  onCover,
  onIntroduction,
  onVersions,
  onDownload,
  layouts,
  plannerContact,
  onPlannerContactChange,
}: {
  p: OperationalProposal;
  document: PlannerProposal;
  complete: boolean;
  suggestions: string[];
  onCover: () => void;
  onIntroduction: (value: string) => void;
  onVersions: () => void;
  onDownload: () => void;
  layouts?: {
    value: CustomerPreviewLayout;
    onChange: (value: CustomerPreviewLayout) => void;
  };
  plannerContact?: PlannerContactDetails & { name: string; disabled?: boolean };
  onPlannerContactChange?: (contact: PlannerContactDetails) => void;
}) {
  const publicContact = publicCustomerContact(plannerContact);
  return (
    <section
      className="pi-preview-page"
      aria-label="Prepare client proposal"
      data-presentation-scroll
      tabIndex={0}
    >
      {layouts && (
        <div className="customer-preview-controls">
          <div className="customer-preview-controls__row">
            <TabBar aria-label="Preview layout" value={layouts.value}
              items={customerPreviewLayouts.map(({ value, label }) => ({ value, label }))}
              onValueChange={(value) => {
                const layout = customerPreviewLayouts.find((item) => item.value === value);
                if (layout) layouts.onChange(layout.value);
              }}
            />
          </div>
          <p>{customerPreviewLayouts.find(({ value }) => value === layouts.value)?.description}</p>
        </div>
      )}
      <details className="pi-preview-details">
        <summary>
          <Icon name="sliders" size="sm" />
          {layouts ? "Cover, introduction and contact" : "Cover & introduction"}
          <Icon name="chevron-down" size="sm" />
        </summary>
        <section
          className="pi-preview-page-settings"
          aria-label="Presentation details"
        >
          <button
            type="button"
            className="pf-preview-cover"
            aria-label="Change cover image"
            onClick={onCover}
          >
            {p.cover ? (
              <img src={p.cover} alt="Proposal cover" />
            ) : (
              <Icon name="image" size="xl" />
            )}
            <span>
              <Icon name="pencil" />
              Change cover image
            </span>
          </button>
          <Field label="Client introduction">
            <textarea
              rows={4}
              maxLength={10000}
              value={p.intro}
              onChange={(e) => onIntroduction(e.target.value)}
            />
          </Field>
          {layouts && <section className="customer-preview-planner" aria-label="Travel planner contact">
            {plannerContact ? <>
              <p>Customers can reach {plannerContact.name} for questions or itinerary changes.</p>
              <FormGrid columns={2}>
                <TextField label="Planner work phone" type="tel" maxLength={32}
                  value={plannerContact.phone} disabled={plannerContact.disabled}
                  hint="Include the country code."
                  error={plannerContact.phone.trim() && !publicContact?.phone ? "Enter a valid phone number." : undefined}
                  onChange={(event) => onPlannerContactChange?.({ phone: event.target.value, email: plannerContact.email })} />
                <TextField label="Planner work email" type="email" maxLength={254}
                  value={plannerContact.email} disabled={plannerContact.disabled}
                  error={plannerContact.email.trim() && !publicContact?.email ? "Enter a valid work email." : undefined}
                  onChange={(event) => onPlannerContactChange?.({ email: event.target.value, phone: plannerContact.phone })} />
              </FormGrid>
            </> : <p>Assign a travel planner to add the contact details customers will see.</p>}
          </section>}
          <div className="pf-client-privacy pi-preview-settings-note">
            <Icon name="lock" />
            <p>
              Supplier costs, markup, and operations notes are hidden in the
              client document.
            </p>
          </div>
          {suggestions.length ? (
            <aside
              className="pf-preview-guidance"
              aria-label="Draft suggestions"
            >
              <strong>Draft suggestions</strong>
              <p>You can open client preview at any time.</p>
              <ul>
                {suggestions.map((v) => (
                  <li key={v}>{v}</li>
                ))}
              </ul>
            </aside>
          ) : null}
          <div className="pi-preview-draft-note pi-preview-settings-note">
            <Icon name="file" />
            <p>
              This is a private draft. Create a saved customer version from
              Overview when it is ready.
            </p>
          </div>
          <Button onClick={onVersions} trailingIcon="arrow-right">
            Customer versions
          </Button>
          {layouts && <Button onClick={onDownload} leadingIcon="download">Download HTML copy</Button>}
        </section>
      </details>
      <section
        className="pi-preview-page-paper"
        aria-label="Presentation draft"
      >
        {layouts ? (
          <StaffPreviewCanvas>
            <CustomerProposalPreview proposal={document} complete={complete} layout={layouts.value} />
          </StaffPreviewCanvas>
        ) : <ReferencePresentation
          p={document}
          compact
          priceComplete={complete}
          onDownload={onDownload}
        />}
      </section>
    </section>
  );
}
