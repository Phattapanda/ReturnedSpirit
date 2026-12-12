import AsyncStorage from "@react-native-async-storage/async-storage";
import { DEFAULT_BAG, ITEM_CATALOG, PLAYER_BAG_KEY, normalizePlayerBagData, removeBagItem, planAddToBag, type BagItem } from "./item-system";

export const MINE_KEY = "@game:mine:v1";
export const MINE_SIZE = 5;
export const MINE_MAX_FLOOR = 15;
export function mineGridSize(floor: number): number { return floor >= 11 ? 7 : floor >= 6 ? 6 : MINE_SIZE; }
export type MineContent = "empty" | "coal" | "ore_copper" | "ore_iron" | "ore_silver" | "ore_gold" | "stone_ice" | "stone_lightning" | "stone_fire" | "shaft";
export type MineTile = { content: MineContent; dug: boolean; collected: boolean };
export type MineState = { version: 1; active: boolean; floor: number; tiles: MineTile[] };
export type MineResult = { state: MineState; message: string; ok: boolean };
let queue: Promise<unknown> = Promise.resolve();
function serialized<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work); queue = result.catch(() => {}); return result;
}
/** Five-point steps from 5% to 25%, then back to zero permanently. */
function resourceChance(floor: number, firstFloor: number): number {
  const step = Math.floor(floor) - firstFloor;
  if (step < 0 || !Number.isFinite(step)) return 0;
  return Math.max(0, 5 - Math.abs(step - 4)) / 20;
}
export function mineChances(floor: number) {
  return { coal: resourceChance(floor, 1), copper: resourceChance(floor, 1), iron: resourceChance(floor, 4), silver: resourceChance(floor, 8), gold: resourceChance(floor, 12), ice: floor >= 3 ? 0.05 : 0, lightning: floor >= 3 ? 0.05 : 0, fire: floor >= 3 ? 0.05 : 0 };
}

export function createMineFloor(floor = 1, random = Math.random): MineState {
  const depth = Math.max(1, Math.min(MINE_MAX_FLOOR, Math.floor(floor)));
  const tileCount = mineGridSize(depth) ** 2;
  const shaftIndex = depth < MINE_MAX_FLOOR ? Math.floor(random() * tileCount) : -1;
  const chances = mineChances(depth);
  const loot: [MineContent, number][] = [["coal", chances.coal], ["ore_copper", chances.copper], ["ore_iron", chances.iron], ["ore_silver", chances.silver], ["ore_gold", chances.gold], ["stone_ice", chances.ice], ["stone_lightning", chances.lightning], ["stone_fire", chances.fire]];
  return { version: 1, active: true, floor: depth, tiles: Array.from({ length: tileCount }, (_, index) => {
    const roll = random();
    let content: MineContent = "empty";
    let threshold = 0;
    for (const [item, chance] of loot) {
      threshold += chance;
      if (roll < threshold) { content = item; break; }
    }
    return { content: index === shaftIndex ? "shaft" : content, dug: false, collected: false };
  }) };
}
function decode(raw: string | null): MineState | null {
  try {
    const data = raw ? JSON.parse(raw) : null;
    if (!data || data.version !== 1 || typeof data.active !== "boolean" || !Number.isInteger(data.floor) || data.floor < 1 || data.floor > MINE_MAX_FLOOR || !Array.isArray(data.tiles) || data.tiles.length !== mineGridSize(data.floor) ** 2) return null;
    if (!data.tiles.every((tile: MineTile) => tile && ["empty", "coal", "ore_copper", "ore_iron", "ore_silver", "ore_gold", "stone_ice", "stone_lightning", "stone_fire", "shaft"].includes(tile.content) && typeof tile.dug === "boolean" && typeof tile.collected === "boolean")) return null;
    const shafts = data.tiles.filter((tile: MineTile) => tile.content === "shaft").length;
    // Older saves ended on floor 5 or 10. Add an exit without discarding existing loot.
    if ((data.floor === 5 || data.floor === 10) && shafts === 0) {
      const index = data.tiles.findIndex((tile: MineTile) => tile.content === "empty" || tile.collected);
      if (index >= 0) data.tiles[index] = { content: "shaft", dug: data.tiles[index].dug, collected: false };
    } else if (shafts !== (data.floor < MINE_MAX_FLOOR ? 1 : 0)) return null;
    return data;
  } catch { return null; }
}
async function load(): Promise<MineState> {
  const existing = decode(await AsyncStorage.getItem(MINE_KEY));
  if (existing?.active) return existing;
  throw new Error("You need to enter the mine with a Mining Permit first.");
}
export function loadActiveMine(): Promise<MineState | null> {
  return serialized(async () => { const state = decode(await AsyncStorage.getItem(MINE_KEY)); return state?.active ? state : null; });
}
export function enterMine(): Promise<MineState> { return serialized(async () => {
  const existing = decode(await AsyncStorage.getItem(MINE_KEY));
  if (existing?.active) return existing;
  const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
  const bag = normalizePlayerBagData(rawBag ? JSON.parse(rawBag) : DEFAULT_BAG);
  const slot = bag.slots.findIndex(item => item?.id === "mining_permit" && item.quantity > 0);
  if (slot < 0) throw new Error("You need a Mining Permit to enter the mine.");
  const state = createMineFloor();
  await AsyncStorage.multiSet([[MINE_KEY, JSON.stringify(state)], [PLAYER_BAG_KEY, JSON.stringify(removeBagItem(bag, slot, 1))]]);
  return state;
}); }

