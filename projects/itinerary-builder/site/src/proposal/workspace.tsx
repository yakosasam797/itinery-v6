import { lazy, Suspense, useEffect, useState } from "react";
import { ListPageTemplate, Skeleton } from "@paryatech/ui";
import { ThemeProvider, type Theme } from "../../../src/theme";
import { ThemeModeContext, isThemeMode, type ThemeMode } from "./theme-bridge";
import { isRound4Version, isRouteFirst, isStaffClientPreview, isVariantAG, isVariantB, isVariantJ, isVariantM, isVariantN, isVariantO, isVariantR, round4Version } from "./variant";
import { JWorkspaceLoading } from "./v4j/j-loading";
import { MWorkspaceLoading } from "./v4m/m-loading";
import { NWorkspaceLoading } from "./v4n/n-loading";

const OperationsStudio = lazy(() => import("./operations-studio"));
const LStudio = lazy(() => import("./l-studio"));
const LSharedView = lazy(() => import("./l-shared-view"));
const CustomerPreviewRoute = lazy(() => import("./customer-preview-route"));
const ImageSources = lazy(() => import("./customer/image-sources"));
// Historical modules import this type; they are no longer offered as live versions.
export type UiVersion = "a" | "b" | "c" | "d" | "e" | "f" | "g" | "h" | "i" | "j" | "k" | "l";
export type LiveVersion = "j" | "k" | "l" | ReturnType<typeof round4Version>;
export function liveVersion(value: string | null): LiveVersion {
  return value === "k" || value === "l" || isRound4Version(value) ? value : "j";
}
function resolveTheme(value: string | null): Theme {
  return value === "dark" || value === "light" ? value : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function VendorWorkspaceLoading({ title }: { title: string }) {
  return (
    <div className="ps-vendor-startup" role="status" aria-label={"Loading " + title.toLowerCase()} aria-busy="true">
      <ListPageTemplate
        scroll="page"
        header={<Skeleton height="var(--pt-size-control-sm)" width="min(11rem, 100%)" />}
        tabs={<Skeleton height="var(--pt-size-control-sm)" width="min(24rem, 100%)" />}
        toolbar={<Skeleton height="var(--pt-size-control-md)" />}
        table={<div><Skeleton lines={8} height="var(--pt-size-control-lg)" /></div>}
      />
    </div>
  );
}

export function ProposalWorkspace({ draftSnapshot }: { draftSnapshot?: string | null } = {}) {
  const params = new URLSearchParams(location.search);
  const imageSources = params.has("imageSources");
  const version = liveVersion(params.get("version"));
  const round4 = isRound4Version(version);
  const variantB = isVariantB(params);
  const shared = (version === "l" || variantB) && params.has("share");
  const customerPage = (round4 && params.has("customerPreview")) || shared;
  const vendors = round4 && params.get("module") === "vendors";
  const section = params.get("section") ?? "Overview";
  const recordLoading = isVariantN(params) && !customerPage && !vendors && params.has("proposal")
    ? section === "Overview" || section === "Activity" || section === "Settings"
      ? <NWorkspaceLoading section={section} />
      : isVariantR(params) && (section === "Preview" || section === "Costing") ? <NWorkspaceLoading section={section} />
        : isVariantO(params) && section === "Itinerary"
          ? <MWorkspaceLoading compactJourney={isRouteFirst(params) && (isVariantAG(params) || params.get("journeyLayout") === "editable-worksheet")} /> : null
    : null;
  const vendorTitle = params.get("vendorView") === "rate-cards" ? "Rate cards" : "Vendors";
  const initialMode = params.get("themeMode") || params.get("theme");
  const [mode, setMode] = useState<ThemeMode>(() => isThemeMode(initialMode) ? initialMode : "system");
  const [theme, setTheme] = useState<Theme>(() => resolveTheme(params.get("theme")));
  const staffClientPreview = isStaffClientPreview(params);
  const visibleTheme = customerPage && !staffClientPreview ? "light" : theme;
  const chooseMode = (next: ThemeMode) => {
    setMode(next);
    setTheme(resolveTheme(next));
    if (window.parent !== window) window.parent.postMessage({ type: "paryatech:theme-change", theme: next }, location.origin);
    const url = new URL(location.href);
    url.searchParams.set("themeMode", next);
    url.searchParams.set("theme", resolveTheme(next));
    history.replaceState(history.state, "", url);
  };
  useEffect(() => {
    const url = new URL(location.href);
    url.searchParams.set("version", version);
    history.replaceState(history.state, "", url);
  }, [version]);
  useEffect(() => {
    const receive = (event: MessageEvent) => {
      if (event.origin !== location.origin || event.source !== window.parent || event.data?.type !== "paryatech:theme") return;
      if (!isThemeMode(event.data.theme)) return;
      setTheme(resolveTheme(event.data.theme));
      setMode(isThemeMode(event.data.mode) ? event.data.mode : event.data.theme);
    };
    addEventListener("message", receive);
    return () => removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    if (mode !== "system") return;
    const query = matchMedia("(prefers-color-scheme: dark)");
    const update = () => setTheme(query.matches ? "dark" : "light");
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, [mode]);
  useEffect(() => { document.documentElement.dataset.theme = visibleTheme; }, [visibleTheme]);
  return <ThemeModeContext.Provider value={{ mode, onModeChange: chooseMode }}><ThemeProvider theme={visibleTheme} setTheme={(next) => chooseMode(next)}>
    <div className={`ps-version-workspace ps-ui-${version}${isRouteFirst(params) ? " ps-ui-ae" : ""}${variantB && version !== "n" ? " ps-ui-n" : ""}`} data-ui-version={version}>
      {recordLoading && params.get("scenario") === "loading" ? recordLoading : <Suspense fallback={recordLoading ?? (vendors ? <VendorWorkspaceLoading title={vendorTitle} />
        : isVariantM(params) && !customerPage ? <MWorkspaceLoading />
        : isVariantJ(params) && !customerPage ? <JWorkspaceLoading /> : <p role="status">Opening proposal.</p>)}>
        {imageSources ? <ImageSources />
          : shared ? <LSharedView />
          : customerPage ? <CustomerPreviewRoute draftSnapshot={draftSnapshot} />
          : round4 ? <LStudio key={version} versionSwitcher={null} round4 variantB={variantB} draftSnapshot={draftSnapshot} />
          : version === "l" ? <LStudio key="l" versionSwitcher={null} />
          : <OperationsStudio key={version} versionSwitcher={null} uiVersion={version} />}
      </Suspense>}
    </div>
  </ThemeProvider></ThemeModeContext.Provider>;
}
