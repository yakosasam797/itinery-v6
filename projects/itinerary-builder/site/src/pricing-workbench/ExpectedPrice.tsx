import { useState } from "react";
import { Money, MoneyField, StatusChip } from "@paryatech/ui";

export function ExpectedPrice({ actual, currency }: { actual: number | null; currency: string }) {
  const [expected, setExpected] = useState<number | null>(null);
  const difference = expected === null || actual === null ? null : actual - expected;
  return (
    <div className="pricing-stack">
      <MoneyField
        label="Expected selling price"
        optional
        currency={currency}
        value={expected}
        onValueChange={setExpected}
      />
      <div aria-live="polite">
        {difference === 0 && (
          <StatusChip tone="success" size="sm">
            Matches expectation
          </StatusChip>
        )}
        {difference !== null && difference !== 0 && (
          <StatusChip tone="warning" size="sm">
            <Money size="sm" value={Math.abs(difference)} currency={currency} />{" "}
            {difference > 0 ? "above" : "below"} expectation
          </StatusChip>
        )}
        {expected !== null && actual === null && (
          <small className="pricing-muted">Comparison available when the request can be priced.</small>
        )}
      </div>
    </div>
  );
}
