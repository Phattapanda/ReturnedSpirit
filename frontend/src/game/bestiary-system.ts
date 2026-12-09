import AsyncStorage from "@react-native-async-storage/async-storage";
import { FOREST_MONSTERS, type ForestMonsterId } from "./monster-definitions";
import { CURRENCY_KEY, normalizeCopper, notifyCurrencyChanged } from "./currency-system";

// Knowledge belongs to the player, not a save slot or a single life.
export const BESTIARY_KEY = "@knowledge:bestiary:v1";
export const BESTIARY_PRICE = 10;
export type BestiaryKnowledge = { encountered: ForestMonsterId[]; purchased: ForestMonsterId[] };
let queue: Promise<unknown> = Promise.resolve();
const listeners = new Set<() => void>();
export function subscribeBestiary(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
function enqueue<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work); queue = result.catch(() => {}); return result;
}
const validIds = (value: unknown): ForestMonsterId[] => Array.isArray(value)
  ? [...new Set(value.filter((id): id is ForestMonsterId => typeof id === "string" && Object.hasOwn(FOREST_MONSTERS, id)))] : [];
export async function loadBestiary(): Promise<BestiaryKnowledge> {
  const raw = await AsyncStorage.getItem(BESTIARY_KEY);
  let data: Partial<BestiaryKnowledge> = {};
  try { data = raw ? JSON.parse(raw) ?? {} : {}; } catch { /* Ignore malformed knowledge. */ }
  const purchased = validIds(data.purchased);
  return { encountered: validIds([...validIds(data.encountered), ...purchased]), purchased };
}
export function recordMonsterEncounter(id: ForestMonsterId): Promise<void> {
  return enqueue(async () => {
    if (!Object.hasOwn(FOREST_MONSTERS, id)) return;
    const data = await loadBestiary();
    if (data.encountered.includes(id)) return;
    data.encountered.push(id);
    await AsyncStorage.setItem(BESTIARY_KEY, JSON.stringify(data));
    listeners.forEach(listener => listener());
  });
}
export function buyBestiaryEntry(id: ForestMonsterId): Promise<string> {
  return enqueue(async () => {
    const data = await loadBestiary();
    if (!data.encountered.includes(id)) return "You must encounter this monster first.";
    if (data.purchased.includes(id)) return "Already purchased.";
    const balance = normalizeCopper(Number(await AsyncStorage.getItem(CURRENCY_KEY)));
    if (balance < BESTIARY_PRICE) return "Not enough Copper.";
    data.purchased.push(id);
    await AsyncStorage.multiSet([[BESTIARY_KEY, JSON.stringify(data)], [CURRENCY_KEY, String(balance - BESTIARY_PRICE)]]);
    notifyCurrencyChanged(balance - BESTIARY_PRICE);
    listeners.forEach(listener => listener());
    return "Monster information purchased.";
  });
}
