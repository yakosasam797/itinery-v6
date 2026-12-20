import { useState } from "react";
import {
  Button,
  Checkbox,
  Combobox,
  FormFooter,
  FormGrid,
  FormPageTemplate,
  FormSection,
  PageHeader,
  PhoneField,
  SelectField,
  TextField,
  TextLink,
  VENDOR_TYPES,
  toast,
} from "@paryatech/ui";
import { saveVendor } from "../supply";
import { countryCode, countryOptions, errorMessage, newId, nextCode, type VendorDetails } from "./model";
import type { Navigate } from "./routes";

const types = Object.entries(VENDOR_TYPES)
  .filter(([value]) => value !== "airline" && value !== "wholesaler")
  .map(([value, type]) => ({ value, ...type }));
const dialCodes = ["+91", "+62", "+971", "+66", "+65"];

export function VendorForm({
  vendor,
  vendors,
  navigate,
  cancel,
}: {
  vendor?: VendorDetails;
  vendors: VendorDetails[];
  navigate: Navigate;
  cancel: () => void;
}) {
  const [draft, setDraft] = useState<VendorDetails>(
    () =>
      vendor ?? {
        id: newId(),
        code: nextCode(
          "VEN-",
          vendors.map((item) => item.code),
        ),
        name: "",
        city: "",
        state: "",
        country: "IN",
        type: "dmc",
        contactName: "",
        phone: "",
        email: "",
        categories: [],
        regionsServed: [],
        roles: [],
      },
  );
  const [dial, setDial] = useState(() => dialCodes.find((code) => draft.phone.startsWith(code)) ?? "+91");
  const [samePhone, setSamePhone] = useState(false);
  const [attempt, setAttempt] = useState(false);
  const [failure, setFailure] = useState("");
  const put = <K extends keyof VendorDetails>(key: K, value: VendorDetails[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const errors = {
    name: draft.name.trim() ? "" : "Enter a vendor name",
    city: draft.city.trim() ? "" : "Enter a city",
    gst:
      draft.gstin && !/^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(draft.gstin)
        ? "Enter a valid 15-character GSTIN"
        : "",
    email:
      draft.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(draft.email) ? "Enter a valid email address" : "",
  };
  const count = Object.values(errors).filter(Boolean).length;
  const duplicate =
    draft.name.trim() &&
    vendors.find(
      (item) =>
        item.id !== draft.id &&
        item.name.toLowerCase() === draft.name.trim().toLowerCase() &&
        item.city.toLowerCase() === draft.city.trim().toLowerCase(),
    );
  const submit = () => {
    setAttempt(true);
    if (count) {
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>('.vendors-form [aria-invalid="true"]')?.focus(),
      );
      return;
    }
    try {
      const next: VendorDetails = {
        ...draft,
        name: draft.name.trim(),
        city: draft.city.trim(),
        whatsapp: samePhone ? draft.phone : draft.whatsapp,
        createdAt: draft.createdAt ?? new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const saved = saveVendor(next);
      toast({ tone: "success", title: vendor ? "Vendor saved" : "Vendor added" });
      navigate({ view: "vendor", id: saved.id, tab: "overview" });
    } catch (error) {
      setFailure(errorMessage(error, "Couldn't save. Your changes are still here."));
    }
  };
  return (
    <div className="vendors-form">
      <FormPageTemplate
        formLabel={vendor ? "Edit vendor" : "Add vendor"}
        header={<PageHeader title={vendor ? "Edit vendor" : "Add vendor"} />}
        banner={
          failure || (attempt && count) ? (
            <div className="vendors-alert vendors-alert--error" role="alert">
              {failure || "Fix " + count + (count === 1 ? " field" : " fields") + " to continue"}
            </div>
          ) : duplicate ? (
            <div className="vendors-alert">
              A vendor called {duplicate.name} already exists in {duplicate.city}.{" "}
              <TextLink onClick={() => navigate({ view: "vendor", id: duplicate.id, tab: "overview" })}>
                Open it
              </TextLink>
            </div>
          ) : undefined
        }
        onSubmit={submit}
        footer={
          <FormFooter>
            <Button onClick={cancel}>Cancel</Button>
            <Button variant="primary" type="submit">
              {vendor ? "Save" : "Create vendor"}
            </Button>
          </FormFooter>
        }
      >
        <FormSection title="Basics" icon="building">
          <FormGrid columns={2}>
            <TextField
              label="Vendor name"
              required
              value={draft.name}
              onChange={(event) => put("name", event.target.value)}
              error={attempt && errors.name}
            />
            <SelectField
              label="Vendor type"
              value={draft.type ?? "dmc"}
              options={types}
              onValueChange={(value) => put("type", value)}
            />
            <TextField label="Code" readOnly mono value={draft.code} hint="Created automatically" />
            <TextField
              label="GSTIN"
              mono
              optional
              maxLength={15}
              value={draft.gstin ?? ""}
              onChange={(event) => put("gstin", event.target.value.toUpperCase())}
              error={attempt && errors.gst}
            />
          </FormGrid>
        </FormSection>
        <FormSection title="Location" icon="map-pin">
          <FormGrid columns={3}>
            <TextField
              label="City"
              value={draft.city}
              required
              onChange={(event) => put("city", event.target.value)}
              error={attempt && errors.city}
            />
            <TextField
              label="State"
              value={draft.state ?? ""}
              onChange={(event) => put("state", event.target.value)}
            />
            <Combobox
              label="Country"
              value={countryCode(draft.country)}
              options={
                countryOptions.some((country) => country.value === countryCode(draft.country))
                  ? countryOptions
                  : [...countryOptions, { value: draft.country, label: draft.country }]
              }
              onValueChange={(value) => put("country", value)}
            />
          </FormGrid>
        </FormSection>
        <FormSection title="Primary contact" icon="user">
          <FormGrid columns={2}>
            <TextField
              label="Name"
              value={draft.contactName}
              onChange={(event) => put("contactName", event.target.value)}
            />
            <TextField
              label="Role"
              optional
              value={draft.contactRole ?? ""}
              onChange={(event) => put("contactRole", event.target.value)}
            />
            <PhoneField
              label="Phone"
              countryCode={dial}
              value={draft.phone.startsWith(dial) ? draft.phone.slice(dial.length).trim() : draft.phone}
              onCountryCodeChange={(code) => {
                setDial(code);
                if (draft.phone) put("phone", code + " " + draft.phone.replace(/^\+\d+\s*/, ""));
              }}
              onValueChange={(value) => put("phone", value ? dial + " " + value : "")}
            />
            <TextField
              label="Email"
              type="email"
              value={draft.email}
              onChange={(event) => put("email", event.target.value)}
              error={attempt && errors.email}
            />
            <TextField
              label="WhatsApp"
              optional
              value={samePhone ? draft.phone : (draft.whatsapp ?? "")}
              disabled={samePhone}
              onChange={(event) => put("whatsapp", event.target.value)}
            />
            <Checkbox label="Same as phone" checked={samePhone} onCheckedChange={setSamePhone} />
          </FormGrid>
        </FormSection>
      </FormPageTemplate>
    </div>
  );
}
