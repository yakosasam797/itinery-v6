import { useEffect, useRef, useState } from "react";
import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";
import { Tooltip } from "../Tooltip/Tooltip";
import { VisuallyHidden } from "../VisuallyHidden/VisuallyHidden";

export interface IdChipProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** The reference to show and copy, e.g. "BK-240913-07". */
  value: string;
  icon?: IconName;
  /** Show the copy button. Default true. */
  copyable?: boolean;
  /** What the reference is, for assistive tech and the copy button, e.g. "Booking reference". */
  label?: string;
}

/** Mono record reference with a copy button. */
export function IdChip({ value, icon = "bookmark", copyable = true, label = "Reference", className, ...rest }: IdChipProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard can be blocked (permissions, insecure context); leave state unchanged. */
    }
  };

  return (
    <span className={cx("pt-id-chip", copyable && "pt-id-chip--copyable", className)} {...rest}>
      <Icon name={icon} size="xs" className="pt-id-chip__icon" />
      <span className="pt-id-chip__value" aria-label={`${label}: ${value}`}>
        {value}
      </span>
      {copyable && (
        <Tooltip content={copied ? "Copied" : `Copy ${label.toLowerCase()}`}>
          <button
            type="button"
            className="pt-id-chip__copy"
            onClick={copy}
            aria-label={`Copy ${label.toLowerCase()} ${value}`}
            data-copied={copied || undefined}
          >
            <Icon name={copied ? "check" : "copy"} size="xs" />
          </button>
        </Tooltip>
      )}
      {copyable && (
        <VisuallyHidden aria-live="polite">{copied ? "Copied" : ""}</VisuallyHidden>
      )}
    </span>
  );
}
