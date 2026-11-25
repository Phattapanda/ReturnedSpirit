import AsyncStorage from "@react-native-async-storage/async-storage";

import {
  getContainerStackLimit,
  isKitchenCrate,
  KITCHEN_TABLE_KEY,
  normalizeBagItem,
  planAddToBag,
  type BagItem,
  type PlayerBagData,
} from "@/src/game/item-system";

export const KITCHEN_SMALL_CRATE_KEY = "@kitchen:small_crate";
export const SMALL_CRATE_SLOT_COUNT = 6;
export type CrateType = "crate1" | "crate2" | "crate3";
export const CRATE_DEFINITIONS = {
  crate1: { name: "Small Crate", slots: 6, stack: 9, price: 60 },
  crate2: { name: "Medium Crate", slots: 9, stack: 20, price: 120 },
  crate3: { name: "Big Crate", slots: 12, stack: 50, price: 240 },
} as const;
export function crateStorageKey(type: CrateType) { return type === "crate1" ? KITCHEN_SMALL_CRATE_KEY : "@kitchen:" + type; }

export type SmallCrateState = {
  version: 1;
  crateType?: CrateType;
  owned: boolean;
  count: number;
  slots: (BagItem | null)[];
};

export const DEFAULT_SMALL_CRATE_STATE: SmallCrateState = {
  version: 1,
  owned: false,
  count: 0,
  slots: Array(SMALL_CRATE_SLOT_COUNT).fill(null),
};

export function normalizeSmallCrateState(value: Partial<SmallCrateState> | null | undefined): SmallCrateState {
  const crateType = isKitchenCrate(value?.crateType) ? value.crateType : "crate1";
  const slotCount = CRATE_DEFINITIONS[crateType].slots;
  const parsedSlots = Array.isArray(value?.slots) ? value.slots : [];
  const legacyCount = value?.owned === true ? Math.max(1, Math.ceil(parsedSlots.length / slotCount)) : 0;
  const count = Math.max(legacyCount, Math.floor(Number(value?.count) || 0));
  return {
    version: 1,
    crateType,
    owned: count > 0,
    count,
    slots: Array.from(
      { length: Math.max(slotCount, count * slotCount) },
      (_, index) => normalizeBagItem(parsedSlots[index] ?? null),
    ),
  };
}

export async function loadSmallCrateState(crateType: CrateType = "crate1"): Promise<SmallCrateState> {
  try {
    const raw = await AsyncStorage.getItem(crateStorageKey(crateType));
    return normalizeSmallCrateState({ ...(raw ? JSON.parse(raw) : {}), crateType });
  } catch {
    return normalizeSmallCrateState({ crateType });
  }
}

export async function saveSmallCrateState(state: SmallCrateState): Promise<SmallCrateState> {
  const normalized = normalizeSmallCrateState(state);
  await AsyncStorage.setItem(crateStorageKey(normalized.crateType ?? "crate1"), JSON.stringify(normalized));
  return normalized;
}

export function createSmallCrateItem(): BagItem {
  return {
    id: "crate1",
    itemType: "crate1",
    name: "Small Crate",
    quantity: 1,
    attributes: ["storage"],
  };
}

export function addItemToSmallCrate(item: BagItem, state: SmallCrateState) {
  const normalized = normalizeSmallCrateState(state);
  if (!normalized.owned || isKitchenCrate(item.id)) {
    return { transferred: 0, remainder: item.quantity, state: normalized };
  }
  const crateAsBag: PlayerBagData = {
    bagId: "crate1",
    level: 1,
    rows: 2,
    columns: 3,
    slotCount: normalized.slots.length,
    maxStackSize: CRATE_DEFINITIONS[normalized.crateType ?? "crate1"].stack,
    unlocked: true,
    slots: normalized.slots,
  };
  const plan = planAddToBag(item, crateAsBag);
  return {
    transferred: plan.transferQty,
    remainder: plan.remainderQty,
    state: { ...normalized, slots: plan.updatedSlots },
  };
}

export function moveCrateSlotToKitchen(
  crateSlotIndex: number,
  state: SmallCrateState,
  kitchenSlots: (BagItem | null)[],
  tableStackLimit = getContainerStackLimit("kitchenTable"),
) {
  const normalized = normalizeSmallCrateState(state);
  const item = normalized.slots[crateSlotIndex] ?? null;
  if (!item) return { transferred: 0, state: normalized, kitchenSlots: [...kitchenSlots] };

  const kitchenAsBag: PlayerBagData = {
    bagId: "kitchen-table",
    level: 1,
    rows: 2,
    columns: 6,
    slotCount: kitchenSlots.length,
    maxStackSize: tableStackLimit,
    unlocked: true,
    slots: kitchenSlots,
  };
  const plan = planAddToBag(item, kitchenAsBag);
  const nextCrateSlots = [...normalized.slots];
  nextCrateSlots[crateSlotIndex] = plan.remainderQty > 0
    ? { ...item, quantity: plan.remainderQty }
    : null;
  return {
    transferred: plan.transferQty,
    state: { ...normalized, slots: nextCrateSlots },
    kitchenSlots: plan.updatedSlots,
  };
}


export function addPurchasedCrate(state: SmallCrateState): SmallCrateState {
  const normalized = normalizeSmallCrateState(state);
  const size = CRATE_DEFINITIONS[normalized.crateType ?? "crate1"].slots;
  return { ...normalized, owned: true, count: normalized.count + 1, slots: [...normalized.slots.slice(0, normalized.count * size), ...Array(size).fill(null)] };
}
