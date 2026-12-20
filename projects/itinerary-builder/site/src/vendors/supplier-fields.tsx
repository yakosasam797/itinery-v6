import { Button, IconButton, QuantityField, type QuantityFieldProps } from "@paryatech/ui";
import type { ReactNode } from "react";

export function NumberField(props: QuantityFieldProps) {
  return <QuantityField max={9999} {...props} />;
}
export const selectOptions = (labels: string[]) => labels.map((label) => ({ value: label, label }));
export const itemOptions = (items: { id: string; name: string }[]) =>
  items.map(({ id, name }) => ({ value: id, label: name }));

export function RepeatRows<T extends { id: string }>({
  rows,
  label,
  valueName,
  onChange,
  create,
  render,
}: {
  rows: T[];
  label: string;
  valueName: (row: T) => string;
  onChange: (rows: T[]) => void;
  create: () => T;
  render: (row: T, update: (row: T) => void, index: number) => ReactNode;
}) {
  return (
    <div className="vendors-stack">
      {rows.map((row, index) => (
        <div className="vendors-repeat" key={row.id}>
          {render(row, (next) => onChange(rows.map((item) => (item.id === row.id ? next : item))), index)}
          {index > 0 && (
            <IconButton
              icon="trash"
              label={"Remove " + (valueName(row) || label)}
              variant="ghost"
              size="sm"
              onClick={() => onChange(rows.filter((item) => item.id !== row.id))}
            />
          )}
        </div>
      ))}
      <div>
        <Button leadingIcon="plus" onClick={() => onChange([...rows, create()])}>
          Add {label}
        </Button>
      </div>
    </div>
  );
}
