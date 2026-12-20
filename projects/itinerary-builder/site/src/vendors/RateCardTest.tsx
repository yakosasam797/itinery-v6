import { useState, type ComponentProps } from "react";
import { Button, Panel, SegmentedControl } from "@paryatech/ui";
import { ExpectedPrice } from "../pricing-workbench/ExpectedPrice";
import { SavedMarkup } from "../pricing-workbench/RateSheet";
import { StayWorkbench } from "../pricing-workbench/StayWorkbench";
import type { StayCard } from "../pricing-workbench/stays";
import "../pricing-workbench/workbench.css";
import { getRateCardRevision, type SupplyData } from "../supply";
import { TestPrice } from "./TestPrice";

type Props = Omit<ComponentProps<typeof TestPrice>, "review"> & {
  data: SupplyData;
  proposalRevision?: number;
};

export function RateCardTest({ data, card, proposalRevision, ...test }: Props) {
  const [roomPlan, setRoomPlan] = useState(false);
  const [latest, setLatest] = useState(false);
  const usePinned = !latest && proposalRevision !== undefined && proposalRevision !== card.revision;
  const pinned = usePinned ? getRateCardRevision(card.id, proposalRevision) : undefined;
  const testedCard = pinned ?? card;
  const stays = data.rateCards.filter((item): item is StayCard => item.kind === "stay" && !item.draft);

  return (
    <div className="vendors-stack">
      {card.kind === "stay" && (
        <SegmentedControl
          aria-label="Accommodation test mode"
          value={roomPlan ? "plan" : "stay"}
          onValueChange={(value) => setRoomPlan(value === "plan")}
          options={[
            { value: "stay", label: "One stay" },
            { value: "plan", label: "Room plan" },
          ]}
        />
      )}
      {roomPlan && card.kind === "stay" ? (
        <StayWorkbench cards={stays} suppliers={data.suppliers} startingCard={card} />
      ) : usePinned && !pinned ? (
        <Panel title="Saved rate unavailable" actions={<Button onClick={() => setLatest(true)}>Test latest revision</Button>}>
          <p>The proposal used revision {proposalRevision}.</p>
        </Panel>
      ) : (
        <>
          {pinned ? (
            <Panel
              title={"Proposal rate · Revision " + pinned.revision}
              actions={<Button onClick={() => setLatest(true)}>Test latest revision</Button>}
            >
              <p>This is the saved rate used by the proposal.</p>
            </Panel>
          ) : (
            <Panel padding="none"><SavedMarkup card={card} href={test.fixLink({ tab: "taxes" }).href} /></Panel>
          )}
          <TestPrice
            key={testedCard.id + ":" + (pinned ? pinned.revision : "latest")}
            {...test}
            card={testedCard}
            review={(result) => <ExpectedPrice actual={result.sellEstimate} currency={result.currency} />}
          />
        </>
      )}
    </div>
  );
}
