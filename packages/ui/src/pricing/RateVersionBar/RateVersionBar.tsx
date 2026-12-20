import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { Button } from "../../primitives";
import { Menu } from "../../overlays";
import { StatusBadge, statusMeta } from "../../domain";
import { cx } from "../../utils/cx";
import { pricingFormatters } from "../format";

export interface RateVersion {
  id: string;
  /** Short version label, e.g. "v4". */
  label: string;
  /** rateCard status key: draft, scheduled, published, expired, archived. */
  status: string;
  /** Civil date or instant of the last publish/edit. */
  at?: string;
  /** One-line change summary, e.g. "Peak +6%". */
  note?: string;
}

export interface RateVersionBarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onChange"> {
  /** Newest first. */
  versions: RateVersion[];
  /** Id of the version shown. */
  value: string;
  onValueChange: (id: string) => void;
  /** Unsaved changed cells in the draft; > 0 shows "3 unsaved changes". */
  changes?: number;
  /** Validation counts from `validateRateMatrix`. */
  issues?: { errors: number; warnings: number };
  /** Omit when the page header already carries Publish (RecordHeader in edit mode). */
  onPublish?: () => void;
  /** Disabled while there are errors or nothing changed. */
  publishDisabled?: boolean;
  /** Shows "Discard changes" when there are changes. */
  onDiscard?: () => void;
}

function when(at: string | undefined): string {
  if (!at) return "";
  try {
    return pricingFormatters().date(at);
  } catch {
    return at;
  }
}

const plural = (n: number, one: string, other: string) => `${pricingFormatters().number(n)} ${n === 1 ? one : other}`;

/**
 * Version switcher and publish state for a versioned rate card: version menu, StatusBadge
 * (rateCard), what changed / how many issues, then Discard + Publish. Sits above the RateMatrix.
 */
export function RateVersionBar({
  versions,
  value,
  onValueChange,
  changes = 0,
  issues,
  onPublish,
  publishDisabled,
  onDiscard,
  className,
  ...rest
}: RateVersionBarProps) {
  const current = versions.find((v) => v.id === value) ?? versions[0];
  if (!current) return null;
  const latestPublished = versions.find((v) => v.status === "published");
  const errors = issues?.errors ?? 0;
  const warnings = issues?.warnings ?? 0;

  const summary = changes > 0
    ? plural(changes, "unsaved change", "unsaved changes")
    : [statusMeta("rateCard", current.status).label + (current.at ? ` ${when(current.at)}` : ""), current.note].filter(Boolean).join(" · ");
  const superseded = current.status !== "draft" && latestPublished && latestPublished.id !== current.id && current.status !== "scheduled";

  return (
    <div className={cx("pt-rate-version-bar", className)} role="group" aria-label="Rate card version" {...rest}>
      <div className="pt-rate-version-bar__start">
        <Menu
          aria-label="Versions"
          width="md"
          align="start"
          trigger={
            <Button size="sm" leadingIcon="history" trailingIcon="chevron-down" aria-label={`Version ${current.label}, change version`}>
              Version {current.label}
            </Button>
          }
          items={[
            {
              type: "radio-group",
              id: "versions",
              label: "Versions",
              value: current.id,
              onValueChange,
              items: versions.map((v) => ({
                value: v.id,
                label: `${v.label} · ${statusMeta("rateCard", v.status).label}`,
                description: [when(v.at), v.note].filter(Boolean).join(" · ") || undefined,
              })),
            },
          ]}
        />
        <StatusBadge domain="rateCard" status={current.status} size="sm" />
        <span className="pt-rate-version-bar__summary" aria-live="polite">
          {summary}
          {superseded && <span className="pt-rate-version-bar__muted"> · Superseded by {latestPublished.label}</span>}
        </span>
        {errors > 0 && (
          <span className="pt-rate-version-bar__issue" data-level="error">
            <Icon name="alert-circle" size="sm" />
            {plural(errors, "error", "errors")}
          </span>
        )}
        {warnings > 0 && (
          <span className="pt-rate-version-bar__issue" data-level="warning">
            <Icon name="alert-triangle" size="sm" />
            {plural(warnings, "warning", "warnings")}
          </span>
        )}
      </div>
      {((onDiscard && changes > 0) || onPublish) && (
        <div className="pt-rate-version-bar__actions">
          {onDiscard && changes > 0 && (
            <Button size="sm" variant="ghost" leadingIcon="rotate-ccw" onClick={onDiscard}>
              Discard changes
            </Button>
          )}
          {onPublish && (
            <Button size="sm" variant="primary" leadingIcon="send" onClick={onPublish} disabled={publishDisabled}>
              Publish
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
