import { isValidElement, useEffect, useId, useRef, useState } from "react";
import type { HTMLAttributes, ReactElement, ReactNode, Ref } from "react";
import { Icon } from "../../icons";
import { CountBadge, IconButton, Tooltip } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Menu, Popover } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import lockup from "../../assets/paryatech-lockup.png";
import mark from "../../assets/paryatech-mark.png";
import { CreditsMeter } from "../CreditsMeter/CreditsMeter";
import { NotesStrip } from "../NotesStrip/NotesStrip";
import { ShellContext, defaultRenderLink, useShell } from "../shared/types";
import type { AppShellCredits, AppShellNotes, NavGroup, NavItem, RenderLink } from "../shared/types";

export type SidebarNotes = AppShellNotes;
export type SidebarCredits = AppShellCredits;

export interface SidebarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  navGroups: NavGroup[];
  activeNavId: string;
  renderLink?: RenderLink;
  notes?: SidebarNotes;
  credits?: SidebarCredits;
  /** Icon-only 66px rail with tooltips. */
  collapsed?: boolean;
  /** Shows the Collapse / Expand button in the footer. */
  onCollapsedChange?: (collapsed: boolean) => void;
  /** Items for the caret next to the brand (workspace switcher). No caret without it. */
  workspaceMenu?: MenuItem[];
  /** `rail` = the desktop card; `drawer` = inside the mobile navigation drawer (never collapsed). */
  variant?: "rail" | "drawer";
  /** Called after any nav item is activated (the drawer closes itself with it). */
  onNavigate?: () => void;
  /**
   * The member's open records (`<OpenRecordsList/>`), anchored above the footer outside scrolling navigation.
   * The list starts collapsed; expanding it creates a bounded scroll region while navigation scrolls independently.
   */
  openRecords?: ReactNode;
  ref?: Ref<HTMLDivElement>;
}

/**
 * The Paryatech sidebar card: brand, notes strip, grouped navigation, credits and collapse.
 * Rendered by AppShell — products never build their own sidebar.
 */
