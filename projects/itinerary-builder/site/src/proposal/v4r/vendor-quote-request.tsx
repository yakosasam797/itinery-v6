import { useRef, useState } from "react";
import { Button, IconButton, Stack, TextArea } from "@paryatech/ui";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import type { TransportRow } from "../route-first/journey/arrangement-model";
import type { TransportQuote } from "../v4s/transport-cost";
import { vendorQuoteRequestText } from "./vendor-quote-request-model";

export interface VendorQuoteRequestContentProps {
  proposal: OperationalProposal;
  service: Service;
  dayIndex: number;
  transport?: TransportQuote;
  transportPlan?: TransportRow;
  onClose?: () => void;
}

export function VendorQuoteRequestContent({ proposal, service, dayIndex, transport, transportPlan, onClose }: VendorQuoteRequestContentProps) {
  const text = vendorQuoteRequestText(proposal, service, dayIndex, transport, transportPlan);
  const preview = useRef<HTMLTextAreaElement>(null);
  const message = useRef<HTMLDivElement>(null);
  const [feedback, setFeedback] = useState<{ request: string; message: string }>();

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ request: text, message: onClose ? "Request copied." : "Request copied. You can paste it into an email or chat." });
    } catch {
      const field = preview.current;
      const messageElement = message.current;
      if (field?.value === text) {
        field.focus();
        field.select();
      } else if (messageElement?.textContent === text) {
        messageElement.focus();
        const selection = window.getSelection();
        const range = messageElement.ownerDocument.createRange();
        range.selectNodeContents(messageElement);
        selection?.removeAllRanges();
        selection?.addRange(range);
      }
      setFeedback({ request: text, message: "Couldn’t copy automatically. Copy the selected text." });
    }
  }

  const copy = <Button type="button" variant="secondary" size="sm" onClick={copyRequest}>Copy request</Button>;
  const status = <span className="o-costing-muted" role="status">{feedback?.request === text ? feedback.message : ""}</span>;
  if (onClose) return <>
    <div className="costing-room-inline-heading">
      <h3>Request quote</h3>
      <Stack direction="row" gap="2" align="center">
        {copy}
        <IconButton type="button" variant="ghost" size="sm" icon="x" label="Close quote request" onClick={onClose} />
      </Stack>
    </div>
    <div ref={message} role="document" aria-label="Vendor request" tabIndex={-1} className="costing-room-quote-message">{text}</div>
    {status}
  </>;

  return <Stack gap="3">
    <TextArea ref={preview} label="Vendor request" readOnly value={text} rows={service.type === "Stay" || transport ? 12 : 8} />
    <Stack direction="row" gap="3" align="center" wrap>
      {copy}
      {status}
    </Stack>
  </Stack>;
}
