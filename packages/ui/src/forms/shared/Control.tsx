import type { MouseEvent, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

/** Internal: the 38px input box shared by every text-like form control. */
export interface ControlProps {
  size?: "md" | "sm";
  leadingIcon?: IconName;
  prefix?: ReactNode;
  suffix?: ReactNode;
  invalid?: boolean;
  disabled?: boolean;
  readOnly?: boolean;
  mono?: boolean;
  align?: "start" | "end";
  multiline?: boolean;
  className?: string;
  children: ReactNode;
}

export function Control({
  size = "md",
  leadingIcon,
  prefix,
  suffix,
  invalid,
  disabled,
  readOnly,
  mono,
  align,
  multiline,
  className,
  children,
}: ControlProps) {
  // Clicking the padding, icon or affix focuses the input instead of doing nothing.
  const focusInput = (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    if (target.closest("input, textarea, button, select, a")) return;
    const input = event.currentTarget.querySelector<HTMLElement>(".pt-control__input");
    if (input && !disabled) {
      event.preventDefault();
      input.focus();
    }
  };

  return (
    <div
      className={cx("pt-control", `pt-control--${size}`, multiline && "pt-control--multiline", className)}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
      data-readonly={readOnly || undefined}
      data-mono={mono || undefined}
      data-align={align === "end" ? "end" : undefined}
      onMouseDown={focusInput}
    >
      {leadingIcon ? <Icon name={leadingIcon} size="md" className="pt-control__icon" /> : null}
      {prefix !== undefined && prefix !== null ? <span className="pt-control__affix">{prefix}</span> : null}
      {children}
      {suffix !== undefined && suffix !== null ? <span className="pt-control__affix pt-control__affix--end">{suffix}</span> : null}
    </div>
  );
}
