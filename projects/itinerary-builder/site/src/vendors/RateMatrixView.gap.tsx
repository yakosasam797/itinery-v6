// DS-GAP: The minor-unit grid has fixed-width tracks and no read-mode formatter for whole major amounts.
import { DateText, Money, rateCellKey, type MinorRateMatrixValues, type RateMatrixGroup, type RateMatrixRow } from "@paryatech/ui";

export function RateMatrixView({
  label, currency, rows, groups, values, rowHeaderLabel, unit, showGroups = groups.length > 1,
}: {
  label: string;
  currency: string;
  rows: RateMatrixRow[];
  groups: RateMatrixGroup[];
  values: MinorRateMatrixValues;
  rowHeaderLabel: string;
  unit?: string;
  showGroups?: boolean;
}) {
  const columns = groups.flatMap((group) => group.columns.map((column) => ({ column, group })));
  return (
    <div className="vendors-matrix-view" tabIndex={0} role="region" aria-label={label}>
      {/* paryatech-ignore-next-line no-native-control -- Grouped row and column headers are necessary for the read-only rate grid. */}
      <table aria-label={label}>
        {unit && <caption>{unit}</caption>}
        {showGroups && <>
          <colgroup span={1} />
          {groups.filter((group) => group.columns.length).map((group) => <colgroup key={group.id} span={group.columns.length} />)}
        </>}
        <thead>
          {showGroups && <tr>
            <td />
            {groups.filter((group) => group.columns.length).map((group) => (
              <th key={group.id} scope="colgroup" colSpan={group.columns.length}>
                {group.name}
                {group.ranges?.map(({ from, to }) => (
                  <small key={from}><DateText value={from} /> – <DateText value={to} /></small>
                ))}
              </th>
            ))}
          </tr>}
          <tr>
            <th scope="col">{rowHeaderLabel}</th>
            {columns.map(({ column, group }) => (
              <th key={group.id + ":" + column.id} scope="col">{column.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">{row.label}{row.description && <small>{row.description}</small>}</th>
              {columns.map(({ column, group }) => {
                const key = rateCellKey(row.id, group.id, column.id);
                const value = values[key];
                return (
                  <td
                    key={key}
                    data-rate-state={value?.state ?? "blank"}
                    aria-label={value?.state === "na" ? "Not offered" : !value || value.state === "blank" ? "Not priced" : undefined}
                  >
                    {value?.state === "price" ? <Money value={minorToMajor(value.amountMinor, currency)} currency={currency} size="sm" /> :
                      value?.state === "na" ? <span className="vendors-muted">N/A</span> :
                      value?.state === "free" ? "Free" : <span className="vendors-muted">—</span>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function minorToMajor(amount: bigint, currency: string) {
  // paryatech-ignore-next-line no-direct-intl-format -- Read ISO currency precision for conversion. Money formats the display.
  const digits = new Intl.NumberFormat("en-IN", { style: "currency", currency }).resolvedOptions().maximumFractionDigits;
  return Number(amount / (10n ** BigInt(digits ?? 2)));
}
