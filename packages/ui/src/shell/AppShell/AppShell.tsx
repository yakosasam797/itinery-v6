import { useEffect, useId, useRef, useState } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Dialog } from "radix-ui";
import { IconButton } from "../../primitives";
import { Toaster } from "../../overlays";
import { useReturnFocus } from "../../overlays/shared/focus";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import { Sidebar } from "../Sidebar/Sidebar";
import { Topbar } from "../Topbar/Topbar";
import { ShellContext } from "../shared/types";
import { useToasterOwner } from "../shared/useToasterOwner";
import type {
  AppShellAccount,
  AppShellCredits,
  AppShellHelp,
  AppShellNotes,
  AppShellNotifications,
  AppShellSearch,
  Breadcrumb,
  NavGroup,
  RenderLink,
} from "../shared/types";

export interface AppShellProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Use `paryatechNav()` — never hand-write the canonical sidebar. */
  navGroups: NavGroup[];
  activeNavId: string;
  /** REQUIRED. [Module, Page] on lists, [Module, List, Record] on records. Last item = current page. */
  breadcrumbs: Breadcrumb[];
  /** Shows the back button left of the breadcrumbs (record, detail and create pages). */
  onBack?: () => void;
  /** Back button name/tooltip, e.g. "Back to vendors". Default "Back". */
  backLabel?: string;
  notes?: AppShellNotes;
  credits?: AppShellCredits;
  search?: AppShellSearch;
  notifications?: AppShellNotifications;
  help?: AppShellHelp;
  account: AppShellAccount;
  /** Router integration for nav items and breadcrumbs (default: plain <a href>). */
  renderLink?: RenderLink;
  /** Controlled rail state. Uncontrolled when omitted. */
  sidebarCollapsed?: boolean;
  onSidebarCollapsedChange?: (collapsed: boolean) => void;
  /** Items for the caret next to the brand (workspace switcher). No caret without it. */
  workspaceMenu?: MenuItem[];
  /** `<OpenRecordsList/>`: the member's open records inside the sidebar card (and the mobile drawer). */
  openRecords?: ReactNode;
  /** Extra topbar controls before help, e.g. `<OpenRecordsSwitcher/>` (small screens). */
  topbarActions?: ReactNode;
  /** Page content — use a template (ListPageTemplate, RecordPageTemplate, …). */
  children: ReactNode;
}

const DESKTOP_QUERY = "(min-width: 1000px)";

/**
 * The Paryatech application frame: sidebar card + workspace card (topbar + scrolling content).
 * Every full screen uses it. Below 1000px the sidebar becomes a drawer opened from the topbar
 * menu button. Mounts the Toaster once.
 */
export function AppShell({
  navGroups,
  activeNavId,
  breadcrumbs,
  onBack,
  backLabel,
  notes,
  credits,
  search,
  notifications,
  help,
  account,
  renderLink,
  sidebarCollapsed,
  onSidebarCollapsedChange,
  workspaceMenu,
  openRecords,
  topbarActions,
  children,
  className,
  ...rest
}: AppShellProps) {
  const [ownCollapsed, setOwnCollapsed] = useState(false);
  const collapsed = sidebarCollapsed ?? ownCollapsed;
  const setCollapsed = (next: boolean) => {
    if (sidebarCollapsed === undefined) setOwnCollapsed(next);
    onSidebarCollapsedChange?.(next);
  };

  const [drawerOpen, setDrawerOpen] = useState(false);
  const returnNavigationFocus = useReturnFocus(drawerOpen);
  const ownsToaster = useToasterOwner();
  const mainId = `pt-shell-main-${useId().replace(/[^\w-]/g, "")}`;
  const mainRef = useRef<HTMLElement>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);

  // The drawer only exists on small screens; close it if the window grows past the breakpoint.
  useEffect(() => {
    if (!drawerOpen || typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(DESKTOP_QUERY);
    const onChange = () => {
      if (query.matches) setDrawerOpen(false);
    };
    query.addEventListener?.("change", onChange);
    return () => query.removeEventListener?.("change", onChange);
  }, [drawerOpen]);

  const drawerNotes = notes && {
    ...notes,
    onOpen: () => {
      setDrawerOpen(false);
      notes.onOpen();
    },
    onAdd: notes.onAdd
      ? () => {
          setDrawerOpen(false);
          notes.onAdd?.();
        }
      : undefined,
  };

  return (
    <ShellContext.Provider value={{ collapsed, sidebarRef, mainRef }}>
      <div
        className={cx("pt-shell", collapsed && "pt-shell--collapsed", className)}
        data-sidebar={collapsed ? "collapsed" : "expanded"}
        {...rest}
      >
        <a
          className="pt-shell__skip"
          href={`#${mainId}`}
          onClick={(event) => {
            // Focus directly so hash routers are not disturbed.
            event.preventDefault();
            mainRef.current?.focus();
          }}
        >
          Skip to content
        </a>

        <Sidebar
          ref={sidebarRef}
          className="pt-shell__sidebar"
          variant="rail"
          navGroups={navGroups}
          activeNavId={activeNavId}
          renderLink={renderLink}
          notes={notes}
          credits={credits}
          collapsed={collapsed}
          onCollapsedChange={setCollapsed}
          workspaceMenu={workspaceMenu}
          openRecords={openRecords}
        />

        <div className="pt-shell__workspace">
          <Topbar
            breadcrumbs={breadcrumbs}
            renderLink={renderLink}
            onBack={onBack}
            backLabel={backLabel}
            search={search}
            help={help}
            notifications={notifications}
            account={account}
            actions={topbarActions}
            onOpenNavigation={() => setDrawerOpen(true)}
          />
          <main ref={mainRef} id={mainId} className="pt-shell__scroll" tabIndex={-1}>
            <div className="pt-shell__content">{children}</div>
          </main>
        </div>

        <Dialog.Root open={drawerOpen} onOpenChange={setDrawerOpen}>
          <Dialog.Portal>
            <Dialog.Overlay className="pt-shell-drawer-overlay" />
            <Dialog.Content
              className="pt-shell-drawer"
              aria-describedby={undefined}
              onCloseAutoFocus={returnNavigationFocus}
              // Choosing an open record (like a nav item) closes the drawer.
              onClickCapture={(event) => {
                if ((event.target as HTMLElement).closest?.("[data-open-record]")) setDrawerOpen(false);
              }}
            >
              <Dialog.Title className="pt-visually-hidden">Navigation</Dialog.Title>
              <Sidebar
                variant="drawer"
                navGroups={navGroups}
                activeNavId={activeNavId}
                renderLink={renderLink}
                notes={drawerNotes}
                credits={credits}
                workspaceMenu={workspaceMenu}
                onNavigate={() => setDrawerOpen(false)}
                openRecords={openRecords}
              />
              <Dialog.Close asChild>
                <IconButton icon="x" label="Close navigation" variant="ghost" size="sm" tooltip={false} className="pt-shell-drawer__close" />
              </Dialog.Close>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>

        {ownsToaster && <Toaster />}
      </div>
    </ShellContext.Provider>
  );
}
