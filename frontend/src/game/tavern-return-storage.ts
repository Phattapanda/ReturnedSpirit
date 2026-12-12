import AsyncStorage from "@react-native-async-storage/async-storage";
import { gardenItemCount, gardenStorageFits, gardenStorageRoom } from "@/src/game/garden-storage-limits";
import { getGardenFertilizerConfig } from "@/src/game/garden-fertilizer-system";

import {
  DEFAULT_BAG,
  ITEM_CATALOG,
  PLAYER_BAG_KEY,
  normalizePlayerBagData,
  type BagItem,
  type PlayerBagData,
} from "@/src/game/item-system";
import {
  CORE_MATERIAL_IDS,
  SHARED_RESOURCE_DEFAULTS,
  SHARED_RESOURCES_KEY,
  type ResourceId,
  type SharedResources,
} from "@/src/game/shared-resources";

export const GARDEN_INVENTORY_KEY = "@garden:inventory";

export type GardenInventoryItem = {
  id: string;
  itemType: string;
  name: string;
  quantity: number;
};

export type TavernReturnStoragePlan = {
  bag: PlayerBagData;
  gardenInventory: GardenInventoryItem[];
  sharedResources: SharedResources;
  storedQuantity: number;
};

const CORE_MATERIAL_ID_SET = new Set<ResourceId>(CORE_MATERIAL_IDS);
const GARDEN_RETURN_SEED_IDS = new Set([
  "seed_herb", "seed_carrot", "seed_potato", "seed_onion", "seed_lettuce",
  "seed_cucumber", "seed_spinach", "seed_tomato", "seed_pumpkin",
]);
let storageQueue: Promise<void> = Promise.resolve();

function isCoreMaterialId(id: string): id is ResourceId {
  return CORE_MATERIAL_ID_SET.has(id as ResourceId);
}

export function belongsInGardenStorage(item: Pick<BagItem, "id" | "itemType">): boolean {
  return isCoreMaterialId(item.id)
    || item.itemType === "seed"
    || GARDEN_RETURN_SEED_IDS.has(item.id)
    || item.itemType === "fertilizer"
    || getGardenFertilizerConfig(item.id) !== null;
}

export function normalizeSharedResources(value: unknown): SharedResources {
  let candidate = value;
  if (typeof value === "string") {
    try { candidate = JSON.parse(value); } catch { candidate = null; }
  }
  const parsed = candidate && typeof candidate === "object"
    ? candidate as Partial<SharedResources>
    : SHARED_RESOURCE_DEFAULTS;
  return Object.fromEntries(CORE_MATERIAL_IDS.map((id) => [
    id,
    Math.max(0, Math.floor(Number(parsed[id]) || 0)),
  ])) as SharedResources;
}

export function normalizeGardenInventory(value: unknown): GardenInventoryItem[] {
  let candidate = value;
  if (typeof value === "string") {
    try { candidate = JSON.parse(value); } catch { candidate = null; }
  }
  if (!Array.isArray(candidate)) return [];
  const normalized: GardenInventoryItem[] = [];
  const stackIndexes = new Map<string, number>();

  for (const rawItem of candidate) {
    if (!rawItem || typeof rawItem !== "object") continue;
    const item = rawItem as GardenInventoryItem;
    const numericQuantity = Number(item.quantity);
    if (
      typeof item.id !== "string"
      || typeof item.itemType !== "string"
      || typeof item.name !== "string"
      || !Number.isFinite(numericQuantity)
      || numericQuantity <= 0
    ) continue;

    const fertilizer = item.itemType === "fertilizer" ? getGardenFertilizerConfig(item.id) : null;
    const normalizedItem = {
      ...item,
      id: fertilizer?.id ?? item.id,
      name: fertilizer?.name ?? item.name,
      quantity: Math.min(Number.MAX_SAFE_INTEGER, Math.floor(numericQuantity)),
    };

    // Seeds and fertilizers are quantity stacks. Compact duplicated entries from
    // older saves so a large reward can never create hundreds of rendered rows.
    if (normalizedItem.itemType === "seed" || normalizedItem.itemType === "fertilizer") {
      const stackKey = `${normalizedItem.itemType}:${normalizedItem.id}`;
      const existingIndex = stackIndexes.get(stackKey);
      if (existingIndex !== undefined) {
        const existing = normalized[existingIndex];
        existing.quantity = Math.min(Number.MAX_SAFE_INTEGER, existing.quantity + normalizedItem.quantity);
        continue;
      }
      stackIndexes.set(stackKey, normalized.length);
    }
    normalized.push(normalizedItem);
  }

  return normalized;
}

function addGardenItem(inventory: GardenInventoryItem[], item: BagItem): void {
  const existing = inventory.find((entry) => entry.id === item.id && entry.itemType === item.itemType);
  if (existing) {
    existing.quantity += item.quantity;
    return;
  }
  inventory.push({
    id: item.id,
    itemType: item.itemType,
    name: ITEM_CATALOG[item.id]?.name ?? item.name,
    quantity: item.quantity,
  });
}

