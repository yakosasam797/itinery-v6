import type { ReactNode } from "react";

export function DayMarker({ number }: { number: number }) {
  return (
    <div className="pf-day-marker">
      <span>Day</span>
      <strong>{String(number).padStart(2, "0")}</strong>
    </div>
  );
}

export function DayOverview({
  row,
  heading,
  actions,
  children,
}: {
  row: boolean;
  heading: ReactNode;
  actions: ReactNode;
  children: ReactNode;
}) {
  return row ? (
    <div className="pg-day-overview">
      <header className="pg-day-info">{heading}</header>
      {children}
      {actions}
    </div>
  ) : (
    <>
      <header>
        {heading}
        {actions}
      </header>
      {children}
    </>
  );
}
