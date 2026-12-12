import { gardenItemCount, gardenStorageFits, GARDEN_STORAGE_FULL_MESSAGE } from "@/src/game/garden-storage-limits";
import { belongsInGardenStorage, normalizeSharedResources } from "@/src/game/tavern-return-storage";
import { refreshMagicalPaintOffer } from "./magical-paint";
import { COPPER_PER_SILVER, incomeCopper, previewIncomeCopper } from "./currency-system";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { audioEngine } from "@/src/audio/audioEngine";

import {
  CURRENCY_KEY,
  addIncomeCopper,
  formatCurrencyAmount,
  loadCurrencyCopper,
  notifyCurrencyChanged,
  saveCurrencyCopper,
} from "@/src/game/currency-system";
import { loadGuestState } from "@/src/game/guest-system";
import {
  DEFAULT_BAG, ITEM_ATTRIBUTE, ITEM_CATALOG, PLAYER_BAG_KEY,
  applyLifeRecovery, applyStaminaRecovery, canConsumeForStamina, isConsumable, isEdible,
  hasItemAttribute, isItemDiscardable, normalizePlayerBagData, planAddToBag, planAddToNextFreeBagSlot, removeBagItem,
  upgradeToBigBackpack, type BagItem, type PlayerBagData,
} from "@/src/game/item-system";
import { deliverMailboxMessage, type MailReward } from "@/src/game/mailbox-system";
import { DEFAULT_PLAYER_STATS, PLAYER_STATS_KEY, normalizePlayerStats } from "@/src/game/player-stats";
import { loadCoachmanEscortState, setCoachmanEscortPhase } from "@/src/game/coachman-escort-system";
import { getButcheringDefinition, rollButcheringOutputs } from "@/src/game/butchering-system";
import { addKarmaPoints } from "@/src/game/progression";
import { GARDEN_INVENTORY_KEY, normalizeGardenInventory } from "@/src/game/tavern-return-storage";
import { sortInventorySlots, type InventorySortMode } from "@/src/game/inventory-sort";

export const CITY_STATE_KEY = "@game:next_city";
export const SUPPORTER_BAG_KEY = "@game:supporter_bag";

export type SupporterId = "normal" | "healer" | "cleric" | "botanist";
export type QuestId = "wolves" | "feathers" | "camp" | "healing";
export type QuestStatus = "offered" | "accepted" | "ready" | "completed";
export type RankHQuestDefinition = {
  id: QuestId; variantId: string; type: string; rank: "H" | "G"; title: string; detail: string;
  rewardCopper: number; reputation: number; targetMonsterId?: string; targetQuantity?: number;
  requirement?: { itemId: string; quantity: number };
  investigation?: "documents" | "lost_item" | "provisions";
  minimumFloor?: number; searchChance?: number; deliveryFloor?: number;
};
export type TempleBlessingId = "endurance" | "fortune" | "protection";
export type MerchantContractId = "herb_bag" | "carrot_bag" | "herb_soup" | "carrot_soup" | "onion_soup" | "onion_bag";

export type MerchantContractDefinition = {
  id: MerchantContractId;
  title: string;
  detail: string;
  requirement: { itemId: string; quantity: number; containedItem?: string; containedQuantity?: number };
  rewardCopper: number;
  reputation: number;
};

export const MERCHANT_CONTRACTS: Record<MerchantContractId, MerchantContractDefinition> = {
  herb_bag: { id: "herb_bag", title: "Herbal Pouch Supply", detail: "Deliver a Bag of Herbs containing 11 Herbs.", requirement: { itemId: "bag_herb", quantity: 1, containedItem: "herbs", containedQuantity: 11 }, rewardCopper: 55, reputation: 5 },
  carrot_bag: { id: "carrot_bag", title: "Carrot Shipment Supply", detail: "Deliver a Bag of Carrots containing 15 Carrots.", requirement: { itemId: "bag_carrot", quantity: 1, containedItem: "carrot", containedQuantity: 15 }, rewardCopper: 100, reputation: 5 },
  herb_soup: { id: "herb_soup", title: "Herb Soup Supply", detail: "Deliver 9 Herb Soups.", requirement: { itemId: "soup_herb", quantity: 9 }, rewardCopper: 150, reputation: 7 },
  carrot_soup: { id: "carrot_soup", title: "Carrot Soup Supply", detail: "Deliver 5 Carrot Soups.", requirement: { itemId: "soup_carrot", quantity: 5 }, rewardCopper: 80, reputation: 5 },
  onion_soup: { id: "onion_soup", title: "Onion Soup Supply", detail: "Deliver 5 Onion Soups.", requirement: { itemId: "soup_onion", quantity: 5 }, rewardCopper: 150, reputation: 10 },
  onion_bag: { id: "onion_bag", title: "Onion Shipment Supply", detail: "Deliver a Bag of Onions containing 13 Onions.", requirement: { itemId: "bag_onion", quantity: 1, containedItem: "onion", containedQuantity: 13 }, rewardCopper: 180, reputation: 10 },
};

const MERCHANT_CONTRACT_IDS = Object.keys(MERCHANT_CONTRACTS) as MerchantContractId[];

export type SupporterDefinition = {
  id: SupporterId; name: string; rows: number; columns: number; slots: number; description: string;
};

export const SUPPORTERS: Record<SupporterId, SupporterDefinition> = {
  normal: { id: "normal", name: "Normal Porter", rows: 4, columns: 4, slots: 16, description: "Carries a spacious 4 × 4 Supporter Bag." },
  healer: { id: "healer", name: "Healer Porter", rows: 3, columns: 3, slots: 9, description: "Restores 10% Life when entering a floor for the first time." },
  cleric: { id: "cleric", name: "Cleric Porter", rows: 2, columns: 3, slots: 6, description: "Attacks once per round with Strength +5 and heals 10% Life every third round." },
  botanist: { id: "botanist", name: "Botanist Porter", rows: 3, columns: 4, slots: 12, description: "+15% herb and mushroom yield, Perception and Luck while searching." },
};

const BATTLE_QUESTS: readonly RankHQuestDefinition[] = [
  ["feral_rabbit", "Feral Rabbit", 55], ["wild_boar", "Wild Boar", 60], ["forest_slime", "Forest Slime", 50],
  ["wild_wolf", "Wild Wolf", 65], ["goblin_forager", "Goblin Forager", 75], ["ember_chick", "Ember Chick", 70],
].map(([monsterId, name, reward]) => ({ id: "wolves", variantId: String(monsterId), type: "Battle Quest", rank: "H", title: `Defeat 1 ${name}`, detail: `Defeat one ${name} in the Forest Dungeon.`, rewardCopper: Number(reward), reputation: 7, targetMonsterId: String(monsterId) }));
const COLLECTION_QUESTS: readonly RankHQuestDefinition[] = [
  ["slime_gel", "Slime Gel", 1], ["weak_monster_core", "Weak Monster Core", 1], ["tusk", "Tusk", 1], ["fang", "Fang", 1],
  ["ember_feather", "Ember Feather", 2], ["ember_chicken_egg", "Ember Chicken Egg", 1], ["hide", "Boar Hide", 1], ["wolf_pelt", "Wolf Pelt", 1],
].map(([itemId, name, quantity]) => ({ id: "feathers", variantId: String(itemId), type: "Collection Quest", rank: "H", title: `Collect ${quantity}× ${name}`, detail: `Bring ${quantity}× ${name} to the Adventurers’ Guild.`, rewardCopper: 40, reputation: 5, requirement: { itemId: String(itemId), quantity: Number(quantity) } }));
const INVESTIGATION_QUESTS: readonly RankHQuestDefinition[] = [
  { id: "camp", variantId: "documents", type: "Investigation Quest", rank: "H", title: "Retrieve the Researchers' Documents", detail: "Retrieve the researchers' documents from the abandoned camp in the Forest Dungeon.", rewardCopper: 75, reputation: 3, investigation: "documents", requirement: { itemId: "quest_hunters_documents", quantity: 1 } },
  { id: "camp", variantId: "lost_item", type: "Investigation Quest", rank: "H", title: "Retrieve a lost item from an adventurer", detail: "Search the Forest Dungeon for an item lost by an adventurer.", rewardCopper: 75, reputation: 3, investigation: "lost_item", requirement: { itemId: "quest_lost_adventurer_item", quantity: 1 } },
  { id: "camp", variantId: "provisions", type: "Investigation Quest", rank: "H", title: "Bring provisions to the rest area on Floor 10 in the Forest Dungeon.", detail: "Carry the Guild provisions to the Forest Rest Area on Floor 10.", rewardCopper: 75, reputation: 3, investigation: "provisions" },
];
const ALCHEMY_QUESTS: readonly RankHQuestDefinition[] = ["blue", "red", "yellow", "brown"].map((color) => ({ id: "healing", variantId: color, type: "Alchemy Quest", rank: "H", title: `Deliver 2× ${color[0].toUpperCase()}${color.slice(1)} Alchemy Powder`, detail: `Bring two ${color} Alchemy Powders to the Adventurers’ Guild.`, rewardCopper: 50, reputation: 4, requirement: { itemId: `alchemy_powder_${color}`, quantity: 2 } }));
const RANK_G_BATTLE_QUESTS: readonly RankHQuestDefinition[] = [
  ["ember_chick", "Ember Chick", 2, 100], ["ember_chicken", "Ember Chicken", 2, 140],
  ["ember_rooster", "Ember Rooster", 2, 200], ["wild_wolf", "Wild Wolf", 3, 170],
].map(([monsterId, name, quantity, reward]) => ({ id: "wolves", variantId: `g_${monsterId}`, type: "Battle Quest", rank: "G", title: `Defeat ${quantity}× ${name}`, detail: `Defeat ${quantity}× ${name} in the Forest Dungeon.`, rewardCopper: Number(reward), reputation: 7, targetMonsterId: String(monsterId), targetQuantity: Number(quantity) }));
const RANK_G_COLLECTION_QUESTS: readonly RankHQuestDefinition[] = [
  ["ember_feather", "Ember Feather", 5], ["ember_chicken_egg", "Ember Chicken Egg", 3], ["wolf_pelt", "Wolf Pelt", 3],
].map(([itemId, name, quantity]) => ({ id: "feathers", variantId: `g_${itemId}`, type: "Collection Quest", rank: "G", title: `Collect ${quantity}× ${name}`, detail: `Bring ${quantity}× ${name} to the Adventurers’ Guild.`, rewardCopper: 100, reputation: 5, requirement: { itemId: String(itemId), quantity: Number(quantity) } }));
const RANK_G_INVESTIGATION_QUESTS: readonly RankHQuestDefinition[] = [
  { id: "camp", variantId: "g_documents", type: "Investigation Quest", rank: "G", title: "Retrieve the Researchers' Documents on floor 10 or later.", detail: "Retrieve the researchers' documents on Floor 10 or later in the Forest Dungeon.", rewardCopper: 150, reputation: 3, investigation: "documents", minimumFloor: 10, requirement: { itemId: "quest_hunters_documents", quantity: 1 } },
  { id: "camp", variantId: "g_lost_item", type: "Investigation Quest", rank: "G", title: "Retrieve a lost item from an adventurer on floor 10 or later.", detail: "Search on Floor 10 or later in the Forest Dungeon for an item lost by an adventurer.", rewardCopper: 150, reputation: 3, investigation: "lost_item", minimumFloor: 10, searchChance: 0.25, requirement: { itemId: "quest_lost_adventurer_item", quantity: 1 } },
  { id: "camp", variantId: "g_provisions", type: "Investigation Quest", rank: "G", title: "Bring provisions to the rest area on Floor 20 in the Forest Dungeon.", detail: "Carry the Guild provisions to the Forest Rest Area on Floor 20.", rewardCopper: 150, reputation: 3, investigation: "provisions", deliveryFloor: 20 },
];
const RANK_G_ALCHEMY_QUESTS: readonly RankHQuestDefinition[] = [
  ["potion_stamina_low_grade", "Low Grade Stamina Potion"], ["potion_healing_low_grade", "Low Grade Health Potion"],
  ["potion_energy_low_grade", "Low Grade Energy Potion"], ["fire_bolt_scroll", "Fire Bolt Scroll"],
  ["lightning_bolt_scroll", "Lightning Bolt Scroll"], ["ice_field_scroll", "Ice Field Scroll"],
].map(([itemId, name]) => ({ id: "healing", variantId: `g_${itemId}`, type: "Alchemy Quest", rank: "G", title: `Deliver 1× ${name}`, detail: `Bring one ${name} to the Adventurers’ Guild.`, rewardCopper: 120, reputation: 4, requirement: { itemId, quantity: 1 } }));
const RANK_H_QUEST_VARIANTS: Record<QuestId, readonly RankHQuestDefinition[]> = { wolves: BATTLE_QUESTS, feathers: COLLECTION_QUESTS, camp: INVESTIGATION_QUESTS, healing: ALCHEMY_QUESTS };
const RANK_G_QUEST_VARIANTS: Record<QuestId, readonly RankHQuestDefinition[]> = { wolves: RANK_G_BATTLE_QUESTS, feathers: RANK_G_COLLECTION_QUESTS, camp: RANK_G_INVESTIGATION_QUESTS, healing: RANK_G_ALCHEMY_QUESTS };
const ALL_QUEST_VARIANTS: Record<QuestId, readonly RankHQuestDefinition[]> = {
  wolves: [...BATTLE_QUESTS, ...RANK_G_BATTLE_QUESTS],
  feathers: [...COLLECTION_QUESTS, ...RANK_G_COLLECTION_QUESTS],
  camp: [...INVESTIGATION_QUESTS, ...RANK_G_INVESTIGATION_QUESTS],
  healing: [...ALCHEMY_QUESTS, ...RANK_G_ALCHEMY_QUESTS],
};
export const QUESTS = { wolves: BATTLE_QUESTS[0], feathers: COLLECTION_QUESTS[0], camp: INVESTIGATION_QUESTS[0], healing: ALCHEMY_QUESTS[0] } as const;
const DEFAULT_RANK_H_QUEST_VARIANTS: Record<QuestId, string> = { wolves: "feral_rabbit", feathers: "slime_gel", camp: "documents", healing: "blue" };
const DEFAULT_RANK_G_QUEST_VARIANTS: Record<QuestId, string> = { wolves: "g_ember_chick", feathers: "g_ember_feather", camp: "g_documents", healing: "g_potion_stamina_low_grade" };

