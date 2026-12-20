import type { ReactElement, ReactNode } from "react";
import { Tooltip as RadixTooltip } from "radix-ui";
import { cx } from "../../utils/cx";

export type TooltipSide = "top" | "right" | "bottom" | "left";

export interface TooltipProps {
  /** Short supplementary text. Never put essential information only in a tooltip. */
  content: ReactNode;
  side?: TooltipSide;
  /** The trigger. Must be a single focusable element that accepts a ref (e.g. Button, IconButton). */
  children: ReactElement;
  /** Delay before showing, in ms. */
  delayDuration?: number;
  /** Controlled open state (rarely needed). */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  className?: string;
}

/**
 * Dark hover/focus tooltip. Carries its own Radix provider so it works without app
 * setup; nested providers are harmless.
 */
export function Tooltip({
  content,
  side = "top",
  children,
  delayDuration = 300,
  open,
  onOpenChange,
  className,
}: TooltipProps) {
  if (content == null || content === "") return children;
  return (
    <RadixTooltip.Provider delayDuration={delayDuration} skipDelayDuration={200}>
      <RadixTooltip.Root open={open} onOpenChange={onOpenChange}>
        <RadixTooltip.Trigger asChild>{children}</RadixTooltip.Trigger>
        <RadixTooltip.Portal>
          <RadixTooltip.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className={cx("pt-tooltip", className)}
          >
            {content}
          </RadixTooltip.Content>
        </RadixTooltip.Portal>
      </RadixTooltip.Root>
    </RadixTooltip.Provider>
  );
}
