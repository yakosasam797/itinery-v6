import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Button, Field, FileDropzone, FormGrid, FormSection, PageHeader, SelectField, TextField } from "@paryatech/ui";
import { BrandFonts } from "./brand-fonts";
import { activeExampleBrand, saveBrandKit, useActiveExampleBrand, useBrandKit } from "./brand-storage";
import { ExampleBrandSwitch } from "./brand-switch";
import { contrastRatio, parseBrandHex, resolveBrandTheme, white, type BrandFont, type BrandKit } from "./brand-theme";
import { isVariantC, round4Version } from "../proposal/variant";
import "./brand-settings.css";

const colourRoles = ["primary", "secondary", "accent"] as const;
const fontChoices = [
  { value: "default", label: "Use default" },
  { value: "Public Sans", label: "Public Sans" },
  { value: "Onest", label: "Onest" },
];
const logoTypes = { light: "Logo", dark: "Logo for dark backgrounds", mark: "Square mark" };

export function brandSettingsHref(base = location.href) {
  const url = new URL(base);
  const brand = isVariantC(url.searchParams) ? `&brand=${activeExampleBrand(url.searchParams)}` : "";
  url.search = `?version=${round4Version(url.searchParams)}&module=settings&settingsView=brand${brand}`;
  url.hash = "";
  return url.href;
}

export function BrandSettings() {
  // V4 · C demo: each sample agency keeps its own kit, so switching reloads the form.
  const brand = useActiveExampleBrand();
  return <BrandSettingsForm key={brand} exampleSwitch={isVariantC()} />;
}

function BrandSettingsForm({ exampleSwitch }: { exampleSwitch: boolean }) {
  const storedKit = useBrandKit();
  const [kit, setKit] = useState(storedKit);
  const [saved, setSaved] = useState("");
  const { variables, brandThemeWarnings } = resolveBrandTheme(kit);
  const chosenPrimary = parseBrandHex(kit.colours?.primary);
  const action = parseBrandHex(variables["--cx-action"])!;
  const onAction = parseBrandHex(variables["--cx-on-action"])!;
  const updateKit = (patch: Partial<BrandKit>) => {
    setKit((previous) => ({ ...previous, ...patch }));
    setSaved("");
  };
  const exampleLabel = useId();
  const invalid = colourRoles.some((role) => kit.colours?.[role] && !parseBrandHex(kit.colours[role]));
  const missingLogo = !kit.logo?.light;
  return <div className="brand-settings">
    <PageHeader title="Brand kit" className="brand-settings__header" description="Set the logo, colours and fonts on customer itineraries and PDFs." />
    <form onSubmit={(event) => {
      event.preventDefault();
      if (invalid || missingLogo) return;
      try {
        saveBrandKit(kit);
        setSaved("Brand kit saved.");
      } catch {
        setSaved("This browser could not save the brand kit. Try smaller files.");
      }
    }}>
      <div className="brand-settings__layout">
        <div>
          {exampleSwitch && <FormSection title="Example brand" description="Show the customer templates in another sample agency's logo and colours.">
            <Field label="Agency" labelId={exampleLabel}><div className="brand-settings__example"><ExampleBrandSwitch size="md" labelledBy={exampleLabel} /></div></Field>
          </FormSection>}
          <FormSection title="Identity and contact">
            <FormGrid>
              <TextField label="Agency name" value={kit.agencyName} required maxLength={100} onValueChange={(agencyName) => updateKit({ agencyName })} />
              <TextField label="Website" type="url" value={kit.website ?? ""} optional onValueChange={(website) => updateKit({ website })} />
              <TextField label="Helpline" type="tel" value={kit.helpline ?? ""} optional onValueChange={(helpline) => updateKit({ helpline })} />
            </FormGrid>
          </FormSection>
          <FormSection title="Logos">
            <FormGrid>
              {(Object.keys(logoTypes) as (keyof typeof logoTypes)[]).map((role) =>
                <div key={role} className="brand-settings__upload">
                  <Upload label={logoTypes[role]} accept=".png,.jpg,.jpeg,.webp,.avif" required={role === "light"}
                    preview={kit.logo?.[role] && <div className="brand-settings__logo-preview" data-theme={role === "dark" ? "dark" : "light"}>
                      <img src={kit.logo[role]} alt={logoTypes[role]} />
                    </div>}
                    note={role === "mark" ? "Only if you have one. We never crop your logo." : role === "light" ? "Upload your full logo." : undefined}
                    onFile={(data) => updateKit({ logo: { ...kit.logo, [role]: data } })}
                    onClear={kit.logo?.[role] ? () => updateKit({ logo: { ...kit.logo, [role]: undefined } }) : undefined} />
                </div>
              )}
            </FormGrid>
          </FormSection>
          <FormSection title="Colours">
            <FormGrid>
              {colourRoles.map((role) => {
                const value = kit.colours?.[role] ?? "";
                const swatch = parseBrandHex(value);
                return <TextField key={role} label={<span className="brand-settings__colour-label">
                  <span aria-hidden="true" className="brand-settings__swatch" style={{ "--brand-swatch": swatch } as CSSProperties} />
                  {`${role[0].toUpperCase()}${role.slice(1)} colour`}
                </span>} value={value} maxLength={7}
                  error={value && !swatch ? "Enter a six-digit hex colour." : undefined}
                  onValueChange={(colour) => updateKit({ colours: { ...kit.colours, [role]: colour } })} />;
              })}
            </FormGrid>
            <div aria-live="polite" className="brand-settings__feedback">
              {chosenPrimary && <p>Primary on white {contrastRatio(chosenPrimary, white).toFixed(2)}:1 · Preview button {contrastRatio(action, onAction).toFixed(2)}:1</p>}
              {brandThemeWarnings.map(({ message }) => <p key={message}>{message}</p>)}
            </div>
          </FormSection>
          <FormSection title="Fonts">
            <FormGrid>
              {(["display", "body"] as const).map((role) => {
                const title = role === "display" ? "Display" : "Body";
                const font = kit.fonts?.[role];
                const setFont = (next?: BrandFont) => updateKit({ fonts: { ...kit.fonts, [role]: next } });
                const options = font && !fontChoices.some((choice) => choice.value === font.family)
                  ? [...fontChoices, { value: font.family, label: font.family }] : fontChoices;
                return <div key={role} className="brand-settings__upload">
                  <SelectField label={`${title} font`} options={options} value={font?.family ?? "default"}
                    onValueChange={(family) => setFont(family === "default" ? undefined : family === font?.family ? font : { family })} />
                  <Upload label={`Upload ${title.toLowerCase()} font`} accept=".woff2,.otf" font
                    onFile={(src, family) => setFont({ src, family, weight: role === "display" ? 600 : 400 })} />
                </div>;
              })}
            </FormGrid>
          </FormSection>
        </div>
        <aside className="brand-settings__preview" aria-label="Customer branding preview">
          <BrandFonts kit={kit} />
          <div className="brand-settings__preview-pair" style={variables}>
            <div>
              <p className="brand-settings__preview-label">Cover</p>
              <div className="brand-settings__card" data-theme="light">
                {kit.logo?.light ? <img src={kit.logo.light} alt={kit.agencyName} /> : <strong>{kit.agencyName || "Your travel agency"}</strong>}
                <h2>Your trip to the coast</h2>
              </div>
            </div>
            <div>
              <p className="brand-settings__preview-label">Desktop bar</p>
              <div className="brand-settings__bar" data-theme="light">
                <strong>{kit.agencyName || "Your travel agency"}</strong>
                <span>Accept this trip</span>
              </div>
            </div>
          </div>
        </aside>
      </div>
      <div className="brand-settings__save">
        <Button type="submit" variant="primary" disabled={invalid || missingLogo}>Save brand kit</Button>
        <p role="status">{saved}</p>
      </div>
    </form>
  </div>;
}