function questVariantsForRank(id: QuestId, rankIndex: number): readonly RankHQuestDefinition[] {
  return rankIndex >= 1 ? RANK_G_QUEST_VARIANTS[id] : RANK_H_QUEST_VARIANTS[id];
}

export function getQuestDefinition(id: QuestId, state: Pick<CityState, "questVariants">): RankHQuestDefinition {
  return ALL_QUEST_VARIANTS[id].find((definition) => definition.variantId === state.questVariants[id]) ?? QUESTS[id];
}

function nextQuestVariant(id: QuestId, current: string, week: number, rankIndex: number): string {
  const rankVariants = questVariantsForRank(id, rankIndex);
  const choices = rankVariants.filter((definition) => definition.variantId !== current);
  const available = choices.length ? choices : rankVariants;
  const category = (Object.keys(RANK_H_QUEST_VARIANTS) as QuestId[]).indexOf(id) + 1;
  return available[Math.abs((week + 1) * 1103515245 + category * 12345) % available.length].variantId;
}
const RANK_H_QUEST_KARMA_POINTS = 3;

export type CityState = {
  tanneryUsed: boolean;
  tailorUnlocked: boolean;
  version: 3;
  foodStockDay: number;
  foodStock: string[];
  marketPurchasePeriods: { food: number; farm: number };
  marketPurchases: { food: Record<string, number>; farm: Record<string, number> };
  supporter: { id: SupporterId; runsRemaining: number; announcedRunSerial: number | null } | null;
  guildReputation: number;
  adventurerRankIndex: number;
  adventurerPromotionDialogSeen: boolean;
  adventurerPromotionActive: boolean;
  adventurerPromotionProgress: number;
  adventurerPromotionCompleted: boolean;
  quests: Record<QuestId, { status: QuestStatus; progress: number }>;
  questVariants: Record<QuestId, string>;
  questRollWeek: number;
  pendingProcessing: {
    id: string; dueDay: number; meat: number; feathers: number;
    kind?: "ember_chicken" | "wild_wolf"; pelts?: number;
    monsterId?: string; outputs?: { itemId: string; quantity: number }[];
  }[];
  merchantReputation: number;
  merchantGuildIntroductionSeen: boolean;
  merchantRegistered: boolean;
  pendingMerchantOrders: { id: string; dueDay: number; vegetable: "potato" | "carrot" | "onion"; quantity: number }[];
  merchantContractOfferWeek: number;
  merchantContractOfferIds: MerchantContractId[];
  activeMerchantContracts: { id: MerchantContractId; acceptedDay: number; dueDay: number }[];
  completedMerchantContracts: { id: MerchantContractId; completedDay: number }[];
  merchantContractTierUnlocked: boolean;
  merchantContractTierDialogSeen: boolean;
  blessing: { id: TempleBlessingId; status: "prepared" | "active" } | null;
};

const DEFAULT_QUESTS: CityState["quests"] = {
  wolves: { status: "offered", progress: 0 }, feathers: { status: "offered", progress: 0 },
  camp: { status: "offered", progress: 0 }, healing: { status: "offered", progress: 0 },
};

const FOOD_STALL_ITEMS = ["herbs", "carrot", "potato", "onion", "tomato", "cucumber", "lettuce", "spinach", "pumpkin", "mushroom"];

function foodStock(day: number): string[] {
  void day;
  return [...FOOD_STALL_ITEMS];
}

function marketPeriod(day: number, weekday: number, resetWeekday: number): number {
  const daysSinceReset = ((weekday - resetWeekday) % 7 + 7) % 7;
  return Math.floor(day - daysSinceReset);
}

function merchantWeek(day: number, weekday: number): number {
  return Math.floor((day - weekday) / 7);
}

function merchantContractOffers(week: number): MerchantContractId[] {
  const start = ((week * 3) % MERCHANT_CONTRACT_IDS.length + MERCHANT_CONTRACT_IDS.length) % MERCHANT_CONTRACT_IDS.length;
  return Array.from({ length: 3 }, (_, offset) => MERCHANT_CONTRACT_IDS[(start + offset) % MERCHANT_CONTRACT_IDS.length]);
}

