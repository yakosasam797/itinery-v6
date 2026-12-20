import type { InputHTMLAttributes, KeyboardEvent, Ref } from "react";
import { useEffect, useRef } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Kbd } from "../../primitives";
import { cx } from "../../utils/cx";

export interface SearchFieldProps
  extends Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "size" | "onChange" | "placeholder"> {
  value: string;
  onValueChange: (value: string) => void;
  /** Also the accessible name (no visible label), e.g. "Search vendors". */
  placeholder: string;
  /** Shortcut hint shown while empty, e.g. "Ctrl K". Defaults to "/" and binds focus; other hints are display only. An empty string opts out. */
  shortcut?: string;
  /** md = 36px toolbar/topbar (default); lg = 44px for palette-like search. */
  size?: "md" | "lg";
  /** Leading icon. "search" by default; "map-pin" for a location scope search. */
  icon?: IconName;
  /** Accessible name of the clear button. */
  clearLabel?: string;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Unlabelled search box for list toolbars and the topbar. Shows a clear button
 * when non-empty; Escape clears (and only propagates when already empty).
 */
export function SearchField({
  value,
  onValueChange,
  placeholder,
  shortcut,
  size = "md",
  icon = "search",
  clearLabel = "Clear search",
  className,
  disabled,
  onKeyDown,
  "aria-label": ariaLabel,
  ref,
  ...rest
}: SearchFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const shortcutHint = shortcut ?? (icon === "search" ? "/" : undefined);
  useEffect(() => {
    if (shortcutHint !== "/" || disabled) return;
    const focusSearch = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || event.key !== "/" || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target?.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""], [role="textbox"], [role="combobox"]')) return;
      const visible = (node: HTMLElement) => node.getClientRects().length > 0 && !node.closest('[hidden], [inert], [aria-hidden="true"]');
      const dialogs = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].filter(visible);
      const scope = dialogs.at(-1) ?? document;
      const first = [...scope.querySelectorAll<HTMLInputElement>('input[data-search-shortcut="/"]:not(:disabled)')].find(visible);
      if (first !== inputRef.current) return;
      event.preventDefault();
      first.focus();
    };
    document.addEventListener("keydown", focusSearch);
    return () => document.removeEventListener("keydown", focusSearch);
  }, [shortcutHint, disabled]);
  const setRefs = (node: HTMLInputElement | null) => {
    inputRef.current = node;
    if (typeof ref === "function") ref(node);
    else if (ref) ref.current = node;
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // Only the consumer's handler may opt out. A surrounding Modal/Sheet/Popover prevents the
    // default of Escape in its capture listener to stay open while this field clears itself.
    const preventedBefore = event.defaultPrevented;
    onKeyDown?.(event);
    if (!preventedBefore && event.defaultPrevented) return;
    if (event.key === "Escape" && value !== "") {
      // Clear first; a second Escape reaches the surrounding dialog/popover.
      event.preventDefault();
      event.stopPropagation();
      onValueChange("");
    }
  };

  return (
    <div
      className={cx("pt-search", `pt-search--${size}`, className)}
      data-disabled={disabled || undefined}
      onMouseDown={(event) => {
        // Clicking the icon or padding focuses the input.
        if ((event.target as HTMLElement).closest("input, button") || disabled) return;
        event.preventDefault();
        inputRef.current?.focus();
      }}
    >
      <Icon name={icon} size={size === "lg" ? "lg" : "md"} className="pt-search__icon" />
      <input
        ref={setRefs}
        type="search"
        data-search-shortcut={shortcutHint === "/" ? "/" : undefined}
        className="pt-search__input"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        autoComplete="off"
        spellCheck={false}
        disabled={disabled}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={handleKeyDown}
        {...rest}
      />
      {value !== "" && !disabled ? (
        <button
          type="button"
          className="pt-search__clear"
          aria-label={clearLabel}
          onClick={() => {
            onValueChange("");
            inputRef.current?.focus();
          }}
        >
          <Icon name="x" size="sm" />
        </button>
      ) : shortcutHint ? (
        <Kbd className="pt-search__kbd" aria-hidden="true">
          {shortcutHint}
        </Kbd>
      ) : null}
    </div>
  );
}
