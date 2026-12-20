import { useEffect, useRef, useState } from "react";
import type { SupplyKind } from "../supply";
import { isRound4Version } from "../proposal/variant";
import { kinds } from "./model";

export const vendorTabs = ["overview", "suppliers", "rate-cards"] as const;
export const rateTabs = ["prices", "extras", "taxes", "test", "history"] as const;
export type VendorTab = (typeof vendorTabs)[number];
export type RateTab = (typeof rateTabs)[number];
export type RateOrigin = "global" | "vendor" | "supplier" | "proposal";
export type VendorRoute =
  | { view: "vendors"; family?: SupplyKind }
  | { view: "vendor"; id: string; tab: VendorTab; addingSupplier?: boolean }
  | { view: "vendor-new" }
  | { view: "vendor-edit"; id: string }
  | { view: "supplier"; id: string; vendorId?: string }
  | { view: "supplier-new"; id: string; family: SupplyKind }
  | { view: "supplier-edit"; id: string; vendorId?: string }
  | { view: "rate-cards" }
  | { view: "rate-card"; id: string; tab: RateTab; editing?: boolean; from?: RateOrigin; focus?: string; serviceId?: string };

const keys = [
  "module",
  "vendorView",
  "id",
  "tab",
  "family",
  "vendor",
  "editing",
  "from",
  "focus",
  "service",
  "addSupplier",
  "testDraft",
];
const origins = ["global", "vendor", "supplier", "proposal"] as const;
function choice<T extends string>(options: readonly T[], value: string | null): T | undefined {
  return options.find((option) => option === value);
}

export function readVendorRoute(url = new URL(location.href)): VendorRoute | null {
  const p = url.searchParams;
  if (!isRound4Version(p.get("version")) || p.get("module") !== "vendors") return null;
  const id = p.get("id") || "";
  const vendorId = p.get("vendor") || undefined;
  const family = choice(kinds, p.get("family"));
  switch (p.get("vendorView") ?? p.get("view")) {
    case "vendor-new":
      return { view: "vendor-new" };
    case "vendor-edit":
      return { view: "vendor-edit", id };
    case "record":
    case "vendor":
      return {
        view: "vendor",
        id,
        tab: choice(vendorTabs, p.get("tab")) ?? "overview",
        addingSupplier: p.get("addSupplier") === "1",
      };
    case "supplier":
      return { view: "supplier", id, vendorId };
    case "supplier-new":
      return { view: "supplier-new", id, family: family ?? "stay" };
    case "supplier-edit":
      return { view: "supplier-edit", id, vendorId };
    case "rate-cards":
      return { view: "rate-cards" };
    case "rate":
    case "rate-card":
      return {
        view: "rate-card",
        id,
        tab: choice(rateTabs, p.get("tab")) ?? "prices",
        editing: p.get("editing") === "1",
        from: choice(origins, p.get("from")),
        focus: p.get("focus") ?? undefined,
        serviceId: p.get("service") ?? (p.get("from") === "proposal" && p.get("tab") === "test" ? p.get("focus") ?? undefined : undefined),
      };
    default:
      return { view: "vendors", family };
  }
}

export function vendorHref(route: VendorRoute | null, base = location.href) {
  const url = new URL(base);
  const p = url.searchParams;
  keys.forEach((key) => p.delete(key));
  if (!route) return url.href;
  p.set("module", "vendors");
  p.set("vendorView", route.view);
  if ("id" in route) p.set("id", route.id);
  if ("tab" in route) p.set("tab", route.tab);
  if ("family" in route && route.family) p.set("family", route.family);
  if ("vendorId" in route && route.vendorId) p.set("vendor", route.vendorId);
  if (route.view === "vendor" && route.addingSupplier) p.set("addSupplier", "1");
  if (route.view === "rate-card") {
    if (route.editing) p.set("editing", "1");
    if (route.from) p.set("from", route.from);
    if (route.focus) p.set("focus", route.focus);
    if (route.serviceId) p.set("service", route.serviceId);
    const original = new URL(base).searchParams;
    if (route.from === "proposal" && route.id === original.get("id") && original.has("testDraft"))
      p.set("testDraft", original.get("testDraft")!);
  }
  return url.href;
}