function normalizeCityState(raw: unknown, day: number, weekday: number): CityState {
  const value = raw && typeof raw === "object" ? raw as Partial<CityState> : {};
  const savedQuests = value.quests ?? DEFAULT_QUESTS;
  const currentMerchantWeek = merchantWeek(day, weekday);
  const validContract = (id: unknown): id is MerchantContractId => typeof id === "string" && id in MERCHANT_CONTRACTS;
  const normalizedMerchantReputation = Math.max(0, Math.floor(value.merchantReputation ?? 0));
  const foodPeriod = marketPeriod(day, weekday, 0);
  const farmPeriod = marketPeriod(day, weekday, 1);
  const savedPeriods = value.marketPurchasePeriods;
  const savedPurchases = value.marketPurchases;
  const normalizedAdventurerRankIndex = Math.max(0, Math.min(9, Math.floor(value.adventurerRankIndex ?? (value.adventurerPromotionCompleted ? 1 : 0))));
  const defaultQuestVariants = normalizedAdventurerRankIndex >= 1 ? DEFAULT_RANK_G_QUEST_VARIANTS : DEFAULT_RANK_H_QUEST_VARIANTS;
  return {
    version: 3,
    tanneryUsed: value.tanneryUsed === true || value.tailorUnlocked === true,
    tailorUnlocked: value.tailorUnlocked === true,
    foodStockDay: value.foodStockDay === day ? day : day,
    foodStock: value.version === 3 && value.foodStockDay === day && Array.isArray(value.foodStock)
      ? value.foodStock.filter((id) => FOOD_STALL_ITEMS.includes(id)).slice(0, 10)
      : foodStock(day),
    marketPurchasePeriods: { food: foodPeriod, farm: farmPeriod },
    marketPurchases: {
      food: savedPeriods?.food === foodPeriod && savedPurchases?.food ? savedPurchases.food : {},
      farm: savedPeriods?.farm === farmPeriod && savedPurchases?.farm ? savedPurchases.farm : {},
    },
    supporter: value.supporter && SUPPORTERS[value.supporter.id]
      ? { id: value.supporter.id, runsRemaining: Math.max(0, Math.min(3, Math.floor(value.supporter.runsRemaining))), announcedRunSerial: value.supporter.announcedRunSerial ?? null }
      : null,
    guildReputation: Math.max(0, Math.floor(value.guildReputation ?? 0)),
    adventurerRankIndex: normalizedAdventurerRankIndex,
    adventurerPromotionDialogSeen: value.adventurerPromotionDialogSeen === true,
    adventurerPromotionActive: value.adventurerPromotionActive === true,
    adventurerPromotionProgress: Math.max(0, Math.min(3, Math.floor(value.adventurerPromotionProgress ?? 0))),
    adventurerPromotionCompleted: value.adventurerPromotionCompleted === true,
    quests: Object.fromEntries((Object.keys(QUESTS) as QuestId[]).map((id) => [id, {
      status: savedQuests[id]?.status ?? "offered", progress: Math.max(0, Math.floor(savedQuests[id]?.progress ?? 0)),
    }])) as CityState["quests"],
    questVariants: Object.fromEntries((Object.keys(QUESTS) as QuestId[]).map((id) => {
      const saved = value.questVariants?.[id];
      const savedStatus = savedQuests[id]?.status ?? "offered";
      const activeQuest = savedStatus === "accepted" || savedStatus === "ready";
      const validForCurrentRank = questVariantsForRank(id, normalizedAdventurerRankIndex).some((definition) => definition.variantId === saved);
      const validActiveLegacyQuest = activeQuest && ALL_QUEST_VARIANTS[id].some((definition) => definition.variantId === saved);
      return [id, validForCurrentRank || validActiveLegacyQuest ? saved : defaultQuestVariants[id]];
    })) as CityState["questVariants"],
    questRollWeek: Math.floor(day / 7),
    pendingProcessing: Array.isArray(value.pendingProcessing) ? value.pendingProcessing : [],
    merchantReputation: normalizedMerchantReputation,
    merchantGuildIntroductionSeen: value.merchantGuildIntroductionSeen === true,
    merchantRegistered: value.merchantRegistered === true,
    pendingMerchantOrders: Array.isArray(value.pendingMerchantOrders) ? value.pendingMerchantOrders.filter((entry) => entry && (entry.vegetable === "potato" || entry.vegetable === "carrot" || entry.vegetable === "onion")).map((entry) => ({ id: String(entry.id), dueDay: Math.max(0, Math.floor(Number(entry.dueDay) || 0)), vegetable: entry.vegetable, quantity: Math.max(1, Math.floor(Number(entry.quantity) || 1)) })) : [],
    merchantContractOfferWeek: Number.isFinite(value.merchantContractOfferWeek) ? Math.floor(value.merchantContractOfferWeek!) : currentMerchantWeek,
    merchantContractOfferIds: Array.isArray(value.merchantContractOfferIds) ? value.merchantContractOfferIds.filter(validContract).slice(0, 3) : merchantContractOffers(currentMerchantWeek),
    activeMerchantContracts: Array.isArray(value.activeMerchantContracts) ? value.activeMerchantContracts.filter((entry) => entry && validContract(entry.id)).map((entry) => ({ id: entry.id, acceptedDay: Math.max(0, Math.floor(Number(entry.acceptedDay) || 0)), dueDay: Math.max(0, Math.floor(Number(entry.dueDay) || 0)) })) : [],
    completedMerchantContracts: Array.isArray(value.completedMerchantContracts) ? value.completedMerchantContracts.filter((entry) => entry && validContract(entry.id)).map((entry) => ({ id: entry.id, completedDay: Math.max(0, Math.floor(Number(entry.completedDay) || 0)) })).slice(-30) : [],
    merchantContractTierUnlocked: value.merchantContractTierUnlocked === true || value.merchantContractTierDialogSeen === true || normalizedMerchantReputation >= 51,
    merchantContractTierDialogSeen: value.merchantContractTierDialogSeen === true,
    blessing: value.blessing && (value.blessing.id === "endurance" || value.blessing.id === "fortune" || value.blessing.id === "protection")
      ? { id: value.blessing.id, status: value.blessing.status === "active" ? "active" : "prepared" }
      : null,
  };
}

export async function loadCityState(): Promise<CityState> {
  const guestState = await loadGuestState();
  const day = guestState.calendarDaySerial;
  const raw = await AsyncStorage.getItem(CITY_STATE_KEY);
  const state = normalizeCityState(raw ? JSON.parse(raw) : null, day, guestState.calendarWeekday);
  const previousWeek = raw ? Math.floor(Number((JSON.parse(raw) as Partial<CityState>).questRollWeek ?? 0)) : state.questRollWeek;
  if (state.questRollWeek !== previousWeek) {
    for (const id of Object.keys(QUESTS) as QuestId[]) {
      if (state.quests[id].status === "accepted" || state.quests[id].status === "ready") continue;
      state.questVariants[id] = nextQuestVariant(id, state.questVariants[id], state.questRollWeek, state.adventurerRankIndex);
      state.quests[id] = { status: "offered", progress: 0 };
    }
  }
  const due = state.pendingProcessing.filter((entry) => entry.dueDay <= day);
  if (due.length) {
    for (const entry of due) {
      const wolf = entry.kind === "wild_wolf";
      const definition = getButcheringDefinition(entry.monsterId ?? entry.kind);
      const rewards: MailReward[] = entry.outputs?.length
        ? entry.outputs.map((output) => ({ type: "item", itemId: output.itemId, quantity: output.quantity }))
        : wolf
          ? [{ type: "item", itemId: "red_meat", quantity: entry.meat }, { type: "item", itemId: "wolf_pelt", quantity: entry.pelts ?? 1 }]
          : [{ type: "item", itemId: "ember_chicken_meat", quantity: entry.meat }, { type: "item", itemId: "ember_feather", quantity: entry.feathers }];
      await deliverMailboxMessage({
        id: `guild-processing-${entry.id}`, sender: "Adventurers' Guild", senderKind: "guild",
        subject: "Monster Processing Complete",
        body: `The Guild Butcher has finished processing your ${definition?.carcassName ?? (wolf ? "Wild Wolf Carcass" : "Ember Chicken Carcass")}.`,
        rewards,
      });
      if (entry.id.startsWith("tutorial-wolf-")) {
        await deliverMailboxMessage({
          id: `adventurer-welcome-${entry.id}`,
          sender: "Adventurers' Guild",
          senderKind: "guild",
          subject: "Welcome to the Adventurers' Guild",
          body: "As a welcome gift, and because the Adventurers' Guild wants to increase the survival rate of new adventurers, we are giving you three Return Bells. It's best to exercise caution.",
          rewards: [{ type: "item", itemId: "return_bell", quantity: 3 }],
        });
      }
    }
    state.pendingProcessing = state.pendingProcessing.filter((entry) => entry.dueDay > day);
  }
  const dueOrders = state.pendingMerchantOrders.filter((entry) => entry.dueDay <= day);
  for (const order of dueOrders) {
    const bagId = `bag_${order.vegetable}`;
    await deliverMailboxMessage({
      id: `merchant-order-${order.id}`,
      sender: "Merchants’ Guild",
      senderKind: "guild",
      subject: `${ITEM_CATALOG[order.vegetable]?.name ?? order.vegetable} Shipment Delivered`,
      body: `Your order of ${order.quantity} ${ITEM_CATALOG[order.vegetable]?.name ?? order.vegetable} has arrived.`,
      rewards: [{ type: "item", itemId: bagId, quantity: 1, containedItem: order.vegetable, containedQuantity: order.quantity }],
    });
  }
  if (dueOrders.length) state.pendingMerchantOrders = state.pendingMerchantOrders.filter((entry) => entry.dueDay > day);

  const expiredContracts = state.activeMerchantContracts.filter((entry) => entry.dueDay <= day);
  if (expiredContracts.length) {
    for (const contract of expiredContracts) {
      await deliverMailboxMessage({
        id: `merchant-contract-failed-${contract.id}-${contract.acceptedDay}`,
        sender: "Merchants’ Guild",
        senderKind: "guild",
        subject: "Trade Contract Failed",
        body: `The deadline for “${MERCHANT_CONTRACTS[contract.id].title}” has passed. The contract was cancelled and 10 Merchant Reputation was deducted.`,
        rewards: [],
      });
    }
    state.merchantReputation = Math.max(0, state.merchantReputation - expiredContracts.length * 10);
    state.activeMerchantContracts = state.activeMerchantContracts.filter((entry) => entry.dueDay > day);
  }
  const currentMerchantWeek = merchantWeek(day, guestState.calendarWeekday);
  if (state.merchantContractOfferWeek !== currentMerchantWeek) {
    const activeIds = new Set(state.activeMerchantContracts.map((entry) => entry.id));
    state.merchantContractOfferWeek = currentMerchantWeek;
    state.merchantContractOfferIds = merchantContractOffers(currentMerchantWeek).filter((id) => !activeIds.has(id)).slice(0, 3);
  }
  await AsyncStorage.setItem(CITY_STATE_KEY, JSON.stringify(state));
  return state;
}

export async function saveCityState(state: CityState): Promise<CityState> {
  await AsyncStorage.setItem(CITY_STATE_KEY, JSON.stringify(state));
  return state;
}

export async function markMerchantGuildIntroductionSeen(): Promise<CityState> {
  const state = await loadCityState();
  if (state.merchantGuildIntroductionSeen) return state;
  return saveCityState({ ...state, merchantGuildIntroductionSeen: true });
}

export async function markMerchantContractTierDialogSeen(): Promise<CityState> {
  const state = await loadCityState();
  if (state.merchantContractTierDialogSeen) return state;
  return saveCityState({ ...state, merchantContractTierDialogSeen: true });
}

export function adventurerRank(state: Pick<CityState, "adventurerRankIndex">): string {
  return ["H", "G", "F", "E", "D", "C", "B", "A", "S", "L"][Math.max(0, Math.min(9, state.adventurerRankIndex))];
}

export function adventurerPromotionAvailable(state: CityState): boolean {
  return state.adventurerRankIndex === 0
    && state.guildReputation >= 50
    && !state.adventurerPromotionDialogSeen;
}

export async function beginAdventurerPromotionExam(): Promise<CityState> {
  const state = await loadCityState();
  if (state.adventurerRankIndex !== 0 || state.guildReputation < 50) return state;
  state.adventurerPromotionDialogSeen = true;
  state.adventurerPromotionActive = true;
  state.adventurerPromotionProgress = 0;
  return saveCityState(state);
}

export async function completeAdventurerPromotionExam(): Promise<CityActionResult> {
  const state = await loadCityState();
  if (!state.adventurerPromotionActive || state.adventurerPromotionProgress < 3) {
    return { ok: false, message: "The Promotion Examination is not complete yet." };
  }
  state.adventurerRankIndex = Math.max(1, state.adventurerRankIndex);
  state.adventurerPromotionActive = false;
  state.adventurerPromotionCompleted = true;
  for (const id of Object.keys(QUESTS) as QuestId[]) {
    if (state.quests[id].status === "accepted" || state.quests[id].status === "ready") continue;
    state.quests[id] = { status: "offered", progress: 0 };
    state.questVariants[id] = DEFAULT_RANK_G_QUEST_VARIANTS[id];
  }
  await saveCityState(state);
  await addIncomeCopper(300);
  return { ok: true, message: `Promotion Examination passed. Adventurer Rank G reached. ${formatCurrencyAmount(await previewIncomeCopper(300))} awarded.` };
}