/** Expected floor prevents queued taps from operating on the newly generated floor. */
export function tapMineTile(index: number, expectedFloor: number): Promise<MineResult> {
  return serialized(async () => {
    const state = await load();
    const result = (message: string, ok = false): MineResult => ({ state, message, ok });
    if (state.floor !== expectedFloor || !Number.isInteger(index) || index < 0 || index >= state.tiles.length) return result("The mine has changed. Please try again.");
    const tile = state.tiles[index];
    if (tile.dug && (tile.content === "empty" || tile.collected)) return result("Nothing left here.");
    if (tile.dug && tile.content !== "shaft") {
      const rawBag = await AsyncStorage.getItem(PLAYER_BAG_KEY);
      const bag = normalizePlayerBagData(rawBag ? JSON.parse(rawBag) : DEFAULT_BAG);
      if (!bag.unlocked) return result("You need a bag to collect this item.");
      const catalog = ITEM_CATALOG[tile.content];
      const item: BagItem = { id: tile.content, itemType: tile.content, name: catalog.name, quantity: 1, attributes: [...catalog.attributes] };
      const plan = planAddToBag(item, bag);
      if (!plan.canTransfer || plan.remainderQty) return result("Your bag is full. The item stays on the ground.");
      tile.collected = true;
      // A completely loot-filled legacy final floor gains its exit as soon as a space is cleared.
      state.tiles = decode(JSON.stringify(state))!.tiles;
      await AsyncStorage.multiSet([[MINE_KEY, JSON.stringify(state)], [PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots })]]);
      return result(`${catalog.name} collected.`, true);
    }
    if (tile.dug && tile.content === "shaft") {
      const next = createMineFloor(state.floor + 1);
      await AsyncStorage.setItem(MINE_KEY, JSON.stringify(next));
      return { state: next, ok: true, message: "You descend. Everything on the previous floor is left behind." };
    }
    const stamina = Math.max(0, Number(await AsyncStorage.getItem("@game:stamina")) || 0);
    if (stamina < 1) return result("You need 1 Stamina.");
    const spent = Math.max(0, Number(await AsyncStorage.getItem("@game:stamina_spent_today")) || 0);
    // Contents are rolled once when entering a floor, never again on a tap or reload.
    const next = state;
    tile.dug = true;
    await AsyncStorage.multiSet([[MINE_KEY, JSON.stringify(next)], ["@game:stamina", String(stamina - 1)], ["@game:stamina_spent_today", String(spent + 1)]]);
    return { state: next, ok: true, message: tile.content === "shaft" ? "A passage down! Tap it again to descend and leave this floor behind."
      : tile.content === "empty" ? "Nothing found." : `${ITEM_CATALOG[tile.content].name} found. Tap it to collect.` };
  });
}
export function leaveMine(): Promise<void> {
  return serialized(async () => {
    const state = decode(await AsyncStorage.getItem(MINE_KEY));
    if (state) await AsyncStorage.setItem(MINE_KEY, JSON.stringify({ ...state, active: false }));
  });
}
