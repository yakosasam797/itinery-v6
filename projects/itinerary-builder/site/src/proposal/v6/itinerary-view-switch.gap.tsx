// DS-GAP: SegmentedControl displays text labels. The proposal tab row needs an icon-only view selector with tooltips.
import { IconButton, type IconName } from "@paryatech/ui";
import "./itinerary-view-switch.css";

export type ItineraryView = "simple" | "modern";

const views: { value: ItineraryView; label: string; icon: IconName }[] = [
  { value: "simple", label: "Simple", icon: "list" },
  { value: "modern", label: "Modern", icon: "layout-grid" },
];

export function ItineraryViewSwitch({ value, onChange, disabled }: {
  value: ItineraryView;
  onChange: (view: ItineraryView) => void;
  disabled?: boolean;
}) {
  return (
    <div className="v6-view-switch" role="radiogroup" aria-label="Itinerary view"
      onKeyDown={(event) => {
        const { key } = event;
        const arrow = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key);
        if (!arrow && key !== "Home" && key !== "End") return;
        const otherView = value === "simple" ? "modern" : "simple";
        const next = arrow ? otherView : key === "Home" ? "simple" : "modern";
        event.preventDefault();
        event.currentTarget.querySelector<HTMLButtonElement>(`[data-view="${next}"]`)?.focus({ preventScroll: true });
        if (next !== value) onChange(next);
      }}>
      {views.map(({ value: view, label, icon }) => (
        <IconButton key={view} icon={icon} label={label} size="sm" variant="ghost" role="radio"
          className="v6-view-switch__button" aria-checked={view === value} data-view={view}
          disabled={disabled} tabIndex={view === value ? 0 : -1} onClick={() => { if (view !== value) onChange(view); }} />
      ))}
    </div>
  );
}
