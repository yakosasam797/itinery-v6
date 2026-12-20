import { useEffect, useState } from "react";
import { Button as CustomerButton, Checkbox, Modal as CustomerModal, TextField, type ModalProps } from "@paryatech/ui";
import { Button, Modal, ThemeProvider } from "../../../src/index";
import { useBrandKit } from "../brand/brand-storage";
import { resolveBrandTheme } from "../brand/brand-theme";
import { ReferencePresentation } from "./reference-presentation";
import "./l.css";
import { proposalRequest, sharedCustomerDocument } from "./l-sharing";
import type { PlannerProposal } from "./direction-model";
import type { FrozenVersion } from "./l-types";
import { CustomerProposalPreview, type CustomerAcceptance } from "./customer-proposal-preview";
import { copy, optionCopy } from "./customer/customer-copy";
import { AcceptanceSummary } from "./customer/ready-to-go";
import { customerOnlineUrl } from "./customer-preview-layouts";
import { isVariantB, isVariantE, isVariantO, VariantContext } from "./variant";
import type { CustomerProposalDocument } from "./v4b/contracts";
type Offer = {
  number: number;
  expires: string;
  document: CustomerProposalDocument;
  response?: FrozenVersion["response"];
  variantB?: boolean;
  revoked: boolean;
  superseded: boolean;
};
export default function LSharedView() {
  const token = new URLSearchParams(location.search).get("share")!;
  const brandKit = useBrandKit();
  const [selection, setSelection] = useState<CustomerAcceptance>();
  const [responseError, setResponseError] = useState("");
  const [offer, setOffer] = useState<Offer | null>(null),
    [error, setError] = useState(""),
    [action, setAction] = useState<
      "Accepted" | "Declined" | "Changes requested" | null
    >(null),
    [busy, setBusy] = useState(false),
    [termsAgreed, setTermsAgreed] = useState(false);
  const b = offer?.variantB || isVariantB();
  const closeResponse = () => {
    setAction(null);
    setTermsAgreed(false);
    setSelection(undefined);
    setResponseError("");
  };
  useEffect(() => {
    proposalRequest(token)
      .then(setOffer)
      .catch((e) => setError(e.message));
  }, [token]);
  const available =
    !!offer &&
    !offer.response &&
    !offer.revoked &&
    !offer.superseded &&
    Date.parse(offer.expires) > Date.now();
  const p = offer
    ? {
        ...sharedCustomerDocument(offer.document),
        ...(offer.response?.status === "Changes requested"
          ? { revision: offer.response }
          : offer.response
            ? { decision: offer.response as PlannerProposal["decision"] }
            : {}),
      }
    : null;
  const acceptB = async (form: HTMLFormElement) => {
    const fields = new FormData(form);
    const name = String(fields.get("name") ?? "").trim();
    if (!selection || busy || !termsAgreed || !name) return;
    setBusy(true);
    setResponseError("");
    try {
      const response = await proposalRequest(`${token}/response`, {
        status: "Accepted", name, termsAgreed, tierId: selection.tier?.id,
      });
      setOffer((current) => current && { ...current, response });
      closeResponse();
    } catch (error) {
      setResponseError(error instanceof Error ? error.message : "Could not save your response.");
    } finally {
      setBusy(false);
    }
  };
  const bConfirmation = b && selection && p && action === "Accepted";
  const variables = bConfirmation ? resolveBrandTheme(p.brandKit ?? brandKit).variables as ModalProps["style"] : undefined;
  return (
    <ThemeProvider>
      <main className="pl-shared">
        {error ? <p role="alert">{error}</p> : null}
        {offer && p ? (
          <>
            {!p.customerLayout && <div className="ph-frozen-banner">
              Version {offer.number} ·{" "}
              {offer.superseded
                ? "Superseded / Revised"
                : offer.revoked
                  ? "Revoked"
                  : offer.response?.status ||
                    (!available ? "Expired" : "Awaiting your response")}
              .{" "}
              {available
                ? "Review the itinerary, price and terms before responding."
                : "Contact your travel planner for assistance."}
            </div>}
            {p.customerLayout ? (
              <VariantContext.Provider value={b ? "B" : "A"}>
                <CustomerProposalPreview proposal={p} complete layout={p.customerLayout}
                  expired={!available && !offer.response} onlineUrl={b ? location.href : customerOnlineUrl(token, location.href)}
                  acceptedTierId={b ? offer.response?.tierId : undefined}
                  onAccept={available ? () => setAction("Accepted") : undefined}
                  onAcceptOption={available && b ? (next) => { setSelection(next); setAction("Accepted"); } : undefined} />
              </VariantContext.Provider>
            ) : <ReferencePresentation
              p={p}
              version={offer.number}
              expires={offer.expires}
              shareUrl={location.href}
              onDecision={available ? setAction : undefined}
              onRequestChanges={
                available ? () => setAction("Changes requested") : undefined
              }
            />}
            {isVariantO() && p.customerLayout && available && <div className="pl-actions">
              <CustomerButton variant="secondary" onClick={() => setAction("Changes requested")}>Request changes</CustomerButton>
            </div>}
          </>
        ) : !error ? (
          <p role="status">Opening your itinerary…</p>
        ) : null}
        {bConfirmation ? (
          <CustomerModal open size="sm" className="cx-accept-dialog" data-theme="light" style={variables}
            title={selection.option || selection.families.length > 1
              ? optionCopy.acceptTitle(selection.option ?? "this trip") : copy.acceptTitle(p.destination.split(",")[0])}
            description={copy.acceptDescription(p.customerContact?.name.split(" ")[0] || "Your planner")}
            onOpenChange={(open) => { if (!open && !busy) closeResponse(); }}
            onSubmit={(event) => { void acceptB(event.currentTarget); }}
            footer={<><CustomerButton onClick={closeResponse} disabled={busy}>Cancel</CustomerButton>
              <CustomerButton type="submit" variant="primary" disabled={!termsAgreed} loading={busy}>{optionCopy.accept(selection.option)}</CustomerButton></>}>
            <div className="cx-accept-copy">
              <strong>{p.title}</strong>
              <AcceptanceSummary selection={selection} />
              <TextField label="Your name" name="name" required defaultValue={isVariantE() ? "" : selection.lead} />
              <Checkbox checked={termsAgreed} onCheckedChange={setTermsAgreed} label="I’ve reviewed the price and terms for this option." />
              {responseError && <p role="alert">{responseError}</p>}
            </div>
          </CustomerModal>
        ) : action ? (
          <Modal
            open
            onOpenChange={(open) => {
              if (!open) closeResponse();
            }}
            title={action === "Accepted" ? p?.customerLayout ? copy.acceptTitle(p.destination.split(",")[0]) : "Accept this proposal?" : action}
            description={action !== "Accepted" || !p?.customerLayout
              ? "Your response applies to this exact proposal version."
              : copy.acceptDescription(p.customerContact?.name.split(" ")[0] || "Your planner")}
          >
            <form
              className="pl-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy || (action === "Accepted" && !termsAgreed)) return;
                setBusy(true);
                const fields = new FormData(e.currentTarget);
                try {
                  const response = await proposalRequest(`${token}/response`, {
                    status: action,
                    name: fields.get("name"),
                    note: fields.get("note"),
                    termsAgreed,
                  });
                  setOffer((current) => ({ ...current!, response }));
                  closeResponse();
                  setError("");
                } catch (e) {
                  setError(String(e));
                } finally {
                  setBusy(false);
                }
              }}
            >
              <label>
                Your full name
                <input name="name" required autoFocus />
              </label>
              <label>
                {action === "Changes requested"
                  ? "Requested changes"
                  : "Message (optional)"}
                <textarea
                  name="note"
                  required={action === "Changes requested"}
                />
              </label>
              {action === "Accepted" ? (
                <>
                  <p style={{ whiteSpace: "pre-line" }}>
                    {offer?.document.terms}
                  </p>
                  <Checkbox checked={termsAgreed} onCheckedChange={setTermsAgreed}
                    label="I have reviewed the price and payment & cancellation terms." />
                </>
              ) : null}
              <div className="pl-actions">
                <Button onClick={closeResponse}>{p?.customerLayout ? "Not yet" : "Go back"}</Button>
                <Button type="submit" variant="primary" disabled={busy || (action === "Accepted" && !termsAgreed)}>
                  {busy ? "Saving…" : action === "Changes requested" && isVariantO() ? "Send change request"
                    : p?.customerLayout ? copy.accept : "Submit response"}
                </Button>
              </div>
            </form>
          </Modal>
        ) : null}
      </main>
    </ThemeProvider>
  );
}
