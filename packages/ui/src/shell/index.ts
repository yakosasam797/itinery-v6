// Barrel for the shell area. Owned by the shell area.
export { AppShell } from "./AppShell/AppShell";
export type { AppShellProps } from "./AppShell/AppShell";
export type {
  NavItem,
  NavGroup,
  Breadcrumb,
  RenderLink,
  RenderLinkProps,
  AppShellNotes,
  AppShellCredits,
  AppShellSearch,
  AppShellNotifications,
  AppShellHelp,
  AppShellAccount,
} from "./shared/types";
export { Sidebar } from "./Sidebar/Sidebar";
export { OpenRecordsList, OpenRecordsSwitcher } from "./OpenRecordsList/OpenRecordsList";
export type { OpenRecord, OpenRecordsListProps, OpenRecordsSwitcherProps } from "./OpenRecordsList/OpenRecordsList";
export type { SidebarProps, SidebarNotes, SidebarCredits } from "./Sidebar/Sidebar";
export { Topbar } from "./Topbar/Topbar";
export type { TopbarProps } from "./Topbar/Topbar";
export { Breadcrumbs } from "./Breadcrumbs/Breadcrumbs";
export type { BreadcrumbsProps } from "./Breadcrumbs/Breadcrumbs";
export { BackButton } from "./BackButton/BackButton";
export type { BackButtonProps } from "./BackButton/BackButton";
export { NotesStrip } from "./NotesStrip/NotesStrip";
export type { NotesStripProps } from "./NotesStrip/NotesStrip";
export { NotesPanel } from "./NotesPanel/NotesPanel";
export type { NotesPanelProps, Note, NoteLinkedRecord } from "./NotesPanel/NotesPanel";
export { CreditsMeter } from "./CreditsMeter/CreditsMeter";
export type { CreditsMeterProps } from "./CreditsMeter/CreditsMeter";
export { AccountMenu } from "./AccountMenu/AccountMenu";
export type { AccountMenuProps, AccountTheme } from "./AccountMenu/AccountMenu";
export { NotificationsPanel } from "./NotificationsPanel/NotificationsPanel";
export { NotificationsDrawer, NotificationRow } from "./NotificationsDrawer/NotificationsDrawer";
export type { NotificationsDrawerProps, NotificationRowProps, NotificationRowData, NotificationEntry, NotificationGroup, NotificationsTab } from "./NotificationsDrawer/NotificationsDrawer";
export type { NotificationsPanelProps, NotificationItem, NotificationFilter } from "./NotificationsPanel/NotificationsPanel";
export { TabBar } from "./TabBar/TabBar";
export type { TabBarProps, TabBarItem, TabBarVariant } from "./TabBar/TabBar";
export { Pagination, paginationSlots } from "./Pagination/Pagination";
export type { PaginationProps, PageSlot } from "./Pagination/Pagination";
