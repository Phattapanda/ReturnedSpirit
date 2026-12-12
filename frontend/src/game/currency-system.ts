import AsyncStorage from "@react-native-async-storage/async-storage";
import { audioEngine } from "@/src/audio/audioEngine";
import { PLAYER_STATS_KEY, normalizePlayerStats } from "@/src/game/player-stats";

/**
 * Currency is stored canonically as one non-negative Copper value.
 * Silver and Gold are display denominations only and are always derived from Copper.
 */
export const CURRENCY_KEY = "@game:currency_copper";

export const COPPER_PER_SILVER = 100;
export const SILVER_PER_GOLD = 100;
export const COPPER_PER_GOLD = COPPER_PER_SILVER * SILVER_PER_GOLD;
export const DEFAULT_CURRENCY_COPPER = 0;

export type CurrencyBreakdown = {
  gold: number;
  silver: number;
  copper: number;
};

type CurrencyListener = (totalCopper: number) => void;
const currencyListeners = new Set<CurrencyListener>();

function emitCurrency(totalCopper: number) {
  for (const listener of currencyListeners) listener(totalCopper);
}

/** Notify mounted HUDs after another system persisted a currency change atomically. */
export function notifyCurrencyChanged(totalCopper: number): void {
  emitCurrency(normalizeCopper(totalCopper));
}

/** Subscribe to in-session currency changes made through this module. */
export function subscribeCurrency(listener: CurrencyListener): () => void {
  currencyListeners.add(listener);
  return () => currencyListeners.delete(listener);
}

/** Keep persisted currency safe and deterministic: whole Copper, never negative. */
export function normalizeCopper(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_CURRENCY_COPPER;
  return Math.max(0, Math.floor(value));
}

/** Convert canonical Copper into display denominations. */
export function copperToDenominations(totalCopper: number): CurrencyBreakdown {
  let remaining = normalizeCopper(totalCopper);
  const gold = Math.floor(remaining / COPPER_PER_GOLD);
  remaining %= COPPER_PER_GOLD;
  const silver = Math.floor(remaining / COPPER_PER_SILVER);
  const copper = remaining % COPPER_PER_SILVER;
  return { gold, silver, copper };
}

/** Format a Copper amount using the largest available coin denominations. */
export function formatCurrencyAmount(totalCopper: number): string {
  const { gold, silver, copper } = copperToDenominations(totalCopper);
  const parts = [
    gold > 0 ? `${gold} Gold Coin${gold === 1 ? "" : "s"}` : null,
    silver > 0 ? `${silver} Silver Coin${silver === 1 ? "" : "s"}` : null,
    copper > 0 || (gold === 0 && silver === 0)
      ? `${copper} Copper Coin${copper === 1 ? "" : "s"}`
      : null,
  ];
  return parts.filter((part): part is string => part !== null).join(" · ");
}

/** Convert denominations back into canonical Copper. Useful for future prices/tools. */
export function denominationsToCopper(balance: Partial<CurrencyBreakdown>): number {
  return normalizeCopper(
    (balance.gold ?? 0) * COPPER_PER_GOLD +
    (balance.silver ?? 0) * COPPER_PER_SILVER +
    (balance.copper ?? 0),
  );
}

export async function loadCurrencyCopper(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(CURRENCY_KEY);
    if (raw === null) return DEFAULT_CURRENCY_COPPER;
    return normalizeCopper(Number(raw));
  } catch {
    return DEFAULT_CURRENCY_COPPER;
  }
}

export async function saveCurrencyCopper(totalCopper: number): Promise<number> {
  const normalized = normalizeCopper(totalCopper);
  const previousRaw = await AsyncStorage.getItem(CURRENCY_KEY);
  const previous = previousRaw === null ? DEFAULT_CURRENCY_COPPER : normalizeCopper(Number(previousRaw));
  await AsyncStorage.setItem(CURRENCY_KEY, String(normalized));
  emitCurrency(normalized);
  if (normalized < previous) audioEngine.playSoundEffect("losemoney", { maxDurationMs: 2200 });
  return normalized;
}

/** Add Copper and persist the resulting canonical balance. */
export async function addCurrencyCopper(amount: number): Promise<number> {
  const current = await loadCurrencyCopper();
  return saveCurrencyCopper(current + normalizeCopper(amount));
}

/** Final income preview, using exactly the same rounding as the payout. */
export function incomeCopper(amount: number, bonusPercent: number): number {
  return Math.ceil(normalizeCopper(amount) * (1 + bonusPercent / 100));
}

/** Preview income using the persisted run trait. */
export async function previewIncomeCopper(amount: number): Promise<number> {
  const rawStats = await AsyncStorage.getItem(PLAYER_STATS_KEY);
  const bonusPercent = normalizePlayerStats(rawStats ? JSON.parse(rawStats) : null).incomeBonusPercent;
  return incomeCopper(amount, bonusPercent);
}

/** Add earned income and apply the active next-run income trait. */
export async function addIncomeCopper(amount: number): Promise<number> {
  return addCurrencyCopper(await previewIncomeCopper(amount));
}

export async function canAffordCopper(cost: number): Promise<boolean> {
  const current = await loadCurrencyCopper();
  return current >= normalizeCopper(cost);
}

/** Return null when funds are insufficient; otherwise persist and return the new balance. */
export async function spendCurrencyCopper(cost: number): Promise<number | null> {
  const normalizedCost = normalizeCopper(cost);
  const current = await loadCurrencyCopper();
  if (current < normalizedCost) return null;
  return saveCurrencyCopper(current - normalizedCost);
}
