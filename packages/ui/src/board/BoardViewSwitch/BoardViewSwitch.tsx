import { SegmentedControl } from "../../forms";
import type { SegmentedControlProps } from "../../forms";

export type BoardView = "board" | "list";

export interface BoardViewSwitchProps extends Omit<SegmentedControlProps, "options" | "value" | "onValueChange" | "aria-label" | "size"> {
  /** Default toolbar matches the current 36px search-field contract; sm/md remain available. */
  size?: SegmentedControlProps["size"];
  value: BoardView;
  onValueChange: (value: BoardView) => void;
  /** Accessible name. Default "View". */
  "aria-label"?: string;
}

const OPTIONS = [
  { value: "board", label: "Board", icon: "board" },
  { value: "list", label: "List", icon: "list" },
] as const;

/** Board | List switch for the ListToolbar `actions` slot: the same filtered records as a KanbanBoard or a DataTable. */
export function BoardViewSwitch({ value, onValueChange, "aria-label": ariaLabel = "View", size = "toolbar", ...rest }: BoardViewSwitchProps) {
  return (
    <SegmentedControl
      size={size}
      aria-label={ariaLabel}
      options={OPTIONS.map((o) => ({ ...o }))}
      value={value}
      onValueChange={(v) => onValueChange(v as BoardView)}
      {...rest}
    />
  );
}
