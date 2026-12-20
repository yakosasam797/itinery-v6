import { createContext, useContext } from "react";
import type { ReactNode, RefObject } from "react";
import type { IconName } from "../../icons";
import type { MenuItem } from "../../overlays";

/** One sidebar destination. `href` renders a link (via `renderLink`); `onSelect` alone renders a button. */
export type NavItem = {
  id: string;
  label: string;
  icon: IconName;
  href?: string;
  /** Badge count; 0/undefined shows no badge. */
  count?: number;
  onSelect?: () => void;
  /** Child destinations; the parent link and disclosure are separate controls. */
  children?: NavItem[];
  /** Controlled child disclosure. */
  expanded?: boolean;
  /** Initial disclosure; defaults to showing an active descendant, otherwise false. */
  defaultExpanded?: boolean;
  onExpandedChange?: (expanded: boolean) => void;
};

/** A group of sidebar items. Groups are separated by a hairline; `label` is announced but not shown. */
export type NavGroup = { id: string; label?: string; items: NavItem[] };

/** One breadcrumb. The last item is the current page and never renders as a link. */
export type Breadcrumb = { label: string; href?: string; onClick?: () => void };

export interface RenderLinkProps {
  href: string;
  className?: string;
  children: ReactNode;
  "aria-current"?: "page";
  onClick?: () => void;
}

/**
 * Router integration for nav items and breadcrumbs, e.g. with react-router:
 * `renderLink={({ href, ...p }) => <Link to={href} {...p} />}`.
 * The returned element must forward unknown props and its ref to the <a> (tooltips attach to it).
 */
export type RenderLink = (props: RenderLinkProps) => ReactNode;

export const defaultRenderLink: RenderLink = ({ href, className, children, onClick, ...rest }) => (
  <a href={href} className={className} onClick={onClick} {...rest}>
    {children}
  </a>
);

/** Shell state shared with workspace views and the sidebar. */
export interface ShellContextValue {
  collapsed: boolean;
  /** Notes workspaces replace the main region while retaining shell chrome. */
  mainRef?: RefObject<HTMLElement | null>;
  /** The desktop sidebar card; panels anchor beside it (hidden → zero-size rect). */
  sidebarRef?: RefObject<HTMLDivElement | null>;
}

export const ShellContext = createContext<ShellContextValue | null>(null);

export function useShell(): ShellContextValue | null {
  return useContext(ShellContext);
}

/* ---------- AppShell configuration objects ---------- */

export interface AppShellNotes {
  /** e.g. "Module notes", "Vendor notes". */
  label: string;
  count?: number;
  onOpen: () => void;
  /** Shows the "+" button on the strip. */
  onAdd?: () => void;
}

export interface AppShellCredits {
  used: number;
  total: number;
  onUpgrade?: () => void;
}

export interface AppShellSearch {
  /** Default "Search anything". */
  placeholder?: string;
  /** Display hint and global shortcut; the last key is bound with Ctrl or ⌘. Default "Ctrl K". */
  shortcut?: string;
  onOpen: () => void;
}

export interface AppShellNotifications {
  unread: number;
  /** Called when the bell is activated (and when the panel popover opens). */
  onOpen: () => void;
  /** Content for the bell popover — usually <NotificationsPanel/>. Without it the bell only calls onOpen. */
  panel?: ReactNode;
}

export interface AppShellHelp {
  /** The help button calls this… */
  onOpen?: () => void;
  /** …or opens a menu (Keyboard shortcuts, Help centre, Contact support, What's new). */
  menu?: MenuItem[];
}

export interface AppShellAccount {
  name: string;
  email?: string;
  avatarSrc?: string;
  /** Identity header second line, e.g. "Personal account" or "Owner · Sharma Travels". Defaults to email. */
  subtitle?: string;
  /** Identity header third line, e.g. the email under a role subtitle. */
  meta?: string;
  /** Rich rows (label + description → chevron); Sign out last. */
  menu?: MenuItem[];
  /** Footer Theme switch (Light · Dark · System). */
  theme?: { value: "light" | "dark" | "system"; onValueChange: (theme: "light" | "dark" | "system") => void };
  /** Footer "Shortcuts ?". */
  onShortcuts?: () => void;
}
