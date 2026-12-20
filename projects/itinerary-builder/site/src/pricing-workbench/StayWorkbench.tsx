import { useState } from "react";
import {
  Button,
  DateText,
  EmptyState,
  ItemList,
  Menu,
  Money,
  Panel,
  RecordOverviewLayout,
  Icon,
  TextLink,
} from "@paryatech/ui";
import type { Supplier } from "../supply";
import { cardName, newId } from "../vendors/model";
import { ExpectedPrice } from "./ExpectedPrice";
import { fullCardHref, RateSheet } from "./RateSheet";
import { QuoteLines } from "../vendors/QuoteLines";
import { priceFixTarget } from "../vendors/price-fix";
import { StayEditor } from "./StayEditor";
import { makeStay, stayExample, stayPricing, type StayCard, type StayLine } from "./stays";

export function StayWorkbench({
  cards,
  suppliers,
  startingCard,
}: {
  cards: StayCard[];
  suppliers: Supplier[];
  startingCard?: StayCard;
}) {
  const [lines, setLines] = useState<StayLine[]>(() => startingCard ? [makeStay(startingCard)] : stayExample(cards, "mixed"));
  const result = stayPricing(lines, cards);
  if (!cards.length)
    return (
      <EmptyState
        icon="bed"
        title="No accommodation rate cards"
        description="Create an accommodation rate card in Vendors to test a room plan."
      />
    );

  const add = () => {
    const last = lines.at(-1);
    const chosen = cards.find(({ id }) => id === last?.cardId) ?? cards[0];
    const next = makeStay(chosen, last?.from || undefined, last?.to || undefined);
    setLines((before) => [...before, next]);
  };
  const references = cards.filter((card) => lines.some(({ cardId }) => cardId === card.id));
  const total = result.complete && result.totals.length === 1 ? result.totals[0] : undefined;
  const nameFor = (card: StayCard) =>
    cardName(
      card,
      suppliers.find(({ id }) => id === card.supplierId),
    );
  const blockers = [
    ...Array.from(result.errors, ([id, label]) => ({ label, href: "#room-block-" + id, card: undefined })),
    ...result.review.flatMap((id) => {
      const card = references.find((item) => item.id === id);
      return card ? [{ card, label: "Confirm minimum stays and one-time charges across room changes.",
        href: fullCardHref(card, "extras") }] : [];
    }),
    ...result.quotes.flatMap(({ card, quote, request }) =>
      quote.blockers.map((label) => {
        const target = priceFixTarget(label, card, request, quote);
        return { card, label, href: fullCardHref(card, target.tab, target.focus, target.edit) };
      }),
    ),
  ];
  const uniqueBlockers = [...new Map(blockers.map((blocker) => [blocker.label + blocker.href, blocker])).values()];
  const warnings = [...new Set(result.quotes.flatMap(({ quote }) => quote.warnings))];
  const repeat = (line: StayLine) =>
    setLines((before) =>
      before.flatMap((item) =>
        item.id === line.id
          ? [
              item,
              { ...item, id: newId(), guests: { ...item.guests, childAges: [...item.guests.childAges] } },
            ]
          : [item],
      ),
    );

  return (
    <>
      <RecordOverviewLayout
        main={
          <>
            {!startingCard && <Panel title="Rate cards used">
              <div className="pricing-stack">
                {references.map((card) => (
                  <RateSheet
                    key={card.id}
                    card={card}
                    supplier={suppliers.find(({ id }) => id === card.supplierId)}
                  />
                ))}
              </div>
            </Panel>}
            <Panel
              title="Customer room plan"
              actions={startingCard ? undefined :
                <Menu
                  trigger={<Button trailingIcon="chevron-down">Examples</Button>}
                  items={[
                    {
                      id: "mixed",
                      label: "Two hotels, mixed room types",
                      onSelect: () => setLines(stayExample(cards, "mixed")),
                    },
                    {
                      id: "family",
                      label: "Three-night family stay",
                      onSelect: () => setLines(stayExample(cards, "family")),
                    },
                    {
                      id: "start",
                      label: "Start with one room",
                      onSelect: () => setLines([makeStay(cards[0])]),
                    },
                  ]}
                />
              }
            >
              <div className="pricing-stack">
                <p className="pricing-muted">
                  Add one block for each hotel, room type, or change in room count. Rooms with the same hotel,
                  rate card and dates are priced together. Check-out is excluded.
                </p>
                {lines.map((line, index) => (
                  <StayEditor
                    key={line.id}
                    line={line}
                    index={index}
                    cards={cards}
                    suppliers={suppliers}
                    error={result.errors.get(line.id)}
                    update={(next) =>
                      setLines((before) => before.map((item) => (item.id === line.id ? next : item)))
                    }
                    duplicate={() => repeat(line)}
                    remove={
                      lines.length > 1
                        ? () => setLines((before) => before.filter((item) => item.id !== line.id))
                        : undefined
                    }
                  />
                ))}
                <div>
                  <Button leadingIcon="plus" variant="brand" onClick={add}>
                    Add room block
                  </Button>
                </div>
              </div>
            </Panel>
          </>
        }
        rail={
          <>
            <Panel
              title="Price breakdown"
              id="pricing-stay-total"
              tabIndex={-1}
              padding="none"
            >
              <div aria-live="polite">
                <ItemList items={result.totals.flatMap(({ currency, supplier, gst, cost, sell }) => [
                  { id: currency + "-supplier",
                    label: result.complete ? "Supplier price" : "Known so far",
                    value: result.complete || result.quotes.some(({ quote }) => quote.currency === currency && quote.lines.some(({ amount }) => amount !== null))
                      ? <Money value={supplier + (result.complete ? 0 : gst)} currency={currency} />
                      : <span aria-label="Not priced">—</span> },
                  ...(result.complete && cost !== null && sell !== null ? [
                    { id: currency + "-gst", label: "GST", value: gst ? <Money value={gst} currency={currency} /> : "No GST added" },
                    { id: currency + "-cost", label: "Your cost", value: <Money value={cost} currency={currency} /> },
                    { id: currency + "-markup", label: "Markup", value: <Money value={sell - cost} currency={currency} /> },
                    { id: currency + "-sell", label: <strong>Selling price</strong>, value: <Money size="lg" value={sell} currency={currency} /> },
                  ] : []),
                ])} empty={<EmptyState size="sm" title="No prices calculated yet" />} />
              </div>
              {!result.complete && <div className="vendors-receipt-alert" role="alert">
                <strong><Icon name="alert-triangle" /> Can't price this yet</strong>
                {uniqueBlockers.length ? <ItemList items={uniqueBlockers.map(({ card, label, href }) => ({
                  id: label + href, label: <TextLink href={href}>{label}</TextLink>, meta: card ? nameFor(card) : undefined,
                }))} /> : <p>Supplier confirmation is needed for this quote.</p>}
              </div>}
              {!!warnings.length && <ul className="vendors-receipt-notes pricing-inset">
                {warnings.map((warning) => <li key={warning}>{warning}</li>)}
              </ul>}
              {result.totals.length === 1 && (
                <div className="pricing-inset">
                  <ExpectedPrice
                    key={result.totals[0].currency}
                    currency={result.totals[0].currency}
                    actual={result.complete ? result.totals[0].sell : null}
                  />
                </div>
              )}
              {result.totals.length > 1 && (
                <p className="pricing-inset pricing-muted">Currencies are priced separately.</p>
              )}
            </Panel>
            <Panel title="Rooms by night" padding="none">
              <ItemList
                items={result.nights.map(({ date, properties, rooms }) => ({
                  id: date,
                  label: <DateText value={date} />,
                  meta: properties + (properties === 1 ? " hotel" : " hotels"),
                  value: rooms + (rooms === 1 ? " room" : " rooms"),
                  mono: true,
                }))}
                empty={<EmptyState size="sm" title="No rooms assigned yet" />}
              />
            </Panel>
            {result.quotes.map(({ id, card, from, to, quote, rooms }) => (
              <Panel key={id}
                title={suppliers.find(({ id }) => id === card.supplierId)?.name ?? nameFor(card)}
                meta={<span className="pricing-date"><DateText value={from} /> – <DateText value={to} /> · {rooms} {rooms === 1 ? "room" : "rooms"}</span>}
                actions={<TextLink className="pricing-card-link" href={fullCardHref(card)}>Open rate card</TextLink>}
                padding="none">
                <QuoteLines result={quote} />
              </Panel>
            ))}
          </>
        }
      />
      <div className="vendors-test-summary">
        <Button
          variant="brand"
          trailingIcon="arrow-down"
          fullWidth
          onClick={() => document.getElementById("pricing-stay-total")?.focus()}
        >
          {total?.sell != null ? (
            <>
              Selling price <Money value={total.sell} currency={total.currency} />
            </>
          ) : result.complete ? (
            "View price breakdown"
          ) : (
            "Price needs review"
          )}
        </Button>
      </div>
    </>
  );
}
