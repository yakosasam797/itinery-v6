import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export type KbdProps = HTMLAttributes<HTMLElement>;

/** Keyboard key or shortcut hint, e.g. <Kbd>Ctrl K</Kbd>. */
export function Kbd({ className, ...rest }: KbdProps) {
  return <kbd className={cx("pt-kbd", className)} {...rest} />;
}
