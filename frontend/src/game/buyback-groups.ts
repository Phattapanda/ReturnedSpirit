import type { BuybackEntry } from "./city-system";

export type BuybackGroup = { entry: BuybackEntry; quantity: number };

function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b))
      .map(([key, child]) => [key, canonical(child)]));
  }
  return value;
}

/** Group only identical items at the same price; retain a real ID for buying one. */
export function groupBuybackEntries(entries: readonly BuybackEntry[]): BuybackGroup[] {
  const groups = new Map<string, BuybackGroup>();
  for (const entry of entries) {
    const { quantity: _quantity, ...properties } = entry.item;
    const key = JSON.stringify(canonical({ seller: entry.seller, day: entry.day, price: entry.price, item: properties }));
    const existing = groups.get(key);
    if (existing) existing.quantity += entry.item.quantity;
    else groups.set(key, { entry, quantity: entry.item.quantity });
  }
  return [...groups.values()];
}
