import type { HTMLAttributes, ReactNode } from "react";
import { useId } from "react";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

/** Props shared by every labelled form control (TextField, SelectField, …). */
export interface FieldBaseProps {
  /** Visible label above the control. Sentence case, no trailing colon. */
  label: ReactNode;
  /** Help text under the control (12px muted). Hidden while an error is shown. */
  hint?: ReactNode;
  /** Error message. Sets aria-invalid on the control and replaces the hint. */
  error?: ReactNode;
  /** Renders "(optional)" after the label. Mark optional fields, not required ones. */
  optional?: boolean;
  /** Span every column of the surrounding FormGrid. */
  span?: "full";
  /** Placement only (margins, grid placement). */
  className?: string;
}

export interface FieldProps extends FieldBaseProps, Omit<HTMLAttributes<HTMLDivElement>, "children" | "className"> {
  /**
   * id of the control the label points to. The hint and error get the ids
   * `${htmlFor}-hint` / `${htmlFor}-error`; wire them into the control's aria-describedby.
   */
  htmlFor?: string;
  /**
   * id for the label element. Use for controls that are not labelable (a ChoiceChips
   * group, a custom widget) and pass it as their `aria-labelledby`.
   */
  labelId?: string;
  /** Only sets semantics on the wrapper; nothing is rendered visually. Pass aria-required to the control. */
  required?: boolean;
  children: ReactNode;
}

/** ids for the hint and error of a control. */
export function fieldMessageIds(controlId: string) {
  return { hintId: `${controlId}-hint`, errorId: `${controlId}-error` };
}

/** aria-describedby for a control inside a Field, merged with any caller value. */
export function fieldDescribedBy(
  controlId: string,
  { hint, error }: { hint?: ReactNode; error?: ReactNode },
  extra?: string,
): string | undefined {
  const { hintId, errorId } = fieldMessageIds(controlId);
  const ids = [extra, error ? errorId : hint ? hintId : undefined].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

/** True when an error message should mark the control invalid. */
export function hasError(error: ReactNode): boolean {
  return error !== undefined && error !== null && error !== false && error !== "";
}

/**
 * Label + control + hint/error. The labelled field components (TextField,
 * SelectField, …) already render a Field; use Field directly only to label a
 * custom control.
 */
export function Field({
  label,
  htmlFor,
  labelId,
  hint,
  error,
  required,
  optional,
  span,
  className,
  children,
  ...rest
}: FieldProps) {
  const fallbackId = useId();
  const baseId = htmlFor ?? fallbackId;
  const { hintId, errorId } = fieldMessageIds(baseId);
  const invalid = hasError(error);
  const labelContent = (
    <>
      {label}
      {optional ? <span className="pt-field__optional"> (optional)</span> : null}
    </>
  );

  return (
    <div
      className={cx("pt-field", className)}
      data-span={span}
      data-invalid={invalid || undefined}
      data-required={required || undefined}
      {...rest}
    >
      {htmlFor ? (
        <label className="pt-field__label" htmlFor={htmlFor} id={labelId}>
          {labelContent}
        </label>
      ) : (
        <span className="pt-field__label" id={labelId}>
          {labelContent}
        </span>
      )}
      {children}
      {invalid ? (
        <p className="pt-field__error" id={errorId}>
          <Icon name="alert-circle" size="sm" />
          <span>{error}</span>
        </p>
      ) : hint ? (
        <p className="pt-field__hint" id={hintId}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