export function hasMerchantAptitudePouch(bag: PlayerBagData): boolean {
  return bag.slots.some((item) => item?.id === "bag_herb"
    && item.containedItem === "herbs"
    && item.containedQuantity === 11);
}

export async function completeMerchantAptitudeTest(): Promise<CityActionResult> {
  const [state, bag] = await Promise.all([loadCityState(), loadBag()]);
  if (!state.merchantGuildIntroductionSeen) return { ok: false, message: "I have not received the aptitude test yet." };
  if (state.merchantRegistered) return { ok: false, message: "I am already registered as a merchant." };
  const pouchSlot = bag.slots.findIndex((item) => item?.id === "bag_herb"
    && item.containedItem === "herbs"
    && item.containedQuantity === 11);
  if (pouchSlot < 0) return { ok: false, message: "I need a herbal pouch containing exactly eleven herbs." };
  const nextBag = removeBagItem(bag, pouchSlot, 1);
  const nextState = { ...state, merchantRegistered: true };
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(nextBag)],
    [CITY_STATE_KEY, JSON.stringify(nextState)],
  ]);
  return { ok: true, message: "Aptitude test passed. I am now registered as a merchant." };
}

async function loadBag(): Promise<PlayerBagData> {
  const raw = await AsyncStorage.getItem(PLAYER_BAG_KEY);
  return raw ? normalizePlayerBagData(JSON.parse(raw)) : { ...DEFAULT_BAG, slots: [...DEFAULT_BAG.slots] };
}

function createItem(id: string): BagItem {
  const entry = ITEM_CATALOG[id]; const max = entry?.maxDurability;
  return { id, itemType: id, name: entry?.name ?? id, quantity: 1, attributes: entry?.attributes ? [...entry.attributes] : undefined, durability: max, maxDurability: max };
}

export type CityActionResult = { ok: true; message: string } | { ok: false; message: string };
export const GUILD_PROCESSING_FEE_PER_CARCASS = 6;

export type GuildCarcassSelection = {
  bagSlotIndex: number;
  monsterId: string;
  quantity: number;
};

export type BlacksmithRecipeId =
  | "smelt_iron"
  | "smelt_copper"
  | "smelt_steel"
  | "smelt_silver"
  | "smelt_gold"
  | "upgrade_old_pot_coins"
  | "upgrade_old_pot_iron"
  | "upgrade_cooking_pot_steel"
  | "upgrade_rusty_knife"
  | "upgrade_iron_knife";

export type BlacksmithRecipe = {
  id: BlacksmithRecipeId;
  input: readonly { itemId: string; quantity: number }[];
  outputItemId: string;
  outputQuantity: number;
  priceCopper: number;
};

export const BLACKSMITH_SMELTING_RECIPES: readonly BlacksmithRecipe[] = [
  { id: "smelt_iron", input: [{ itemId: "ore_iron", quantity: 3 }], outputItemId: "ingot_iron", outputQuantity: 1, priceCopper: 100 },
  { id: "smelt_copper", input: [{ itemId: "ore_copper", quantity: 3 }], outputItemId: "ingot_copper", outputQuantity: 1, priceCopper: 50 },
  { id: "smelt_steel", input: [{ itemId: "ore_iron", quantity: 2 }, { itemId: "coal", quantity: 2 }], outputItemId: "ingot_steel", outputQuantity: 1, priceCopper: 150 },
  { id: "smelt_silver", input: [{ itemId: "ore_silver", quantity: 3 }], outputItemId: "ingot_silver", outputQuantity: 1, priceCopper: 200 },
  { id: "smelt_gold", input: [{ itemId: "ore_gold", quantity: 3 }], outputItemId: "ingot_gold", outputQuantity: 1, priceCopper: 400 },
];

export const BLACKSMITH_TOOL_UPGRADE_RECIPES: readonly BlacksmithRecipe[] = [
  { id: "upgrade_old_pot_coins", input: [{ itemId: "oldpot", quantity: 1 }], outputItemId: "cooking_pot", outputQuantity: 1, priceCopper: 300 },
  { id: "upgrade_old_pot_iron", input: [{ itemId: "oldpot", quantity: 1 }, { itemId: "ingot_iron", quantity: 2 }], outputItemId: "cooking_pot", outputQuantity: 1, priceCopper: 50 },
  { id: "upgrade_cooking_pot_steel", input: [{ itemId: "cooking_pot", quantity: 1 }, { itemId: "ingot_steel", quantity: 3 }], outputItemId: "fine_cooking_pot", outputQuantity: 1, priceCopper: 400 },
  { id: "upgrade_rusty_knife", input: [{ itemId: "tool_rusty_butchering_knife", quantity: 1 }, { itemId: "ingot_iron", quantity: 2 }], outputItemId: "tool_iron_butchering_knife", outputQuantity: 1, priceCopper: 100 },
  { id: "upgrade_iron_knife", input: [{ itemId: "tool_iron_butchering_knife", quantity: 1 }, { itemId: "ingot_steel", quantity: 2 }], outputItemId: "tool_steel_butchering_knife", outputQuantity: 1, priceCopper: 300 },
];

const BLACKSMITH_RECIPES: readonly BlacksmithRecipe[] = [
  ...BLACKSMITH_SMELTING_RECIPES,
  ...BLACKSMITH_TOOL_UPGRADE_RECIPES,
];

export async function performBlacksmithRecipe(recipeId: BlacksmithRecipeId): Promise<CityActionResult> {
  const recipe = BLACKSMITH_RECIPES.find((entry) => entry.id === recipeId);
  if (!recipe) return { ok: false, message: "The blacksmith does not offer that service." };

  const bag = await loadBag();
  if (!bag.unlocked) return { ok: false, message: "I need my bag first." };
  for (const requirement of recipe.input) {
    if (itemCount(bag, requirement.itemId) < requirement.quantity) {
      const name = ITEM_CATALOG[requirement.itemId]?.name ?? requirement.itemId;
      return { ok: false, message: `I need ${requirement.quantity}× ${name} in my bag.` };
    }
  }

  const balance = await loadCurrencyCopper();
  if (balance < recipe.priceCopper) {
    return { ok: false, message: `I need ${formatCurrencyAmount(recipe.priceCopper)} for that.` };
  }

  let nextBag = bag;
  for (const requirement of recipe.input) {
    nextBag = consumeItems(nextBag, requirement.itemId, requirement.quantity);
  }

  const output = createItem(recipe.outputItemId);
  output.quantity = recipe.outputQuantity;
  const plan = output.maxDurability === undefined
    ? planAddToBag(output, nextBag)
    : planAddToNextFreeBagSlot(output, nextBag);
  const fits = "ok" in plan ? plan.ok : plan.canTransfer && plan.remainderQty === 0;
  if (!fits) return { ok: false, message: `My bag needs room for the ${output.name}.` };

  const updatedBag = { ...nextBag, slots: plan.updatedSlots };
  const remainingCopper = balance - recipe.priceCopper;
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(updatedBag)],
    [CURRENCY_KEY, String(remainingCopper)],
  ]);
  notifyCurrencyChanged(remainingCopper);
  if (recipe.priceCopper > 0) audioEngine.playSoundEffect("losecoin", { maxDurationMs: 2200 });
  return {
    ok: true,
    message: `${recipe.input.map((entry) => `${entry.quantity}× ${ITEM_CATALOG[entry.itemId]?.name ?? entry.itemId}`).join(" + ")} transformed into ${recipe.outputQuantity}× ${output.name}.`,
  };
}

export async function buyCityItem(id: string, priceCopper: number, quantity = 1): Promise<CityActionResult> {
  if (id === "magical_paint") {
    const guest = await loadGuestState();
    const offer = await refreshMagicalPaintOffer(guest.calendarDaySerial);
    if (!offer.magicalPaintHintSeen || !offer.magicalPaintOffered || !(await loadCityState()).merchantRegistered) return { ok: false, message: "Magical Paint is not available today." };
    priceCopper = 5 * COPPER_PER_SILVER;
    quantity = 1;
  }
  const bag = await loadBag();
  if (!bag.unlocked) return { ok: false, message: "I need my bag first." };
  if (id === "bag3") {
    if (bag.bagId === "bag3") return { ok: false, message: "I already own the Big Backpack." };
    if ((await loadCurrencyCopper()) < priceCopper) return { ok: false, message: "I do not have enough coins." };
    await saveCurrencyCopper((await loadCurrencyCopper()) - priceCopper);
    await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(upgradeToBigBackpack(bag)));
    return { ok: true, message: "Backpack upgraded to the 4 × 5 Big Backpack." };
  }
  const item = createItem(id);
  item.quantity = Math.max(1, Math.floor(quantity));
  if (belongsInGardenStorage(item)) {
    const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    const resources = normalizeSharedResources(await AsyncStorage.getItem("@shared:resources"));
    const owned = gardenItemCount(inventory, id) + (resources[id as keyof typeof resources] ?? 0)
      + gardenItemCount(bag.slots.filter((entry): entry is BagItem => entry !== null), id);
    if (!gardenStorageFits(owned, item.quantity)) return { ok: false, message: GARDEN_STORAGE_FULL_MESSAGE };
  }
  const plan = item.maxDurability === undefined || id === "torch" ? planAddToBag(item, bag) : planAddToNextFreeBagSlot(item, bag);
  const fits = "ok" in plan ? plan.ok : plan.canTransfer && plan.remainderQty === 0;
  if (!fits) return { ok: false, message: "My bag is full." };
  const balance = await loadCurrencyCopper();
  if (balance < priceCopper) return { ok: false, message: "I do not have enough coins." };
  await AsyncStorage.multiSet([[PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots })], ["@game:currency_copper", String(balance - priceCopper)]]);
  notifyCurrencyChanged(balance - priceCopper);
  if (priceCopper > 0) audioEngine.playSoundEffect("losemoney", { maxDurationMs: 2200 });
  return { ok: true, message: `${item.quantity > 1 ? `${item.quantity}× ` : ""}${item.name} added to my bag.` };
}

export type CityMarketShop = "food" | "farm";

