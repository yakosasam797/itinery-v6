import { useEffect, useRef } from "react";
import type { HTMLAttributes, ReactElement, ReactNode } from "react";
import { Icon } from "../../icons";
import { IconButton, Kbd } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Menu, Popover } from "../../overlays";
import { cx } from "../../utils/cx";
import { AccountMenu } from "../AccountMenu/AccountMenu";
import { BackButton } from "../BackButton/BackButton";
import { Breadcrumbs } from "../Breadcrumbs/Breadcrumbs";
import type {
  AppShellAccount,
  AppShellHelp,
  AppShellNotifications,
  AppShellSearch,
  Breadcrumb,
  RenderLink,
} from "../shared/types";

export interface TopbarProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  breadcrumbs: Breadcrumb[];
  renderLink?: RenderLink;
  onBack?: () => void;
  /** Back button name/tooltip. Default "Back". */
  backLabel?: string;
  search?: AppShellSearch;
  help?: AppShellHelp;
  notifications?: AppShellNotifications;
  account: AppShellAccount;
  /** Mobile (< 1000px): the menu button that opens the navigation drawer. */
  onOpenNavigation?: () => void;
  /** Extra controls before help (e.g. `<OpenRecordsSwitcher/>`, which only shows under 1000px). */
  actions?: ReactNode;
}

/** "Ctrl K" → "k"; "⌘ /" → "/". */
function shortcutKey(shortcut: string): string {
  const parts = shortcut.trim().split(/[\s+]+/);
  return (parts[parts.length - 1] ?? "k").toLowerCase();
}

/**
 * Workspace topbar (57px): [menu] [back] breadcrumbs … search · actions · help · notifications (count) · account.
 * Rendered by AppShell; page titles and actions belong in the page (PageHeader), never here.
 */
export function Topbar({
  breadcrumbs,
  renderLink,
  onBack,
  backLabel,
  search,
  help,
  notifications,
  account,
  onOpenNavigation,
  actions,
  className,
  ...rest
}: TopbarProps) {
  const placeholder = search?.placeholder ?? "Search anything";
  const shortcut = search?.shortcut ?? "Ctrl K";

  // Global Ctrl/⌘ + K. Kept in a ref so re-renders do not re-bind the listener.
  const onOpenRef = useRef(search?.onOpen);
  onOpenRef.current = search?.onOpen;
  const hasSearch = Boolean(search);
  const key = shortcutKey(shortcut);
  useEffect(() => {
    if (!hasSearch) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
      if (event.key.toLowerCase() !== key) return;
      event.preventDefault();
      onOpenRef.current?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [hasSearch, key]);

  const unread = notifications?.unread ?? 0;
  const bell: ReactElement | null = notifications ? (
    <IconButton
      icon="bell"
      label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      badge={unread}
      aria-keyshortcuts="G N"
      onClick={notifications.panel ? undefined : notifications.onOpen}
    />
  ) : null;

  return (
    <header className={cx("pt-topbar", className)} {...rest}>
      {onOpenNavigation && (
        <IconButton icon="menu" label="Open navigation" className="pt-topbar__menu" onClick={onOpenNavigation} tooltip={false} />
      )}
      {onBack && <BackButton onClick={onBack} label={backLabel} />}
      <Breadcrumbs items={breadcrumbs} renderLink={renderLink} />

      <div className="pt-topbar__actions">
        {search && (
          <button
            type="button"
            className="pt-topbar__search"
            onClick={search.onOpen}
            aria-label={placeholder}
            aria-keyshortcuts={`Control+${key.toUpperCase()} Meta+${key.toUpperCase()}`}
          >
            <Icon name="search" size="md" className="pt-topbar__search-icon" />
            <span className="pt-topbar__search-text" aria-hidden="true">
              {placeholder}
            </span>
            <Kbd className="pt-topbar__search-kbd" aria-hidden="true">
              {shortcut}
            </Kbd>
          </button>
        )}
        {actions}
        {help &&
          (help.menu ? (
            <Menu align="end" items={help.menu} aria-label="Help" trigger={<IconButton icon="help" label="Help" className="pt-topbar__help" />} />
          ) : (
            <IconButton icon="help" label="Help" onClick={help.onOpen} className="pt-topbar__help" />
          ))}
        {notifications && bell &&
          (notifications.panel ? (
            <Popover
              trigger={bell}
              title="Notifications"
              width="lg"
              align="end"
              className="pt-notifications-popover"
              onOpenChange={(open) => {
                if (open) notifications.onOpen();
              }}
            >
              {notifications.panel}
            </Popover>
          ) : (
            bell
          ))}
        <AccountMenu
          name={account.name}
          email={account.email}
          avatarSrc={account.avatarSrc}
          subtitle={account.subtitle}
          meta={account.meta}
          items={account.menu}
          theme={account.theme}
          onShortcuts={account.onShortcuts}
        />
        {notifications && <VisuallyHidden aria-live="polite">{unread > 0 ? `${unread} unread notifications` : ""}</VisuallyHidden>}
      </div>
    </header>
  );
}
