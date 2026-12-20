import type { ReactNode } from "react";
import { Icon, type IconName } from "../../../src/index";

export function Panel({
  title,
  icon,
  action,
  children,
  className = "",
}: {
  title: string;
  icon?: IconName;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`pi-panel ${className}`}>
      <header>
        <h3>
          {icon ? <Icon name={icon} /> : null}
          {title}
        </h3>
        {action}
      </header>
      {children}
    </section>
  );
}

export function Fact({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <div className={wide ? "pi-fact pi-fact-wide" : "pi-fact"}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