export async function buyCityMarketItem(
  shop: CityMarketShop,
  id: string,
  priceCopper: number,
  weeklyLimit: number,
): Promise<CityActionResult> {
  const state = await loadCityState();
  const bought = Math.max(0, Math.floor(state.marketPurchases[shop][id] ?? 0));
  if (bought >= weeklyLimit) {
    return { ok: false, message: `The weekly purchase limit for ${ITEM_CATALOG[id]?.name ?? id} has been reached.` };
  }
  if (id.startsWith("seed_")) {
    const bag = await loadBag();
    if (!bag.unlocked) return { ok: false, message: "I need my bag first." };
    const balance = await loadCurrencyCopper();
    if (balance < priceCopper) return { ok: false, message: "I do not have enough coins." };
    const rawGardenInventory = await AsyncStorage.getItem(GARDEN_INVENTORY_KEY);
    const inventory = normalizeGardenInventory(rawGardenInventory);
    if (!gardenStorageFits(gardenItemCount(inventory, id) + gardenItemCount(bag.slots.filter((entry): entry is BagItem => entry !== null), id), 1)) return { ok: false, message: GARDEN_STORAGE_FULL_MESSAGE };
    const existing = inventory.find((item) => item.id === id && item.itemType === "seed");
    if (existing) existing.quantity += 1;
    else inventory.push({ id, itemType: "seed", name: ITEM_CATALOG[id]?.name ?? id, quantity: 1 });
    state.marketPurchases[shop] = { ...state.marketPurchases[shop], [id]: bought + 1 };
    await AsyncStorage.multiSet([
      [GARDEN_INVENTORY_KEY, JSON.stringify(inventory)],
      [CITY_STATE_KEY, JSON.stringify(state)],
      [CURRENCY_KEY, String(balance - priceCopper)],
    ]);
    notifyCurrencyChanged(balance - priceCopper);
    if (priceCopper > 0) audioEngine.playSoundEffect("losemoney", { maxDurationMs: 2200 });
    return { ok: true, message: `${ITEM_CATALOG[id]?.name ?? id} sent to Garden Storage. ${weeklyLimit - bought - 1} remaining until the weekly reset.` };
  }
  const bag = await loadBag();
  if (!bag.unlocked) return { ok: false, message: "I need my bag first." };
  const item = createItem(id);
  if (belongsInGardenStorage(item)) {
    const inventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    const resources = normalizeSharedResources(await AsyncStorage.getItem("@shared:resources"));
    const owned = gardenItemCount(inventory, id) + (resources[id as keyof typeof resources] ?? 0)
      + gardenItemCount(bag.slots.filter((entry): entry is BagItem => entry !== null), id);
    if (!gardenStorageFits(owned, item.quantity)) return { ok: false, message: GARDEN_STORAGE_FULL_MESSAGE };
  }
  const plan = item.maxDurability === undefined || id === "torch"
    ? planAddToBag(item, bag)
    : planAddToNextFreeBagSlot(item, bag);
  const fits = "ok" in plan ? plan.ok : plan.canTransfer && plan.remainderQty === 0;
  if (!fits) return { ok: false, message: "My bag is full." };
  const balance = await loadCurrencyCopper();
  if (balance < priceCopper) return { ok: false, message: "I do not have enough coins." };
  state.marketPurchases[shop] = { ...state.marketPurchases[shop], [id]: bought + 1 };
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots })],
    [CITY_STATE_KEY, JSON.stringify(state)],
    [CURRENCY_KEY, String(balance - priceCopper)],
  ]);
  notifyCurrencyChanged(balance - priceCopper);
  if (priceCopper > 0) audioEngine.playSoundEffect("losemoney", { maxDurationMs: 2200 });
  return { ok: true, message: `${item.name} added to my bag. ${weeklyLimit - bought - 1} remaining until the weekly reset.` };
}

export function merchantPrice(basePrice: number, reputation: number): number {
  const discountPercent = Math.min(20, Math.floor(Math.max(0, reputation) / 10));
  return Math.max(1, Math.floor(basePrice * (100 - discountPercent) / 100));
}

export function merchantBulkQuantity(reputation: number): number {
  return 10 + Math.min(20, Math.floor(Math.max(0, reputation) / 25) * 5);
}

export async function buyBulkShipment(vegetable: "potato" | "carrot" | "onion", basePrice: number): Promise<CityActionResult> {
  const state = await loadCityState(); const price = merchantPrice(basePrice, state.merchantReputation);
  const quantity = merchantBulkQuantity(state.merchantReputation);
  const bagId = `bag_${vegetable}`; const entry = ITEM_CATALOG[bagId];
  const balance = await loadCurrencyCopper(); if (balance < price) return { ok: false, message: `I need ${formatCurrencyAmount(price)} for that shipment.` };
  const order = { id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, dueDay: (await loadGuestState()).calendarDaySerial + 1, vegetable, quantity };
  state.pendingMerchantOrders.push(order);
  await AsyncStorage.multiSet([[CITY_STATE_KEY, JSON.stringify(state)], [CURRENCY_KEY, String(balance - price)]]);
  notifyCurrencyChanged(balance - price);
  audioEngine.playSoundEffect("losecoin", { maxDurationMs: 2200 });
  return { ok: true, message: `Ordered ${quantity} ${ITEM_CATALOG[vegetable]?.name ?? vegetable}. The ${entry?.name ?? "shipment"} will arrive in the Courier’s Chest tomorrow.` };
}

export function merchantContractLimit(reputation: number, tierUnlocked = false): number { return tierUnlocked || reputation >= 51 ? 2 : 1; }
export function merchantContractDuration(reputation: number, tierUnlocked = false): number { return tierUnlocked || reputation >= 51 ? 10 : 7; }
export function merchantContractDaysRemaining(contract: CityState["activeMerchantContracts"][number], day: number): number { return Math.max(0, contract.dueDay - day); }

function matchingContractSlot(bag: PlayerBagData, requirement: MerchantContractDefinition["requirement"]): number {
  return bag.slots.findIndex((item) => item?.id === requirement.itemId
    && (requirement.containedItem === undefined || item.containedItem === requirement.containedItem)
    && (requirement.containedQuantity === undefined || item.containedQuantity === requirement.containedQuantity)
    && item.quantity >= requirement.quantity);
}

export function isMerchantContractReadyToTurnIn(id: MerchantContractId, bag: PlayerBagData): boolean {
  const requirement = MERCHANT_CONTRACTS[id].requirement;
  return requirement.containedItem
    ? matchingContractSlot(bag, requirement) >= 0
    : itemCount(bag, requirement.itemId) >= requirement.quantity;
}

export async function acceptMerchantContract(id: MerchantContractId): Promise<CityActionResult> {
  const state = await loadCityState();
  if (!state.merchantContractOfferIds.includes(id)) return { ok: false, message: "That contract is not currently offered." };
  if (state.activeMerchantContracts.some((entry) => entry.id === id)) return { ok: false, message: "I have already accepted that contract." };
  const limit = merchantContractLimit(state.merchantReputation, state.merchantContractTierUnlocked);
  if (state.activeMerchantContracts.length >= limit) return { ok: false, message: `I may only accept ${limit} contract${limit === 1 ? "" : "s"} at a time.` };
  const day = (await loadGuestState()).calendarDaySerial;
  state.activeMerchantContracts.push({ id, acceptedDay: day, dueDay: day + merchantContractDuration(state.merchantReputation, state.merchantContractTierUnlocked) });
  state.merchantContractOfferIds = state.merchantContractOfferIds.filter((entry) => entry !== id);
  await saveCityState(state);
  return { ok: true, message: `${MERCHANT_CONTRACTS[id].title} accepted.` };
}

export async function abortMerchantContract(id: MerchantContractId): Promise<CityActionResult> {
  const state = await loadCityState();
  const active = state.activeMerchantContracts.find((entry) => entry.id === id);
  if (!active) return { ok: false, message: "I have not accepted that quest." };
  state.activeMerchantContracts = state.activeMerchantContracts.filter((entry) => entry !== active);
  if (!state.merchantContractOfferIds.includes(id) && state.merchantContractOfferIds.length < 3) state.merchantContractOfferIds.push(id);
  state.merchantReputation = Math.max(0, state.merchantReputation - 5);
  await saveCityState(state);
  return { ok: true, message: `${MERCHANT_CONTRACTS[id].title} aborted. 5 Merchant Reputation lost.` };
}

export async function fulfillMerchantContract(id: MerchantContractId): Promise<CityActionResult> {
  const state = await loadCityState();
  const active = state.activeMerchantContracts.find((entry) => entry.id === id);
  if (!active) return { ok: false, message: "I have not accepted that contract." };
  const definition = MERCHANT_CONTRACTS[id];
  const bag = await loadBag();
  let nextBag = bag;
  if (definition.requirement.containedItem) {
    const slot = matchingContractSlot(bag, definition.requirement);
    if (slot < 0) return { ok: false, message: definition.detail };
    nextBag = removeBagItem(bag, slot, definition.requirement.quantity);
  } else {
    if (itemCount(bag, definition.requirement.itemId) < definition.requirement.quantity) return { ok: false, message: definition.detail };
    nextBag = consumeItems(bag, definition.requirement.itemId, definition.requirement.quantity);
  }
  state.activeMerchantContracts = state.activeMerchantContracts.filter((entry) => entry !== active);
  state.completedMerchantContracts = [...state.completedMerchantContracts, { id, completedDay: (await loadGuestState()).calendarDaySerial }].slice(-30);
  state.merchantReputation += definition.reputation;
  if (state.merchantReputation >= 51) state.merchantContractTierUnlocked = true;
  await AsyncStorage.multiSet([[PLAYER_BAG_KEY, JSON.stringify(nextBag)], [CITY_STATE_KEY, JSON.stringify(state)]]);
  await addIncomeCopper(definition.rewardCopper);
  return { ok: true, message: `Contract fulfilled: ${formatCurrencyAmount(await previewIncomeCopper(definition.rewardCopper))} and ${definition.reputation} Merchant Reputation awarded.` };
}

export async function receiveTempleTreatment(): Promise<CityActionResult> {
  const [balance, rawStats, rawLife] = await Promise.all([loadCurrencyCopper(), AsyncStorage.getItem(PLAYER_STATS_KEY), AsyncStorage.getItem("@game:life")]);
  if (balance < 12) return { ok: false, message: `I need ${formatCurrencyAmount(12)} for treatment.` };
  const stats = normalizePlayerStats(rawStats ? JSON.parse(rawStats) : DEFAULT_PLAYER_STATS); const life = Math.max(0, Number(rawLife) || 0);
  if (life >= stats.maximumLife) return { ok: false, message: "I am already at full Life." };
  await AsyncStorage.setItem("@game:life", String(stats.maximumLife)); await saveCurrencyCopper(balance - 12);
  return { ok: true, message: `Treatment complete. ${stats.maximumLife - life} Life restored.` };
}

export async function buyTempleBlessing(id: TempleBlessingId): Promise<CityActionResult> {
  const state = await loadCityState();
  if (state.blessing?.id === id && state.blessing.status === "prepared") return { ok: false, message: "That blessing is already prepared." };
  const balance = await loadCurrencyCopper(); if (balance < 50) return { ok: false, message: `I need ${formatCurrencyAmount(50)} for a blessing.` };
  state.blessing = { id, status: "prepared" }; await saveCityState(state); await saveCurrencyCopper(balance - 50);
  return { ok: true, message: `Blessing of ${id[0].toUpperCase()}${id.slice(1)} prepared for the next Expedition.` };
}

