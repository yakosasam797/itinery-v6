import { Button } from "@paryatech/ui";
import { useId, useState, type ReactNode } from "react";

export function CustomerPhotoCredits({ children }: { children: ReactNode }) {
  const id = useId();
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <Button variant="tertiary" aria-expanded={expanded} aria-controls={id}
        trailingIcon={expanded ? "chevron-up" : "chevron-down"}
        onClick={() => setExpanded(!expanded)}>Photography credits</Button>
      <div id={id} className="customer-photo-credits" data-expanded={expanded}>{children}</div>
    </>
  );
}
