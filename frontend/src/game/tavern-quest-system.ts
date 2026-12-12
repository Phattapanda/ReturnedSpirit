import { gardenItemCount, gardenStorageFits } from "@/src/game/garden-storage-limits";
import AsyncStorage from "@react-native-async-storage/async-storage";

import { addIncomeCopper } from "@/src/game/currency-system";
import { normalizePlayerStats, PLAYER_STATS_KEY } from "@/src/game/player-stats";
import {
  DEFAULT_BAG,
  ITEM_CATALOG,
  PLAYER_BAG_KEY,
  normalizePlayerBagData,
  planAddToBag,
  type BagItem,
} from "@/src/game/item-system";
import { GARDEN_INVENTORY_KEY, normalizeGardenInventory } from "@/src/game/tavern-return-storage";

export const TAVERN_QUEST_STATE_KEY = "@game:tavern_quests";

export type TavernQuestId = "reach_level_25" | "reach_level_10" | "reach_level_5" | "clean_guest_area" | "build_second_plot" | "serve_food" | "serve_water" | "serve_guests" | "standard_ale_ingredients" | "rupert_coal";
export type BrewQuestItemId = "dried_hop_cones" | "malted_barley" | "brewers_yeast";

export type TavernQuestState = {
  version: 1;
  coalQuestUnlocked: boolean;
  claimed: Record<TavernQuestId, boolean>;
  foodServed: number;
  waterServed: number;
  guestsServed: number;
  cleanRewardSynchronized: boolean;
  aleIngredientsDialogueSeen: boolean;
  purchasedBrewItems: Partial<Record<BrewQuestItemId, boolean>>;
};

export const DEFAULT_TAVERN_QUEST_STATE: TavernQuestState = {
  version: 1,
  coalQuestUnlocked: false,
  claimed: {
    reach_level_25: false,
    reach_level_10: false,
    reach_level_5: false,
    rupert_coal: false,
    clean_guest_area: false,
    build_second_plot: false,
    serve_food: false,
    serve_water: false,
    serve_guests: false,
    standard_ale_ingredients: false,
  },
  foodServed: 0,
  waterServed: 0,
  guestsServed: 0,
  cleanRewardSynchronized: false,
  aleIngredientsDialogueSeen: false,
  purchasedBrewItems: {},
};

const listeners = new Set<(state: TavernQuestState) => void>();
let writeQueue: Promise<unknown> = Promise.resolve();

function normalizeState(raw: unknown): TavernQuestState {
  const value = raw && typeof raw === "object" ? raw as Partial<TavernQuestState> : {};
  const claimed: Partial<Record<TavernQuestId, boolean>> = value.claimed && typeof value.claimed === "object" ? value.claimed : {};
  return {
    version: 1,
    coalQuestUnlocked: value.coalQuestUnlocked === true,
    claimed: {
      reach_level_25: claimed.reach_level_25 === true,
      reach_level_10: claimed.reach_level_10 === true,
      reach_level_5: claimed.reach_level_5 === true,
      rupert_coal: claimed.rupert_coal === true,
      clean_guest_area: claimed.clean_guest_area === true,
      build_second_plot: claimed.build_second_plot === true,
      serve_food: claimed.serve_food === true,
      serve_water: claimed.serve_water === true,
      serve_guests: claimed.serve_guests === true,
      standard_ale_ingredients: claimed.standard_ale_ingredients === true,
    },
    foodServed: Math.min(5, Math.max(0, Math.floor(Number(value.foodServed) || 0))),
    waterServed: Math.min(5, Math.max(0, Math.floor(Number(value.waterServed) || 0))),
    guestsServed: Math.min(50, Math.max(0, Math.floor(Number(value.guestsServed) || 0))),
    cleanRewardSynchronized: value.cleanRewardSynchronized === true,
    aleIngredientsDialogueSeen: value.aleIngredientsDialogueSeen ?? claimed.serve_water === true,
    purchasedBrewItems: {
      dried_hop_cones: value.purchasedBrewItems?.dried_hop_cones === true,
      malted_barley: value.purchasedBrewItems?.malted_barley === true,
      brewers_yeast: value.purchasedBrewItems?.brewers_yeast === true,
    },
  };
}