export async function beginTempleBlessingExpedition(): Promise<{ id: TempleBlessingId; activatedNow: boolean } | null> {
  const state = await loadCityState(); if (!state.blessing) return null;
  const activatedNow = state.blessing.status === "prepared";
  if (activatedNow) { state.blessing.status = "active"; await saveCityState(state); }
  return { id: state.blessing.id, activatedNow };
}

export async function activeTempleBlessing(): Promise<TempleBlessingId | null> {
  const state = await loadCityState(); return state.blessing?.status === "active" ? state.blessing.id : null;
}

export async function completeTempleBlessingExpedition(): Promise<void> {
  const state = await loadCityState(); if (state.blessing?.status !== "active") return;
  state.blessing = null; await saveCityState(state);
}

const BASE_PRICES: Record<string, number> = { potato: 6, carrot: 6, onion: 7, tomato: 8, cucumber: 8, lettuce: 8, spinach: 14, pumpkin: 17, egg: 8, white_meat: 14, red_meat: 18, herbs: 7, mushroom: 9, fish: 14, rope: 9, cloth: 17, empty_bottle: 9 };
export const CITY_BUY_PRICES: Record<string, number> = {
  ...Object.fromEntries(Object.entries(BASE_PRICES).map(([id, price]) => [id, Math.floor(price * 1.2)])),
  herbs: 6, carrot: 8, potato: 10, onion: 12, tomato: 18, cucumber: 16, lettuce: 14, spinach: 17, pumpkin: 20,
  egg: 14, fish: 25, white_meat: 23, red_meat: 28,
  seed_lettuce: 24, seed_cucumber: 28, seed_spinach: 30, seed_tomato: 32, seed_pumpkin: 36,
  standard_fertilizer: 5, premium_fertilizer: 15,
};
export function citySellPrice(item: string | BagItem): number {
  const id = typeof item === "string" ? item : item.id;
  return Math.ceil((BASE_PRICES[id] ?? ITEM_CATALOG[id]?.baseSellPriceCopper ?? 2) * 0.5) + getGradePriceBonus(item);
}

export const BUYBACK_KEY = "@game:daily_buyback";
export type BuybackSeller = "city" | "merchant";
export type BuybackEntry = { id: string; seller: BuybackSeller; day: number; price: number; item: BagItem };
let buybackQueue: Promise<unknown> = Promise.resolve();
function queueTrade<T>(task: () => Promise<T>): Promise<T> {
  const result = buybackQueue.then(task);
  buybackQueue = result.catch(() => undefined);
  return result;
}
export function buybackPrice(item: BagItem): number {
  const fullValue = (BASE_PRICES[item.id] ?? ITEM_CATALOG[item.id]?.baseSellPriceCopper ?? 2) + getGradePriceBonus(item);
  return Math.ceil(fullValue * 110 / 100);
}
export async function loadBuybackEntries(seller?: BuybackSeller): Promise<BuybackEntry[]> {
  const day = (await loadGuestState()).calendarDaySerial;
  const raw = await AsyncStorage.getItem(BUYBACK_KEY);
  let entries: BuybackEntry[] = [];
  try { const parsed = JSON.parse(raw ?? "[]"); if (Array.isArray(parsed)) entries = parsed; } catch { /* empty legacy stock */ }
  return entries.filter(entry => entry && entry.day === day && entry.item?.quantity === 1 && (!seller || entry.seller === seller));
}
export function buyBackItem(id: string, seller: BuybackSeller): Promise<CityActionResult> {
  return queueTrade(async () => {
    const entries = await loadBuybackEntries();
    const entry = entries.find(item => item.id === id && item.seller === seller);
    if (!entry) return { ok: false, message: "This item is no longer available." };
    const bag = await loadBag();
    const plan = planAddToBag(entry.item, bag);
    if (!plan.canTransfer || plan.remainderQty > 0) return { ok: false, message: "There is not enough room in your bag." };
    const balance = await loadCurrencyCopper();
    if (balance < entry.price) return { ok: false, message: "Not enough Copper Coins." };
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots })],
      [BUYBACK_KEY, JSON.stringify(entries.filter(item => item.id !== id))],
      [CURRENCY_KEY, String(balance - entry.price)],
    ]);
    notifyCurrencyChanged(balance - entry.price);
    return { ok: true, message: `Bought back 1× ${entry.item.name}.` };
  });
}
export function sellCityItem(slot: number, seller: BuybackSeller = "city"): Promise<CityActionResult> {
  return queueTrade(() => sellItemWithBuyback(slot, seller));
}
async function sellItemWithBuyback(slot: number, seller: BuybackSeller): Promise<CityActionResult> {
  const bag = await loadBag(); const item = bag.slots[slot];
  if (!item) return { ok: false, message: "That slot is empty." };
  if (item.equipped || (ITEM_CATALOG[item.id]?.attributes ?? []).includes(ITEM_ATTRIBUTE.QUEST_ITEM)) return { ok: false, message: "That item cannot be sold." };
  const price = citySellPrice(item); const next = removeBagItem(bag, slot, 1);
  const day = (await loadGuestState()).calendarDaySerial;
  const entries = await loadBuybackEntries();
  const entry: BuybackEntry = { id: `${day}-${Date.now()}-${Math.random().toString(36).slice(2)}`, seller, day, price: buybackPrice(item), item: { ...item, quantity: 1 } };
  const balance = await loadCurrencyCopper();
  const rawStats = await AsyncStorage.getItem(PLAYER_STATS_KEY);
  const bonus = normalizePlayerStats(rawStats ? JSON.parse(rawStats) : null).incomeBonusPercent;
  const earned = incomeCopper(price, bonus);
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(next)],
    [BUYBACK_KEY, JSON.stringify([...entries, entry])],
    [CURRENCY_KEY, String(balance + earned)],
  ]);
  notifyCurrencyChanged(balance + earned);
  return { ok: true, message: `Sold 1× ${item.name} for ${formatCurrencyAmount(earned)}.` };
}

export async function repairCityItem(slot: number): Promise<CityActionResult> {
  const bag = await loadBag(); const item = bag.slots[slot];
  if (item?.id === "scroll" || item?.id.endsWith("_scroll")) return { ok: false, message: "Scrolls cannot be repaired by the Blacksmith." };
  if (!item?.maxDurability || item.durability === item.maxDurability) return { ok: false, message: "That item does not need repairs." };
  const balance = await loadCurrencyCopper(); if (balance < 20) return { ok: false, message: `I need ${formatCurrencyAmount(20)} for the repair.` };
  const slots = [...bag.slots]; slots[slot] = { ...item, durability: item.maxDurability };
  await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots })); await saveCurrencyCopper(balance - 20);
  return { ok: true, message: `${item.name} repaired for ${formatCurrencyAmount(20)}.` };
}

export async function tanMaterial(source: "fur" | "hide" | "wolf_pelt"): Promise<CityActionResult> {
  const bag = await loadBag(); const index = bag.slots.findIndex((item) => item?.id === source);
  if (index < 0) return { ok: false, message: `I do not have any ${ITEM_CATALOG[source].name}.` };
  const priceCopper = 25;
  const balance = await loadCurrencyCopper();
  if (balance < priceCopper) return { ok: false, message: `I need ${formatCurrencyAmount(priceCopper)} for tanning.` };
  const removed = removeBagItem(bag, index, 1); const leather = createItem("leather"); leather.quantity = source === "wolf_pelt" ? 2 : 1;
  const plan = planAddToBag(leather, removed); if (!plan.canTransfer || plan.remainderQty) return { ok: false, message: "My bag needs room for the Leather." };
  const remainingCopper = balance - priceCopper;
  const city = await loadCityState();
  city.tanneryUsed = true;
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify({ ...removed, slots: plan.updatedSlots })],
    [CURRENCY_KEY, String(remainingCopper)],
    [CITY_STATE_KEY, JSON.stringify(city)],
  ]);
  notifyCurrencyChanged(remainingCopper);
  audioEngine.playSoundEffect("losecoin", { maxDurationMs: 2200 });
  return { ok: true, message: `${ITEM_CATALOG[source].name} processed into ${leather.quantity}× Leather.` };
}

export async function unlockTailorShop(): Promise<CityState> {
  const state = await loadCityState();
  if (!state.tanneryUsed || state.tailorUnlocked) return state;
  return saveCityState({ ...state, tailorUnlocked: true });
}

export const TAILOR_MAX_STACK_SIZE = 50;
export function tailorUpgradeLeatherCost(bag: PlayerBagData): number {
  const size = normalizePlayerBagData(bag).maxStackSize;
  return size < 20 ? Math.max(1, size - DEFAULT_BAG.maxStackSize + 1) : 12 + Math.floor((size - 20) / 2);
}

export function tailorUpgradeManaCost(bag: PlayerBagData): number {
  const size = normalizePlayerBagData(bag).maxStackSize;
  return size < 20 ? 0 : 1 + Math.floor((size - 20) / 2);
}

let tailorUpgradeBusy = false;
export async function upgradeBagStackSize(): Promise<CityActionResult> {
  if (tailorUpgradeBusy) return { ok: false, message: "The tailor is working on your bag." };
  tailorUpgradeBusy = true;
  try {
    const state = await loadCityState();
    if (!state.tailorUnlocked) return { ok: false, message: "The Tailor Shop is not available yet." };
    const bag = await loadBag();
    if (!bag.unlocked) return { ok: false, message: "I need a bag first." };
    if (bag.maxStackSize >= TAILOR_MAX_STACK_SIZE) return { ok: false, message: "Maximum stack size reached." };
    const cost = tailorUpgradeLeatherCost(bag);
    if (itemCount(bag, "leather") < cost) return { ok: false, message: "Bring the required Leather in your bag." };
    const manaCost = tailorUpgradeManaCost(bag);
    if (itemCount(bag, "stone_mana") < manaCost) return { ok: false, message: "Bring the required Mana Stones in your bag." };
    const upgraded = { ...consumeItems(consumeItems(bag, "leather", cost), "stone_mana", manaCost), maxStackSize: Math.min(TAILOR_MAX_STACK_SIZE, bag.maxStackSize + (manaCost > 0 ? 2 : 1)) };
    await AsyncStorage.setItem(PLAYER_BAG_KEY, JSON.stringify(upgraded));
    return { ok: true, message: manaCost > 0 ? "Your bag's maximum stack size increased by 2." : "Your bag's maximum stack size increased by 1." };
  } finally { tailorUpgradeBusy = false; }
}