/**
 * Moves only construction materials and seeds out of the player bag when an
 * expedition or city visit ends. Monster drops, ores, ingots, ingredients,
 * equipment, and every other item remain in the player's bag.
 */
export function planTavernReturnStorage(
  playerBag: PlayerBagData,
  currentSharedResources: SharedResources,
  currentGardenInventory: GardenInventoryItem[],
): TavernReturnStoragePlan {
  const sharedResources = { ...currentSharedResources };
  const gardenInventory: GardenInventoryItem[] = [];
  let storedQuantity = 0;

  // Older dungeon returns placed construction materials in @garden:inventory.
  // Fold those entries into the visible shared Materials counts on the next return.
  for (const item of currentGardenInventory) {
    if (isCoreMaterialId(item.id)) {
      const accepted = Math.min(item.quantity, gardenStorageRoom(sharedResources[item.id]));
      sharedResources[item.id] += accepted;
      storedQuantity += accepted;
      if (accepted < item.quantity) gardenInventory.push({ ...item, quantity: item.quantity - accepted });
    } else {
      gardenInventory.push({ ...item });
    }
  }

  const slots = playerBag.slots.map((item) => {
    if (!item || item.id === "monster_carcass") return item;
    const fertilizer = getGardenFertilizerConfig(item.id);
    if (!isCoreMaterialId(item.id) && !GARDEN_RETURN_SEED_IDS.has(item.id) && !fertilizer) return item;

    const id = fertilizer?.id ?? item.id;
    const owned = isCoreMaterialId(id) ? sharedResources[id] : gardenItemCount(gardenInventory, id);
    const accepted = Math.min(item.quantity, gardenStorageRoom(owned));
    if (accepted > 0) {
      if (isCoreMaterialId(id)) sharedResources[id] += accepted;
      else addGardenItem(gardenInventory, { ...item, id, quantity: accepted, itemType: fertilizer ? "fertilizer" : "seed" });
    }
    storedQuantity += accepted;
    return accepted < item.quantity ? { ...item, quantity: item.quantity - accepted } : null;
  });

  return {
    bag: { ...playerBag, slots },
    gardenInventory,
    sharedResources,
    storedQuantity,
  };
}

export function storePlayerBagMaterialsForTavernReturn(): Promise<TavernReturnStoragePlan> {
  const operation = storageQueue.then(async () => {
    const entries = await AsyncStorage.multiGet([
      PLAYER_BAG_KEY,
      SHARED_RESOURCES_KEY,
      GARDEN_INVENTORY_KEY,
    ]);
    const rawBag = entries[0][1];
    const bag = rawBag
      ? normalizePlayerBagData(JSON.parse(rawBag))
      : { ...DEFAULT_BAG, slots: [...DEFAULT_BAG.slots] };
    const plan = planTavernReturnStorage(
      bag,
      normalizeSharedResources(entries[1][1]),
      normalizeGardenInventory(entries[2][1]),
    );
    await AsyncStorage.multiSet([
      [PLAYER_BAG_KEY, JSON.stringify(plan.bag)],
      [SHARED_RESOURCES_KEY, JSON.stringify(plan.sharedResources)],
      [GARDEN_INVENTORY_KEY, JSON.stringify(plan.gardenInventory)],
    ]);
    return plan;
  });
  storageQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

/** Stores one directly awarded garden supply/construction material without using a bag slot. */
export function storeItemDirectlyInGardenStorage(item: BagItem): Promise<boolean> {
  const operation = storageQueue.then(async () => {
    if (!belongsInGardenStorage(item)) return false;

    if (isCoreMaterialId(item.id)) {
      const sharedResources = normalizeSharedResources(await AsyncStorage.getItem(SHARED_RESOURCES_KEY));
      if (!gardenStorageFits(sharedResources[item.id], item.quantity)) return false;
      sharedResources[item.id] = Math.min(
        Number.MAX_SAFE_INTEGER,
        sharedResources[item.id] + Math.max(0, Math.floor(item.quantity)),
      );
      await AsyncStorage.setItem(SHARED_RESOURCES_KEY, JSON.stringify(sharedResources));
      return true;
    }

    const gardenInventory = normalizeGardenInventory(await AsyncStorage.getItem(GARDEN_INVENTORY_KEY));
    const fertilizer = getGardenFertilizerConfig(item.id);
    if (!gardenStorageFits(gardenItemCount(gardenInventory, fertilizer?.id ?? item.id), item.quantity)) return false;
    addGardenItem(gardenInventory, {
      ...item,
      id: fertilizer?.id ?? item.id,
      itemType: fertilizer ? "fertilizer" : "seed",
      name: fertilizer?.name ?? item.name,
    });
    await AsyncStorage.setItem(GARDEN_INVENTORY_KEY, JSON.stringify(gardenInventory));
    return true;
  });
  storageQueue = operation.then(() => undefined, () => undefined);
  return operation;
}
