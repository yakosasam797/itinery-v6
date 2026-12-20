import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../primitives";
import { Field, TextField } from "../../forms";
import { Modal } from "../../overlays";
import { TierBadge } from "../TierBadge/TierBadge";
import { normalizeTierHex } from "../shared/tierColor";

export interface CustomerTierSelection { name: string; color: `#${string}` }
export interface CustomerTierDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAddTier: (tier: CustomerTierSelection) => void;
  /** Example agency record colour; never used as a theme token. */
  initialColor?: `#${string}`;
  existingNames?: string[];
}

/** Compact agency tier configuration, composed from the shared modal and field anatomy. */
export function CustomerTierDialog({ open, onOpenChange, onAddTier, initialColor = "#c9a20e", existingNames = [] }: CustomerTierDialogProps) {
  const seed = normalizeTierHex(initialColor) ?? "#c9a20e";
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(seed);
  const [submitted, setSubmitted] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const hexRef = useRef<HTMLInputElement>(null);
  const colorId = useId();
  useEffect(() => { if (open) { setName(""); setColor(seed); setSubmitted(false); } }, [open, seed]);
  const normalized = normalizeTierHex(color);
  const duplicate = existingNames.some((existing) => existing.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());
  const nameError = !name.trim() ? "Enter a tier name." : duplicate ? "A tier with this name already exists." : undefined;
  const colorError = !normalized ? "Enter a full hex color, such as #c9a20e." : undefined;
  const add = () => {
    setSubmitted(true);
    if (nameError) { nameRef.current?.focus(); return; }
    if (colorError || !normalized) { hexRef.current?.focus(); return; }
    onAddTier({ name: name.trim(), color: normalized });
    onOpenChange(false);
  };
  return <Modal open={open} onOpenChange={onOpenChange} title="Add customer tier" size="sm" onSubmit={add} footer={<><Button onClick={() => onOpenChange(false)}>Cancel</Button><Button type="submit" variant="primary">Add tier</Button></>}>
    <div className="pt-customer-tier-dialog">
      <TextField ref={nameRef} label="Tier name" value={name} onValueChange={setName} maxLength={60} required error={submitted ? nameError : undefined} />
      <div className="pt-customer-tier-dialog__color-row">
        <Field label="Color" htmlFor={colorId}>
          <input id={colorId} type="color" aria-label="Choose tier color" className="pt-customer-tier-dialog__color" value={normalized ?? seed} onChange={(event) => setColor(event.target.value)} />
        </Field>
        <TextField ref={hexRef} label="Hex color" value={color} onValueChange={setColor} mono maxLength={7} error={submitted ? colorError : undefined} required />
      </div>
      <p className="pt-customer-tier-dialog__help">The name and color will appear wherever customer tiers are used.</p>
      <div className="pt-customer-tier-dialog__preview" aria-live="polite" aria-atomic="true"><span>Preview</span><TierBadge label={name.trim() || "Customer tier"} color={normalized ?? "neutral"} /></div>
    </div>
  </Modal>;
}
