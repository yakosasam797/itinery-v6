import type { ButtonHTMLAttributes, Ref } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";
import { Spinner } from "../Spinner/Spinner";

/**
 * primary = teal fill (one per view region); brand = teal outline (secondary work
 * actions: Import, Export, Open, Filters); secondary = neutral outline;
 * ghost = transparent; danger = red fill; link = inline teal text.
 */
export type ButtonVariant = "primary" | "brand" | "secondary" | "tertiary" | "ghost" | "danger" | "link";
/** xs 28px, sm 32px (default), md 36px (toolbar), input 38px (beside form inputs/selects). */
export type ButtonSize = "xs" | "sm" | "md" | "input";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  leadingIcon?: IconName;
  trailingIcon?: IconName;
  /** Shows a spinner, sets aria-busy and disables the button. */
  loading?: boolean;
  /** Stretch to the container width (layout only). */
  fullWidth?: boolean;
  type?: "button" | "submit" | "reset";
  ref?: Ref<HTMLButtonElement>;
}

/** Text button. For icon-only controls use `IconButton`. */
export function Button({
  variant = "secondary",
  size = "sm",
  leadingIcon,
  trailingIcon,
  loading = false,
  fullWidth = false,
  type = "button",
  disabled,
  className,
  children,
  ...rest
}: ButtonProps) {
  const iconSize = size === "md" || size === "input" ? "md" : "sm";
  return (
    <button
      type={type}
      className={cx(
        "pt-button",
        `pt-button--${variant}`,
        variant !== "link" && `pt-button--${size}`,
        fullWidth && "pt-button--full",
        className,
      )}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-loading={loading || undefined}
      {...rest}
    >
      {loading ? (
        <Spinner size={iconSize} />
      ) : (
        leadingIcon && <Icon name={leadingIcon} size={iconSize} />
      )}
      {children != null && <span className="pt-button__label">{children}</span>}
      {trailingIcon && <Icon name={trailingIcon} size={iconSize} />}
    </button>
  );
}
