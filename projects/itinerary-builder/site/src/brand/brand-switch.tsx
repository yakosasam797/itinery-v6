import { useEffect, useState } from "react";
import { SegmentedControl } from "@paryatech/ui";
import { setActiveExampleBrand, useActiveExampleBrand } from "./brand-storage";
import { exampleBrandId, exampleBrandOptions } from "./example-brand-kit";
import "./brand-switch.css";

const choose = (value: string) => {
  const next = exampleBrandId(value);
  if (next) setActiveExampleBrand(next);
};

/** V4 · C demo: switch the sample agency the customer templates are shown in. */
export function ExampleBrandSwitch({ size = "sm", labelledBy, className }: {
  size?: "sm" | "md" | "toolbar"; labelledBy?: string; className?: string;
}) {
  const brand = useActiveExampleBrand();
  const name = labelledBy ? { "aria-labelledby": labelledBy } : { "aria-label": "Example brand" };
  return <SegmentedControl {...name} size={size} className={className} options={exampleBrandOptions} value={brand} onValueChange={choose} />;
}

/** The same switch as a Menu radio group, for phone toolbars where the segmented control does not fit. */
export function useExampleBrandMenuItems() {
  const brand = useActiveExampleBrand();
  return [
    { type: "separator" as const, id: "example-brand-divider" },
    { type: "radio-group" as const, id: "example-brand", label: "Brand", value: brand, onValueChange: choose, items: exampleBrandOptions },
  ];
}

export function usePhoneViewport() {
  const [phone, setPhone] = useState(() => window.matchMedia?.("(max-width: 767px)").matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 767px)");
    if (!media) return;
    const resize = () => setPhone(media.matches);
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  return phone;
}