function Upload({ label, accept, font, required, note, preview, onFile, onClear }: {
  label: string; accept: string; font?: boolean; required?: boolean; note?: string; preview?: ReactNode;
  onFile: (data: string, name: string) => void; onClear?: () => void;
}) {
  const id = useId();
  const [error, setError] = useState("");
  const latest = useRef(0);
  async function readFile(file: File) {
    const current = ++latest.current;
    setError("");
    if (file.size > 1_000_000) { setError("Choose a file under 1 MB."); return; }
    try {
      const signature = font ? await file.slice(0, 4).text() : "";
      if (current !== latest.current) return;
      const fontMime = signature === "wOF2" ? "font/woff2" : signature === "OTTO" ? "font/otf" : "";
      if (font ? !fontMime : !/^image\/(png|jpeg|webp|avif)$/.test(file.type)) {
        setError("Choose a file in one of the supported formats.");
        return;
      }
      const name = file.name.replace(/\.[^.]+$/, "").replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 80) || "Custom font";
      const reader = new FileReader();
      reader.onload = () => {
        if (current === latest.current && typeof reader.result === "string") onFile(reader.result, name);
      };
      reader.onerror = () => {
        if (current === latest.current) setError("This file could not be read.");
      };
      reader.readAsDataURL(font ? new Blob([file], { type: fontMime }) : file);
    } catch {
      if (current === latest.current) setError("This file could not be read.");
    }
  }
  const formats = font ? "WOFF2 or OTF, up to 1 MB" : "PNG, JPEG, WebP or AVIF, up to 1 MB";
  return <Field label={label} labelId={id} required={required} optional={required === false} error={error || undefined}>
    {preview}
    <FileDropzone label={label} accept={accept}
      aria-describedby={note ? `${id}-note` : undefined}
      hint={formats}
      onFile={(file) => void readFile(file)} />
    {note && <p className="brand-settings__upload-note" id={`${id}-note`}>{note}</p>}
    {onClear && <div><Button variant="tertiary" size="sm" type="button" onClick={() => {
      latest.current++;
      setError("");
      onClear();
    }}>Remove logo</Button></div>}
  </Field>;
}