export function Sidebar({
  navGroups,
  activeNavId,
  renderLink = defaultRenderLink,
  notes,
  credits,
  collapsed: collapsedProp = false,
  onCollapsedChange,
  workspaceMenu,
  variant = "rail",
  onNavigate,
  openRecords,
  className,
  ref,
  ...rest
}: SidebarProps) {
  const collapsed = variant === "rail" && collapsedProp;
  const baseId = useId();
  const shell = useShell();

  return (
    <ShellContext.Provider value={{ collapsed, sidebarRef: shell?.sidebarRef, mainRef: shell?.mainRef }}>
      <div
        ref={ref}
        className={cx("pt-sidebar", `pt-sidebar--${variant}`, collapsed && "pt-sidebar--collapsed", openRecords != null && openRecords !== false && "pt-sidebar--with-records", className)}
        data-collapsed={collapsed || undefined}
        {...rest}
      >
        <div className="pt-sidebar__top">
          <div className="pt-sidebar__brand">
            <img
              className={collapsed ? "pt-sidebar__mark" : "pt-sidebar__lockup"}
              src={collapsed ? mark : lockup}
              alt="Paryatech"
              draggable={false}
            />
          </div>
          {workspaceMenu && !collapsed && (
            <Menu
              align="start"
              width="sm"
              items={workspaceMenu}
              trigger={<IconButton icon="brand-caret" label="Switch workspace" variant="ghost" size="xs" tooltip={false} className="pt-sidebar__caret" />}
            />
          )}
        </div>

        {notes && (
          <NotesStrip
            className="pt-sidebar__notes"
            label={notes.label}
            count={notes.count}
            onOpen={notes.onOpen}
            onAdd={notes.onAdd}
            collapsed={collapsed}
          />
        )}

        <nav className="pt-sidebar__scroll" aria-label="Main">
          {navGroups.map((group) => {
            const labelId = `${baseId}-${group.id}`;
            return (
              <div
                key={group.id}
                className="pt-sidebar__group"
                role="group"
                aria-labelledby={group.label ? labelId : undefined}
              >
                {group.label && (
                  <VisuallyHidden id={labelId}>{group.label}</VisuallyHidden>
                )}
                <ul className="pt-sidebar__list">
                  {group.items.map((item) => (
                    <li key={item.id}>
                      <SidebarDestination
                        item={item}
                        activeNavId={activeNavId}
                        collapsed={collapsed}
                        renderLink={renderLink}
                        onNavigate={onNavigate}
                      />
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        {openRecords != null && openRecords !== false && <div className="pt-sidebar__records">{openRecords}</div>}

        {(credits || (onCollapsedChange && variant === "rail")) && (
          <div className="pt-sidebar__foot">
            {credits && (
              <CreditsMeter used={credits.used} total={credits.total} onUpgrade={credits.onUpgrade} collapsed={collapsed} />
            )}
            {onCollapsedChange && variant === "rail" && (
              <CollapseButton collapsed={collapsed} onToggle={() => onCollapsedChange(!collapsed)} />
            )}
          </div>
        )}
      </div>
    </ShellContext.Provider>
  );
}

function hasActiveDescendant(item: NavItem, activeNavId: string): boolean {
  return item.children?.some((child) => child.id === activeNavId || hasActiveDescendant(child, activeNavId)) ?? false;
}

function SidebarDestination({ item, activeNavId, collapsed, renderLink, onNavigate }: {
  item: NavItem;
  activeNavId: string;
  collapsed: boolean;
  renderLink: RenderLink;
  onNavigate?: () => void;
}) {
  return item.children?.length ? (
    <SidebarBranch item={item} activeNavId={activeNavId} collapsed={collapsed} renderLink={renderLink} onNavigate={onNavigate} />
  ) : (
    <SidebarNavItem item={item} active={item.id === activeNavId} collapsed={collapsed} renderLink={renderLink} onNavigate={onNavigate} />
  );
}

function SidebarBranch({ item, activeNavId, collapsed, renderLink, onNavigate }: {
  item: NavItem;
  activeNavId: string;
  collapsed: boolean;
  renderLink: RenderLink;
  onNavigate?: () => void;
}) {
  const descendantActive = hasActiveDescendant(item, activeNavId);
  const [ownExpanded, setOwnExpanded] = useState(() => item.defaultExpanded ?? descendantActive);
  const expanded = item.expanded ?? ownExpanded;
  const [popoverOpen, setPopoverOpen] = useState(false);
  const previousActive = useRef(activeNavId);
  const bodyRef = useRef<HTMLUListElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const bodyId = `pt-sidebar-children-${useId().replace(/[^\w-]/g, "")}`;
  const setExpanded = (next: boolean) => {
    if (item.expanded === undefined) setOwnExpanded(next);
    item.onExpandedChange?.(next);
  };

  // Preserve a deliberate collapse on this page; a different destination reveals its ancestor again.
  useEffect(() => {
    if (previousActive.current === activeNavId) return;
    previousActive.current = activeNavId;
    if (descendantActive) {
      if (item.expanded === undefined) setOwnExpanded(true);
      item.onExpandedChange?.(true);
    }
  }, [activeNavId, descendantActive, item.expanded, item.onExpandedChange]);

  useEffect(() => {
    if (!expanded && bodyRef.current?.contains(document.activeElement)) toggleRef.current?.focus();
  }, [expanded]);

  const navigate = () => {
    setPopoverOpen(false);
    onNavigate?.();
  };
  const children = item.children!.map((child) => (
    <li key={child.id}>
      <SidebarDestination item={child} activeNavId={activeNavId} collapsed={false} renderLink={renderLink} onNavigate={navigate} />
    </li>
  ));
  const active = item.id === activeNavId || descendantActive;
  const navigable = Boolean(item.href || item.onSelect);

  if (collapsed) {
    return (
      <Popover open={popoverOpen} onOpenChange={setPopoverOpen} side="right" align="start" width="sm" title={item.label}
        trigger={
          <button type="button" className={cx("pt-nav-item", active && "pt-nav-item--active")} aria-label={`${item.label} navigation`}>
            <SidebarNavContent item={item} active={active} collapsed />
          </button>
        }
      >
        <nav aria-label={`${item.label} sections`}>
          {navigable && <SidebarNavItem item={item} active={item.id === activeNavId} collapsed={false} renderLink={renderLink} onNavigate={navigate} />}
          <ul className="pt-sidebar__list pt-sidebar__popover-list">{children}</ul>
        </nav>
      </Popover>
    );
  }

  return (
    <div className="pt-sidebar__branch" role="group" aria-label={`${item.label}${descendantActive ? ", contains current page" : ""}`} data-active={active || undefined} data-expanded={expanded}>
      <div className="pt-sidebar__branch-head">
        {navigable && <SidebarNavItem item={item} active={item.id === activeNavId} highlighted={descendantActive} collapsed={false} renderLink={renderLink} onNavigate={onNavigate} />}
        <button ref={toggleRef} type="button" className={cx(navigable ? "pt-sidebar__branch-chevron" : "pt-nav-item pt-sidebar__branch-toggle")}
          aria-label={`${expanded ? "Collapse" : "Expand"} ${item.label}`} aria-expanded={expanded} aria-controls={bodyId} onClick={() => setExpanded(!expanded)}>
          {!navigable && <SidebarNavContent item={item} active={active} collapsed={false} />}
          <Icon name="chevron-down" size="xs" className="pt-sidebar__branch-icon" />
        </button>
      </div>
      <ul ref={bodyRef} id={bodyId} className="pt-sidebar__children" hidden={!expanded} aria-label={`${item.label} sections`}>{children}</ul>
    </div>
  );
}

function SidebarNavContent({ item, active, collapsed }: { item: NavItem; active: boolean; collapsed: boolean }) {
  const count = item.count && item.count > 0 ? item.count : undefined;
  return (
    <>
      <Icon name={item.icon} size="nav" className="pt-nav-item__icon" />
      {collapsed ? <VisuallyHidden>{item.label}</VisuallyHidden> : <span className="pt-nav-item__label">{item.label}</span>}
      {count !== undefined && (collapsed ? <VisuallyHidden>, {count}</VisuallyHidden> : <CountBadge count={count} tone={active ? "selected" : "neutral"} className="pt-nav-item__count" />)}
    </>
  );
}

function SidebarNavItem({
  item,
  active,
  highlighted = false,
  collapsed,
  renderLink,
  onNavigate,
}: {
  item: NavItem;
  active: boolean;
  highlighted?: boolean;
  collapsed: boolean;
  renderLink: RenderLink;
  onNavigate?: () => void;
}) {
  const className = cx("pt-nav-item", active && "pt-nav-item--active");
  const ariaCurrent = active ? ("page" as const) : undefined;
  const handleClick = () => {
    item.onSelect?.();
    onNavigate?.();
  };
  const children = <SidebarNavContent item={item} active={active || highlighted} collapsed={collapsed} />;

  const element = item.href ? (
    renderLink({ href: item.href, className, children, "aria-current": ariaCurrent, onClick: handleClick })
  ) : (
    <button type="button" className={className} aria-current={ariaCurrent} onClick={handleClick}>
      {children}
    </button>
  );

  if (collapsed && isValidElement(element)) {
    return (
      <Tooltip content={item.label} side="right">
        {element as ReactElement}
      </Tooltip>
    );
  }
  return <>{element}</>;
}

function CollapseButton({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const button = (
    <button
      type="button"
      className="pt-sidebar__collapse"
      onClick={onToggle}
      aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
    >
      <Icon name={collapsed ? "chevrons-right" : "chevrons-left"} size="md" />
      {!collapsed && (
        <span className="pt-sidebar__collapse-label" aria-hidden="true">
          Collapse
        </span>
      )}
    </button>
  );
  return collapsed ? (
    <Tooltip content="Expand sidebar" side="right">
      {button}
    </Tooltip>
  ) : (
    button
  );
}
