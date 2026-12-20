import { useEffect, useState } from "react";
import {
  AppShell, CommandPalette, ConfirmDialog, DescriptionList, Modal, NotificationsPanel, OpenRecordsList,
  OpenRecordsSwitcher, QUERY_TYPES, paryatechNav, type QueryType,
} from "@paryatech/ui";
import { Toaster as LegacyToaster } from "../../../src/index";
import type { ItineraryShellProps } from "./itinerary-shell";
import { useThemeMode } from "./theme-bridge";
import { recordNavigation, useVendorRecords, VendorModule } from "../vendors/VendorModule";
import { useVendorNavigation, vendorHref } from "../vendors/routes";
import { BrandSettings } from "../brand/brand-settings";
import { isRound4Version, round4Version } from "./variant";

const queryKinds: { type: QueryType; legacy: string }[] = [
  { type: "trip", legacy: "Trip" }, { type: "flight", legacy: "Flight" },
  { type: "accommodation", legacy: "Stay" }, { type: "visa", legacy: "Visa" },
  { type: "cruise", legacy: "Ferry" }, { type: "transport", legacy: "Transfer" },
];

/** V3 follows the public reference AppFrame; the earlier V2 keeps its original shell wiring. */
export function ItineraryV3Shell(props: ItineraryShellProps) {
  const params = new URLSearchParams(location.search);
  return isRound4Version(params.get("version")) && !params.has("share")
    ? <V4Shell {...props} />
    : <StudioShell {...props} />;
}

function V4Shell(props: ItineraryShellProps) {
  const navigation = useVendorNavigation();
  const vendors = useVendorRecords(navigation.route, Boolean(navigation.dirty));
  return <StudioShell {...props} vendorModule={{ navigation, vendors }} />;
}

type V4Module = { navigation: ReturnType<typeof useVendorNavigation>; vendors: ReturnType<typeof useVendorRecords> };

