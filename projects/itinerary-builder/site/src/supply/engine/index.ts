import type { RateCard } from "../types";
import { quoteActivity } from "./activity";
import { quoteContext } from "./shared";
import { quoteStay } from "./stay";
import { quoteTransport } from "./transport";
import type { QuoteRequest, QuoteResult } from "./types";
import { quoteVisa } from "./visa";

export { quoteActivity, quoteStay, quoteTransport, quoteVisa };
export { requestFromProposal } from "./proposal";
export type * from "./types";

export function quoteService(
  card: RateCard,
  request: QuoteRequest,
): QuoteResult {
  switch (card.kind) {
    case "stay":
      if (request.kind === "stay") return quoteStay(card, request);
      break;
    case "transport":
      if (request.kind === "transport") return quoteTransport(card, request);
      break;
    case "activity":
      if (request.kind === "activity") return quoteActivity(card, request);
      break;
    case "visa":
      if (request.kind === "visa") return quoteVisa(card, request);
      break;
  }
  return quoteContext(card, request).result();
}
