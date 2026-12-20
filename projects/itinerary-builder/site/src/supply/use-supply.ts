import { useSyncExternalStore } from "react";
import { getSupplySnapshot, subscribeSupply } from "./store";
import type { SupplyData } from "./types";

const emptySupply: SupplyData = {
  vendors: [],
  suppliers: [],
  links: [],
  rateCards: [],
};
const emptySnapshot = () => emptySupply;
const skipSubscription = () => () => {};

export function useSupply(enabled = true): SupplyData {
  return useSyncExternalStore(
    enabled ? subscribeSupply : skipSubscription,
    enabled ? getSupplySnapshot : emptySnapshot,
    enabled ? getSupplySnapshot : emptySnapshot,
  );
}
