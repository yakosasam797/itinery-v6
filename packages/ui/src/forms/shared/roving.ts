import type { KeyboardEvent } from "react";

/**
 * Internal: arrow-key handling for a radiogroup of buttons (single ChoiceChips,
 * SegmentedControl). Arrow keys move focus AND select, like native radios.
 */
export function radioKeyDown(
  event: KeyboardEvent<HTMLElement>,
  values: string[],
  disabled: boolean[],
  current: string,
  select: (value: string) => void,
) {
  const keys: Record<string, 1 | -1 | "first" | "last"> = {
    ArrowRight: 1,
    ArrowDown: 1,
    ArrowLeft: -1,
    ArrowUp: -1,
    Home: "first",
    End: "last",
  };
  const move = keys[event.key];
  if (move === undefined || values.length === 0) return;
  event.preventDefault();

  const enabled = values.map((_, i) => i).filter((i) => !disabled[i]);
  if (enabled.length === 0) return;
  let target: number;
  if (move === "first") target = enabled[0];
  else if (move === "last") target = enabled[enabled.length - 1];
  else {
    const at = enabled.indexOf(values.indexOf(current));
    target =
      at < 0
        ? enabled[move === 1 ? 0 : enabled.length - 1]
        : enabled[(at + move + enabled.length) % enabled.length];
  }
  select(values[target]);
  const group = event.currentTarget;
  group.querySelectorAll<HTMLElement>("[data-value]")[target]?.focus();
}
