import { useEffect, useRef, useState } from "react";
import { Button, Modal, TextField } from "@paryatech/ui";
import type { FrozenVersion } from "./l-types";

const optionNames = new Intl.ListFormat("en-IN");

export interface V4PreviewShare {
  prepare: () => { version: FrozenVersion } | { issue: string };
  publish: (version: FrozenVersion) => Promise<string>;
}

export function V4ShareDialog({ share, onBack, onExport, canExport, exporting, exportError, draftOptions }: {
  share: V4PreviewShare;
  onBack: () => void;
  onExport: (mode: "download" | "print", version?: FrozenVersion) => void;
  canExport: boolean;
  exporting: boolean;
  exportError: string;
  draftOptions?: { id: string; name: string }[];
}) {
  const [prepared] = useState(() => {
    try {
      return share.prepare();
    } catch (error) {
      return { issue: error instanceof Error ? error.message : "Could not prepare the customer link." };
    }
  });
  const version = "version" in prepared ? prepared.version : undefined;
  const includedOptions = version?.document.tiers;
  const waitingOptions = includedOptions && draftOptions?.filter(({ id }) => !includedOptions.some((tier) => tier.id === id));
  const [link, setLink] = useState(version?.share?.url ?? "");
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const linkField = useRef<HTMLInputElement>(null);
  const copyButton = useRef<HTMLButtonElement>(null);
  const showOfferScope = draftOptions !== undefined;
  const exportDisabled = !canExport || exporting || publishing || Boolean(draftOptions && !version);

  useEffect(() => {
    if (link && !version?.share) copyButton.current?.focus();
  }, [link, version]);

  async function publish() {
    if (!version) return;
    setPublishing(true);
    setError("");
    try {
      setLink(await share.publish(version));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not publish the customer link. Try again.");
    } finally {
      setPublishing(false);
    }
  }

  async function copyLink() {
    setError("");
    setCopied(false);
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Could not copy the link. You can select it and copy it manually.");
      linkField.current?.select();
    }
  }

  async function shareLink() {
    setError("");
    try {
      await navigator.share({ title: version?.document.title, url: link });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        setError("Could not share the link. Copy it to share it manually.");
    }
  }

  const primaryAction = link
    ? <Button ref={copyButton} variant="primary" leadingIcon="copy" onClick={() => void copyLink()}>Copy link</Button>
    : version && <Button variant="primary" leadingIcon="link" loading={publishing} onClick={() => void publish()}>Publish customer link</Button>;
  const nativeShareAction = link && typeof navigator.share === "function"
    ? <Button leadingIcon="share" onClick={() => void shareLink()}>Share link</Button>
    : null;

  return <Modal open title="Share proposal" size="sm" busy={publishing}
    description={link ? "Anyone with this link can open this version of the proposal." : "Publish a customer link to this version of the proposal."}
    onOpenChange={(open) => { if (!open) onBack(); }}
    footer={<>
      {!showOfferScope && <Button leadingIcon="arrow-left" disabled={publishing} onClick={onBack}>Back</Button>}
      <Button leadingIcon="download" disabled={exportDisabled} onClick={() => onExport("download", version)}>Download PDF</Button>
      <Button leadingIcon="print" disabled={exportDisabled} onClick={() => onExport("print", version)}>Print</Button>
      {showOfferScope && primaryAction}
    </>}
  >
    {showOfferScope && includedOptions && <dl className="v4-share-offer">
      <dt>Customer offer</dt>
      <dd>{optionNames.format(includedOptions.map(({ name }) => name))}</dd>
      {!!waitingOptions?.length && <>
        <dt>Draft only</dt>
        <dd>{optionNames.format(waitingOptions.map(({ name }) => name))}</dd>
      </>}
    </dl>}
    {link ? <div className="v4-share-link">
      <TextField label="Customer link" ref={linkField} value={link} readOnly />
      {(!showOfferScope || nativeShareAction || copied) && <div className="v4-share-link__actions">
        {!showOfferScope && primaryAction}
        {nativeShareAction}
        {copied && <span role="status">Link copied.</span>}
      </div>}
    </div> : !showOfferScope && primaryAction}
    {"issue" in prepared && <p>{prepared.issue}</p>}
    {(error || exportError) && <p role="alert">{error || exportError}</p>}
  </Modal>;
}