type Discard = { title: string; changes: number; reset: () => void };
export type Navigate = (route: VendorRoute | null, replace?: boolean) => void;
function historyIndex() {
  return (window as Window & { navigation?: { currentEntry?: { index: number } } }).navigation?.currentEntry
    ?.index;
}

export function useVendorNavigation() {
  const [route, setRoute] = useState(readVendorRoute);
  const [dirty, setDirty] = useState<Discard | null>(null);
  const [confirm, setConfirm] = useState<{ edit: Discard; run: () => void } | null>(null);
  const currentUrl = useRef(location.href);
  const currentIndex = useRef(historyIndex());
  const restoringIndex = useRef<number | undefined>(undefined);
  const unsaved = useRef<Discard | null>(null);
  const setUnsaved = (edit: Discard | null) => {
    unsaved.current = edit;
    setDirty(edit);
  };
  const guard = (run: () => void) => {
    if (unsaved.current) setConfirm({ edit: unsaved.current, run });
    else run();
  };
  const commitRoute: Navigate = (next, replace) => {
    const href = vendorHref(next);
    if (href !== location.href) {
      if (replace) history.replaceState(history.state, "", href);
      else history.pushState(null, "", href);
    }
    currentUrl.current = href;
    currentIndex.current = historyIndex();
    setRoute(next);
  };
  const navigate: Navigate = (next, replace) => {
    const sameCardEdit =
      route?.view === "rate-card" &&
      next?.view === "rate-card" &&
      route.id === next.id &&
      route.editing &&
      next.editing;
    if (sameCardEdit) commitRoute(next, replace);
    else guard(() => commitRoute(next, replace));
  };

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (route && !params.has("vendorView")) {
      const href = vendorHref(route);
      history.replaceState(history.state, "", href);
      currentUrl.current = href;
    }
    const onPop = () => {
      const next = readVendorRoute();
      const nextHref = location.href;
      const nextIndex = historyIndex();
      if (restoringIndex.current !== undefined && nextIndex === restoringIndex.current) {
        restoringIndex.current = undefined;
        return;
      }
      const previous = readVendorRoute(new URL(currentUrl.current));
      const sameCardEdit =
        previous?.view === "rate-card" &&
        next?.view === "rate-card" &&
        previous.id === next.id &&
        previous.editing &&
        next.editing;
      if (unsaved.current && !sameCardEdit) {
        const distance =
          currentIndex.current !== undefined && nextIndex !== undefined
            ? currentIndex.current - nextIndex
            : 0;
        if (distance) {
          restoringIndex.current = currentIndex.current;
          history.go(distance);
        } else {
          history.pushState(null, "", vendorHref(previous, nextHref));
        }
        setConfirm({ edit: unsaved.current, run: () => history.go(distance ? -distance : -1) });
        return;
      }
      currentUrl.current = nextHref;
      currentIndex.current = nextIndex;
      setRoute(next);
    };
    const beforeUnload = (event: BeforeUnloadEvent) => {
      if (unsaved.current) event.preventDefault();
    };
    addEventListener("popstate", onPop);
    addEventListener("beforeunload", beforeUnload);
    return () => {
      removeEventListener("popstate", onPop);
      removeEventListener("beforeunload", beforeUnload);
    };
  }, []);
  return {
    route,
    navigate,
    commitRoute,
    guard,
    dirty,
    setUnsaved,
    confirm,
    dismiss: () => setConfirm(null),
    discard: () => {
      if (!confirm) return;
      setUnsaved(null);
      confirm.edit.reset();
      setConfirm(null);
      confirm.run();
    },
  };
}

export type SetUnsaved = ReturnType<typeof useVendorNavigation>["setUnsaved"];