export async function hireSupporter(id: SupporterId, runs: number): Promise<CityActionResult> {
  const count = Math.max(1, Math.min(3, Math.floor(runs))); const cost = count * 100; const balance = await loadCurrencyCopper();
  if (balance < cost) return { ok: false, message: `I need ${formatCurrencyAmount(cost)} for this contract.` };
  const state = await loadCityState(); state.supporter = { id, runsRemaining: count, announcedRunSerial: null };
  const definition = SUPPORTERS[id]; const bag: PlayerBagData = { bagId: `supporter_${id}`, level: 1, rows: definition.rows, columns: definition.columns, slotCount: definition.slots, maxStackSize: 9, unlocked: true, slots: Array(definition.slots).fill(null) };
  await AsyncStorage.multiSet([[CITY_STATE_KEY, JSON.stringify(state)], [SUPPORTER_BAG_KEY, JSON.stringify(bag)]]); await saveCurrencyCopper(balance - cost);
  return { ok: true, message: `${definition.name} hired for ${count} Dungeon Run${count === 1 ? "" : "s"}.` };
}

export async function loadSupporterBag(): Promise<PlayerBagData | null> {
  const state = await loadCityState(); if (!state.supporter) return null;
  const day = (await loadGuestState()).calendarDaySerial;
  if (!state.supporter.runsRemaining && state.supporter.announcedRunSerial !== day) return null;
  const raw = await AsyncStorage.getItem(SUPPORTER_BAG_KEY); const def = SUPPORTERS[state.supporter.id];
  if (raw) {
    const parsed = JSON.parse(raw) as Partial<PlayerBagData>;
    const slots = Array.isArray(parsed.slots) ? parsed.slots : [];
    return { bagId: `supporter_${def.id}`, level: 1, rows: def.rows, columns: def.columns, slotCount: def.slots, maxStackSize: 9, unlocked: true, slots: Array.from({ length: def.slots }, (_, index) => slots[index] ?? null) };
  }
  return { bagId: `supporter_${def.id}`, level: 1, rows: def.rows, columns: def.columns, slotCount: def.slots, maxStackSize: 9, unlocked: true, slots: Array(def.slots).fill(null) };
}

export async function sortSupporterBag(mode: InventorySortMode): Promise<PlayerBagData | null> {
  const bag = await loadSupporterBag();
  if (!bag) return null;
  const sorted = { ...bag, slots: sortInventorySlots(bag.slots, mode) };
  await AsyncStorage.setItem(SUPPORTER_BAG_KEY, JSON.stringify(sorted));
  return sorted;
}

export async function moveSupporterItemToPlayer(slot: number): Promise<CityActionResult> {
  const supporterBag = await loadSupporterBag(); const item = supporterBag?.slots[slot];
  if (!supporterBag || !item) return { ok: false, message: "That Supporter Bag slot is empty." };
  const playerBag = await loadBag(); const transfer = { ...item, quantity: 1 };
  const plan = transfer.maxDurability === undefined ? planAddToBag(transfer, playerBag) : planAddToNextFreeBagSlot(transfer, playerBag);
  const fits = "ok" in plan ? plan.ok : plan.canTransfer && plan.remainderQty === 0;
  if (!fits) return { ok: false, message: "The Player Bag is full." };
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify({ ...playerBag, slots: plan.updatedSlots })],
    [SUPPORTER_BAG_KEY, JSON.stringify(removeBagItem(supporterBag, slot, 1))],
  ]);
  return { ok: true, message: `${item.name} moved to the Player Bag.` };
}

export async function discardSupporterItem(slot: number): Promise<CityActionResult> {
  const bag = await loadSupporterBag(); const item = bag?.slots[slot];
  if (!bag || !item) return { ok: false, message: "That Supporter Bag slot is empty." };
  if (!isItemDiscardable(item)) return { ok: false, message: hasItemAttribute(item, ITEM_ATTRIBUTE.QUEST_ITEM) ? "Quest Items cannot be discarded." : "This tool cannot be discarded." };
  await AsyncStorage.setItem(SUPPORTER_BAG_KEY, JSON.stringify(removeBagItem(bag, slot, item.quantity)));
  return { ok: true, message: `${item.name} discarded.` };
}

export async function eatSupporterItem(slot: number): Promise<CityActionResult> {
  const bag = await loadSupporterBag(); const item = bag?.slots[slot];
  if (!bag || !item || (!isEdible(item) && !isConsumable(item))) return { ok: false, message: "That item cannot be eaten." };
  const [rawStats, rawStamina, rawLife] = await AsyncStorage.multiGet([PLAYER_STATS_KEY, "@game:stamina", "@game:life"]);
  const stats = normalizePlayerStats(rawStats[1] ? JSON.parse(rawStats[1]) : DEFAULT_PLAYER_STATS);
  const stamina = Math.max(0, Number(rawStamina[1]) || 0); const life = Math.max(0, Number(rawLife[1]) || 0);
  if (!canConsumeForStamina(item, stamina, stats.maximumStamina) && life >= stats.maximumLife) return { ok: false, message: "I do not need this right now." };
  const nextStamina = applyStaminaRecovery(item, stamina, stats.maximumStamina); const nextLife = applyLifeRecovery(item, life, stats.maximumLife);
  await AsyncStorage.multiSet([[SUPPORTER_BAG_KEY, JSON.stringify(removeBagItem(bag, slot, 1))], ["@game:stamina", String(nextStamina)], ["@game:life", String(nextLife)]]);
  return { ok: true, message: `${item.name} consumed.` };
}

export async function activeSupporter(): Promise<{ definition: SupporterDefinition; runsRemaining: number } | null> {
  const state = await loadCityState();
  if (!state.supporter) return null;
  const day = (await loadGuestState()).calendarDaySerial;
  if (!state.supporter.runsRemaining && state.supporter.announcedRunSerial !== day) return null;
  return { definition: SUPPORTERS[state.supporter.id], runsRemaining: state.supporter.runsRemaining };
}

/** Dungeon finds go into the hired supporter's bag first; the caller receives overflow. */
export async function addToSupporterFirst(item: BagItem): Promise<{ stored: boolean; destination: "supporter" | "player" }> {
  const supportBag = await loadSupporterBag();
  if (!supportBag) return { stored: false, destination: "player" };
  const plan = item.maxDurability === undefined ? planAddToBag(item, supportBag) : planAddToNextFreeBagSlot(item, supportBag);
  const fits = "ok" in plan ? plan.ok : plan.canTransfer && plan.remainderQty === 0;
  if (!fits) return { stored: false, destination: "player" };
  await AsyncStorage.setItem(SUPPORTER_BAG_KEY, JSON.stringify({ ...supportBag, slots: plan.updatedSlots }));
  return { stored: true, destination: "supporter" };
}

export async function beginSupporterDungeonRun(): Promise<{ id: SupporterId; runsRemaining: number } | null> {
  const state = await loadCityState(); if (!state.supporter?.runsRemaining) return null;
  const day = (await loadGuestState()).calendarDaySerial;
  if (state.supporter.announcedRunSerial !== day) {
    state.supporter.runsRemaining -= 1; state.supporter.announcedRunSerial = day;
    await saveCityState(state);
  }
  return { id: state.supporter.id, runsRemaining: state.supporter.runsRemaining };
}

/** Returns everything carried by the current supporter as one claimable mailbox package. */
export async function deliverSupporterBagAfterDungeonRun(): Promise<boolean> {
  const state = await loadCityState();
  const supporter = state.supporter;
  if (!supporter || supporter.announcedRunSerial === null) return false;

  const definition = SUPPORTERS[supporter.id];
  const raw = await AsyncStorage.getItem(SUPPORTER_BAG_KEY);
  const parsed = raw ? JSON.parse(raw) as Partial<PlayerBagData> : {};
  const slots = Array.isArray(parsed.slots) ? parsed.slots : [];
  const carriedItems = slots.filter((item): item is BagItem => item !== null && typeof item === "object" && item.quantity > 0);
  if (!carriedItems.length) return false;

  await deliverMailboxMessage({
    id: `supporter-return:${supporter.id}:${supporter.announcedRunSerial}`,
    sender: definition.name,
    senderKind: "adventurer",
    subject: "Supporter Bag Returned",
    body: "Our dungeon run is over. I packed everything I carried during the expedition and sent it to your Courier’s Chest.",
    rewards: carriedItems.map((item) => ({
      type: "item" as const,
      itemId: item.id,
      quantity: item.quantity,
      item: {
        ...item,
        attributes: item.attributes ? [...item.attributes] : undefined,
        mealTags: item.mealTags ? [...item.mealTags] : undefined,
      },
    })),
  });

  const emptyBag: PlayerBagData = {
    bagId: `supporter_${definition.id}`,
    level: 1,
    rows: definition.rows,
    columns: definition.columns,
    slotCount: definition.slots,
    maxStackSize: 9,
    unlocked: true,
    slots: Array(definition.slots).fill(null),
  };
  await AsyncStorage.setItem(SUPPORTER_BAG_KEY, JSON.stringify(emptyBag));
  return true;
}

export async function hasActiveCampQuest(floor = 1): Promise<boolean> {
  const state = await loadCityState();
  const definition = getQuestDefinition("camp", state);
  return state.quests.camp.status === "accepted"
    && state.quests.camp.progress === 0
    && definition.investigation === "documents"
    && floor >= (definition.minimumFloor ?? 1);
}

export async function markCampDocumentsFound(): Promise<void> {
  const state = await loadCityState();
  if (state.quests.camp.status !== "accepted" || getQuestDefinition("camp", state).investigation !== "documents") return;
  state.quests.camp.progress = 1; state.quests.camp.status = "ready"; await saveCityState(state);
}

export async function activeLostItemSearchChance(floor: number): Promise<number> {
  const state = await loadCityState();
  const definition = getQuestDefinition("camp", state);
  const active = state.quests.camp.status === "accepted"
    && state.quests.camp.progress === 0
    && definition.investigation === "lost_item"
    && floor >= (definition.minimumFloor ?? 1);
  return active ? (definition.searchChance ?? 0.33) : 0;
}

export async function markLostAdventurerItemFound(): Promise<void> {
  const state = await loadCityState();
  if (state.quests.camp.status !== "accepted" || getQuestDefinition("camp", state).investigation !== "lost_item") return;
  state.quests.camp.progress = 1;
  state.quests.camp.status = "ready";
  await saveCityState(state);
}

