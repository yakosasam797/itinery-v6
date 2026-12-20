import type { HTMLAttributes } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { IconButton, Meter, Tooltip } from "../../primitives";
import { cx } from "../../utils/cx";
import { useShell } from "../shared/types";

export interface CreditsMeterProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  used: number;
  total: number;
  /** Shows the primary plus icon upgrade control beside the percentage and usage bar. */
  onUpgrade?: () => void;
  /** Icon-only rail version. Defaults to the AppShell's collapsed state. */
  collapsed?: boolean;
}

const formatters = createFormatters();

/** Sidebar footer credit usage: clamped percentage, usage bar and plus icon upgrade control. AppShell renders it from `credits`. */
export function CreditsMeter({ used, total, onUpgrade, collapsed, className, ...rest }: CreditsMeterProps) {
  const shell = useShell();
  const isCollapsed = collapsed ?? shell?.collapsed ?? false;
  const percentage = total > 0 ? Math.min(100, Math.max(0, Math.round((used / total) * 100))) : 0;
  const valueText = `${formatters.number(percentage)}%`;
  const spoken = `${formatters.number(used)} of ${formatters.number(total)} credits used`;

  if (isCollapsed) {
    return (
      <div className={cx("pt-credits", "pt-credits--collapsed", className)} {...rest}>
        <Tooltip content={`Credits ${valueText}`} side="right">
          <span className="pt-credits__icon" tabIndex={0} role="img" aria-label={spoken}>
            <Icon name="credits" size="sm" />
          </span>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className={cx("pt-credits", className)} {...rest}>
      <span className="pt-credits__icon" aria-hidden="true">
        <Icon name="credits" size="sm" />
      </span>
      <div className="pt-credits__info">
        <span className="pt-credits__value" aria-hidden="true">
          Credits {valueText}
        </span>
        <Meter value={percentage} max={100} tone={percentage >= 100 ? "danger" : percentage >= 90 ? "warning" : "accent"} className="pt-credits__meter" aria-label="Credits used" aria-valuetext={spoken} />
      </div>
      {onUpgrade && (
        <IconButton variant="primary" size="sm" icon="plus" label="Upgrade credits" onClick={onUpgrade} className="pt-credits__upgrade" />
      )}
    </div>
  );
}
