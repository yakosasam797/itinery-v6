import { useEffect, useState } from "react";
import {
  Combobox,
  EmptyState,
  IconButton,
  PageHeader,
  Panel,
  RecordPageTemplate,
  TabBar,
  TextArea,
  TextLink,
} from "@paryatech/ui";
import { useSupply, type SupplyKind } from "../supply";
import { round4Version } from "../proposal/variant";
import { cardName, families, kinds, transportMethods } from "../vendors/model";
import { TestPrice } from "../vendors/TestPrice";
import { ExpectedPrice } from "./ExpectedPrice";
import { fullCardHref, RateSheet } from "./RateSheet";
import { StayWorkbench } from "./StayWorkbench";

const exampleCardIds = {
  transport: "rc-local-cabs",
  activity: "rc-act-kayak-trail",
  visa: "rc-visa-uae",
};
export function PricingWorkbench() {
  const vendorDirectory = `proposal.html?version=${round4Version()}&module=vendors&vendorView=rate-cards`;
  const { rateCards, suppliers } = useSupply();
  const [family, setFamily] = useState<SupplyKind>(() => {
    const kind = new URLSearchParams(location.search).get("family");
    return kinds.find((value) => value === kind) ?? "stay";
  });
  const [selected, setSelected] = useState<Partial<Record<SupplyKind, string>>>({});
  const [notes, setNotes] = useState<Partial<Record<SupplyKind, string>>>({});
  const [dark, setDark] = useState(() => matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const chooseFamily = (value: string) => {
    const next = kinds.find((kind) => kind === value);
    if (!next) return;
    const url = new URL(location.href);
    url.searchParams.set("family", next);
    history.replaceState(history.state, "", url);
    setFamily(next);
  };
  const pick = (id: string) => setSelected((before) => ({ ...before, [family]: id }));
  const available = rateCards.filter((card) => card.kind === family);
  const active =
    family === "stay"
      ? undefined
      : (available.find(({ id }) => id === selected[family]) ??
        available.find(({ id }) => id === exampleCardIds[family]) ??
        available[0]);
  const supplierFor = (id: string) => suppliers.find((supplier) => supplier.id === id);
  return (
    <main className="pricing-workbench">
      <RecordPageTemplate
        header={
          <PageHeader
            title="Rate card workbench"
            description="Check real customer requests against saved supplier rates."
            actions={<>
              <TextLink href={vendorDirectory}>Manage rate cards</TextLink>
              <IconButton icon="sun" label={dark ? "Switch to light theme" : "Switch to dark theme"}
                aria-pressed={dark} variant="ghost" onClick={() => setDark(!dark)} />
            </>}
          />
        }
        tabs={
            <TabBar
              aria-label="Service family"
              value={family}
              onValueChange={chooseFamily}
              items={kinds.map((kind) => ({
                value: kind,
                label: kind === "stay" ? "Stays" : families[kind].label,
              }))}
            />
        }
      >
        <div className="pricing-workflow">
          {family === "stay" ? (
            <StayWorkbench
              cards={rateCards.filter((card) => card.kind === "stay")}
              suppliers={suppliers}
            />
          ) : active ? (
            <>
              <Panel title="Rate card">
                <div className="pricing-stack">
                  <Combobox
                    label="Rate card to test"
                    options={available.map((card) => ({
                      value: card.id,
                      label: cardName(card, supplierFor(card.supplierId)),
                      description:
                        card.pricing.kind === "transport"
                          ? transportMethods[card.pricing.method] + " · " + card.currency
                          : card.yearLabel + " · " + card.currency,
                    }))}
                    value={active.id}
                    onValueChange={pick}
                  />
                  <RateSheet
                    key={active.id}
                    card={active}
                    supplier={supplierFor(active.supplierId)}
                        />
                </div>
              </Panel>
              <TestPrice
                key={active.id}
                card={active}
                siblingCards={available.filter((card) => card.supplierId === active.supplierId)}
                openTransportCard={pick}
                fixLink={({ tab, focus, edit }) => {
                  const href = fullCardHref(active, tab, focus, edit);
                  return { href, activate: () => window.open(href, "_blank", "noopener,noreferrer") };
                }}
                review={(quote) => (
                  <div className="pricing-inset">
                    <ExpectedPrice currency={quote.currency} actual={quote.sellEstimate} />
                  </div>
                )}
              />
            </>
          ) : (
            <EmptyState
              icon="receipt"
              title="No rate cards for this service"
              action={<TextLink href={vendorDirectory}>Manage rate cards</TextLink>}
            />
          )}
          <Panel title="Stakeholder notes">
              <TextArea
                label="Questions and decisions"
                value={notes[family] ?? ""}
                placeholder="For example, should minimum stay apply across a room change?"
                onValueChange={(value) => setNotes((before) => ({ ...before, [family]: value }))}
              />
          </Panel>
        </div>
      </RecordPageTemplate>
    </main>
  );
}