export async function deliverGuildProvisionsAtFloor(bag: PlayerBagData, floor: number): Promise<{ bag: PlayerBagData; delivered: boolean }> {
  const state = await loadCityState();
  const definition = getQuestDefinition("camp", state);
  if (state.quests.camp.status !== "accepted" || definition.investigation !== "provisions" || floor !== (definition.deliveryFloor ?? 10)) {
    return { bag, delivered: false };
  }
  if (itemCount(bag, "quest_guild_provisions") < 1) return { bag, delivered: false };
  const nextBag = consumeItems(bag, "quest_guild_provisions", 1);
  state.quests.camp.progress = 1;
  state.quests.camp.status = "ready";
  await saveCityState(state);
  return { bag: nextBag, delivered: true };
}

export async function acceptQuest(id: QuestId): Promise<CityActionResult> {
  const state = await loadCityState();
  if (state.quests[id].status !== "offered") return { ok: false, message: "That quest is already in my journal." };
  const definition = getQuestDefinition(id, state);
  if (id === "camp" && definition.investigation === "provisions") {
    const bag = await loadBag();
    const provisions = createItem("quest_guild_provisions");
    const plan = planAddToNextFreeBagSlot(provisions, bag);
    if (!plan.ok) return { ok: false, message: "I need one free Player Bag slot for the Guild provisions." };
    state.quests[id] = { status: "accepted", progress: 0 };
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify({ ...bag, slots: plan.updatedSlots })],
      [CITY_STATE_KEY, JSON.stringify(state)],
    ]);
    return { ok: true, message: `${definition.title} accepted. The Provisions were placed in my Player Bag.` };
  }
  state.quests[id] = { status: "accepted", progress: 0 };
  await saveCityState(state);
  return { ok: true, message: `${definition.title} accepted.` };
}

export async function abortQuest(id: QuestId): Promise<CityActionResult> {
  const state = await loadCityState();
  const quest = state.quests[id];
  if (quest.status !== "accepted" && quest.status !== "ready") return { ok: false, message: "That quest is not active." };
  const definition = getQuestDefinition(id, state);
  let bag = await loadBag();
  if (definition.investigation === "provisions") bag = consumeItems(bag, "quest_guild_provisions", 1);
  state.quests[id] = { status: "offered", progress: 0 };
  state.guildReputation = Math.max(0, state.guildReputation - 5);
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(bag)],
    [CITY_STATE_KEY, JSON.stringify(state)],
  ]);
  return { ok: true, message: `${definition.title} aborted. 5 Guild Reputation lost.` };
}

function itemCount(bag: PlayerBagData, id: string): number { return bag.slots.reduce((sum, item) => sum + (item?.id === id ? item.quantity : 0), 0); }

export function isQuestReadyToTurnIn(id: QuestId, state: CityState, bag: PlayerBagData): boolean {
  const quest = state.quests[id];
  if (quest.status !== "accepted" && quest.status !== "ready") return false;
  const definition = getQuestDefinition(id, state);
  if (id === "wolves") return quest.progress >= (definition.targetQuantity ?? 1);
  if (definition.investigation === "provisions") return quest.status === "ready" && quest.progress >= 1;
  return !!definition.requirement && itemCount(bag, definition.requirement.itemId) >= definition.requirement.quantity;
}

function consumeItems(bag: PlayerBagData, id: string, quantity: number): PlayerBagData {
  let left = quantity; let next = bag;
  for (let i = 0; i < next.slots.length && left > 0; i += 1) { const item = next.slots[i]; if (item?.id !== id) continue; const used = Math.min(left, item.quantity); next = removeBagItem(next, i, used); left -= used; }
  return next;
}

export async function turnInQuest(id: QuestId): Promise<CityActionResult> {
  const state = await loadCityState(); const quest = state.quests[id]; if (quest.status !== "accepted" && quest.status !== "ready") return { ok: false, message: "That quest is not ready to turn in." };
  let bag = await loadBag(); const requirementMet = isQuestReadyToTurnIn(id, state, bag);
  if (!requirementMet) return { ok: false, message: "The quest requirements are not complete yet." };
  const def = getQuestDefinition(id, state);
  if (def.requirement) bag = consumeItems(bag, def.requirement.itemId, def.requirement.quantity);
  state.guildReputation += def.reputation; state.quests[id] = { status: "completed", progress: quest.progress };
  await AsyncStorage.multiSet([[PLAYER_BAG_KEY, JSON.stringify(bag)], [CITY_STATE_KEY, JSON.stringify(state)]]);
  await Promise.all([addIncomeCopper(def.rewardCopper), addKarmaPoints(RANK_H_QUEST_KARMA_POINTS)]);
  return { ok: true, message: `Quest complete: ${formatCurrencyAmount(await previewIncomeCopper(def.rewardCopper))} and ${def.reputation} Guild Reputation awarded.` };
}

export async function recordMonsterDefeat(monsterId: string): Promise<void> {
  const karmaReward: Record<string, number> = {
    forest_slime: 3,
    feral_rabbit: 3,
    wild_boar: 3,
    wild_wolf: 3,
    goblin_forager: 3,
    ember_chick: 4,
    ember_chicken: 5,
    ember_rooster: 8,
    elder_ember_rooster: 15,
  };
  await addKarmaPoints(karmaReward[monsterId] ?? 3);
  if (![...BATTLE_QUESTS, ...RANK_G_BATTLE_QUESTS].some((quest) => quest.targetMonsterId === monsterId) && monsterId !== "ember_rooster") return;
  const state = await loadCityState();
  let changed = false;
  if (getQuestDefinition("wolves", state).targetMonsterId === monsterId) {
    const quest = state.quests.wolves;
    if (quest.status === "accepted") {
      const target = getQuestDefinition("wolves", state).targetQuantity ?? 1;
      quest.progress = Math.min(target, quest.progress + 1);
      if (quest.progress >= target) quest.status = "ready";
      changed = true;
    }
  }
  if (monsterId === "ember_rooster" && state.adventurerPromotionActive) {
    state.adventurerPromotionProgress = Math.min(3, state.adventurerPromotionProgress + 1);
    changed = true;
  }
  if (changed) await saveCityState(state);
}

export async function processGuildCarcasses(selections: readonly GuildCarcassSelection[]): Promise<CityActionResult> {
  const grouped = new Map<number, GuildCarcassSelection>();
  for (const selection of selections) {
    const bagSlotIndex = Math.floor(selection.bagSlotIndex);
    const quantity = Math.max(0, Math.floor(selection.quantity));
    if (bagSlotIndex < 0 || quantity < 1 || !getButcheringDefinition(selection.monsterId)) continue;
    const existing = grouped.get(bagSlotIndex);
    if (existing && existing.monsterId !== selection.monsterId) {
      return { ok: false, message: "The carcass selection is no longer valid." };
    }
    grouped.set(bagSlotIndex, {
      bagSlotIndex,
      monsterId: selection.monsterId,
      quantity: (existing?.quantity ?? 0) + quantity,
    });
  }
  if (!grouped.size) return { ok: false, message: "Select at least one Monster Carcass." };

  const bag = await loadBag();
  let carcassCount = 0;
  for (const selection of grouped.values()) {
    const item = bag.slots[selection.bagSlotIndex];
    if (item?.id !== "monster_carcass" || item.monsterId !== selection.monsterId || item.quantity < selection.quantity) {
      return { ok: false, message: "The carcass selection has changed. Please select the carcasses again." };
    }
    carcassCount += selection.quantity;
  }

  const totalFee = carcassCount * GUILD_PROCESSING_FEE_PER_CARCASS;
  const balance = await loadCurrencyCopper();
  if (balance < totalFee) return { ok: false, message: `I need ${formatCurrencyAmount(totalFee)} for processing.` };

  let nextBag = bag;
  const state = await loadCityState();
  const day = (await loadGuestState()).calendarDaySerial;
  let entryIndex = 0;
  for (const selection of grouped.values()) {
    nextBag = removeBagItem(nextBag, selection.bagSlotIndex, selection.quantity);
    const outputs = rollButcheringOutputs(
      selection.monsterId,
      "tool_steel_butchering_knife",
      0,
      selection.quantity,
    ).map((output) => ({ itemId: output.id, quantity: output.quantity }));
    state.pendingProcessing.push({
      id: `guild-${selection.monsterId}-${day}-${Date.now()}-${entryIndex}`,
      dueDay: day + 1,
      monsterId: selection.monsterId,
      meat: 0,
      feathers: 0,
      outputs,
    });
    entryIndex += 1;
  }

  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(nextBag)],
    [CITY_STATE_KEY, JSON.stringify(state)],
  ]);
  await saveCurrencyCopper(balance - totalFee);
  return {
    ok: true,
    message: `${carcassCount} ${carcassCount === 1 ? "carcass" : "carcasses"} sent to the Guild Butcher for ${formatCurrencyAmount(totalFee)}. The result will arrive in the Courier’s Chest tomorrow.`,
  };
}

export async function processEmberChicken(): Promise<CityActionResult> {
  const bag = await loadBag();
  const index = bag.slots.findIndex((item) => item?.id === "monster_carcass" && item.monsterId === "ember_chicken");
  if (index < 0) return { ok: false, message: "I do not have an Ember Chicken Carcass." };
  return processGuildCarcasses([{ bagSlotIndex: index, monsterId: "ember_chicken", quantity: 1 }]);
}

export async function processTutorialWildWolf(): Promise<CityActionResult> {
  const escort = await loadCoachmanEscortState();
  if (escort.phase !== "city_exploration" && escort.phase !== "city_arrival") {
    return { ok: false, message: "There is no tutorial carcass to process." };
  }
  const bag = await loadBag();
  const index = bag.slots.findIndex((item) => item?.id === "monster_carcass" && item.monsterId === "wild_wolf");
  if (index < 0) return { ok: false, message: "I do not have the Wild Wolf Carcass." };
  const state = await loadCityState();
  const day = (await loadGuestState()).calendarDaySerial;
  const outputs = rollButcheringOutputs("wild_wolf", "tool_steel_butchering_knife", 0)
    .map((output) => ({ itemId: output.id, quantity: output.quantity }));
  state.pendingProcessing.push({
    id: `tutorial-wolf-${day}-${Date.now()}`,
    dueDay: day + 1,
    kind: "wild_wolf",
    monsterId: "wild_wolf",
    meat: 0,
    feathers: 0,
    pelts: 0,
    outputs,
  });
  await AsyncStorage.multiSet([
    [PLAYER_BAG_KEY, JSON.stringify(removeBagItem(bag, index, 1))],
    [CITY_STATE_KEY, JSON.stringify(state)],
  ]);
  await setCoachmanEscortPhase("complete");
  return { ok: true, message: "The Guild accepted the carcass. The result will arrive in the Courier’s Chest tomorrow." };
}

export function guildRank(reputation: number): string { return ["H", "G", "F", "E", "D", "C", "B", "A", "S", "L"][Math.min(9, Math.floor(Math.max(0, reputation) / 50))]; }
import { getGradePriceBonus } from "@/src/game/item-system";
