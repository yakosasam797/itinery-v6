import type { RefObject } from "react";
import { TextField, type TextFieldProps } from "@paryatech/ui";

interface SupplierAmountFieldProps extends Omit<TextFieldProps, "value" | "onValueChange" | "prefix" | "type" | "ref"> {
  currency?: string;
  value: number | null;
  onValueChange: (value: number | null) => void;
  ref?: RefObject<HTMLInputElement | null>;
}

/** Keep the sign the supplier entered so a negative quote is rejected instead of becoming a positive cost. */
export function SupplierAmountField({ currency = "INR", value, onValueChange, ...props }: SupplierAmountFieldProps) {
  return <TextField type="number" inputMode="decimal" min={0} step="0.01" prefix={currency === "INR" ? "₹" : currency}
    value={value ?? ""} onValueChange={(text) => onValueChange(text === "" ? null : Number(text))} {...props} />;
}

export function validSupplierAmount(amount: number) {
  return Number.isFinite(amount) && amount >= 0 && Number.isSafeInteger(Math.round(amount * 100));
}