export async function loadTavernQuestState(): Promise<TavernQuestState> {
  try {
    const raw = await AsyncStorage.getItem(TAVERN_QUEST_STATE_KEY);
    return normalizeState(raw ? JSON.parse(raw) : null);
  } catch {
    return normalizeState(null);
  }
}

export async function loadLevelQuestProgress(): Promise<number> {
  const raw = await AsyncStorage.getItem(PLAYER_STATS_KEY);
  return normalizePlayerStats(raw ? JSON.parse(raw) : null).level;
}

export function unlockRupertCoalQuest(): Promise<TavernQuestState> {
  const task = writeQueue.then(async () => saveState({ ...await loadTavernQuestState(), coalQuestUnlocked: true }));
  writeQueue = task.catch(() => undefined);
  return task;
}

export async function countRupertQuestCoal(): Promise<number> {
  const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
  const bag = normalizePlayerBagData(rawBag ? JSON.parse(rawBag) : DEFAULT_BAG);
  const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
  return [...bag.slots, ...inventory].reduce((sum, item) => sum + (item?.id === "coal" ? item.quantity : 0), 0);
}

async function saveState(state: TavernQuestState): Promise<TavernQuestState> {
  const normalized = normalizeState(state);
  await AsyncStorage.setItem(TAVERN_QUEST_STATE_KEY, JSON.stringify(normalized));
  listeners.forEach((listener) => listener(normalized));
  return normalized;
}

