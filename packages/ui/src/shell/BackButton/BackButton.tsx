import type { ButtonHTMLAttributes, Ref } from "react";
import { IconButton } from "../../primitives";
import { cx } from "../../utils/cx";

export interface BackButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label" | "onClick"> {
  onClick: () => void;
  /** Accessible name and tooltip, e.g. "Back to vendors". Default "Back". */
  label?: string;
  ref?: Ref<HTMLButtonElement>;
}

/** 36px bordered chevron-left button left of the breadcrumbs on record/create pages. AppShell renders it from `onBack`. */
export function BackButton({ onClick, label = "Back", className, ...rest }: BackButtonProps) {
  return (
    <IconButton
      icon="chevron-left"
      label={label}
      variant="outline"
      size="md"
      className={cx("pt-back-button", className)}
      onClick={() => onClick()}
      {...rest}
    />
  );
}
