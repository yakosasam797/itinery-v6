import type { IconName } from "../icons";

/*
 * Structurally identical to shell's `NavItem` / `NavGroup` (see API.md). Declared here
 * rather than imported so domain does not depend on shell (shell may depend on domain);
 * TypeScript's structural typing makes the two interchangeable.
 */
export interface ParyatechNavItem {
  id: string;
  label: string;
  icon: IconName;
  href?: string;
  count?: number;
  onSelect?: () => void;
  children?: ParyatechNavItem[];
  expanded?: boolean;
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
}

export interface ParyatechNavGroup {
  id: string;
  label?: string;
  items: ParyatechNavItem[];
}

/** Module ids of the canonical Paryatech sidebar. */
export type ParyatechNavId =
  | "home" | "inbox" | "news" | "tasks"
  | "queries" | "packages" | "bookings"
  | "customers" | "vendors"
  | "finances" | "team" | "automations" | "reports" | "settings";

/**
 * The canonical Paryatech sidebar (shares common module labels with the playground). Use `paryatechNav()`
 * to add counts, hide modules or wire routing — never hand-write a sidebar config.
 */
export const PARYATECH_NAV: ParyatechNavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { id: "home", label: "Home", icon: "home" },
      { id: "inbox", label: "Inbox", icon: "inbox" },
      { id: "news", label: "News", icon: "news" },
      { id: "tasks", label: "Tasks", icon: "tasks" },
    ],
  },
  {
    id: "sales",
    label: "Sales",
    items: [
      { id: "queries", label: "Queries", icon: "queries" },
      { id: "packages", label: "Packages", icon: "packages" },
      { id: "bookings", label: "Bookings", icon: "bookings" },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    items: [
      { id: "customers", label: "Customers", icon: "customers" },
      { id: "vendors", label: "Vendors", icon: "vendors" },
    ],
  },
  {
    id: "operations",
    label: "Operations",
    items: [
      { id: "finances", label: "Finance", icon: "finance" },
      { id: "team", label: "Team", icon: "team" },
      { id: "automations", label: "Automations", icon: "automations" },
      { id: "reports", label: "Insights", icon: "reports" },
      { id: "settings", label: "Settings", icon: "settings" },
    ],
  },
];

export interface ParyatechNavOptions {
  /** Badge counts keyed by module id, e.g. `{ tasks: 4 }`. Zero/undefined shows no badge. */
  counts?: Record<string, number | undefined>;
  /** Module or configured child IDs to omit. A hidden parent omits its subtree; empty groups are dropped. */
  hide?: string[];
  /** Build an href per module for router links, e.g. `(id) => \`/${id}\``. */
  href?: (id: ParyatechNavId) => string | undefined;
  /** Application-configured child destinations under canonical modules; child routes/callbacks are preserved. */
  children?: Partial<Record<ParyatechNavId, ParyatechNavItem[]>>;
  /** Controlled expansion of canonical parents. */
  expanded?: Partial<Record<ParyatechNavId, boolean>>;
  /** Initial expansion of canonical parents; explicit false is preserved. */
  defaultExpanded?: Partial<Record<ParyatechNavId, boolean>>;
  onExpandedChange?: (id: ParyatechNavId, expanded: boolean) => void;
  /** Select handler per canonical module (non-link navigation); does not replace configured child callbacks. */
  onSelect?: (id: ParyatechNavId) => void;
}

/** Returns a fresh recursive copy with counts, hidden IDs, configured children and canonical routing applied. */
export function paryatechNav(options: ParyatechNavOptions = {}): ParyatechNavGroup[] {
  const { counts, hide = [], href, onSelect, children, expanded, defaultExpanded, onExpandedChange } = options;
  const hidden = new Set(hide);
  const copyItem = (item: ParyatechNavItem): ParyatechNavItem => {
    const next = { ...item };
    if (counts && Object.hasOwn(counts, item.id)) {
      const count = counts[item.id];
      if (count) next.count = count;
      else delete next.count;
    }
    if (item.children) next.children = item.children.filter((child) => !hidden.has(child.id)).map(copyItem);
    return next;
  };
  return PARYATECH_NAV.map((group) => ({
    ...group,
    items: group.items
      .filter((item) => !hidden.has(item.id))
      .map((item) => {
        const id = item.id as ParyatechNavId;
        const next = copyItem(item);
        const configured = children?.[id];
        if (configured) next.children = configured.filter((child) => !hidden.has(child.id)).map(copyItem);
        if (expanded?.[id] !== undefined) next.expanded = expanded[id];
        if (defaultExpanded?.[id] !== undefined) next.defaultExpanded = defaultExpanded[id];
        if (onExpandedChange) next.onExpandedChange = (value) => onExpandedChange(id, value);
        const link = href?.(id);
        if (link) next.href = link;
        if (onSelect) next.onSelect = () => onSelect(id);
        return next;
      }),
  })).filter((group) => group.items.length > 0);
}
