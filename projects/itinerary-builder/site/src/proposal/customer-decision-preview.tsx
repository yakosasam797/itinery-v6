import { Button, Modal, TextField, toast, type ModalProps } from "@paryatech/ui";
import { useState, type ComponentProps } from "react";
import { useBrandKit } from "../brand/brand-storage";
import { resolveBrandTheme } from "../brand/brand-theme";
import { copy, optionCopy } from "./customer/customer-copy";
import { AcceptanceSummary } from "./customer/ready-to-go";
import { CustomerProposalPreview, type CustomerAcceptance } from "./customer-proposal-preview";
import { isVariantE, useVariant } from "./variant";

type PreviewProps = Pick<ComponentProps<typeof CustomerProposalPreview>, "proposal" | "complete" | "layout" | "onlineUrl" | "showPdfControl" | "selectionInUrl">;

export function CustomerDecisionPreview({ previewOnly, ...props }: PreviewProps & { previewOnly?: boolean }) {
  const { proposal } = props;
  const b = useVariant() === "B";
  const [confirming, setConfirming] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [selection, setSelection] = useState<CustomerAcceptance>();
  const [lead, setLead] = useState("");
  const savedKit = useBrandKit();
  const variables = confirming ? resolveBrandTheme(proposal.brandKit ?? savedKit).variables : undefined;
  const dialogTheme: ModalProps["style"] = variables && {
    "--cx-action": variables["--cx-action"],
    "--cx-action-hover": variables["--cx-action-hover"],
    "--cx-on-action": variables["--cx-on-action"],
    "--cx-focus": variables["--cx-focus"],
    "--cx-font-body": variables["--cx-font-body"],
    "--cx-ink": variables["--cx-ink"],
    "--cx-muted": variables["--cx-muted"],
  } as NonNullable<ModalProps["style"]>;
  const name = proposal.customerContact?.name.split(" ")[0] ?? "Your planner";
  const expandedConfirm = Boolean(selection && (selection.option || selection.families.length > 1));
  const confirm = () => {
    if (expandedConfirm && !lead.trim()) return;
    if (b) toast({ title: "Preview complete", description: "Only the customer can accept the proposal." });
    else setAccepted(true);
    setConfirming(false);
  };
  return <>
    <CustomerProposalPreview {...props} accepted={b ? undefined : accepted} previewWhatsApp={b}
      onAccept={() => setConfirming(true)}
      onAcceptOption={(next) => { setSelection(next); setLead(isVariantE() ? "" : next.lead); setConfirming(true); }} />
    {confirming && <Modal open size="sm" className="cx-accept-dialog" data-theme="light" style={dialogTheme}
      title={expandedConfirm ? optionCopy.acceptTitle(selection?.option ?? "this trip") : copy.acceptTitle(proposal.destination.split(",")[0])}
      description={copy.acceptDescription(name)} onOpenChange={setConfirming}
      onSubmit={confirm}
      footer={<><Button onClick={() => setConfirming(false)}>{expandedConfirm ? "Cancel" : "Not yet"}</Button>
        <Button variant="primary" type="submit">{optionCopy.accept(selection?.option)}</Button></>}>
      <div className="cx-accept-copy">
        <strong>{proposal.title}</strong>
        {expandedConfirm && selection && <>
          <AcceptanceSummary selection={selection} />
          <TextField label="Your name" required value={lead} onChange={(event) => setLead(event.target.value)} />
        </>}
        {(b || previewOnly) && <p>Preview only. Your client accepts here.</p>}
      </div>
    </Modal>}
  </>;
}
