import AsyncStorage from "@react-native-async-storage/async-storage";
import { PLAYER_BAG_KEY, normalizePlayerBagData, canStack, type BagItem, type PlayerBagData } from "./item-system";
import { loadElapsedDays } from "./tithe-system";
import { loadProgressionState, PROGRESSION_STATE_KEY } from "./progression";

export const ELLIE_STORY_KEY = "@game:ellie_story";
export const ELLIE_HELP_KARMA = 10;
export type EllieChoice = "guard" | "help" | "kill";
export type EllieStory = { phase: "intro" | EllieChoice | "done" | "dead"; index: number; pouch: BagItem; slot: number; choice?: EllieChoice; nameKnown: boolean };
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(operation: () => Promise<T>): Promise<T> {
  const result = queue.then(operation);
  queue = result.catch(() => undefined);
  return result;
}
export async function loadEllieStory(): Promise<EllieStory | null> {
  const raw = await AsyncStorage.getItem(ELLIE_STORY_KEY);
  return raw ? JSON.parse(raw) as EllieStory : null;
}
export function eligibleHerbSlot(elapsedDays: number, bag: PlayerBagData): number {
  // Day one starts with zero elapsed days: twenty completed days means day 21.
  if (elapsedDays < 20 || !bag.unlocked) return -1;
  return bag.slots.findIndex(item => item?.id === "bag_herb" && item.quantity > 0 && item.containedItem === "herbs" && (item.containedQuantity ?? 0) > 0);
}
export function beginEllieStory(): Promise<EllieStory | null> {
  return serial(async () => {
    const existing = await loadEllieStory();
    if (existing) return existing;
    const bag = normalizePlayerBagData(JSON.parse(await AsyncStorage.getItem(PLAYER_BAG_KEY) ?? "{}"));
    const slot = eligibleHerbSlot(await loadElapsedDays(), bag);
    if (slot < 0) return null;
    const item = bag.slots[slot]!;
    const state: EllieStory = { phase: "intro", index: 0, pouch: { ...item, quantity: 1 }, slot, nameKnown: false };
    bag.slots[slot] = item.quantity > 1 ? { ...item, quantity: item.quantity - 1 } : null;
    await AsyncStorage.multiSet([[PLAYER_BAG_KEY, JSON.stringify(bag)], [ELLIE_STORY_KEY, JSON.stringify(state)]]);
    return state;
  });
}
export function advanceEllieStory(): Promise<EllieStory> {
  return serial(async () => {
    const state = (await loadEllieStory())!;
    const lengths = { intro: 7, guard: 3, help: 5, kill: 2, done: 0, dead: 0 };
    if (state.phase === "done" || state.phase === "dead") return state;
    if (state.phase === "intro" && state.index === 6) return state;
    const next = { ...state, index: state.index + 1 };
    if (state.phase === "help" && next.index >= 2) next.nameKnown = true;
    if (next.index >= lengths[state.phase]) {
      next.phase = state.phase === "kill" ? "dead" : "done";
      next.index = 0;
    }
    const updates: [string, string][] = [[ELLIE_STORY_KEY, JSON.stringify(next)]];
    if (next.phase === "dead") updates.push(["@game:life", "0"]);
    await AsyncStorage.multiSet(updates);
    return next;
  });
}
export function chooseEllieStory(choice: EllieChoice): Promise<EllieStory> {
  return serial(async () => {
    const state = (await loadEllieStory())!;
    if (state.phase !== "intro" || state.index !== 6) return state;
    const next: EllieStory = { ...state, phase: choice, index: 0, choice };
    const updates: [string, string][] = [[ELLIE_STORY_KEY, JSON.stringify(next)]];
    if (choice === "guard") {
      const bag = normalizePlayerBagData(JSON.parse(await AsyncStorage.getItem(PLAYER_BAG_KEY) ?? "{}"));
      const original = bag.slots[state.slot];
      const restoreStack = !!original && canStack(original, state.pouch) && original.quantity < bag.maxStackSize;
      const slot = !original || restoreStack ? state.slot : bag.slots.findIndex(item => !item);
      if (slot < 0) throw new Error("There is no room to return the stolen herb bag.");
      bag.slots[slot] = restoreStack ? { ...original!, quantity: original!.quantity + 1 } : state.pouch;
      updates.push([PLAYER_BAG_KEY, JSON.stringify(bag)]);
    }
    if (choice === "help") {
      const progression = await loadProgressionState();
      updates.push([PROGRESSION_STATE_KEY, JSON.stringify({ ...progression, karmaPoints: progression.karmaPoints + ELLIE_HELP_KARMA })]);
    }
    await AsyncStorage.multiSet(updates);
    return next;
  });
}
