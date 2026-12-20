import type { ButtonHTMLAttributes, ReactElement, Ref } from "react";
import { DropdownMenu } from "radix-ui";
import { Icon } from "../../icons";
import { Avatar, Kbd } from "../../primitives";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";

export type AccountTheme = "light" | "dark" | "system";

export interface AccountMenuProps {
  name: string;
  email?: string;
  avatarSrc?: string;
  /** Second line of the identity header, e.g. "Personal account" or "Owner · Sharma Travels". Defaults to `email`. */
  subtitle?: string;
  /** Third header line, e.g. the email when `subtitle` is the role. */
  meta?: string;
  /** Rows with `description` render the rich account style (with a chevron). Destructive items (Sign out) are always last. */
  items?: MenuItem[];
  /** Footer "Theme" switch (Light · Dark · System). Omit to hide it. */
  theme?: { value: AccountTheme; onValueChange: (theme: AccountTheme) => void };
  /** Footer "Shortcuts ?" entry. */
  onShortcuts?: () => void;
  /** Custom trigger. Defaults to the topbar account button (avatar + chevron, pink border). */
  trigger?: ReactElement;
  className?: string;
}

export interface AccountButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  name: string;
  avatarSrc?: string;
  ref?: Ref<HTMLButtonElement>;
}

/** Topbar account trigger: 36px, pink border, 26px avatar + chevron. */
export function AccountButton({ name, avatarSrc, ref, className, ...rest }: AccountButtonProps) {
  return (
    <button ref={ref} type="button" className={cx("pt-account-button", className)} aria-label={`Account, ${name}`} {...rest}>
      <Avatar name={name} src={avatarSrc} size="sm" tone="person" aria-hidden="true" />
      <Icon name="chevron-down" size="sm" className="pt-account-button__chevron" />
    </button>
  );
}

const THEMES: { value: AccountTheme; label: string }[] = [
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
  { value: "system", label: "System" },
];

/**
 * Account launcher: identity header (avatar, name, subtitle, meta) above rich menu rows, "Sign out"
 * (destructive) last, and an optional footer with the Theme switch and Shortcuts. AppShell renders it from
 * `account`. Built on Menu; rows with a description get the trailing chevron unless they set `navigates: false`.
 */
export function AccountMenu({ name, email, avatarSrc, subtitle, meta, items = [], theme, onShortcuts, trigger, className }: AccountMenuProps) {
  const secondLine = subtitle ?? email;
  const rows = items.map((item) =>
    (item.type === undefined || item.type === "item") && item.navigates === undefined
      ? { ...item, navigates: Boolean(item.description) && !item.destructive }
      : item,
  );

  const footer =
    theme || onShortcuts ? (
      <div className="pt-account-menu__footer">
        {theme && (
          <>
            <span className="pt-account-menu__footer-label" id="pt-account-theme">
              Theme
            </span>
            <DropdownMenu.RadioGroup
              className="pt-account-menu__theme"
              aria-labelledby="pt-account-theme"
              value={theme.value}
              onValueChange={(v) => theme.onValueChange(v as AccountTheme)}
            >
              {THEMES.map((t) => (
                <DropdownMenu.RadioItem key={t.value} value={t.value} className="pt-account-menu__theme-option" onSelect={(e) => e.preventDefault()}>
                  {t.label}
                </DropdownMenu.RadioItem>
              ))}
            </DropdownMenu.RadioGroup>
          </>
        )}
        {onShortcuts && (
          <DropdownMenu.Item className="pt-account-menu__shortcuts" onSelect={() => onShortcuts()}>
            Shortcuts <Kbd>?</Kbd>
          </DropdownMenu.Item>
        )}
      </div>
    ) : undefined;

  return (
    <Menu
      trigger={trigger ?? <AccountButton name={name} avatarSrc={avatarSrc} />}
      items={rows}
      width="md"
      align="end"
      aria-label="Account"
      className={cx("pt-account-menu", className)}
      footer={footer}
      header={
        <div className="pt-account-menu__identity">
          <Avatar name={name} src={avatarSrc} size="md" tone="person" aria-hidden="true" />
          <div className="pt-account-menu__who">
            <p className="pt-account-menu__name">{name}</p>
            {secondLine && <p className="pt-account-menu__subtitle">{secondLine}</p>}
            {meta && <p className="pt-account-menu__subtitle">{meta}</p>}
          </div>
        </div>
      }
    />
  );
}
