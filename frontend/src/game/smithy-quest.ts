import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadElapsedDays } from "./tithe-system";
import { loadCoachmanEscortState } from "./coachman-escort-system";
import { PLAYER_BAG_KEY, ITEM_CATALOG, normalizePlayerBagData, planAddToBag, removeBagItem, type PlayerBagData } from "./item-system";
import { unlockQuestBook } from "./questbook-system";
export const SMITHY_QUEST_KEY = "@game:smithy_ore_quest";
export type SmithyQuest = { status: "unseen" | "offered" | "active" | "declined" | "completed" | "expired"; guildVisited: boolean; dueDay: number | null };
const initial: SmithyQuest = { status: "unseen", guildVisited: false, dueDay: null };
let queue: Promise<unknown> = Promise.resolve();
function serial<T>(work: () => Promise<T>): Promise<T> { const task = queue.then(work); queue = task.catch(() => {}); return task; }
export function smithyQuestAtDay(state: SmithyQuest, day: number): SmithyQuest {
  return state.status === "active" && state.dueDay !== null && day >= state.dueDay ? { ...state, status: "expired" } : state;
}
export async function loadSmithyQuest(): Promise<SmithyQuest> {
  const raw = await AsyncStorage.getItem(SMITHY_QUEST_KEY);
  return smithyQuestAtDay(raw ? { ...initial, ...JSON.parse(raw) } : { ...initial }, await loadElapsedDays());
}
export function markSmithyGuildVisited() { return serial(async () => {
  const state = { ...await loadSmithyQuest(), guildVisited: true };
  await AsyncStorage.setItem(SMITHY_QUEST_KEY, JSON.stringify(state));
}); }
export function offerSmithyQuest() { return serial(async () => {
  const state = await loadSmithyQuest();
  const escort = await loadCoachmanEscortState();
  if (state.status !== "unseen" || !(state.guildVisited || escort.guildIntroductionSeen)) return state;
  const next: SmithyQuest = { ...state, status: "offered" };
  await AsyncStorage.setItem(SMITHY_QUEST_KEY, JSON.stringify(next));
  return next;
}); }
export function smithyOreCounts(bag: PlayerBagData) {
  const count = (id: string) => bag.slots.reduce((sum, item) => sum + (item?.id === id ? item.quantity : 0), 0);
  return { copper: count("ore_copper"), iron: count("ore_iron") };
}
function addReward(bag: PlayerBagData, id: string, quantity: number): PlayerBagData | null {
  const entry = ITEM_CATALOG[id];
  const plan = planAddToBag({ id, itemType: id, name: entry.name, quantity, attributes: [...entry.attributes] }, bag);
  return plan.canTransfer && !plan.remainderQty ? { ...bag, slots: plan.updatedSlots } : null;
}
export type SmithyResult = { ok: boolean; message?: string; state: SmithyQuest; bag?: PlayerBagData };
export function chooseSmithyQuest(accept: boolean): Promise<SmithyResult> { return serial(async () => {
  const state = await loadSmithyQuest();
  if (state.status !== "offered") return { ok: false, state };
  if (!accept) {
    const next: SmithyQuest = { ...state, status: "declined" };
    await AsyncStorage.setItem(SMITHY_QUEST_KEY, JSON.stringify(next)); return { ok: true, state: next };
  }
  const bag = normalizePlayerBagData(JSON.parse(await AsyncStorage.getItem(PLAYER_BAG_KEY) ?? "null"));
  const nextBag = addReward(bag, "mining_permit", 2);
  if (!nextBag) return { ok: false, state, message: "Make room in your bag for two Mining Permits." };
  const next: SmithyQuest = { ...state, status: "active", dueDay: await loadElapsedDays() + 7 };
  await AsyncStorage.multiSet([[SMITHY_QUEST_KEY, JSON.stringify(next)], [PLAYER_BAG_KEY, JSON.stringify(nextBag)]]);
  await unlockQuestBook();
  return { ok: true, state: next, bag: nextBag };
}); }
export function submitSmithyMaterials(): Promise<SmithyResult> { return serial(async () => {
  const state = await loadSmithyQuest();
  if (state.status !== "active") return { ok: false, state, message: state.status === "expired" ? "The quest deadline has passed." : "This quest is not active." };
  let bag = normalizePlayerBagData(JSON.parse(await AsyncStorage.getItem(PLAYER_BAG_KEY) ?? "null"));
  const counts = smithyOreCounts(bag);
  if (counts.copper < 6 || counts.iron < 4) return { ok: false, state, message: "Bring 6 Copper Ore and 4 Iron Ore in your bag." };
  for (const [id, quantity] of [["ore_copper", 6], ["ore_iron", 4]] as const) {
    let remaining = quantity as number;
    for (let slot = 0; slot < bag.slots.length && remaining > 0; slot++) {
      const item = bag.slots[slot]; if (item?.id !== id) continue;
      const removed = Math.min(remaining, item.quantity); bag = removeBagItem(bag, slot, removed); remaining -= removed;
    }
  }
  const painted = addReward(bag, "magical_paint", 3);
  const rewarded = painted && addReward(painted, "mining_permit", 1);
  if (!rewarded) return { ok: false, state, message: "Make room in your bag for the quest rewards." };
  const next: SmithyQuest = { ...state, status: "completed" };
  await AsyncStorage.multiSet([[SMITHY_QUEST_KEY, JSON.stringify(next)], [PLAYER_BAG_KEY, JSON.stringify(rewarded)]]);
  return { ok: true, state: next, bag: rewarded };
}); }
