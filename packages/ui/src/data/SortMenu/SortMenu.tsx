import { DropdownMenu } from "radix-ui";
import { Icon } from "../../icons";
import { Button } from "../../primitives";
import { cx } from "../../utils/cx";
import type { SortDirection, SortValue } from "../types";

export interface SortOption {
  value: string;
  label: string;
}

export interface SortMenuProps {
  options: SortOption[];
  value: SortValue;
  onValueChange: (value: SortValue) => void;
  /** Direction labels. Default "Ascending" / "Descending"; e.g. { asc: "Oldest first", desc: "Newest first" }. */
  directionLabels?: Record<SortDirection, string>;
  /** Placement class for the trigger (layout only). */
  className?: string;
}

const DIRECTIONS: SortDirection[] = ["asc", "desc"];
const DEFAULT_DIRECTION_LABELS: Record<SortDirection, string> = { asc: "Ascending", desc: "Descending" };

/**
 * "Sort: Name" trigger (36px) with a menu of fields and a direction choice. Both are
 * radio items (checked state announced). Share the menu surface styles with Menu.
 */
export function SortMenu({ options, value, onValueChange, directionLabels = DEFAULT_DIRECTION_LABELS, className }: SortMenuProps) {
  const current = options.find((option) => option.value === value.by);
  const item = (key: string, label: string) => (
    <DropdownMenu.RadioItem key={key} value={key} className="pt-menu__item pt-sort-menu__item">
      <span className="pt-sort-menu__check">
        <DropdownMenu.ItemIndicator>
          <Icon name="check" size="md" />
        </DropdownMenu.ItemIndicator>
      </span>
      <span className="pt-menu__text">
        <span className="pt-menu__title">{label}</span>
      </span>
    </DropdownMenu.RadioItem>
  );

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <Button variant="secondary" size="md" leadingIcon="arrow-up-down" className={cx("pt-sort-menu__trigger", className)}>
          <span className="pt-sort-menu__prefix">Sort: </span>
          <span className="pt-sort-menu__field">{current?.label ?? "None"}</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={6} collisionPadding={12} loop className="pt-menu pt-menu--sm pt-sort-menu">
          <DropdownMenu.Label className="pt-menu__label">Sort by</DropdownMenu.Label>
          <DropdownMenu.RadioGroup value={value.by} onValueChange={(by) => onValueChange({ ...value, by })}>
            {options.map((option) => item(option.value, option.label))}
          </DropdownMenu.RadioGroup>
          <DropdownMenu.Separator className="pt-menu__separator" />
          <DropdownMenu.Label className="pt-menu__label">Order</DropdownMenu.Label>
          <DropdownMenu.RadioGroup
            value={value.direction}
            onValueChange={(direction) => onValueChange({ ...value, direction: direction as SortDirection })}
          >
            {DIRECTIONS.map((direction) => item(direction, directionLabels[direction]))}
          </DropdownMenu.RadioGroup>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