export function subscribeTavernQuests(listener: (state: TavernQuestState) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export async function notifyTavernQuestPrerequisitesChanged(): Promise<void> {
  const state = await loadTavernQuestState();
  listeners.forEach((listener) => listener(state));
}

export function recordTavernService(kind: "food" | "water"): Promise<TavernQuestState> {
  const task = writeQueue.then(async () => {
    const state = await loadTavernQuestState();
    const guestsServed = state.claimed.serve_food && !state.claimed.serve_guests
      ? Math.min(50, state.guestsServed + 1)
      : state.guestsServed;
    if (kind === "food" && state.claimed.clean_guest_area && !state.claimed.serve_food) {
      return saveState({ ...state, foodServed: Math.min(5, state.foodServed + 1) });
    }
    if (kind === "water" && state.claimed.serve_food && !state.claimed.serve_water) {
      return saveState({ ...state, waterServed: Math.min(5, state.waterServed + 1), guestsServed });
    }
    if (guestsServed !== state.guestsServed) return saveState({ ...state, guestsServed });
    return state;
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

export type ClaimTavernQuestResult =
  | { ok: true; state: TavernQuestState; reward: "outfit_leather" | "recipe" | "potato_soup" | "potion" | "carrot_seed" | "copper" | "ale_upgrade" | "guest_rooms" | "fertilizer" | "guest_capacity"; playerBag?: ReturnType<typeof normalizePlayerBagData> }
  | { ok: false; reason: "garden_full" | "bag_full" | "not_ready"; state: TavernQuestState };

export function claimTavernQuest(id: TavernQuestId): Promise<ClaimTavernQuestResult> {
  const task = writeQueue.then(() => claimTavernQuestNow(id));
  writeQueue = task.catch(() => undefined);
  return task;
}

export function markAleIngredientsDialogueSeen(): Promise<TavernQuestState> {
  const task = writeQueue.then(async () => {
    const state = await loadTavernQuestState();
    return state.claimed.serve_water ? saveState({ ...state, aleIngredientsDialogueSeen: true }) : state;
  });
  writeQueue = task.catch(() => undefined);
  return task;
}

async function claimTavernQuestNow(id: TavernQuestId): Promise<ClaimTavernQuestResult> {
  const state = await loadTavernQuestState();
  if (state.claimed[id]) return { ok: false, reason: "not_ready", state };

  if (id === "reach_level_5" || id === "reach_level_10" || id === "reach_level_25") {
    const isLevel10 = id === "reach_level_10";
    const isLevel25 = id === "reach_level_25";
    if (isLevel25 && !state.claimed.reach_level_10) return { ok: false, reason: "not_ready", state };
    if (isLevel10 && !state.claimed.reach_level_5) return { ok: false, reason: "not_ready", state };
    if (await loadLevelQuestProgress() < (isLevel25 ? 25 : isLevel10 ? 10 : 5)) return { ok: false, reason: "not_ready", state };
    const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
    const bag = normalizePlayerBagData(rawBag ? JSON.parse(rawBag) : DEFAULT_BAG);
    const itemId = isLevel25 ? "leather" : isLevel10 ? "recipe" : "soup_potato";
    const item = ITEM_CATALOG[itemId];
    const reward: BagItem = { id: itemId, itemType: itemId, name: item.name, quantity: isLevel25 ? 9 : 2,
      attributes: [...item.attributes], ...(item.mealTags ? { mealTags: [...item.mealTags] } : {}) };
    const plan = planAddToBag(reward, bag);
    if (!plan.canTransfer || plan.remainderQty > 0) return { ok: false, reason: "bag_full", state };
    const nextBag = { ...bag, slots: plan.updatedSlots };
    const next = { ...state, claimed: { ...state.claimed, [id]: true } };
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify(nextBag)],
      [TAVERN_QUEST_STATE_KEY, JSON.stringify(next)],
    ]);
    listeners.forEach((listener) => listener(next));
    return { ok: true, state: next, reward: isLevel25 ? "outfit_leather" : isLevel10 ? "recipe" : "potato_soup", playerBag: nextBag };
  }

  if (id === "rupert_coal") {
    if (!state.coalQuestUnlocked) return { ok: false, reason: "not_ready", state };
    const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
    const bag = normalizePlayerBagData(rawBag ? JSON.parse(rawBag) : DEFAULT_BAG);
    const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    const owned = [...bag.slots, ...inventory].reduce((sum, item) => sum + (item?.id === "coal" ? item.quantity : 0), 0);
    if (owned < 10) return { ok: false, reason: "not_ready", state };
    let remaining = 10;
    const consume = <T extends { id: string; quantity: number }>(item: T | null): T | null => {
      if (!item || item.id !== "coal" || remaining === 0) return item;
      const taken = Math.min(item.quantity, remaining);
      remaining -= taken;
      return item.quantity === taken ? null : { ...item, quantity: item.quantity - taken };
    };
    const nextBag = { ...bag, slots: bag.slots.map(consume) };
    const nextInventory = inventory.map(consume).filter((item): item is NonNullable<typeof item> => item !== null);
    const { loadPostGuestTutorialState, POST_GUEST_TUTORIAL_STATE_KEY } = await import("@/src/game/post-guest-tutorial");
    const post = await loadPostGuestTutorialState();
    const next = { ...state, claimed: { ...state.claimed, rupert_coal: true } };
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify(nextBag)],
      [GARDEN_INVENTORY_KEY, JSON.stringify(nextInventory)],
      [POST_GUEST_TUTORIAL_STATE_KEY, JSON.stringify({ ...post, warmTavernUnlocked: true })],
      [TAVERN_QUEST_STATE_KEY, JSON.stringify(next)],
    ]);
    listeners.forEach((listener) => listener(next));
    return { ok: true, state: next, reward: "guest_capacity", playerBag: nextBag };
  }

  if (id === "standard_ale_ingredients") {
    const { loadPostGuestTutorialState } = await import("@/src/game/post-guest-tutorial");
    const post = await loadPostGuestTutorialState();
    if (!state.claimed.serve_water || !state.aleIngredientsDialogueSeen || !post.aleServiceUnlocked) {
      return { ok: false, reason: "not_ready", state };
    }
    const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    if (!gardenStorageFits(gardenItemCount(inventory, "standard_fertilizer"), 5)) return { ok: false, reason: "garden_full", state };
    const fertilizer = inventory.find((item) => item.id === "standard_fertilizer");
    if (fertilizer) fertilizer.quantity += 5;
    else inventory.push({ id: "standard_fertilizer", itemType: "fertilizer", name: "Standard Fertilizer", quantity: 5 });
    const next = { ...state, claimed: { ...state.claimed, standard_ale_ingredients: true } };
    await AsyncStorage.multiSet([
      [GARDEN_INVENTORY_KEY, JSON.stringify(inventory)],
      [TAVERN_QUEST_STATE_KEY, JSON.stringify(next)],
    ]);
    listeners.forEach((listener) => listener(next));
    return { ok: true, state: next, reward: "fertilizer" };
  }

  if (id === "clean_guest_area") {
    const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
    const bag = rawBag ? normalizePlayerBagData(JSON.parse(rawBag)) : { ...DEFAULT_BAG, slots: [...DEFAULT_BAG.slots] };
    const reward: BagItem = { id: "potion_stamina_low_grade", itemType: "consumable", name: "Low Grade Stamina Potion", quantity: 1 };
    const plan = planAddToBag(reward, bag);
    if (!plan.canTransfer || plan.remainderQty > 0) return { ok: false, reason: "bag_full", state };
    const next = { ...state, cleanRewardSynchronized: true, claimed: { ...state.claimed, clean_guest_area: true } };
    const nextBag = { ...bag, slots: plan.updatedSlots };
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify(nextBag)],
      [TAVERN_QUEST_STATE_KEY, JSON.stringify(next)],
    ]);
    listeners.forEach((listener) => listener(next));
    return { ok: true, state: next, reward: "potion", playerBag: nextBag };
  }

  if (id === "build_second_plot") {
    const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    if (!gardenStorageFits(gardenItemCount(inventory, "seed_carrot"), 1)) return { ok: false, reason: "garden_full", state };
    const existing = inventory.find((item) => item.id === "seed_carrot");
    if (existing) existing.quantity += 1;
    else inventory.push({ id: "seed_carrot", itemType: "seed", name: "Carrot Seed", quantity: 1 });
    const next = { ...state, claimed: { ...state.claimed, build_second_plot: true } };
    await AsyncStorage.multiSet([
      [GARDEN_INVENTORY_KEY, JSON.stringify(inventory)],
      [TAVERN_QUEST_STATE_KEY, JSON.stringify(next)],
    ]);
    listeners.forEach((listener) => listener(next));
    return { ok: true, state: next, reward: "carrot_seed" };
  }

  if (id === "serve_food" && state.foodServed >= 5 && state.claimed.clean_guest_area) {
    const next = { ...state, claimed: { ...state.claimed, serve_food: true } };
    await saveState(next);
    await addIncomeCopper(25);
    return { ok: true, state: next, reward: "copper" };
  }

  if (id === "serve_water" && state.waterServed >= 5 && state.claimed.serve_food) {
    const next = { ...state, claimed: { ...state.claimed, serve_water: true } };
    await saveState(next);
    return { ok: true, state: next, reward: "ale_upgrade" };
  }

  if (id === "serve_guests" && state.guestsServed >= 50 && state.claimed.serve_food) {
    const next = { ...state, claimed: { ...state.claimed, serve_guests: true } };
    await saveState(next);
    return { ok: true, state: next, reward: "guest_rooms" };
  }

  return { ok: false, reason: "not_ready", state };
}