function StudioShell({ activeNavId, onNavigate, breadcrumbs = [], records,
  activeRecordId, onOpenRecord, onCloseRecord, onSearch, children, vendorModule, proposal,
  sidebarCollapsed, onSidebarCollapsedChange }: ItineraryShellProps & { vendorModule?: V4Module }) {
  const { mode, onModeChange } = useThemeMode();
  const [searchOpen, setSearchOpen] = useState(false);
  const [dialog, setDialog] = useState<string | null>(null);
  const [recordsExpanded, setRecordsExpanded] = useState(() => {
    try { return localStorage.getItem("itinerary-v3-open-records-expanded") === "true"; }
    catch { return false; }
  });
  const expandRecords = (expanded: boolean) => {
    setRecordsExpanded(expanded);
    try { localStorage.setItem("itinerary-v3-open-records-expanded", String(expanded)); }
    catch { /* The session preference remains available. */ }
  };
  const navigation = vendorModule?.navigation;
  const [, setLocation] = useState(location.href);
  const isV4 = Boolean(navigation);
  useEffect(() => {
    if (!isV4) return;
    const onPop = () => setLocation(location.href);
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  }, [isV4]);
  const settingsOpen = Boolean(navigation && new URLSearchParams(location.search).get("module") === "settings");
  const vendorRecords = vendorModule?.vendors;
  const route = navigation?.route;
  const vendorNav = route && vendorRecords && navigation ? recordNavigation(route, vendorRecords.data, navigation.navigate) : undefined;
  const openingVendor = (id: string) => vendorRecords?.records.find((record) => record.id === id);
  const openRecords = [...records.map((record) => ({ ...record, icon: "queries" as const, typeLabel: "Proposal" })), ...(vendorRecords?.records ?? [])];
  const selectedRecord = settingsOpen ? null : route ? vendorRecords?.activeId ?? null : activeRecordId;
  const leaveVendors = (run: () => void) => {
    if (settingsOpen && navigation) {
      const href = new URL(location.href);
      href.searchParams.delete("module");
      href.searchParams.delete("settingsView");
      history.replaceState(history.state, "", href);
      setLocation(href.href);
    }
    if (!route || !navigation) { run(); return; }
    navigation.guard(() => {
      const oldHref = location.href;
      run();
      navigation.commitRoute(null, location.href !== oldHref);
    });
  };
  const openSettings = () => {
    if (!navigation || settingsOpen) return;
    navigation.guard(() => {
      const href = new URL(route ? vendorHref(null) : location.href);
      href.searchParams.set("module", "settings");
      href.searchParams.set("settingsView", "brand");
      history.pushState(null, "", href);
      if (route) {
        navigation.commitRoute(null, true);
        history.replaceState(null, "", href);
      }
      setLocation(href.href);
    });
  };
  const navigateStudio = (id: string) => leaveVendors(() => onNavigate(id));
  const openRecord = (id: string) => {
    const vendor = openingVendor(id);
    if (vendor && navigation) navigation.navigate(vendor.route);
    else leaveVendors(() => onOpenRecord(id));
  };
  const closeRecord = (id: string) => {
    if (!openingVendor(id) || !vendorRecords || !navigation) { onCloseRecord(id); return; }
    if (id === vendorRecords.activeId) navigation.guard(() => {
      vendorRecords.close(id);
      navigation.commitRoute(vendorNav?.back === undefined ? { view: "vendors" } : vendorNav.back);
    });
    else vendorRecords.close(id);
  };
  const closeAll = () => {
    const close = () => {
      vendorRecords?.closeAll();
      records.forEach((record) => onCloseRecord(record.id));
      if (route && vendorRecords?.activeId) navigation?.commitRoute({ view: "vendors" });
    };
    if (navigation) navigation.guard(close);
    else close();
  };
  const activeKind = queryKinds.find(({ legacy }) => activeNavId === `itinerary-${legacy}`);
  const navGroups = paryatechNav({
    children: { queries: [
      ...queryKinds.map(({ type, legacy }) => ({
        id: `queries-${type}`, ...QUERY_TYPES[type],
        onSelect: () => navigateStudio(legacy),
      })),
      ...(isV4 ? [{ id: "itinerary-proposals", label: "Proposals", icon: "file" as const,
        href: `${location.pathname}?version=${round4Version()}&view=proposals`,
        onSelect: () => navigateStudio("proposals") }] : []),
    ], ...(navigation ? { vendors: [
      { id: "vendors-list", label: "Vendors", icon: "vendors", href: vendorHref({ view: "vendors" }), onSelect: () => navigation.navigate({ view: "vendors" }) },
      { id: "vendors-rate-cards", label: "Rate cards", icon: "receipt", href: vendorHref({ view: "rate-cards" }), onSelect: () => navigation.navigate({ view: "rate-cards" }) },
    ] } : {}) },
    onSelect: (id) => {
      if (id === "queries") navigateStudio(id);
      else if (id === "vendors" && navigation) navigation.navigate({ view: "vendors" });
      else if (id === "settings" && navigation) openSettings();
      else setDialog(`${id === "finances" ? "Finance" : id === "reports" ? "Insights" : id.charAt(0).toUpperCase() + id.slice(1)}`);
    },
  });
  const profileItems = [
    { id: "profile", label: "My profile", icon: "user" as const, description: "Name, photo and contact" },
    { id: "security", label: "Security and sign-in", icon: "shield" as const, description: "Password and active sign-in" },
    { id: "preferences", label: "Personal preferences", icon: "sliders" as const, description: "Language, time zone, density" },
  ];
  return <AppShell
    navGroups={navGroups}
    sidebarCollapsed={sidebarCollapsed}
    onSidebarCollapsedChange={onSidebarCollapsedChange}
    activeNavId={settingsOpen ? "settings" : route ? route.view === "rate-cards" || (route.view === "rate-card" && (!route.from || route.from === "global")) ? "vendors-rate-cards" : "vendors-list" : isV4 && activeNavId === "itinerary-proposals" ? activeNavId : activeKind ? `queries-${activeKind.type}` : "queries"}
    breadcrumbs={settingsOpen ? [{ label: "Settings" }, { label: "Brand kit" }] : vendorNav?.breadcrumbs ?? breadcrumbs.map(({ label, href }) => ({ label, href,
      onClick: href ? () => navigateStudio(label === "Proposals" ? "proposals" : "queries") : undefined }))}
    onBack={vendorNav?.back !== undefined ? () => navigation?.navigate(vendorNav.back ?? null) : undefined}
    backLabel={vendorNav?.backLabel}
    renderLink={({ href, onClick, children: label, ...rest }) => <a href={href} {...rest} onClick={(event) => {
      if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || !onClick) return;
      event.preventDefault(); onClick();
    }}>{label}</a>}
    search={{ placeholder: "Search anything", shortcut: "Ctrl K", onOpen: () => setSearchOpen(true) }}
    topbarActions={<OpenRecordsSwitcher records={openRecords} activeId={selectedRecord}
      onSelect={(id) => id ? openRecord(id) : navigateStudio("queries")}
      onClose={closeRecord} home={{ label: "Queries", icon: "queries" }} onSearch={() => setSearchOpen(true)} />}
    notifications={{ unread: 0, onOpen: () => setDialog(null), panel: <NotificationsPanel items={[]} /> }}
    help={{ menu: [
      { id: "keys", label: "Keyboard shortcuts", icon: "zap", shortcut: "?", onSelect: () => setDialog("Keyboard shortcuts") },
      { id: "help", label: "Help centre", icon: "help", onSelect: () => setDialog("Help centre") },
      { id: "support", label: "Contact support", icon: "message", onSelect: () => setDialog("Contact support") },
    ] }}
    account={{ name: "Vimal Joseph", email: "vimal@paryatech.in", subtitle: "Owner · Paryatech Travels", meta: "vimal@paryatech.in",
      theme: { value: mode, onValueChange: onModeChange }, onShortcuts: () => setDialog("Keyboard shortcuts"),
      menu: [...profileItems.map((item) => ({ ...item, onSelect: () => setDialog(item.label) })),
        { id: "sign-out", label: "Sign out", icon: "logout", destructive: true, onSelect: () => setDialog("Sign out") }],
    }}
    openRecords={<OpenRecordsList records={openRecords} activeId={selectedRecord} onSelect={openRecord}
      onClose={closeRecord} onCloseAll={closeAll}
      expanded={recordsExpanded} onExpandedChange={expandRecords} />}
  >
    {settingsOpen ? <BrandSettings /> : route && navigation && vendorRecords ? <VendorModule route={route} proposal={proposal} data={vendorRecords.data} navigate={navigation.navigate} setUnsaved={navigation.setUnsaved} /> : children}
    {navigation?.confirm && <ConfirmDialog open title={`Discard ${navigation.confirm.edit.changes} ${navigation.confirm.edit.changes === 1 ? "change" : "changes"}?`}
      description={`Your edits to ${navigation.confirm.edit.title} won’t be saved.`} confirmLabel="Discard changes"
      onOpenChange={(open) => { if (!open) navigation.dismiss(); }} onConfirm={navigation.discard} />}
    <LegacyToaster />
    <CommandPalette open={searchOpen} onOpenChange={setSearchOpen} placeholder="Search open proposals and pages" groups={[
      { id: "records", label: "Open proposals", items: records.map((record) => ({ id: record.id, label: record.title,
        code: record.reference, icon: "queries", onSelect: () => openRecord(record.id) })) },
      ...(vendorRecords?.records.length ? [{ id: "vendor-records", label: "Open vendor records", items: vendorRecords.records.map((record) => ({
        id: record.id, label: record.title, code: record.reference, icon: record.icon, onSelect: () => openRecord(record.id),
      })) }] : []),
      { id: "pages", label: "Go to", items: [
        { id: "queries", label: "Queries", icon: "queries", onSelect: () => navigateStudio("queries") },
        { id: "proposals", label: "Proposals", icon: "file-text", onSelect: () => navigateStudio("proposals") },
        { id: "search-queries", label: "Search all queries", icon: "search", onSelect: () => leaveVendors(onSearch) },
        ...(navigation ? [
          { id: "vendors", label: "Vendors", icon: "vendors" as const, onSelect: () => navigation.navigate({ view: "vendors" }) },
          { id: "rate-cards", label: "Rate cards", icon: "receipt" as const, onSelect: () => navigation.navigate({ view: "rate-cards" }) },
          { id: "brand-kit", label: "Brand kit", icon: "settings" as const, onSelect: openSettings },
        ] : []),
      ] },
    ]} />
    <Modal open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }} title={dialog || "Workspace"} size="sm">
      {dialog === "Keyboard shortcuts" ? <DescriptionList columns={1} items={[
        { label: "Search queries", value: "Ctrl K or ⌘ K" },
        { label: "Close a menu or dialog", value: "Escape" },
      ]} /> : dialog === "My profile" ? <DescriptionList columns={1} items={[
        { label: "Name", value: "Vimal Joseph" }, { label: "Role", value: "Owner · Paryatech Travels" },
        { label: "Email", value: "vimal@paryatech.in" }, { label: "Account", value: "Sample profile for this preview" },
      ]} /> : <p>{dialog === "Sign out" ? "This local preview has no signed-in session. Your saved proposals remain on this device."
        : dialog === "Personal preferences" ? "Change Light, Dark or System from the account menu. Other account preferences are outside this itinerary preview."
        : dialog === "Contact support" ? "Support is outside this local preview."
        : `${dialog} is outside this itinerary preview. Close this dialog to continue building your proposal.`}</p>}
    </Modal>
  </AppShell>;
}
