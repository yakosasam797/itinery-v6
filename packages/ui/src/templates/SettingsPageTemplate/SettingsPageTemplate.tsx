import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export interface SettingsNavItem {
  id: string;
  /** "Organization", "Team & permissions". */
  label: string;
  icon?: IconName;
  /** One short line under the label. */
  description?: string;
}

export interface SettingsPageTemplateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** `<PageHeader title="Settings" />` or the active section's title. */
  header: ReactNode;
  nav: SettingsNavItem[];
  activeId: string;
  onNavigate: (id: string) => void;
  /** Accessible name of the settings navigation. Default "Settings sections". */
  navLabel?: string;
  /** The active section: Panels and FormSections. */
  children: ReactNode;
}

/** Settings layout: header, then a 240px section nav (icon + label + description) beside the content. */
export function SettingsPageTemplate({
  header,
  nav,
  activeId,
  onNavigate,
  navLabel = "Settings sections",
  children,
  className,
  ...rest
}: SettingsPageTemplateProps) {
  const active = nav.find((item) => item.id === activeId);
  return (
    <div className={cx("pt-settings-page", className)} data-template="settings" {...rest}>
      <div className="pt-settings-page__header" data-region="header">
        {header}
      </div>
      <div className="pt-settings-page__layout">
        <nav className="pt-settings-page__nav" aria-label={navLabel} data-region="nav">
          <ul className="pt-settings-page__nav-list" role="list">
            {nav.map((item) => {
              const current = item.id === activeId;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="pt-settings-page__nav-item"
                    aria-current={current ? "page" : undefined}
                    onClick={() => onNavigate(item.id)}
                  >
                    {item.icon && (
                      <span className="pt-settings-page__nav-icon" aria-hidden="true">
                        <Icon name={item.icon} size="md" />
                      </span>
                    )}
                    <span className="pt-settings-page__nav-copy">
                      <span className="pt-settings-page__nav-label">{item.label}</span>
                      {item.description && (
                        <span className="pt-settings-page__nav-description">{item.description}</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>
        <section className="pt-settings-page__content" data-region="content" aria-label={active?.label}>
          {children}
        </section>
      </div>
    </div>
  );
}