export async function markBrewQuestItemPurchased(id: BrewQuestItemId): Promise<TavernQuestState> {
  const state = await loadTavernQuestState();
  return saveState({ ...state, purchasedBrewItems: { ...state.purchasedBrewItems, [id]: true } });
}

/** Repairs saves produced before quest rewards updated the live room inventory. */
export async function repairLegacyCleanQuestReward(): Promise<ReturnType<typeof normalizePlayerBagData> | null> {
  const state = await loadTavernQuestState();
  if (!state.claimed.clean_guest_area || state.cleanRewardSynchronized) return null;
  const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
  const bag = rawBag ? normalizePlayerBagData(JSON.parse(rawBag)) : { ...DEFAULT_BAG, slots: [...DEFAULT_BAG.slots] };
  const alreadyPresent = bag.slots.some((item) => item?.id === "potion_stamina_low_grade");
  let nextBag = bag;
  if (!alreadyPresent) {
    const reward: BagItem = { id: "potion_stamina_low_grade", itemType: "consumable", name: "Low Grade Stamina Potion", quantity: 1 };
    const plan = planAddToBag(reward, bag);
    if (!plan.canTransfer || plan.remainderQty > 0) return null;
    nextBag = { ...bag, slots: plan.updatedSlots };
  }
  const nextState = { ...state, cleanRewardSynchronized: true };
  await AsyncStorage.multiSet([[PLAYER_BAG_KEY, JSON.stringify(nextBag)], [TAVERN_QUEST_STATE_KEY, JSON.stringify(nextState)]]);
  listeners.forEach((listener) => listener(nextState));
  return nextBag;
}

export function isAleUpgradeQuestUnlocked(state: TavernQuestState): boolean {
  return state.claimed.serve_water;
}
