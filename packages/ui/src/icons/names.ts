/**
 * The closed Paryatech icon set. Components and products refer to icons ONLY by
 * these names (never by importing an icon library). Adding a name is a design
 * decision: add it here, draw it in registry.tsx, and describe it in catalog.json.
 */
export const ICON_NAMES = [
  // Navigation / modules
  "home", "inbox", "news", "tasks", "queries", "packages", "bookings", "customers", "vendors",
  "finance", "team", "automations", "reports", "settings", "help", "bell", "notes", "credits",
  // Chevrons / arrows
  "chevron-left", "chevron-right", "chevron-down", "chevron-up", "chevrons-left", "chevrons-right",
  "arrow-left", "arrow-right", "arrow-up", "arrow-down", "arrow-up-down", "brand-caret", "external-link",
  // Actions
  "plus", "minus", "x", "check", "check-double", "search", "filter", "sort", "columns", "sliders",
  "more-vertical", "more-horizontal", "pencil", "trash", "copy", "download", "upload", "import", "export",
  "refresh", "rotate-ccw", "eye", "eye-off", "link", "send", "paperclip", "print", "share", "archive",
  "duplicate", "grip", "menu", "logout", "lock", "unlock", "star", "pin", "sparkles", "zap",
  // Layout / data
  "layout-grid", "list", "board", "table", "calendar", "calendar-check", "clock", "history", "map-pin", "globe", "map",
  "route", "bookmark", "tag", "hash", "chart", "trending-up", "trending-down",
  // Files / comms
  "file", "file-text", "file-plus", "file-check", "image", "camera", "mail", "phone", "message", "whatsapp",
  "at-sign", "megaphone",
  // People / orgs
  "user", "user-circle", "users", "user-plus", "building", "store", "briefcase", "shield", "shield-check",
  "devices", "id-card", "passport", "handshake", "fingerprint", "cake", "heart",
  // Finance
  "wallet", "credit-card", "receipt", "rupee", "landmark", "hand-coins", "percent", "invoice",
  // Status / feedback
  "info", "alert-triangle", "alert-circle", "check-circle", "x-circle", "circle-dashed", "ban", "loader",
  // Travel domain
  "bed", "hotel", "car", "bus", "van", "plane", "plane-takeoff", "train", "ship", "compass", "ticket",
  "utensils", "package-plus", "luggage", "mountain", "sun", "flag", "warehouse", "map-pinned",
  "cloud", "cloud-sun", "cloud-rain", "cloud-lightning", "snowflake", "haze",
] as const;

export type IconName = (typeof ICON_NAMES)[number];

export function isIconName(value: string): value is IconName {
  return (ICON_NAMES as readonly string[]).includes(value);
}

export type IconCategory =
  | "navigation" | "arrows" | "actions" | "layout" | "files" | "people" | "finance" | "status" | "travel";

/** Human labels for icon categories (catalogue, gallery). */
export const ICON_CATEGORY_LABELS: Record<IconCategory, string> = {
  navigation: "Navigation / modules",
  arrows: "Chevrons / arrows",
  actions: "Actions",
  layout: "Layout / data",
  files: "Files / comms",
  people: "People / orgs",
  finance: "Finance",
  status: "Status / feedback",
  travel: "Travel domain",
};

/** Every icon name grouped by category. Each name appears in exactly one category (tested). */
export const ICON_CATEGORIES: Record<IconCategory, readonly IconName[]> = {
  navigation: ["home", "inbox", "news", "tasks", "queries", "packages", "bookings", "customers", "vendors",
    "finance", "team", "automations", "reports", "settings", "help", "bell", "notes", "credits"],
  arrows: ["chevron-left", "chevron-right", "chevron-down", "chevron-up", "chevrons-left", "chevrons-right",
    "arrow-left", "arrow-right", "arrow-up", "arrow-down", "arrow-up-down", "brand-caret", "external-link"],
  actions: ["plus", "minus", "x", "check", "check-double", "search", "filter", "sort", "columns", "sliders",
    "more-vertical", "more-horizontal", "pencil", "trash", "copy", "download", "upload", "import", "export",
    "refresh", "rotate-ccw", "eye", "eye-off", "link", "send", "paperclip", "print", "share", "archive",
    "duplicate", "grip", "menu", "logout", "lock", "unlock", "star", "pin", "sparkles", "zap"],
  layout: ["layout-grid", "list", "board", "table", "calendar", "calendar-check", "clock", "history", "map-pin", "globe", "map",
    "route", "bookmark", "tag", "hash", "chart", "trending-up", "trending-down"],
  files: ["file", "file-text", "file-plus", "file-check", "image", "camera", "mail", "phone", "message", "whatsapp",
    "at-sign", "megaphone"],
  people: ["user", "user-circle", "users", "user-plus", "building", "store", "briefcase", "shield", "shield-check",
    "devices", "id-card", "passport", "handshake", "fingerprint", "cake", "heart"],
  finance: ["wallet", "credit-card", "receipt", "rupee", "landmark", "hand-coins", "percent", "invoice"],
  status: ["info", "alert-triangle", "alert-circle", "check-circle", "x-circle", "circle-dashed", "ban", "loader"],
  travel: ["bed", "hotel", "car", "bus", "van", "plane", "plane-takeoff", "train", "ship", "compass", "ticket",
    "utensils", "package-plus", "luggage", "mountain", "sun", "flag", "warehouse", "map-pinned",
    "cloud", "cloud-sun", "cloud-rain", "cloud-lightning", "snowflake", "haze"],
};
