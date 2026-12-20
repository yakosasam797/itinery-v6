import { flushSync } from "react-dom";
import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import {
  Button, FormGrid, Icon, IconButton, Menu, Modal, Panel, Popover, SegmentedControl,
  SelectField, TextField, TextLink,
} from "@paryatech/ui";
import { useTheme } from "../../../src/theme";
import { brandSettingsHref } from "../brand/brand-settings";
import { brandAsset } from "../brand/example-brand-kit";
import { useActiveExampleBrand, useBrandKit } from "../brand/brand-storage";
import { ExampleBrandSwitch, useExampleBrandMenuItems } from "../brand/brand-switch";
import { CustomerProposalPreview } from "./customer-proposal-preview";
import { CustomerDecisionPreview } from "./customer-decision-preview";
import { customerPreviewLayout, customerPreviewLayouts, exampleCustomerPreviewUrl, type CustomerPreviewLayout } from "./customer-preview-layouts";
import { publicCustomerContact, type PlannerContactDetails } from "./customer-contact";
import { V4PreviewCanvas } from "./staff-preview-canvas";
import { printCustomerItinerary } from "./customer-itinerary-print";
import { downloadCustomerPdf } from "./customer-pdf-download";
import { operations } from "./l-model";
import { sharedCustomerDocument } from "./l-sharing";
import { fixedBreakdownNote, tcsStaffNote } from "./l-price-breakdown";
import { coverSlots, resolvedCover, type CoverDraft, type CoverField } from "./customer/cover-content";
import { publicMediaUrl, migratedDayMedia } from "./customer/customer-data";
import { CoverEditor, type CoverChoice } from "./v4-cover-editor";
import type { CustomerProposalDocument, FrozenVersion, OperationalProposal } from "./l-types";
import type { PlannerProposal } from "./direction-model";
import { isRouteFirst, isVariantAG, isVariantAL, isVariantC, isVariantF, isVariantT, useVariant } from "./variant";
import { useThemeMode } from "./theme-bridge";
import { billingOf, familiesOf } from "./v4b/families-model";
import { tiersOf } from "./v4b/tiers-model";
import { useV4BSelection } from "./v4b/v4b-tier-switcher";
import { coverSuggestionsFor, exampleContentNote, staffPreviewDocument } from "./v4-preview-document";
import { V4ShareDialog, type V4PreviewShare } from "./v4-share-dialog";

type Template = (typeof customerPreviewLayouts)[number];
const thumbnail = (layout: CustomerPreviewLayout) => brandAsset(`proposal-media/templates/${layout}.png`);
const devices = [
  { value: "mobile", label: "Mobile" },
  { value: "desktop", label: "Desktop" },
];

export function PreviewTemplatePicker({ value, onChange, templates, compact = false, disabled = false, triggerLabel }: {
  value: CustomerPreviewLayout;
  onChange: (value: CustomerPreviewLayout) => void;
  templates: readonly Template[];
  compact?: boolean;
  disabled?: boolean;
  triggerLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const current = templates.find((item) => item.value === value);
  const radioButtons = useRef<Array<HTMLButtonElement | null>>([]);

  function navigate(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const offset = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 2, ArrowUp: -2 }[event.key];
    if (offset === undefined) return;
    event.preventDefault();
    const next = (index + offset + templates.length) % templates.length;
    radioButtons.current[next]?.focus();
    if (templates[next].value !== value) onChange(templates[next].value);
  }

  const links = <div className="customer-template-picker__links">
      {current && <TextLink href={exampleCustomerPreviewUrl(current.value)} target="_blank" rel="noopener noreferrer">See example</TextLink>}
      <TextLink href={brandSettingsHref()} target="_blank" rel="noopener noreferrer">Brand kit settings</TextLink>
    </div>;
  // DS-GAP: RadioGroup cannot lay out a two-column grid of cover thumbnails.
  const grid = <div className="customer-template-picker__grid" role="radiogroup" aria-label="Itinerary templates">
      {templates.map((template, index) => {
        const selected = template.value === value;
        return <button key={template.value} type="button" role="radio" aria-checked={selected}
          aria-label={template.label} aria-describedby={`${id}-${template.value}`}
          disabled={disabled} tabIndex={selected ? 0 : -1} ref={(node) => { radioButtons.current[index] = node; }}
          className="customer-template-picker__choice" onKeyDown={(event) => navigate(event, index)}
          onClick={() => { if (!selected) onChange(template.value); setOpen(false); }}>
          <img src={thumbnail(template.value)} alt="" />
          {selected && <span className="customer-template-picker__check"><Icon name="check" /></span>}
          <strong>{template.label}</strong>
          <span id={`${id}-${template.value}`}>{template.description}</span>
        </button>;
      })}
    </div>;
  if (!compact) return <>{grid}{links}</>;
  return <Popover open={open} onOpenChange={setOpen} width="md" aria-label="Choose customer template"
    trigger={<Button variant="secondary" size="md" trailingIcon="chevron-down" disabled={disabled} aria-label={`Template: ${current?.label ?? "Choose"}`}
      className="customer-template-picker__trigger">
      <span className="customer-template-picker__trigger-label">
        {current && <img src={thumbnail(current.value)} alt="" />}
        <span>{triggerLabel ?? current?.label ?? "Choose template"}</span>
      </span>
    </Button>}
    footer={links}>{grid}</Popover>;
}

