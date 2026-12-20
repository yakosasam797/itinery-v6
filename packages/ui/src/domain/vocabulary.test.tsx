import { render, screen } from "@testing-library/react";
import { ICON_NAMES } from "../icons";
import { CUSTOMER_TIERS, CUSTOMER_TIER_IDS, CUSTOMER_TYPES, IMPORTANT_DATE_TYPES } from "./customerTypes";
import { DOCUMENT_TYPES, DOCUMENT_TYPE_IDS } from "./documentTypes";
import { QUERY_TYPES } from "./queryTypes";
import { SERVICE_TYPES } from "./serviceTypes";
import { statusMeta } from "./status";
import { VENDOR_TYPES } from "./vendorTypes";
import { EnumLabel } from "./EnumLabel/EnumLabel";
import { CustomerTypeLabel, QueryTypeLabel, VendorTypeLabel } from "./TypeLabels/TypeLabels";
import { TierBadge } from "./TierBadge/TierBadge";
import { DocumentTypeTile } from "./DocumentTypeTile/DocumentTypeTile";

describe("domain vocabularies", () => {
  it("only reference icons from the closed set", () => {
    const maps = [SERVICE_TYPES, VENDOR_TYPES, CUSTOMER_TYPES, QUERY_TYPES, DOCUMENT_TYPES, IMPORTANT_DATE_TYPES];
    for (const map of maps) {
      for (const meta of Object.values(map)) expect(ICON_NAMES).toContain(meta.icon);
    }
  });

  it("keeps document codes short, uppercase and unique", () => {
    const codes = DOCUMENT_TYPE_IDS.map((id) => DOCUMENT_TYPES[id].code);
    expect(new Set(codes).size).toBe(codes.length);
    for (const code of codes) expect(code).toMatch(/^[A-Z]{2,4}$/);
    expect(DOCUMENT_TYPES.aadhaar.code).toBe("AADH");
  });

  it("keeps the reference agency tier fixture in rank order", () => {
    expect(CUSTOMER_TIER_IDS).toEqual(["platinum", "gold", "silver", "bronze"]);
    expect(CUSTOMER_TIER_IDS.map((t) => CUSTOMER_TIERS[t].rank)).toEqual([1, 2, 3, 4]);
  });

  it("query types reuse the service-type glyphs", () => {
    expect(QUERY_TYPES.flight.icon).toBe(SERVICE_TYPES.flight.icon);
    expect(QUERY_TYPES.accommodation.icon).toBe("hotel");
  });

  it("maps document readiness and ledger statuses", () => {
    expect(statusMeta("document", "Action needed")).toEqual({ label: "Action needed", tone: "warning" });
    expect(statusMeta("document", "ready").tone).toBe("success");
    expect(statusMeta("ledger", "credit")).toEqual({ label: "Credit", tone: "success" });
    expect(statusMeta("ledger", "refund").tone).toBe("warning");
    expect(statusMeta("ledger", "adjustment").tone).toBe("neutral");
  });
});

describe("EnumLabel and typed labels", () => {
  it("renders a decorative icon with the label", () => {
    const { container } = render(<EnumLabel icon="cake" label="Birthday" size="sm" />);
    expect(screen.getByText("Birthday")).toBeInTheDocument();
    expect(container.querySelector("svg")).toHaveAttribute("data-icon", "cake");
    expect(container.firstElementChild).toHaveClass("pt-enum-label--sm");
  });

  it("renders canonical vendor, customer and query type labels", () => {
    const { container } = render(
      <>
        <VendorTypeLabel type="dmc" />
        <CustomerTypeLabel type="b2b" />
        <QueryTypeLabel type="trip" size="sm" />
      </>,
    );
    expect(screen.getByText("DMC")).toBeInTheDocument();
    expect(screen.getByText("B2B agent")).toBeInTheDocument();
    expect(screen.getByText("Trip")).toBeInTheDocument();
    const icons = [...container.querySelectorAll("svg")].map((svg) => svg.getAttribute("data-icon"));
    expect(icons).toEqual(["briefcase", "handshake", "luggage"]);
  });
});

describe("TierBadge", () => {
  it("renders a decorative dot and the tier label", () => {
    const { container } = render(<TierBadge label="Priority family" color="person" />);
    const badge = container.firstElementChild!;
    expect(badge).toHaveTextContent("Priority family");
    expect(badge).toHaveClass("pt-tier-badge--person", "pt-tier-badge--md");
    expect(badge.querySelector(".pt-tier-badge__dot")).toHaveAttribute("aria-hidden", "true");
  });
});

describe("DocumentTypeTile", () => {
  it("shows the mono code and exposes the full type name", () => {
    render(<DocumentTypeTile type="passport" />);
    const tile = screen.getByRole("img", { name: "Passport" });
    expect(tile).toHaveTextContent("PASS");
    expect(tile).not.toHaveClass("pt-document-tile--lg");
  });

  it("covers vendor compliance documents with codes and icons", () => {
    const expected = {
      "gst-certificate": ["GST certificate", "GST"],
      agreement: ["Agreement", "AGMT"],
      "trade-licence": ["Trade licence", "TL"],
      "cancelled-cheque": ["Cancelled cheque", "CHQ"],
      msme: ["MSME certificate", "MSME"],
      insurance: ["Insurance", "INSU"],
    } as const;
    for (const [type, [label, code]] of Object.entries(expected)) {
      const meta = DOCUMENT_TYPES[type as keyof typeof expected];
      expect(meta.label).toBe(label);
      expect(meta.code).toBe(code);
      expect(ICON_NAMES).toContain(meta.icon);
    }
  });

  it("renders the 40px size for table media", () => {
    render(<DocumentTypeTile type="gst-certificate" size="lg" />);
    const tile = screen.getByRole("img", { name: "GST certificate" });
    expect(tile).toHaveTextContent("GST");
    expect(tile).toHaveClass("pt-document-tile", "pt-document-tile--lg");
  });
});
