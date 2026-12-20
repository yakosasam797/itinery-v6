/**
 * V4 · L Inclusions & terms (fix pass 3): the three blocks the customer reads under "Before you book", each as text
 * with its heading, edited in place like the day description (click; Enter or leaving saves, Shift+Enter breaks the
 * line, Escape puts it back). No subtitle, no "Saved", no helper lines — the toast confirms each save.
 */
import type { OperationalProposal } from "../l-types";
import { copy, readyCopy } from "../customer/customer-copy";
import { InlineDescription } from "./l-day-tabs";

type TermsKey = "inclusions" | "exclusions" | "terms";
const blocks: { key: TermsKey; title: string; placeholder: string; event: string }[] = [
  { key: "inclusions", title: copy.included, placeholder: "Add what's included", event: "Edited what's included" },
  { key: "exclusions", title: copy.excluded, placeholder: "Add what's not included", event: "Edited what's not included" },
  { key: "terms", title: readyCopy.cancellation, placeholder: "Add the cancellation terms", event: "Edited the terms" },
];

export function LTermsSection({ p, disabled, onPatch }: {
  p: OperationalProposal; disabled: boolean; onPatch: (patch: Partial<OperationalProposal>, event: string) => void;
}) {
  return <div className="lb-terms">
    {blocks.map(({ key, title, placeholder, event }) => <section key={key} className="lb-terms-block" aria-labelledby={`lb-terms-${key}`}>
      <h2 id={`lb-terms-${key}`}>{title}</h2>
      <InlineDescription value={p[key] ?? ""} placeholder={placeholder} disabled={disabled} name={title} maxLength={2000}
        onSave={(value) => onPatch({ [key]: value }, event)} />
    </section>)}
  </div>;
}