export function V4Preview({ proposal, complete, layout, onLayout, source, onSaveCover, planner, disabled, onSave, onShare, share, waitForDraftSave }: {
  proposal: PlannerProposal;
  complete: boolean;
  layout: CustomerPreviewLayout;
  onLayout: (layout: CustomerPreviewLayout) => void;
  source: OperationalProposal;
  onSaveCover: (cover: CoverDraft) => void;
  planner?: PlannerContactDetails & { name: string };
  disabled: boolean;
  onSave: (contact: PlannerContactDetails) => void;
  onShare?: () => void;
  share?: V4PreviewShare;
  waitForDraftSave?: () => Promise<boolean>;
}) {
  const doc = useRef<HTMLDivElement>(null);
  const printOfferRef = useRef<HTMLDivElement>(null);
  const [printOffer, setPrintOffer] = useState<CustomerProposalDocument>();
  const isB = useVariant() === "B";
  const { theme } = useTheme();
  const { mode } = useThemeMode();
  const [familyInUrl, setFamily] = useV4BSelection("family");
  const recordPreview = Boolean(share || onShare);
  const journeyPreview = recordPreview && isRouteFirst();
  const containedPreview = journeyPreview && isVariantAG();
  const draftExports = Boolean(share) && isVariantT();
  // "Viewing as" and family links open a family's own payments. V4 · E bills the whole trip (families are only a
  // price breakdown), so E has neither: billingOf is always "lead" there.
  const families = isB && billingOf(source) === "per-family" ? familiesOf(source) : [];
  const selectedFamily = families.find(({ id }) => id === familyInUrl);
  const family = selectedFamily?.id ?? "";
  const published = isB ? operations(source).versions.filter((version) => version.share && !version.revoked && !version.supersededBy).at(-1) : undefined;
  const [device, setDevice] = useState(journeyPreview ? "responsive" : "mobile");
  const [actualSize, setActualSize] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [phoneViewport, setPhoneViewport] = useState(() => window.matchMedia?.("(max-width: 767px)").matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const resize = () => setPhoneViewport(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const [content, setContent] = useState<PlannerContactDetails | null>(null);
  const [coverPage, setCoverPage] = useState(false);
  const [draft, setDraft] = useState<CoverDraft>();
  const [displayCover, setDisplayCover] = useState<CoverDraft>();
  const [saving, setSaving] = useState(false);
  const coverButton = useRef<HTMLButtonElement>(null);
  const saveCover = useRef(onSaveCover);
  const pending = useRef<CoverDraft | undefined>(undefined);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const previewTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { saveCover.current = onSaveCover; }, [onSaveCover]);
  useEffect(() => () => {
    clearTimeout(previewTimer.current);
    clearTimeout(saveTimer.current);
    if (pending.current?.title.trim()) saveCover.current(pending.current);
  }, []);
  const suggested = useMemo(() => coverSuggestionsFor(proposal, source, layout),
    [source.title, source.intro, source.cover, source.days, layout]);
  const value = resolvedCover(suggested, draft ?? source.coverEditor);
  const currentCover = resolvedCover(suggested, displayCover ?? source.coverEditor);
  const photoChoices = useMemo(() => {
    const choices = new Map<string, CoverChoice>();
    const add = (url: string | undefined, alt: string, day?: number) => {
      const src = publicMediaUrl(url);
      if (src && !choices.has(src)) choices.set(src, { src, alt, label: day ? "Day " + day + " · " + alt : alt });
    };
    source.days.forEach((day, index) => {
      add(day.image, day.title, index + 1);
      for (const media of migratedDayMedia(day)) if (media.kind === "photo") add(media.src, media.caption || day.title, index + 1);
      for (const service of day.services) add(service.image, service.title, index + 1);
    });
    for (const photo of suggested.photos) add(photo.src, photo.alt);
    return [...choices.values()];
  }, [source.days, suggested.photos]);

  function flushCover() {
    clearTimeout(saveTimer.current);
    const next = pending.current;
    pending.current = undefined;
    setSaving(false);
    if (next?.title.trim()) saveCover.current(next);
  }
  function scheduleCover(next: CoverDraft) {
    setDraft(next);
    setSaving(true);
    pending.current = next;
    clearTimeout(previewTimer.current);
    clearTimeout(saveTimer.current);
    previewTimer.current = setTimeout(() => setDisplayCover(next), 150);
    saveTimer.current = setTimeout(flushCover, 800);
  }
  function editCover(patch: Partial<CoverDraft>, field: CoverField) {
    scheduleCover({ ...value, ...patch, edited: [...new Set([...value.edited, field])] });
  }
  const coverStatus = disabled ? "Read only" : !value.title.trim() ? "Add a title" : saving ? "Saving…" : "Saved ✓";
  const savedKit = useBrandKit();
  const brandName = (proposal.brandKit ?? savedKit).agencyName;
  // V4 · C demo: the sample agency switch sits beside the template choice and travels in the URL.
  const brandSwitch = isVariantC();
  const activeBrand = useActiveExampleBrand();
  const brandMenuItems = useExampleBrandMenuItems();
  const editBrand = <TextLink href={brandSettingsHref()}>Edit brand kit</TextLink>;
  const template = customerPreviewLayouts.find((item) => item.value === layout);
  const preview = new URL(location.href);
  preview.searchParams.set("customerPreview", "1");
  preview.searchParams.set("previewLayout", layout);
  preview.searchParams.delete("examplePreview");
  if (journeyPreview) preview.searchParams.set("section", "Preview");
  if (isB) {
    preview.searchParams.set("staff", "1");
    preview.searchParams.set("theme", theme);
    preview.searchParams.set("themeMode", mode);
    if (!family) preview.searchParams.delete("family");
  }
  if (brandSwitch) preview.searchParams.set("brand", activeBrand);
  const mainLink = new URL(published?.share?.url || preview.href, location.href);
  if (isB) {
    mainLink.searchParams.delete("family");
    mainLink.searchParams.delete("staff");
    if (!published) {
      for (const key of [...mainLink.searchParams.keys()]) {
        if (!["version", "customerPreview", "proposal", "previewLayout", "tier", ...(brandSwitch ? ["brand"] : [])].includes(key)) mainLink.searchParams.delete(key);
      }
    }
  }
  const itinerary = new URL(location.href);
  itinerary.searchParams.set("section", "Itinerary");
  // Shared with the client preview route, so "Open client preview" shows exactly this document.
  const shown = staffPreviewDocument({ proposal, source, layout, complete, cover: currentCover, editingCover: Boolean(draft) || coverPage });
  const previewProposal = shown.document;
  const showingExample = isVariantAL() ? shown.example : shown.empty;
  const openContent = () => setContent({ phone: planner?.phone ?? "", email: planner?.email ?? "" });
  const contact = publicCustomerContact(content && planner ? { ...planner, ...content } : undefined);
  const phoneError = content?.phone.trim() && !contact?.phone ? "Enter a valid phone number." : undefined;
  const emailError = content?.email.trim() && !contact?.email ? "Enter a valid work email." : undefined;
  const selectTemplate = (value: CustomerPreviewLayout) => {
    doc.current?.parentElement?.scrollTo({ top: 0 });
    if (coverSlots[value] > coverSlots[layout]) {
      const current = resolvedCover(suggested, draft ?? source.coverEditor);
      const photos = [...current.photos];
      for (const photo of suggested.photos) {
        if (photos.length >= coverSlots[value]) break;
        if (!photos.some(({ src }) => src === photo.src)) photos.push(photo);
      }
      if (photos.length > current.photos.length && current.edited.includes("photos"))
        scheduleCover({ ...current, photos });
    }
    onLayout(value);
  };

  async function savePdf(mode: "download" | "print" = "download", version?: FrozenVersion) {
    saveBeforeOpening();
    const offer = version && isVariantT() ? sharedCustomerDocument(version.document) : undefined;
    setError("");
    setPrinting(true);
    try {
      if (offer) flushSync(() => setPrintOffer(offer));
      const article = (offer ? printOfferRef : doc).current?.firstElementChild;
      if (!(article instanceof HTMLElement)) throw new Error("The customer document could not be prepared.");
      const document = offer ?? previewProposal;
      // V4 · F: a server-rendered PDF of the customer document shown here; the print dialog is the fallback.
      if (mode === "download" && isB && isVariantF()) await downloadCustomerPdf({ document,
        layout: offer ? customerPreviewLayout(offer.customerLayout ?? layout) : layout, brand: document.brandKit ?? savedKit,
        complete: Boolean(offer) || shown.complete, omitOnlineLink: recordPreview || undefined,
        optionId: article.dataset.optionId, familyId: article.dataset.familyId }, article);
      else await printCustomerItinerary(article);
    }
    catch { setError(mode === "print" ? "Couldn’t prepare the print preview. Try again." : "Couldn’t prepare the PDF. Try again."); }
    finally {
      if (offer) setPrintOffer(undefined);
      setPrinting(false);
    }
  }

  async function downloadHtml() {
    saveBeforeOpening();
    const document = doc.current?.firstElementChild;
    if (!(document instanceof HTMLElement)) return;
    setError("");
    try {
      const { downloadBrandedItinerary } = await import("./branded-itinerary-export");
      await downloadBrandedItinerary(document);
    } catch { setError("Couldn?t prepare the HTML copy. Try again when the photos are available."); }
  }

  function saveBeforeOpening() {
    if (!pending.current) return;
    const cover = pending.current;
    clearTimeout(previewTimer.current);
    flushSync(() => {
      if (cover.title.trim()) setDisplayCover(cover);
      flushCover();
    });
  }

  async function openClientPreview() {
    saveBeforeOpening();
    if (recordPreview) {
      if (!share) preview.searchParams.delete("staff");
      const currentTier = new URLSearchParams(location.search).get("tier");
      if (currentTier) preview.searchParams.set("tier", currentTier);
      else preview.searchParams.delete("tier");
    }
    if (!waitForDraftSave) {
      window.open(preview.href, "_blank", "noopener,noreferrer");
      return;
    }
    const tab = window.open("about:blank", "_blank");
    if (!tab) {
      setError("Allow pop-ups for this site to open Customer view.");
      return;
    }
    tab.opener = null;
    const href = preview.href;
    if (await waitForDraftSave()) {
      tab.location.replace(href);
    } else {
      tab.close();
      setError("Save the proposal before opening Customer view.");
    }
  }

  function openShare() {
    if (!share) {
      onShare?.();
      return;
    }
    saveBeforeOpening();
    setError("");
    setShareOpen(true);
  }

  const copyLink = async (id?: string) => {
    const link = new URL(mainLink);
    if (id) link.searchParams.set("family", id);
    try { await navigator.clipboard.writeText(link.href); setError(""); }
    catch { setError("Couldn’t copy the proposal link."); }
  };

  const editor = {
    value, layout, choices: photoChoices, onEdit: editCover,
    onReset: () => scheduleCover(suggested), disabled, status: coverStatus,
  };
  const familyPicker = families.length > 1 && <SelectField label="Viewing as" value={family || "everyone"}
    options={[{ value: "everyone", label: "Everyone" }, ...families.map(({ id, name }) => ({ value: id, label: name }))]}
    onValueChange={(id) => setFamily(id === "everyone" ? "" : id)} />;
  if (coverPage) return <CoverEditor {...editor}
    onBack={() => { flushCover(); setCoverPage(false); requestAnimationFrame(() => coverButton.current?.focus()); }}
    preview={<CustomerProposalPreview proposal={previewProposal} complete={complete} layout={layout} showPdfControl={false} coverOnly />} />;

  const recordToolbar = recordPreview && <div className="v4-preview-toolbar v4-preview-record-toolbar" role="group" aria-label="Preview tools">
    {!journeyPreview && <div className="v4-preview-device">
      <SegmentedControl aria-label="Preview device" size="toolbar" options={devices} value={device} onValueChange={setDevice} />
    </div>}
    <div className="v4-preview-compact">
      <PreviewTemplatePicker value={layout} onChange={selectTemplate} templates={customerPreviewLayouts}
        compact disabled={disabled} triggerLabel={journeyPreview && !phoneViewport ? undefined : "Template"} />
    </div>
    <div className="v4-preview-actions">
      {!journeyPreview && <Button variant="secondary" size="sm" leadingIcon={phoneViewport ? undefined : "download"} loading={printing} disabled={showingExample} onClick={() => void savePdf()}>
        {draftExports ? "Download draft PDF" : "Download PDF"}
      </Button>}
      <Button variant="secondary" size="sm" leadingIcon={phoneViewport ? undefined : "external-link"} onClick={openClientPreview}>
        {containedPreview ? "Customer view" : journeyPreview && phoneViewport ? "Open preview" : "Open client preview"}
      </Button>
      <Button variant="primary" size="sm" leadingIcon={phoneViewport ? undefined : "share"} disabled={disabled} onClick={openShare}>Share</Button>
    </div>
    <Menu trigger={<IconButton ref={coverButton} label="More preview actions" icon="more-vertical" size="sm" />} items={[
      ...(device === "desktop" ? [{ id: "size", label: actualSize ? "Fit preview to width" : "View at actual size", onSelect: () => setActualSize(!actualSize) }] : []),
      ...(journeyPreview && !phoneViewport ? [{ id: "mobile", label: device === "mobile" ? "Use page width" : "Check phone width",
        onSelect: () => setDevice(device === "mobile" ? "responsive" : "mobile") }] : []),
      { id: "cover", label: "Edit cover", icon: "image", disabled, onSelect: () => setCoverPage(true) },
      { id: "planner", label: "Planner contact", icon: "phone", disabled, onSelect: openContent },
      ...(journeyPreview ? [{ id: "pdf", label: draftExports ? "Download draft PDF" : "Download PDF",
        icon: "download" as const, disabled: showingExample || printing, onSelect: () => void savePdf() }] : []),
      { id: "html", label: draftExports ? "Download draft HTML" : "Download HTML copy", icon: "download", onSelect: () => void downloadHtml() },
      ...(brandSwitch ? brandMenuItems : []),
      { id: "brand", label: "Brand kit settings", icon: "settings", onSelect: () => location.assign(brandSettingsHref()) },
    ]} />
  </div>;

  const clientDocument = isB
    ? <CustomerDecisionPreview key={family} proposal={previewProposal} complete={shown.complete} layout={layout} onlineUrl={recordPreview ? "" : undefined} showPdfControl={false} />
    : <CustomerProposalPreview proposal={previewProposal} complete={shown.complete} layout={layout} showPdfControl={false} />;

  return <section className="v4-preview" data-record-preview={recordPreview || undefined}
    data-journey-workspace={journeyPreview || undefined} aria-label="Prepare client proposal">
    {recordToolbar || <div className="v4-preview-toolbar" role="toolbar" aria-label="Preview tools">
      <div className="v4-preview-device">
        <SegmentedControl aria-label="Preview device" size="toolbar" options={devices} value={device} onValueChange={setDevice} />
      </div>
      <span className="v4-preview-meta">{template?.label} · {brandName}</span>
      <div className="v4-preview-compact">
        <PreviewTemplatePicker value={layout} onChange={selectTemplate} templates={customerPreviewLayouts} compact />
        <Button ref={coverButton} variant="secondary" size="md" disabled={disabled} onClick={() => setCoverPage(true)}>Cover</Button>
        {!phoneViewport && <Popover title="Brand" width="sm" footer={editBrand} trigger={<Button variant="secondary" size="md">Brand</Button>}>
          {brandSwitch ? <ExampleBrandSwitch /> : <p className="v4-muted">{brandName}</p>}
        </Popover>}
      </div>
      <div className="v4-preview-actions">
        <Button className="v4-preview-print" variant="secondary" size="md" leadingIcon="print" loading={printing} disabled={showingExample} onClick={() => void savePdf()}>Save as PDF</Button>
        <Menu trigger={<IconButton label="More preview actions" icon="more-vertical" size="md" />} items={[
          ...(phoneViewport ? [{ id: "pdf", label: "Save as PDF", icon: "print" as const, disabled: showingExample, onSelect: () => void savePdf() }] : []),
          { id: "html", label: "Download HTML copy", icon: "download", onSelect: () => void downloadHtml() },
          { id: "planner", label: "Planner contact", icon: "phone", disabled, onSelect: openContent },
          { id: "link", label: "Copy client link", icon: "copy", onSelect: async () => {
            try { await navigator.clipboard.writeText(isB ? mainLink.href : preview.href); setError(""); }
            catch { setError("Couldn’t copy the preview link."); }
          } },
          ...(phoneViewport && brandSwitch ? brandMenuItems : []),
          ...(phoneViewport ? [{ id: "brand", label: brandSwitch ? "Brand kit settings" : `Brand: ${brandName}`, icon: "sliders" as const,
            onSelect: () => location.assign(brandSettingsHref()) }] : []),
        ]} />
      </div>
      <div className="v4-client-action">
        <Button variant="primary" size={phoneViewport ? "sm" : "md"} leadingIcon="eye" onClick={openClientPreview}>Open client preview</Button>
      </div>
    </div>}
    {error && !shareOpen && <p role="alert" className="v4-preview-meta">{error}</p>}
    {showingExample && <div className="v4-preview-example">
      <span>Example content: your itinerary will replace this</span>
      <TextLink href={itinerary.href}>Build itinerary</TextLink>
    </div>}
    {familyPicker && <div className="v4b-preview-family">
      {familyPicker}
      <IconButton label={selectedFamily ? `Copy link for ${selectedFamily.name}` : `Copy ${published ? "customer" : "preview"} link`}
        icon="copy" onClick={() => void copyLink(family)} />
    </div>}
    {journeyPreview ? (
      <div className="journey-preview-document" data-narrow={device === "mobile" || undefined}
        data-contained-decision={containedPreview || undefined} ref={doc} data-staff-document data-theme="light">{clientDocument}</div>
    ) : <div className="v4-preview-grid">
      <V4PreviewCanvas device={device} documentRef={doc} fitViewport={isB} actualSize={recordPreview && device === "desktop" && actualSize}>
        {clientDocument}
      </V4PreviewCanvas>
      {recordPreview ? <aside className="v4-preview-rail" aria-label="Template">
        <Panel title="Template"><PreviewTemplatePicker value={layout} onChange={selectTemplate} templates={customerPreviewLayouts} disabled={disabled} /></Panel>
      </aside> : <aside className="v4-preview-rail" aria-label="Presentation settings">
        {familyPicker && <Panel title="Family view">{familyPicker}</Panel>}
        <Panel title="Template"><PreviewTemplatePicker value={layout} onChange={selectTemplate} templates={customerPreviewLayouts} /></Panel>
        {brandSwitch && <Panel title="Brand" actions={editBrand}><ExampleBrandSwitch /></Panel>}
        <Panel title="Cover" actions={<span className="v4-cover-help" role="status">{coverStatus}</span>}><CoverEditor {...editor} /></Panel>
        {!brandSwitch && <Panel title="Brand" actions={editBrand}>{brandName}</Panel>}
        <Panel title="Content" actions={<Button variant="tertiary" size="sm" disabled={disabled} onClick={openContent}>Edit</Button>}
          footer={<div className="v4-preview-content-form">
            <span className="v4-preview-privacy"><Icon name="lock" size="sm" /> {isB ? "Customers see selling prices per family and option. Costs, margins and suppliers stay internal." : "Costs, markup and operations notes stay private."}</span>
            {!isB && <span className="v4-preview-meta">Customers can open a full price breakdown. It shows selling prices only.</span>}
            {complete && proposal.priceBreakdown?.status === "ready" && !proposal.priceBreakdown.fixed && !proposal.priceBreakdown.taxTotal &&
              <span className="v4-preview-meta">Taxes not added yet.</span>}
            {proposal.priceBreakdown?.fixed && <span className="v4-preview-meta">{fixedBreakdownNote}</span>}
            {proposal.priceBreakdown?.tcs && <span className="v4-preview-meta">{tcsStaffNote}</span>}
          </div>}>
          {planner && <p className="v4-preview-meta">{[planner.name, planner.phone, planner.email].filter(Boolean).join(" · ")}</p>}
        </Panel>
        {families.length > 1 && <Panel title={published ? "Share proposal" : "Draft preview links"}>
          <div className="v4b-stack">
            <div><Button size="sm" variant="secondary" leadingIcon="copy" onClick={() => void copyLink()}>Copy {published ? "customer" : "preview"} link</Button></div>
            <h3 className="v4b-subtitle">Family links</h3>
            <p className="v4b-muted">{published ? "Same proposal, opens on this family's payments." : "Draft previews open on each family's payments in this browser."}</p>
            {families.map(({ id, name }) => <div key={id} className="v4b-bar v4b-card-heading">
              <span>{name}</span><Button size="sm" variant="tertiary" leadingIcon="copy" aria-label={`Copy link for ${name}`} onClick={() => void copyLink(id)}>Copy</Button>
            </div>)}
          </div>
        </Panel>}
      </aside>}
    </div>}
    {printOffer && <div hidden ref={printOfferRef}>
      <CustomerProposalPreview proposal={printOffer} complete layout={customerPreviewLayout(printOffer.customerLayout ?? layout)}
        onlineUrl="" showPdfControl={false} />
    </div>}
    {share && shareOpen && <V4ShareDialog share={share} onBack={() => setShareOpen(false)}
      onExport={(mode, version) => void savePdf(mode, version)} canExport={!showingExample} exporting={printing} exportError={error}
      draftOptions={isVariantT() ? tiersOf(source) : undefined} />}
    {content && <Modal open onOpenChange={(open) => { if (!open) setContent(null); }} size="md" title="Planner contact"
      onSubmit={() => { if (!phoneError && !emailError) { onSave({ phone: content.phone, email: content.email }); setContent(null); } }}
      footer={<><Button onClick={() => setContent(null)}>Cancel</Button><Button variant="primary" type="submit">Save contact</Button></>}>
      <div className="v4-preview-content-form">
        {planner ? <FormGrid columns={2}>
          <TextField label="Planner work phone" type="tel" maxLength={32} value={content.phone} error={phoneError}
            onChange={(event) => setContent({ ...content, phone: event.target.value })} />
          <TextField label="Planner work email" type="email" maxLength={254} value={content.email} error={emailError}
            onChange={(event) => setContent({ ...content, email: event.target.value })} />
        </FormGrid> : <p>Assign a travel planner to include contact details.</p>}
      </div>
    </Modal>}
  </section>;
}
