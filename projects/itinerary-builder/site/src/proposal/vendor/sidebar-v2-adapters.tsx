import type { ReactNode } from "react";
import * as Pop from "@radix-ui/react-popover";
import {
  IconButton,
  Menu,
  Meter,
  Tooltip,
  type IconName,
  type MenuItem,
} from "../../../../src/index";
export const V2Tooltip = ({
  content,
  children,
}: {
  content: ReactNode;
  children: ReactNode;
}) => <Tooltip content={content}>{children}</Tooltip>;
export const V2Hidden = ({
  children,
  ...props
}: {
  children: ReactNode;
  id?: string;
}) => (
  <span className="pt-visually-hidden" {...props}>
    {children}
  </span>
);
export const V2CountBadge = ({
  count,
  className,
  tone,
}: {
  count: number;
  className?: string;
  tone?: string;
}) => (
  <span
    className={`pt-count-badge pt-count-badge--${tone || "neutral"} ${className || ""}`}
  >
    {count}
  </span>
);
export const V2IconButton = ({
  icon,
  label,
  variant,
  size,
  className,
  onClick,
}: {
  icon: IconName;
  label: string;
  variant?: string;
  size?: string;
  className?: string;
  onClick?: () => void;
}) => (
  <IconButton
    icon={icon}
    aria-label={label}
    className={className}
    variant={variant === "primary" ? "primary" : "ghost"}
    size={size === "xs" ? "xs" : "sm"}
    onClick={onClick}
  />
);
export const V2Menu = ({
  trigger,
  items,
}: {
  trigger: ReactNode;
  items: MenuItem[];
}) => <Menu label="Workspaces" trigger={trigger} items={items} />;
export const V2Meter = ({
  value,
  max,
  className,
  ...props
}: {
  value: number;
  max: number;
  className?: string;
  "aria-label"?: string;
  "aria-valuetext"?: string;
}) => (
  <span className={className}>
    <Meter
      value={value}
      max={max}
      label={props["aria-label"] || "Credits"}
      valueText={props["aria-valuetext"]}
    />
  </span>
);
export function V2Popover({
  trigger,
  children,
  open,
  onOpenChange,
  side = "right",
  align = "start",
  title,
}: {
  trigger: ReactNode;
  children: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side?: "right" | "left" | "top" | "bottom";
  align?: "start" | "center" | "end";
  title?: string;
}) {
  return (
    <Pop.Root open={open} onOpenChange={onOpenChange}>
      <Pop.Trigger asChild>{trigger}</Pop.Trigger>
      <Pop.Portal>
        <Pop.Content
          className="pt-popover pf-native-sidebar"
          side={side}
          align={align}
          sideOffset={8}
          aria-label={title}
        >
          {children}
        </Pop.Content>
      </Pop.Portal>
    </Pop.Root>
  );
}
