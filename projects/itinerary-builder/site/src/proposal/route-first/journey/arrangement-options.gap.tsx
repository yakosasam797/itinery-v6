// DS-GAP: SegmentedControl has a raised selection and no slot for an adjacent action.
import { useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { Button, IconButton } from "@paryatech/ui";
import type { ProposalTier } from "../../v4b/contracts";

export function ArrangementOptions({ scope, label, options, value, disabled, onValueChange, onManage }: {
  scope: "accommodation" | "transport" | "costing";
  label: string;
  options: Pick<ProposalTier, "id" | "name">[];
  value: string;
  disabled: boolean;
  onValueChange: (id: string) => void;
  onManage?: (button: HTMLButtonElement) => void;
}) {
  const group = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const viewport = group.current;
    const selected = viewport?.querySelector('[aria-checked="true"]');
    if (!viewport || !selected || viewport.scrollWidth <= viewport.clientWidth) return;
    const track = viewport.getBoundingClientRect();
    const item = selected.getBoundingClientRect();
    if (item.left < track.left) viewport.scrollLeft += item.left - track.left;
    else if (item.right > track.right) viewport.scrollLeft += item.right - track.right;
  }, [value]);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = options.findIndex(({ id }) => id === value);
    const length = options.length;
    const indexByKey: Record<string, number> = {
      ArrowLeft: (index - 1 + length) % length,
      ArrowUp: (index - 1 + length) % length,
      ArrowRight: (index + 1) % length,
      ArrowDown: (index + 1) % length,
      Home: 0,
      End: length - 1,
    };
    const option = options[indexByKey[event.key]];
    if (!option) return;
    event.preventDefault();
    onValueChange(option.id);
  }

  return <div className="journey-arrangement-options" data-arrangement-options={scope}>
    <div className="journey-arrangement-options__choices" role="radiogroup" aria-label={`${label} options`}
      ref={group} onKeyDown={onKeyDown}>
      {options.map(({ id, name }) => <Button key={id} size="xs" role="radio" aria-checked={id === value}
        tabIndex={id === value ? 0 : -1} variant="ghost" title={name} onClick={() => onValueChange(id)}>
        <span className="journey-arrangement-options__label" data-selected={id === value}>{name}</span>
      </Button>)}
    </div>
    {onManage && <div className="journey-arrangement-options__add">
      <IconButton icon="plus" label={`Manage ${label.toLowerCase()} options`} size="xs" variant="ghost"
        aria-haspopup="dialog" data-option-manage-trigger disabled={disabled} onClick={(event) => onManage(event.currentTarget)} />
    </div>}
  </div>;
}
