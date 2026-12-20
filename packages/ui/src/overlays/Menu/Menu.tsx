import { useId } from "react";
import type { ReactElement, ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export interface MenuActionItem {
  type?: "item";
  id: string;
  label: string;
  icon?: IconName;
  /** Second line (12px). Any description switches the menu to the rich (account-style) row. */
  description?: string;
  /** Display-only hint, e.g. "Ctrl E". Wire the actual shortcut yourself. */
  shortcut?: string;
  /** Opens another page or panel: shows a trailing chevron (account-style rows). */
  navigates?: boolean;
  /** Red text and icon; always moved to a final group after a separator. */
  destructive?: boolean;
  disabled?: boolean;
  onSelect: () => void;
}

/** A toggle row with a check indicator ("Show archived", column visibility). */
export interface MenuCheckboxItem {
  type: "checkbox";
  id: string;
  label: string;
  icon?: IconName;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** Keep the menu open after toggling (several toggles in a row). Default false. */
  keepOpen?: boolean;
}

export interface MenuRadioOption {
  value: string;
  label: string;
  icon?: IconName;
  description?: string;
  disabled?: boolean;
}

/** One-of-many choice inside a menu ("Sort by", "Order", workspace switcher). The checked row shows a check. */
export interface MenuRadioGroup {
  type: "radio-group";
  id: string;
  /** Overline label above the options; also the group's accessible name. */
  label?: string;
  value: string;
  onValueChange: (value: string) => void;
  items: MenuRadioOption[];
  /** Keep the menu open after choosing. Default false. */
  keepOpen?: boolean;
}

export type MenuItem =
  | MenuActionItem
  | MenuCheckboxItem
  | MenuRadioGroup
  | { type: "separator"; id: string }
  | { type: "label"; id: string; label: string };

/** sm: min 180px, grows with content (row actions) · md: 360px (account-style menus with descriptions). */
export type MenuWidth = "sm" | "md";

export interface MenuProps {
  /** The trigger. A single element that accepts a ref (IconButton "more-vertical", Button, avatar button). */
  trigger: ReactElement;
  items: MenuItem[];
  /**
   * Non-interactive block above the items, e.g. the account identity (avatar, name, email).
   * Not focusable and skipped by arrow keys; keep actions out of it.
   */
  header?: ReactNode;
  /**
   * Block below the items, divided by a hairline. Anything focusable in it must be a Radix menu item so arrow
   * keys reach it (AccountMenu builds its Theme and Shortcuts row this way). Not for product content.
   */
  footer?: ReactNode;
  align?: "start" | "end";
  side?: "top" | "right" | "bottom" | "left";
  width?: MenuWidth;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Accessible name for the menu when the trigger's label is not enough. */
  "aria-label"?: string;
  /** Placement class for the floating menu (layout only). */
  className?: string;
}

const isAction = (item: MenuItem): item is MenuActionItem => item.type === undefined || item.type === "item";

/**
 * Orders items for display: non-destructive items keep their order; destructive items are
 * moved to the end behind an automatic separator. Leading/trailing/double separators and
 * labels with no items after them are dropped.
 */
export function arrangeMenuItems(items: MenuItem[]): MenuItem[] {
  const regular: MenuItem[] = [];
  const destructive: MenuItem[] = [];
  for (const item of items) (isAction(item) && item.destructive ? destructive : regular).push(item);

  const ordered = destructive.length
    ? [...regular, { type: "separator", id: "pt-menu-destructive-separator" } as MenuItem, ...destructive]
    : regular;

  const out: MenuItem[] = [];
  for (const item of ordered) {
    if (item.type === "separator") {
      const last = out[out.length - 1];
      if (!last || last.type === "separator") continue;
      if (last.type === "label") out.pop();
      if (out.length && out[out.length - 1].type !== "separator") out.push(item);
      continue;
    }
    out.push(item);
  }
  while (out.length && (out[out.length - 1].type === "separator" || out[out.length - 1].type === "label")) out.pop();
  return out;
}

const hasDescription = (item: MenuItem): boolean => {
  if (isAction(item) || item.type === "checkbox") return Boolean(item.description);
  if (item.type === "radio-group") return item.items.some((option) => Boolean(option.description));
  return false;
};

/**
 * Action menu (kebab, "More", account). Items are data, so anatomy stays consistent.
 * Checkbox items and radio groups show a leading check column; when a menu has any,
 * plain rows without an icon get an empty column so labels stay aligned.
 */
export function Menu({
  trigger,
  items,
  header,
  footer,
  align = "end",
  side = "bottom",
  width = "sm",
  open,
  onOpenChange,
  className,
  "aria-label": ariaLabel,
}: MenuProps) {
  const baseId = useId();
  const arranged = arrangeMenuItems(items);
  const rich = arranged.some(hasDescription);
  const checkable = arranged.some((item) => item.type === "checkbox" || item.type === "radio-group");

  const text = (label: string, description?: string) => (
    <span className="pt-menu__text">
      <span className="pt-menu__title">{label}</span>
      {description && <span className="pt-menu__description">{description}</span>}
    </span>
  );
  const check = (
    <span className="pt-menu__check" aria-hidden="true">
      <DropdownMenu.ItemIndicator>
        <Icon name="check" size="md" />
      </DropdownMenu.ItemIndicator>
    </span>
  );
  const keepOpenIf = (keepOpen: boolean | undefined) => (event: Event) => {
    if (keepOpen) event.preventDefault();
  };

  return (
    <DropdownMenu.Root open={open} onOpenChange={onOpenChange}>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align={align}
          side={side}
          sideOffset={6}
          collisionPadding={12}
          loop
          // Radix names the menu by its trigger (aria-labelledby); an explicit label must replace that.
          {...(ariaLabel ? { "aria-label": ariaLabel, "aria-labelledby": undefined } : {})}
          className={cx("pt-menu", `pt-menu--${width}`, rich && "pt-menu--rich", checkable && "pt-menu--checkable", className)}
        >
          {header != null && header !== false && <div className="pt-menu__header">{header}</div>}
          {arranged.map((item) => {
            if (item.type === "separator") {
              return <DropdownMenu.Separator key={item.id} className="pt-menu__separator" />;
            }
            if (item.type === "label") {
              return (
                <DropdownMenu.Label key={item.id} className="pt-menu__label">
                  {item.label}
                </DropdownMenu.Label>
              );
            }
            if (item.type === "checkbox") {
              return (
                <DropdownMenu.CheckboxItem
                  key={item.id}
                  checked={item.checked}
                  onCheckedChange={(checked) => item.onCheckedChange(checked === true)}
                  onSelect={keepOpenIf(item.keepOpen)}
                  disabled={item.disabled}
                  className="pt-menu__item pt-menu__item--checkable"
                >
                  {check}
                  {item.icon && <Icon name={item.icon} size="md" className="pt-menu__icon" />}
                  {text(item.label, item.description)}
                </DropdownMenu.CheckboxItem>
              );
            }
            if (item.type === "radio-group") {
              const labelId = `${baseId}-${item.id}-label`;
              return (
                <DropdownMenu.Group key={item.id} aria-labelledby={item.label ? labelId : undefined}>
                  {item.label && (
                    <DropdownMenu.Label id={labelId} className="pt-menu__label">
                      {item.label}
                    </DropdownMenu.Label>
                  )}
                  <DropdownMenu.RadioGroup value={item.value} onValueChange={item.onValueChange}>
                    {item.items.map((option) => (
                      <DropdownMenu.RadioItem
                        key={option.value}
                        value={option.value}
                        disabled={option.disabled}
                        onSelect={keepOpenIf(item.keepOpen)}
                        className="pt-menu__item pt-menu__item--checkable"
                      >
                        {check}
                        {option.icon && <Icon name={option.icon} size="md" className="pt-menu__icon" />}
                        {text(option.label, option.description)}
                      </DropdownMenu.RadioItem>
                    ))}
                  </DropdownMenu.RadioGroup>
                </DropdownMenu.Group>
              );
            }
            return (
              <DropdownMenu.Item
                key={item.id}
                disabled={item.disabled}
                onSelect={() => item.onSelect()}
                className={cx("pt-menu__item", item.destructive && "pt-menu__item--destructive")}
                data-destructive={item.destructive || undefined}
              >
                {item.icon ? (
                  <Icon name={item.icon} size="md" className="pt-menu__icon" />
                ) : checkable ? (
                  <span className="pt-menu__check" aria-hidden="true" />
                ) : null}
                {text(item.label, item.description)}
                {item.shortcut && <span className="pt-menu__shortcut">{item.shortcut}</span>}
                {item.navigates && !item.destructive && (
                  <Icon name="chevron-right" size="sm" className="pt-menu__chevron" />
                )}
              </DropdownMenu.Item>
            );
          })}
          {footer != null && footer !== false && <div className="pt-menu__footer">{footer}</div>}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
