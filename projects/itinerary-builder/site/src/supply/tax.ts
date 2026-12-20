import type { SupplyKind, TaxConfig, TaxTreatment } from "./types";
import type { QuoteLine, TaxRow } from "./engine/types";

/**
 * Verify with your accountant. Notification 11/2017-CT(R), headings 9963, 9964,
 * 9966, 9985 and 9996, as amended by 15/2025-CT(R) from 22 September 2025.
 * The parallel IGST schedule shows combined rates:
 * https://taxinformation.cbic.gov.in/view-pdf/1010456/ENG/Notifications
 * Notification 04/2022-CT(R) omitted the former accommodation exemption.
 * https://cbic-gst.gov.in/pdf/central-tax-rate/04_2022-ctr-eng.pdf
 * Fuel-inclusive motor passenger transport/hire at 5% has limited same-line
 * input-service ITC. The 18% alternative uses normal ITC rules. Notification
 * 06/2026-CT(R) allows limited same-line input-service ITC on the 5% hotel
 * slab from 1 November 2026. Quote totals record supplier GST before credits.
 * https://egazette.servantsofknowledge.in/details/in.gazette.central.e.2026-10-27.277456/
 * Activity defaults fit ordinary tours and experiences. Some admissions
 * have distinct statutory rates and need a card/line override.
 * Rule 33 applies only when the pure-agent conditions are met:
 * https://cbic-gst.gov.in/pdf/03042020-CGST-Rules-2017-Part-A-Rules.pdf
 * Visa government fees assume pure-agent treatment. Centre/biometrics are
 * assumed billed as charged and may be overridden to reflect the invoice.
 */
export const gstProfiles = {
  hotel: { mode: "exclusive" },
  motorTransport: { mode: "exclusive", ratePercent: 5 },
  motorTransportWithItc: { mode: "exclusive", ratePercent: 18 },
  activity: { mode: "exclusive", ratePercent: 18 },
  visa: {
    mode: "exclusive",
    scopes: {
      government: { mode: "exempt" },
      centre: { mode: "exempt" },
      biometrics: { mode: "exempt" },
      other: { mode: "exempt" },
      service: { mode: "exclusive", ratePercent: 18 },
    },
  },
} as const satisfies Record<string, TaxConfig>;

export const hotelGstRate = (roomNightValue: number): number =>
  roomNightValue <= 7500 ? 5 : 18;

export function defaultTaxFor(kind: SupplyKind): TaxConfig {
  switch (kind) {
    case "stay":
      return { ...gstProfiles.hotel };
    case "transport":
      return { ...gstProfiles.motorTransport };
    case "activity":
      return { ...gstProfiles.activity };
    case "visa":
      return {
        mode: "exclusive",
        scopes: Object.fromEntries(
          Object.entries(gstProfiles.visa.scopes).map(([scope, treatment]) => [
            scope,
            { ...treatment },
          ]),
        ),
      };
  }
}

function hotelRate(
  line: QuoteLine,
  mode: "inclusive" | "exclusive",
): number | null {
  if (line.roomNightValue !== undefined)
    return hotelGstRate(line.roomNightValue);
  const tariff = line.roomNightTariff;
  if (tariff === undefined) return null;
  if (mode === "exclusive") return hotelGstRate(tariff);
  // Between the gross equivalents of the two slabs, neither rate yields a
  // consistent net value. Use the supplier's net tariff or explicit rate.
  if (tariff <= 7500 * 1.05) return 5;
  if (tariff > 7500 * 1.18) return 18;
  return null;
}

export function taxFor(
  kind: SupplyKind,
  line: QuoteLine,
  config = defaultTaxFor(kind),
): TaxRow {
  const scope = line.taxScope;
  const defaultVisaScope =
    kind === "visa" && scope !== "service"
      ? gstProfiles.visa.scopes[scope as keyof typeof gstProfiles.visa.scopes]
      : undefined;
  const treatment: TaxTreatment =
    line.tax ??
    config.scopes?.[scope] ??
    (config.mode === "exempt" ? config : (defaultVisaScope ?? config));
  const { mode } = treatment;
  let ratePercent: number | null;
  if (mode === "exempt") ratePercent = 0;
  else if (treatment.ratePercent !== undefined)
    ratePercent = treatment.ratePercent;
  else if (kind === "stay" && (scope === "room" || scope === "guest"))
    ratePercent = hotelRate(line, mode);
  else ratePercent = kind === "transport" ? 5 : 18;
  if (
    ratePercent !== null &&
    (!Number.isFinite(ratePercent) || ratePercent < 0 || ratePercent > 100)
  )
    ratePercent = null;

  // Direct payments are visible in the quote and fall outside supplier payable.
  const includedInPayable = line.paidBy !== "customer";
  const amount =
    ratePercent === 0
      ? 0
      : line.amount === null || ratePercent === null
        ? null
        : Math.round(
            (line.amount * ratePercent) /
              (mode === "inclusive" ? 100 + ratePercent : 100),
          );
  const taxableAmount =
    mode === "exempt"
      ? 0
      : line.amount === null || amount === null
        ? null
        : mode === "inclusive"
          ? line.amount - amount
          : line.amount;

  return {
    lineId: line.id,
    label: line.label,
    mode,
    ratePercent,
    taxableAmount,
    amount,
    added: mode === "exclusive" && includedInPayable ? amount : 0,
  };
}
