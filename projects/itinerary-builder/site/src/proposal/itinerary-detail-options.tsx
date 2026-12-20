import { Icon } from "../../../src/index";
import type { EditMode } from "./direction-model";

export function ItineraryDetailOptions({
  value,
  creating,
  onChange,
  simpleDescription = "A date, place, and image for every day.",
}: {
  value: EditMode;
  creating: boolean;
  onChange: (mode: EditMode) => void;
  simpleDescription?: string;
}) {
  return (
    <section className="pd-itinerary-detail">
      <div className="pd-section-title">
        <Icon name="sliders" />
        <div>
          <h2>How much detail do you need?</h2>
          <p>
            Choose the itinerary structure. It remains fixed for this proposal.
          </p>
        </div>
      </div>
      <div
        className="pd-detail-options"
        role="group"
        aria-label="Itinerary structure"
      >
        {(["Simple", "Advanced"] as const).map((mode) => (
          <button
            type="button"
            key={mode}
            disabled={!creating && value !== mode}
            aria-pressed={value === mode}
            onClick={() => onChange(mode)}
          >
            <div
              className={`pd-mode-illustration ${mode === "Advanced" ? "is-advanced" : ""}`}
            >
              {mode === "Simple" ? (
                <>
                  <Icon name="image" size="xl" />
                  <span />
                </>
              ) : (
                <>
                  <Icon name="plane" />
                  <i />
                  <Icon name="bed" />
                  <i />
                  <Icon name="compass" />
                </>
              )}
            </div>
            <strong>
              {mode} itinerary{" "}
              <Icon name={value === mode ? "check-circle" : "circle-dashed"} />
            </strong>
            <span>
              {mode === "Simple"
                ? simpleDescription
                : "Hotels, transport, experiences, and vendors, day by day."}
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
