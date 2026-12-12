// ─── Central Item & Bag System ────────────────────────────────────────────────
import { potionRecoveryBonus, potionBuffPotency } from "@/src/game/potion-effectiveness";
import { STATUS_EFFECT_DEFINITIONS } from "@/src/game/status-effect-system";
import { gradeLevel, normalizeGrade, type ItemGrade } from "@/src/game/item-grade";

export const ITEM_ATTRIBUTE = {
  EDIBLE: "edible",
  INGREDIENT: "ingredient",
  VESSEL: "vessel",
  MATERIAL: "material",
  TOOL: "tool",
  WEAPON: "weapon",
  ARMOR: "armor",
  CONSUMABLE: "consumable",
  STORAGE: "storage",
  QUEST_ITEM: "quest_item",
} as const;

export type ItemAttribute = (typeof ITEM_ATTRIBUTE)[keyof typeof ITEM_ATTRIBUTE];

export const MEAL_TAG = {
  SOUP: "soup",
  VEGETARIAN: "vegetarian",
  HERBS: "herbs",
  HEALTHY: "healthy",
  MEAT: "meat",
  SWEET: "sweet",
  HEARTY: "hearty",
  WARM: "warm",
  COLD: "cold",
  ALCOHOLIC: "alcoholic",
  SEASONED: "seasoned",
} as const;

export type MealTag = (typeof MEAL_TAG)[keyof typeof MEAL_TAG];

export const CONSUMABLE_CATEGORY = {
  POTION: "potion",
  PILL: "pill",
  DRINK: "drink",
  OTHER: "other",
} as const;

export type ConsumableCategory = (typeof CONSUMABLE_CATEGORY)[keyof typeof CONSUMABLE_CATEGORY];

export type BagItem = {
  id: string;
  itemType: string;
  name: string;
  quantity: number;
  quality?: string;
  grade?: ItemGrade;
  /** Number of non-water ingredients per dish, used for its collective price bonus. */
  gradeIngredientCount?: number;
  containedItem?: string;
  containedQuantity?: number;
  attributes?: ItemAttribute[];
  /** Optional per-instance override. Canonical meal tags normally live in ITEM_CATALOG. */
  mealTags?: MealTag[];
  /** Metadata only. Actual consumable effects/buffs intentionally live elsewhere later. */
  consumableCategory?: ConsumableCategory;
  durability?: number;
  maxDurability?: number;
  equipped?: boolean;
  /** Identifies which monster produced a stackable generic carcass. */
  monsterId?: string;
  /** The cooking stage whose seasoning bonus is attached to this concrete dish. */
  seasonedStage?: 1 | 2 | 3;
  /** Scroll charges are separate from repairable equipment durability. */
  usesRemaining?: number;
  maxUses?: number;
  weaponEnhanced?: boolean;
  armorEnhanced?: boolean;
};

export type PlayerBagData = {
  bagId: string;
  level: number;
  rows: number;
  columns: number;
  slotCount: number;
  maxStackSize: number;
  unlocked: boolean;
  slots: (BagItem | null)[];
};

export type ContainerType = "playerBag" | "kitchenTable" | "roomStorage";

export const PLAYER_BAG_KEY = "@game:player_bag";
export const BAG_INSPECTED_KEY = "@game:bag_inspected";
export const KITCHEN_TABLE_KEY = "@kitchen:table_items";

export const DEFAULT_BAG: PlayerBagData = {
  bagId: "bag1",
  level: 1,
  rows: 2,
  columns: 4,
  slotCount: 8,
  maxStackSize: 9,
  unlocked: false,
  slots: Array(8).fill(null),
};

export const BACKPACK_BAG: Omit<PlayerBagData, "unlocked" | "slots"> = {
  bagId: "bag2",
  level: 2,
  rows: 3,
  columns: 4,
  slotCount: 12,
  maxStackSize: 9,
};

/** Legacy IDs are accepted only while reading old saves; all new writes use type_variant IDs. */
const LEGACY_ITEM_IDS: Readonly<Record<string, string>> = {
  herbbag: "bag_herb",
  carrotbag: "bag_carrot",
  herbsoup: "soup_herb",
  carrotsoup: "soup_carrot",
  carrotpotatosoup: "soup_carrot_potato",
  beefstew: "stew_beef",
};

export type ItemDurability = {
  current: number;
  maximum: number;
};

export const BIG_BACKPACK_BAG: Omit<PlayerBagData, "unlocked" | "slots"> = {
  bagId: "bag3",
  level: 3,
  rows: 4,
  columns: 5,
  slotCount: 20,
  maxStackSize: 9,
};

export const RUSTY_BUTCHERING_KNIFE_MAX_DURABILITY = 20;

export function normalizeItemId(id: string): string {
  return LEGACY_ITEM_IDS[id] ?? id;
}

export function normalizeBagItem(item: BagItem | null): BagItem | null {
  if (!item) return null;
  const id = normalizeItemId(item.id);
  const itemType = normalizeItemId(item.itemType);
  const canonicalName = id === "white_meat"
    ? "White Meat"
    : id === "red_meat"
      ? "Red Meat"
      : id === "monster_carcass" && item.monsterId === "wild_wolf"
        ? "Wild Wolf Carcass"
        : item.name;
  const normalized = { ...item, id, itemType, name: canonicalName };
  if (id === "tool_kitchen_knife") {
    const unlimited = { ...normalized };
    delete unlimited.durability;
    delete unlimited.maxDurability;
    return unlimited;
  }
  const durability = getItemDurability(normalized);
  if (durability) {
    return {
      ...normalized,
      durability: durability.current,
      maxDurability: durability.maximum,
    };
  }
  return id === item.id && itemType === item.itemType && canonicalName === item.name
    ? item
    : normalized;
}

export function normalizePlayerBagData(bag: Partial<PlayerBagData>): PlayerBagData {
  const parsedSlots = Array.isArray(bag.slots) ? bag.slots : [];
  const definition = bag.bagId === BIG_BACKPACK_BAG.bagId
    ? BIG_BACKPACK_BAG
    : bag.bagId === BACKPACK_BAG.bagId ? BACKPACK_BAG : DEFAULT_BAG;
  const columns = definition.columns;
  const minimumSlots = definition.slotCount;
  const slotCount = Math.max(minimumSlots, Number(bag.slotCount) || 0, parsedSlots.length);
  const rows = Math.max(definition.rows, Math.ceil(slotCount / columns));
  return {
    ...DEFAULT_BAG,
    ...bag,
    ...(bag.bagId === BIG_BACKPACK_BAG.bagId ? BIG_BACKPACK_BAG : bag.bagId === BACKPACK_BAG.bagId ? BACKPACK_BAG : {}),
    rows,
    columns,
    slotCount,
    maxStackSize: Math.min(50, Math.max(definition.maxStackSize, Math.floor(Number(bag.maxStackSize) || definition.maxStackSize))),
    slots: Array.from({ length: slotCount }, (_, index) => normalizeBagItem(parsedSlots[index] ?? null)),
  };
}

/** Upgrade an owned Backpack to the city's 4 x 5 Big Backpack. */
export function upgradeToBigBackpack(bag: PlayerBagData): PlayerBagData {
  const normalized = normalizePlayerBagData(bag);
  if (normalized.bagId === BIG_BACKPACK_BAG.bagId) return normalized;
  return normalizePlayerBagData({
    ...normalized,
    ...BIG_BACKPACK_BAG,
    maxStackSize: normalized.maxStackSize,
    unlocked: normalized.unlocked,
    slots: [...normalized.slots, ...Array(Math.max(0, BIG_BACKPACK_BAG.slotCount - normalized.slots.length)).fill(null)],
  });
}

/** Upgrade Shoulder Bag to Backpack while preserving every existing slot verbatim. */
export function upgradeToBackpack(bag: PlayerBagData): PlayerBagData {
  const normalized = normalizePlayerBagData(bag);
  if (normalized.bagId === "bag2" || normalized.bagId === "bag3") return normalized;
  return normalizePlayerBagData({
    ...normalized,
    ...BACKPACK_BAG,
    maxStackSize: normalized.maxStackSize,
    unlocked: normalized.unlocked,
    slots: [...normalized.slots, ...Array(Math.max(0, BACKPACK_BAG.slotCount - normalized.slots.length)).fill(null)],
  });
}

export function getContainerStackLimit(container: ContainerType): number {
  switch (container) {
    case "playerBag":   return 9;
    case "kitchenTable": return 20;
    case "roomStorage":  return 20;
  }
}

function sameOptionalTagSet<T extends string>(a?: readonly T[], b?: readonly T[]): boolean {
  if (a === undefined && b === undefined) return true;
  if (!a || !b || a.length !== b.length) return false;
  const bSet = new Set(b);
  return a.every(value => bSet.has(value));
}

/** Returns true only when all stack-relevant properties are identical. */
export function canStack(a: BagItem, b: BagItem): boolean {
  if (a.id === "scroll" || b.id === "scroll" || a.id.endsWith("_scroll") || b.id.endsWith("_scroll")) return false;
  // Reward potions may use the legacy generic "consumable" itemType,
  // whereas crafted potions use their item ID. Their identity is the same.
  const bothPotions = getConsumableCategory(a) === CONSUMABLE_CATEGORY.POTION &&
    getConsumableCategory(b) === CONSUMABLE_CATEGORY.POTION;
  return (
    (bothPotions || normalizeItemId(a.itemType) === normalizeItemId(b.itemType)) &&
    normalizeItemId(a.id)       === normalizeItemId(b.id) &&
    (a.quality          ?? null) === (b.quality          ?? null) &&
    normalizeGrade(a.grade) === normalizeGrade(b.grade) &&
    (gradeLevel(a.grade) === 0 || (a.gradeIngredientCount ?? 1) === (b.gradeIngredientCount ?? 1)) &&
    (a.containedItem    ?? null) === (b.containedItem    ?? null) &&
    (a.containedQuantity ?? null) === (b.containedQuantity ?? null) &&
    sameOptionalTagSet(a.mealTags, b.mealTags) &&
    getConsumableCategory(a) === getConsumableCategory(b) &&
    (a.monsterId ?? null) === (b.monsterId ?? null) &&
    (a.seasonedStage ?? null) === (b.seasonedStage ?? null) &&
    ((a.durability === undefined && b.durability === undefined) ||
      (a.id === "torch" && b.id === "torch" && !a.equipped && !b.equipped && a.durability === b.durability && a.maxDurability === b.maxDurability)) &&
    !getItemAttributes(a).includes(ITEM_ATTRIBUTE.STORAGE) &&
    !getItemAttributes(b).includes(ITEM_ATTRIBUTE.STORAGE) &&
    !getItemAttributes(a).some((attribute) => attribute === ITEM_ATTRIBUTE.WEAPON || attribute === ITEM_ATTRIBUTE.ARMOR) &&
    !getItemAttributes(b).some((attribute) => attribute === ITEM_ATTRIBUTE.WEAPON || attribute === ITEM_ATTRIBUTE.ARMOR)
  );
}

export type AddToBagResult = {
  canTransfer: boolean;
  transferQty: number;
  remainderQty: number;
  updatedSlots: (BagItem | null)[];
};

export type AddToNextFreeSlotResult =
  | { ok: true; slotIndex: number; updatedSlots: (BagItem | null)[] }
  | { ok: false; reason: "bag_locked" | "bag_full"; updatedSlots: (BagItem | null)[] };

/** Add one non-stackable item instance to the first empty Player Bag slot. */
export function planAddToNextFreeBagSlot(
  item: BagItem,
  bag: PlayerBagData,
): AddToNextFreeSlotResult {
  const canonicalItem = { ...normalizeBagItem(item)!, equipped: false };
  const updatedSlots = bag.slots.map(normalizeBagItem);
  if (!bag.unlocked) return { ok: false, reason: "bag_locked", updatedSlots };
  if (isKitchenCrate(item.id)) return { ok: false, reason: "bag_full", updatedSlots };

  const slotIndex = updatedSlots.findIndex((slot) => slot === null);
  if (slotIndex < 0) return { ok: false, reason: "bag_full", updatedSlots };

  updatedSlots[slotIndex] = { ...canonicalItem, quantity: 1 };
  return { ok: true, slotIndex, updatedSlots };
}

/** Plan + execute adding one item stack to the bag, respecting maxStackSize */
export function isKitchenCrate(id: string | undefined): id is "crate1" | "crate2" | "crate3" {
  return id === "crate1" || id === "crate2" || id === "crate3";
}

export function planAddToBag(item: BagItem, bag: PlayerBagData): AddToBagResult {
  if (isKitchenCrate(item.id) && bag.bagId !== "kitchen-table") return { canTransfer: false, transferQty: 0, remainderQty: item.quantity, updatedSlots: [...bag.slots] };
  const canonicalItem = { ...normalizeBagItem(item)!, equipped: false };
  const maxStack = bag.maxStackSize;
  const newSlots = bag.slots.map(normalizeBagItem);
  let remaining = canonicalItem.quantity;

  // 1. Fill compatible partial stacks
  for (let i = 0; i < newSlots.length && remaining > 0; i++) {
    const slot = newSlots[i];
    if (slot && canStack(slot, canonicalItem) && slot.quantity < maxStack) {
      const canAdd = Math.min(remaining, maxStack - slot.quantity);
      newSlots[i] = { ...slot, quantity: slot.quantity + canAdd };
      remaining -= canAdd;
    }
  }

  // 2. Fill empty slots
  for (let i = 0; i < newSlots.length && remaining > 0; i++) {
    if (newSlots[i] === null) {
      const qty = canonicalItem.id === "scroll" || canonicalItem.id.endsWith("_scroll") ? 1 : Math.min(remaining, maxStack);
      newSlots[i] = { ...canonicalItem, quantity: qty };
      remaining -= qty;
    }
  }

  const transferred = canonicalItem.quantity - remaining;
  return { canTransfer: transferred > 0, transferQty: transferred, remainderQty: remaining, updatedSlots: newSlots };
}

export type ContainerToBagResult = {
  canTransfer: boolean;
  transferQty: number;
  remainderQty: number;
  updatedBag: PlayerBagData;
  updatedSourceSlots: (BagItem | null)[];
};

/**
 * Move one source-container stack into the Player Bag without mutating either input.
 *
 * This is intentionally room-agnostic so Kitchen, storage and future rooms can all
 * share the exact same Bag capacity/stacking behavior. Compatible Bag stacks are
 * filled first, then empty Bag slots are used. If only part of the source stack
 * fits, the remainder stays in its original source slot. If nothing fits, both
 * source and Bag are returned unchanged.
 */
export function planContainerItemToBag(
  sourceSlots: (BagItem | null)[],
  sourceSlotIdx: number,
  bag: PlayerBagData,
): ContainerToBagResult {
  const sourceItem = sourceSlots[sourceSlotIdx] ?? null;
  const unchangedSource = sourceSlots.map(slot => slot ? { ...slot } : null);
  const unchangedBag: PlayerBagData = {
    ...bag,
    slots: bag.slots.map(slot => slot ? { ...slot } : null),
  };

  if (!sourceItem || !bag.unlocked || sourceSlotIdx < 0 || sourceSlotIdx >= sourceSlots.length) {
    return {
      canTransfer: false,
      transferQty: 0,
      remainderQty: sourceItem?.quantity ?? 0,
      updatedBag: unchangedBag,
      updatedSourceSlots: unchangedSource,
    };
  }

  const addPlan = planAddToBag(sourceItem, bag);
  if (!addPlan.canTransfer) {
    return {
      canTransfer: false,
      transferQty: 0,
      remainderQty: sourceItem.quantity,
      updatedBag: unchangedBag,
      updatedSourceSlots: unchangedSource,
    };
  }

  const updatedSourceSlots = unchangedSource;
  updatedSourceSlots[sourceSlotIdx] = addPlan.remainderQty > 0
    ? { ...sourceItem, quantity: addPlan.remainderQty }
    : null;

  return {
    canTransfer: true,
    transferQty: addPlan.transferQty,
    remainderQty: addPlan.remainderQty,
    updatedBag: { ...bag, slots: addPlan.updatedSlots },
    updatedSourceSlots,
  };
}

export function hasBagItem(bag: PlayerBagData, itemId: string): boolean {
  const canonicalId = normalizeItemId(itemId);
  return bag.slots.some(s => s !== null && normalizeItemId(s.id) === canonicalId);
}

export function findBagItemSlotIdx(bag: PlayerBagData, itemId: string): number {
  const canonicalId = normalizeItemId(itemId);
  return bag.slots.findIndex(s => s !== null && normalizeItemId(s.id) === canonicalId);
}

export function replaceBagSlot(bag: PlayerBagData, slotIdx: number, newItem: BagItem | null): PlayerBagData {
  const newSlots = [...bag.slots];
  newSlots[slotIdx] = newItem;
  return { ...bag, slots: newSlots };
}

export function removeBagItem(bag: PlayerBagData, slotIdx: number, qty: number): PlayerBagData {
  const newSlots = [...bag.slots];
  const slot = newSlots[slotIdx];
  if (!slot) return bag;
  const newQty = slot.quantity - qty;
  newSlots[slotIdx] = newQty > 0 ? { ...slot, quantity: newQty } : null;
  return { ...bag, slots: newSlots };
}

export type ItemCatalogEntry = {
  name: string;
  description: string;
  attributes: ItemAttribute[];
  /** Used for meals/guest wishes. Keep recipe names out of preference matching. */
  mealTags?: MealTag[];
  /** Category for one-use consumables; temporary buffs are applied by player-stats. */
  consumableCategory?: ConsumableCategory;
  /** Stamina restored when eaten or consumed. Normal recovery is capped at maximum Stamina. */
  staminaRecovery?: number;
  /** Life restored when eaten or consumed, capped at maximum Life. */
  lifeRecovery?: number;
  /** Exceptional food such as the Golden Apple may temporarily exceed maximum Stamina. */
  allowsStaminaOverflow?: boolean;
  /** Canonical tavern sale price before upgrades, traits, buffs, or NPC modifiers. */
  baseSellPriceCopper?: number;
  /** Temporary status effect applied after the food is consumed. */
  grantedStatusEffectId?: string;
  damageMin?: number;
  damageMax?: number;
  basicAccuracyPercent?: number;
  physicalDefense?: number;
  maxDurability?: number;
};

/**
 * Item catalog — canonical names, descriptions and gameplay metadata.
 *
 * Attribute semantics:
 *   edible      — food/meal that can be eaten; actual stat effects live elsewhere
 *   ingredient  — used in cooking or crafting recipes
 *   vessel      — a container that holds liquids
 *   material    — construction / crafting raw material
 *   tool        — a reusable usable tool
 *   weapon      — a weapon
 *   armor       — armor
 *   consumable  — one-use personal item (potions, pills, drinks), distinct from meals
 *   quest_item  — a progression item consumed by a quest or upgrade
 */
export const ITEM_CATALOG: Record<string, ItemCatalogEntry> = {
  mining_permit: { name: "Mining Permit", description: "Allows one visit to the mine. Consumed when entering; descending and resuming the same visit are free.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  bag1: { name: "Shoulder Bag", description: "A shoulder bag with 8 slots and room for up to 9 identical items per stack.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  bag2: { name: "Backpack", description: "A roomy 3 × 4 upgrade for the Shoulder Bag.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  bag3: { name: "Big Backpack", description: "A spacious 4 × 5 backpack upgrade sold in the city.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  crate2: { name: "Medium Crate", description: "Kitchen storage with 9 slots and up to 20 identical items per slot. Cannot be carried in a bag.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  crate3: { name: "Big Crate", description: "Kitchen storage with 12 slots and up to 50 identical items per slot. Cannot be carried in a bag.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  crate1: { name: "Small Crate", description: "Kitchen storage with 6 slots and up to 9 identical items per slot. Cannot be carried in a bag.", attributes: [ITEM_ATTRIBUTE.STORAGE] },
  monster_carcass: { name: "Monster Carcass", description: "A defeated monster. Process it in the Kitchen with a Butchering Knife.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 1 },
  malted_barley: { name: "Malted Barley", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  brewers_yeast: { name: "Brewer's Yeast", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  dried_hop_cones: { name: "Dried Hop Cones", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  raw_wildflower_honey: { name: "Raw Wildflower Honey", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  mead_yeast: { name: "Mead Yeast", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  grown_cinnamon_stalks_cloves: { name: "Grown Cinnamon Stalks & Cloves", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  yeast_nutrients: { name: "Yeast Nutrients", description: "Quest item.", attributes: [ITEM_ATTRIBUTE.QUEST_ITEM] },
  standard_ale: { name: "Standard Ale", description: "The tavern's unlimited standard alcoholic drink, served for 5 Copper Coins.", attributes: [] },
  wild_berries: { name: "Wild Berries", description: "Forest berries. Restores 5 Stamina and can be used as an ingredient.", attributes: [ITEM_ATTRIBUTE.EDIBLE, ITEM_ATTRIBUTE.INGREDIENT], staminaRecovery: 5, baseSellPriceCopper: 1 },
  white_meat: { name: "White Meat", description: "Common light meat used in everyday cooking.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  red_meat: { name: "Red Meat", description: "Common red meat used in everyday cooking.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  fur: { name: "Fur", description: "Animal fur used in crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 15 },
  hide: { name: "Boar Hide", description: "A tough hide recovered from a Wild Boar.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 25 },
  tusk: { name: "Boar Tusk", description: "A sturdy tusk recovered intact from a Wild Boar.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 30 },
  wolf_pelt: { name: "Wolf Pelt", description: "A thick pelt from a Wild Wolf.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 40 },
  fang: { name: "Large Fang", description: "A large fang preserved while processing a Wild Wolf.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 45 },
  slime_gel: { name: "Slime Gel", description: "Gel gathered from a defeated slime.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 10 },
  weak_monster_core: { name: "Weak Monster Core", description: "A faintly glowing monster core.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 15 },
  ember_feather: { name: "Ember Feather", description: "A warm feather from an Ember creature.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 10 },
  rooster_comb: { name: "Rooster Comb", description: "A rare comb recovered from an Ember Rooster.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 50 },
  elder_ember_comb: { name: "Elder Ember Rooster Comb", description: "A rare, flame-touched boss material from an Elder Ember Rooster.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 300 },
  beetle_shell: { name: "Beetle Shell", description: "A sturdy shell left behind by a Thorn Beetle.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 18 },
  mushroom: { name: "Mushroom", description: "A common forest mushroom used as a cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  mushroom_rare: { name: "Rare Mushroom", description: "An unusual purple mushroom prized as a rare cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 30 },
  nuts: { name: "Nuts", description: "A handful of forest nuts used as a cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 1 },
  bark: { name: "Bark", description: "Strips of sturdy tree bark used in crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 1 },
  charred_wood: { name: "Charred Wood", description: "Fire-blackened wood that still holds traces of heat.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 1 },
  leather: { name: "Leather", description: "Processed animal hide used to craft durable equipment.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  sap: { name: "Sap", description: "Sticky tree sap used in crafting and alchemy.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 5 },
  syrup: { name: "Syrup", description: "A sweet ingredient made from boiled Sap for use in desserts.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 33 },
  alchemy_powder_yellow: { name: "Yellow Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_red: { name: "Red Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_green: { name: "Green Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_blue: { name: "Blue Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_brown: { name: "Brown Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_white: { name: "White Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  alchemy_powder_black: { name: "Black Alchemy Powder", description: "A processed alchemical ingredient ground with a Mortar and Pestle.", attributes: [ITEM_ATTRIBUTE.INGREDIENT, ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 22 },
  spices: { name: "Spices", description: "A fragrant blend crafted from Herbs and Nuts. Used to season cooked dishes.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  recipe: { name: "Recipe", description: "Reveals a new recipe for the Kitchen.", attributes: [], baseSellPriceCopper: 50 },
  alchemy_recipe: { name: "Alchemy Recipe", description: "Reveals a new recipe for the Workshop.", attributes: [], baseSellPriceCopper: 50 },
  scroll: { name: "Scroll", description: "A blank, non-stackable scroll for crafting magic and enhancement scrolls.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  fire_bolt_scroll: { name: "Fire Bolt Scroll", description: "Fire magic: 25 damage, 90% accuracy. Ignores Physical Defense. Magical Defense applies before Fire Resistance, Weakness and Immunity. 5 uses.", attributes: [ITEM_ATTRIBUTE.WEAPON], baseSellPriceCopper: 100 },
  ice_field_scroll: { name: "Ice Field Scroll", description: "Ice magic: 20 damage, 110% accuracy. Ignores Physical Defense. Magical Defense applies before Ice Resistance, Weakness and Immunity. 7 uses.", attributes: [ITEM_ATTRIBUTE.WEAPON], baseSellPriceCopper: 100 },
  lightning_bolt_scroll: { name: "Lightning Bolt Scroll", description: "Lightning magic: 45 damage, 85% accuracy. Ignores Physical Defense. Magical Defense applies before Lightning Resistance, Weakness and Immunity. 3 uses.", attributes: [ITEM_ATTRIBUTE.WEAPON], baseSellPriceCopper: 100 },
  bountiful_harvest_scroll: { name: "Bountiful Harvest Scroll", description: "Adds +2 yield to every currently planted Garden Plot per use. Empty and future plots are unaffected. 2 uses.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 100 },
  gravitas_scroll: { name: "Gravitas Scroll", description: "Physical magic: 40 damage, 95% accuracy. Monster Defense applies. 4 uses.", attributes: [ITEM_ATTRIBUTE.WEAPON], baseSellPriceCopper: 100 },
  weapon_enhancement_scroll: { name: "Weapon Enhancement Scroll", description: "Permanently improves one weapon's attack by 20% with Hand. Cannot be applied twice. 1 use.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 100 },
  armor_enhancement_scroll: { name: "Armor Enhancement Scroll", description: "Permanently improves one armor's Defense by 20% with Hand. Cannot be applied twice. 1 use.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 100 },
  holy_herb: { name: "Holy Herb", description: "A carefully cultivated temple herb used in sacred remedies.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  medicinal_herb: { name: "Medicinal Herb", description: "A potent healing herb selected by the temple sisters.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  blessed_water: { name: "Blessed Water", description: "Purified water blessed at the Temple of the Returning Light.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  incense: { name: "Incense", description: "Aromatic temple incense used in purification recipes.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  purified_salt: { name: "Purified Salt", description: "Ritually purified salt used for protection and alchemy.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  bag_herb:    { name: "Herb Bag",         description: "A small bag filled with harvested herbs.", attributes: [], baseSellPriceCopper: 1 },
  bag_carrot:  { name: "Carrot Bag",       description: "A small bag filled with harvested carrots.", attributes: [], baseSellPriceCopper: 30 },
  bag_onion:   { name: "Onion Bag",        description: "A small bag filled with harvested onions.", attributes: [], baseSellPriceCopper: 50 },
  bag_potato:  { name: "Potato Bag",       description: "A small bag filled with harvested potatoes.", attributes: [], baseSellPriceCopper: 40 },
  bag_lettuce: { name: "Lettuce Bag",      description: "A small bag filled with harvested lettuce.", attributes: [] },
  bag_cucumber: { name: "Cucumber Bag",    description: "A small bag filled with harvested cucumbers.", attributes: [] },
  bag_spinach: { name: "Spinach Bag",      description: "A small bag filled with harvested spinach.", attributes: [] },
  bag_tomato:  { name: "Tomato Bag",       description: "A small bag filled with harvested tomatoes.", attributes: [] },
  bag_pumpkin: { name: "Pumpkin Bag",      description: "A small bag filled with harvested pumpkins.", attributes: [] },
  soup_herb: {
    name: "Herb Soup",
    description: "A warm soup made from fresh herbs. Restores 15 Stamina.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SOUP, MEAL_TAG.VEGETARIAN, MEAL_TAG.HERBS, MEAL_TAG.HEALTHY, MEAL_TAG.WARM],
    staminaRecovery: 15,
    baseSellPriceCopper: 9,
  },
  soup_carrot: {
    name: "Carrot Soup",
    description: "A light, healthy soup. Restores 20 Stamina.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SOUP, MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.WARM],
    staminaRecovery: 20,
    baseSellPriceCopper: 13,
  },
  soup_potato: {
    name: "Potato Soup",
    description: "A hearty potato soup. Restores 30 Stamina.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SOUP, MEAL_TAG.VEGETARIAN, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 30,
    baseSellPriceCopper: 17,
  },
  soup_onion: {
    name: "Onion Soup",
    description: "A restorative onion soup. Restores 20 Stamina and 10 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SOUP, MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.WARM],
    staminaRecovery: 20,
    lifeRecovery: 10,
    baseSellPriceCopper: 21,
  },
  soup_carrot_potato: {
    name: "Carrot-Potato Soup",
    description: "A hearty vegetable soup. Restores 25 Stamina and 10 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SOUP, MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 25,
    lifeRecovery: 10,
    baseSellPriceCopper: 15,
  },
  stew_vegetable: {
    name: "Vegetable Stew",
    description: "A substantial vegetable stew. Restores 35 Stamina and 20 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 35,
    lifeRecovery: 20,
    baseSellPriceCopper: 24,
  },
  stew_chicken: {
    name: "White Stew", description: "A hearty stew made with white meat. Restores 45 Stamina and 25 Life.", attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 45, lifeRecovery: 25, baseSellPriceCopper: 44,
  },
  stew_beef: {
    name: "Red Stew",
    description: "A hearty, warming red-meat stew. Restores 40 Stamina and 40 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 40, lifeRecovery: 40, baseSellPriceCopper: 49,
  },
  stew_fisherman: {
    name: "Fisherman Stew", description: "Restores 40 Stamina and 25 Life.", attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 40, lifeRecovery: 25, baseSellPriceCopper: 48,
  },
  pan_fried_eggs: {
    name: "Fried Eggs", description: "Two fried eggs seasoned with herbs. Restores 30 Stamina and 10 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.WARM],
    staminaRecovery: 30, lifeRecovery: 10, baseSellPriceCopper: 28,
  },
  pan_fishermans_fry: {
    name: "Fisherman's Fry", description: "Pan-fried fish with tomato and herbs. Restores 35 Stamina and 20 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 35, lifeRecovery: 20, baseSellPriceCopper: 42,
  },
  pan_meat_and_carrots: {
    name: "Meat and Carrots", description: "White meat fried with carrots and herbs. Restores 35 Stamina and 20 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 35, lifeRecovery: 20, baseSellPriceCopper: 30,
  },
  pan_meat_skillet: {
    name: "Meat Skillet", description: "Red meat fried with potatoes and herbs. Restores 35 Stamina and 30 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 35, lifeRecovery: 30, baseSellPriceCopper: 37,
  },
  pan_mushroom_skillet: {
    name: "Mushroom Skillet", description: "Mushrooms fried with onion and herbs. Restores 25 Stamina and 10 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 25, lifeRecovery: 10, baseSellPriceCopper: 22,
  },
  pan_fried_potatoes: {
    name: "Pan-Fried Potatoes", description: "Crisp potatoes seasoned with herbs. Restores 35 Stamina.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 35, baseSellPriceCopper: 20,
  },
  pan_ember_chicken_skillet: {
    name: "Ember Chicken Skillet", description: "Restores 45 Stamina and 25 Life. Grants Fire Resistance +3 for 1 day.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 45, lifeRecovery: 25, baseSellPriceCopper: 57,
    grantedStatusEffectId: "fire_resistance_3",
  },
  pan_ember_egg_hash: {
    name: "Ember Egg Hash", description: "Restores 40 Stamina and 25 Life. Grants Fire Resistance +2 for 1 day.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 40, lifeRecovery: 25, baseSellPriceCopper: 53,
    grantedStatusEffectId: "fire_resistance_2",
  },
  pan_farmhouse: {
    name: "Farmhouse Pan", description: "Pan-fried potatoes served with onion and egg. Restores 50 Stamina and 20 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 50, lifeRecovery: 20, baseSellPriceCopper: 47,
  },
  pan_rare_mushroom_skillet: {
    name: "Rare Mushroom Skillet", description: "Restores 35 Stamina and 15 Life. Grants Luck +3 for 1 day.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 35, lifeRecovery: 15, baseSellPriceCopper: 49,
    grantedStatusEffectId: "luck_3",
  },
  knife_garden_salad: {
    name: "Garden Salad", description: "A fresh lettuce, cucumber, and tomato salad. Restores 25 Stamina and 10 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.COLD],
    staminaRecovery: 25, lifeRecovery: 10, baseSellPriceCopper: 42,
  },
  knife_carrot_cucumber_salad: {
    name: "Carrot-Cucumber Salad", description: "A crisp carrot and cucumber salad with herbs. Restores 20 Stamina and 5 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.VEGETARIAN, MEAL_TAG.HEALTHY, MEAL_TAG.COLD, MEAL_TAG.HERBS],
    staminaRecovery: 20, lifeRecovery: 5, baseSellPriceCopper: 24,
  },
  knife_fishermans_cold_plate: {
    name: "Fisherman's Cold Plate", description: "A cold plate of fish, cucumber, and tomato. Restores 30 Stamina and 20 Life.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.HEALTHY, MEAL_TAG.COLD],
    staminaRecovery: 30, lifeRecovery: 20, baseSellPriceCopper: 52,
  },
  stew_ember_chicken: {
    name: "Ember Chicken Stew", description: "Restores 45 Stamina and 30 Life. Grants Fire Resistance +3 for 1 day.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.MEAT, MEAL_TAG.HEARTY, MEAL_TAG.WARM, MEAL_TAG.HERBS],
    staminaRecovery: 45, lifeRecovery: 30, baseSellPriceCopper: 64,
    grantedStatusEffectId: "fire_resistance_3",
  },
  soup_ember_egg: {
    name: "Ember Egg Soup", description: "Restores 35 Stamina and 20 Life. Grants Fire Resistance +2 for 1 day.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE], mealTags: [MEAL_TAG.SOUP, MEAL_TAG.HEALTHY, MEAL_TAG.HEARTY, MEAL_TAG.WARM],
    staminaRecovery: 35, lifeRecovery: 20, baseSellPriceCopper: 72,
    grantedStatusEffectId: "fire_resistance_2",
  },
  snowberrysherbet: {
    name: "Snowberry Sherbet",
    description: "A cold snowberry dessert. Recipe and effects will be added later.",
    attributes: [ITEM_ATTRIBUTE.EDIBLE],
    mealTags: [MEAL_TAG.SWEET, MEAL_TAG.COLD],
    baseSellPriceCopper: 108,
  },
  herbs:       { name: "Herbs",            description: "Fresh herbs picked from the garden.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  carrot:      { name: "Carrot",           description: "A fresh carrot harvested from the garden.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  potato:      { name: "Potato",           description: "A sturdy potato used in many warm meals.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  onion:       { name: "Onion",            description: "A pungent onion used as a cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  egg:         { name: "Egg",              description: "A fresh egg used for cooking.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  fish:        { name: "Fish Meat",        description: "Fresh fish meat used for cooking.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  tomato:      { name: "Tomato",           description: "A ripe tomato used for cooking.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  lettuce:     { name: "Lettuce",          description: "Crisp lettuce used for salads and cold dishes.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  cucumber:    { name: "Cucumber",         description: "A fresh cucumber used for salads and cold dishes.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  spinach:     { name: "Spinach",          description: "Fresh leafy spinach used as a cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  pumpkin:     { name: "Pumpkin",          description: "A ripe pumpkin used as a cooking ingredient.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  snowberry:   { name: "Snowberry",        description: "A pale winter berry.", attributes: [ITEM_ATTRIBUTE.INGREDIENT] },
  ember_chicken_meat: { name: "Ember Chicken Meat", description: "Rare monster meat radiating heat.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 48 },
  ember_chicken_egg:  { name: "Ember Chicken Egg",  description: "A rare monster egg radiating heat.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 30 },
  water_jar: { name: "Water Jar", description: "Stores water.", attributes: [ITEM_ATTRIBUTE.CONSUMABLE] },
  bucket:      { name: "Empty Bucket",     description: "A sturdy wooden bucket. It needs to be filled.", attributes: [ITEM_ATTRIBUTE.VESSEL] },
  bucketwater: { name: "Bucket of Water", description: "A bucket filled with fresh water from the well.", attributes: [ITEM_ATTRIBUTE.INGREDIENT], baseSellPriceCopper: 20 },
  seed_herb:   { name: "Herb Seed",        description: "Seeds for growing herbs.", attributes: [] },
  seed_carrot: { name: "Carrot Seed",      description: "Seeds for growing carrots.", attributes: [] },
  seed_potato: { name: "Potato Seed",      description: "Seeds for growing potatoes.", attributes: [] },
  seed_onion:  { name: "Onion Seed",       description: "Seeds for growing onions.", attributes: [] },
  seed_lettuce: { name: "Lettuce Seed",    description: "Seeds for growing lettuce.", attributes: [] },
  seed_cucumber: { name: "Cucumber Seeds", description: "Seeds for growing cucumbers.", attributes: [] },
  seed_spinach: { name: "Spinach Seed",    description: "Seeds for growing spinach.", attributes: [] },
  seed_tomato: { name: "Tomato Seed",      description: "Seeds for growing tomatoes.", attributes: [] },
  seed_pumpkin: { name: "Pumpkin Seed",    description: "Seeds for growing pumpkins.", attributes: [] },
  standard_fertilizer: { name: "Standard Fertilizer", description: "Basic fertilizer for improving a crop.", attributes: [] },
  premium_fertilizer:  { name: "Premium Fertilizer",  description: "High-quality fertilizer for improving a crop.", attributes: [], baseSellPriceCopper: 25 },
  healthymuffin: {
    name: "Healthy Muffin",
    description: "Restores 50 Stamina, up to your normal maximum.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.OTHER,
    staminaRecovery: 50,
    baseSellPriceCopper: 62,
  },
  goldenapple: {
    name: "Golden Apple",
    description: "Restores 50 Stamina and may raise it temporarily above its normal maximum.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.OTHER,
    staminaRecovery: 50,
    allowsStaminaOverflow: true,
    baseSellPriceCopper: 200,
  },
  energydrink: {
    name: "Energy Drink",
    description: "Reduces Stamina costs by 1 for 5 days.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.DRINK,
    grantedStatusEffectId: "energy_drink",
  },
  energypill: {
    name: "Energy Pill",
    description: "Reduces Stamina costs by 1 for 10 days.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.PILL,
    grantedStatusEffectId: "energy_pill",
  },
  potion_healing_low_grade: {
    name: "Low Grade Healing Potion",
    description: "A basic healing potion. Restores 30 Life, up to the normal maximum, and leaves an Empty Bottle.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
    lifeRecovery: 30,
  },
  potion_stamina_low_grade: {
    name: "Low Grade Stamina Potion",
    description: "A basic stamina potion. Restores 60 Stamina, up to the normal maximum, and leaves an Empty Bottle.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
    staminaRecovery: 60,
  },
  potion_energy_low_grade: {
    name: "Low Grade Energy Potion",
    description: "Reduces Stamina costs by 1 for 1 day. Leaves an Empty Bottle after use.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
    grantedStatusEffectId: "low_grade_energy_potion",
  },
  potion_strength: {
    name: "Strength Potion",
    description: "Increases physical damage by 5 for 1 day. The effect cannot stack.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
    grantedStatusEffectId: "strength_potion",
  },
  potion_defense: {
    name: "Defense Potion",
    description: "Increases Endurance by 5 for 1 day. The effect cannot stack.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
    grantedStatusEffectId: "defense_potion",
  },
  antidote: {
    name: "Antidote",
    description: "A remedy for poison. Its cure behavior will activate with poison effects.",
    attributes: [ITEM_ATTRIBUTE.CONSUMABLE],
    consumableCategory: CONSUMABLE_CATEGORY.POTION,
  },
  stone_ice: { name: "Ice Stone", description: "Despite their appearance, these stones are safe to touch. A blacksmith can use them to modify equipment.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 60 },
  stone_lightning: { name: "Lightning Stone", description: "Despite their appearance, these stones are safe to touch. A blacksmith can use them to modify equipment.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 60 },
  stone_fire: { name: "Fire Stone", description: "Despite their appearance, these stones are safe to touch. A blacksmith can use them to modify equipment.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 60 },
  fossil: { name: "Fossil", description: "An ancient creature preserved in stone.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  // Resources
  wood:        { name: "Wood",             description: "Cut timber. Useful for repairs and construction.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  stone:       { name: "Stone",            description: "A piece of solid rock. Used for building and crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  cloth:       { name: "Cloth",            description: "Woven fabric. Useful for making items and decorations.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  rope:        { name: "Rope",             description: "Strong utility rope for travel and crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  empty_bottle:{ name: "Empty Bottle",     description: "An empty glass bottle for potions and other liquids.", attributes: [ITEM_ATTRIBUTE.VESSEL] },
  coal:        { name: "Coal",             description: "Fuel mined underground or left behind by a spent torch.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 6 },
  nails:       { name: "Nails",            description: "Iron nails for woodworking and construction.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  magical_paint: { name: "Magical Paint", description: "Use in the Kitchen to permanently increase the Kitchen Table stack limit by 5. Does not affect the Small Crate.", attributes: [] },
  paint:       { name: "Paint",            description: "A bucket of paint for renovating the tavern.", attributes: [] },
  ore_iron:    { name: "Iron Ore",         description: "Raw iron ore that can be refined by a blacksmith.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 40 },
  ore_copper:  { name: "Copper Ore",       description: "Raw copper ore that can be refined by a blacksmith.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 16 },
  ore_silver:  { name: "Silver Ore",       description: "Raw silver ore that can be refined by a blacksmith.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 96 },
  ore_gold:    { name: "Gold Ore",         description: "Raw gold ore that can be refined by a blacksmith.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 220 },
  ingot_iron:  { name: "Iron Ingot",       description: "A refined iron ingot used for crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 384 },
  ingot_copper:{ name: "Copper Ingot",     description: "A refined copper ingot used for crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 178 },
  ingot_silver:{ name: "Silver Ingot",     description: "A refined silver ingot used for advanced crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 826 },
  ingot_gold:  { name: "Gold Ingot",       description: "A refined gold ingot used for valuable crafting projects.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 1752 },
  ingot_steel: { name: "Steel Ingot",      description: "A durable steel ingot used for high-quality equipment.", attributes: [ITEM_ATTRIBUTE.MATERIAL], baseSellPriceCopper: 472 },
  shard_mana:  { name: "Mana Shard",       description: "A small crystalline fragment filled with mana.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  stone_mana:  { name: "Mana Stone",       description: "A concentrated mana stone used in rare crafting.", attributes: [ITEM_ATTRIBUTE.MATERIAL] },
  tool_rusty_butchering_knife: {
    name: "Rusty Butchering Knife",
    description: "A worn but usable butchering tool. Durability 20/20.",
    attributes: [ITEM_ATTRIBUTE.TOOL],
    maxDurability: RUSTY_BUTCHERING_KNIFE_MAX_DURABILITY,
  },
  tool_iron_butchering_knife: {
    name: "Iron Butchering Knife",
    description: "A reliable iron knife for processing monster carcasses. Durability 40/40.",
    attributes: [ITEM_ATTRIBUTE.TOOL],
    maxDurability: 40,
  },
  tool_steel_butchering_knife: {
    name: "Steel Butchering Knife",
    description: "A high-quality knife with the best yield and rare-material recovery. Durability 60/60.",
    attributes: [ITEM_ATTRIBUTE.TOOL],
    maxDurability: 60,
  },
  tool_kitchen_knife: {
    name: "Cooking Knife",
    description: "A permanent cooking tool for precise preparation.",
    attributes: [ITEM_ATTRIBUTE.TOOL],
  },
  torch: {
    name: "Torch",
    description: "Reduces Dungeon activity Stamina costs by 2 while equipped. Leaves Coal when its 50 Durability is spent.",
    attributes: [ITEM_ATTRIBUTE.TOOL],
    maxDurability: 50,
  },
  return_bell: {
    name: "Return Bell",
    description: "Returns the adventurer immediately from a Dungeon, even during combat.",
    attributes: [],
  },
  quest_hunters_documents: {
    name: "Research Documents",
    description: "A field bag containing the researchers' abandoned documents. Quest item.",
    attributes: [ITEM_ATTRIBUTE.QUEST_ITEM],
  },
  quest_lost_adventurer_item: {
    name: "Lost Adventurer Item",
    description: "Wanted by the Adventurers' Guild.",
    attributes: [ITEM_ATTRIBUTE.QUEST_ITEM],
  },
  quest_guild_provisions: {
    name: "Provisions",
    description: "Resources provided by the guild for adventurers.",
    attributes: [ITEM_ATTRIBUTE.QUEST_ITEM],
  },
  armor_leather_bracers: {
    name: "Leather Bracers",
    description: "Reduces physical damage by 2. Durability 20/20.",
    attributes: [ITEM_ATTRIBUTE.ARMOR],
    physicalDefense: 2,
    maxDurability: 20,
  },
  armor_leather_armor: {
    name: "Leather Armor",
    description: "Reduces physical damage by 5. Durability 20/20.",
    attributes: [ITEM_ATTRIBUTE.ARMOR],
    physicalDefense: 5,
    maxDurability: 20,
  },
  weapon_iron_dagger: {
    name: "Iron Dagger",
    description: "Deals 2–4 damage. Basic accuracy 70%. Durability 20/20.",
    attributes: [ITEM_ATTRIBUTE.WEAPON],
    damageMin: 2,
    damageMax: 4,
    basicAccuracyPercent: 70,
    maxDurability: 20,
  },
  weapon_iron_shortsword: {
    name: "Iron Shortsword",
    description: "Deals 3–6 damage. Basic accuracy 80%. Durability 20/20.",
    attributes: [ITEM_ATTRIBUTE.WEAPON],
    damageMin: 3,
    damageMax: 6,
    basicAccuracyPercent: 80,
    maxDurability: 20,
  },
  oldpot:      { name: "Old Pot",          description: "An old iron pot. Perfect for brewing herbal concoctions.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  cooking_pot: { name: "Cooking Pot",      description: "A permanent Stage 2 kitchen upgrade.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  frying_pan:  { name: "Frying Pan",       description: "A planned specialist tool for eggs and pan-fried dishes.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  mortar_and_pestle: { name: "Mortar and Pestle", description: "A permanent kitchen tool for grinding herbs and magical ingredients.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  distiller: { name: "Distiller", description: "A workshop apparatus for distilling alchemical mixtures.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  hammer_and_anvil: { name: "Hammer and Anvil", description: "A workshop station for metalworking.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  tailoring: { name: "Tailoring", description: "A workshop kit for sewing and textile work.", attributes: [ITEM_ATTRIBUTE.TOOL] },
  fine_cooking_pot: { name: "Fine Cooking Pot", description: "A finely crafted cooking pot for advanced recipes.", attributes: [ITEM_ATTRIBUTE.TOOL] },
};

function itemId(itemOrId: BagItem | string): string {
  return normalizeItemId(typeof itemOrId === "string" ? itemOrId : itemOrId.id);
}

/** Resolve per-instance durability, falling back to the catalog only for untouched items. */
export function getItemDurability(item: BagItem): ItemDurability | null {
  const catalogMaximum = ITEM_CATALOG[itemId(item)]?.maxDurability;
  const rawMaximum = item.maxDurability ?? catalogMaximum;
  if (rawMaximum === undefined || !Number.isFinite(Number(rawMaximum))) return null;
  const maximum = Math.max(0, Math.floor(Number(rawMaximum)));
  if (maximum <= 0) return null;
  const rawCurrent = item.durability ?? maximum;
  const numericCurrent = Number(rawCurrent);
  const current = Number.isFinite(numericCurrent)
    ? Math.max(0, Math.min(maximum, Math.floor(numericCurrent)))
    : maximum;
  return { current, maximum };
}

/** Resolve canonical attributes plus any instance-specific additions. */
export function getItemAttributes(itemOrId: BagItem | string): ItemAttribute[] {
  const id = itemId(itemOrId);
  const canonical = ITEM_CATALOG[id]?.attributes ?? [];
  if (typeof itemOrId === "string" || !itemOrId.attributes?.length) return [...canonical];
  return [...new Set<ItemAttribute>([...canonical, ...itemOrId.attributes])];
}

export function hasItemAttribute(itemOrId: BagItem | string, attribute: ItemAttribute): boolean {
  return getItemAttributes(itemOrId).includes(attribute);
}

const NON_DISCARDABLE_ITEM_IDS = new Set([
  "oldpot",
  "cooking_pot",
  "fine_cooking_pot",
  "mortar_and_pestle",
  "distiller",
]);

/** Quest items and permanent kitchen tools must never be destroyed by inventory actions. */
export function isItemDiscardable(item: BagItem): boolean {
  return !hasItemAttribute(item, ITEM_ATTRIBUTE.QUEST_ITEM) && !NON_DISCARDABLE_ITEM_IDS.has(normalizeItemId(item.id));
}

/**
 * Resolve meal tags without requiring save migration.
 * Old saved items normally omit mealTags and automatically use ITEM_CATALOG tags.
 * A future item variant may provide mealTags on the BagItem to override the catalog.
 */
export function getItemMealTags(itemOrId: BagItem | string): MealTag[] {
  const tags = typeof itemOrId !== "string" && itemOrId.mealTags !== undefined
    ? itemOrId.mealTags
    : ITEM_CATALOG[itemId(itemOrId)]?.mealTags ?? [];
  const normalized = new Set<MealTag>(tags);
  if (typeof itemOrId !== "string" && itemOrId.seasonedStage !== undefined) {
    normalized.add(MEAL_TAG.SEASONED);
  }
  return [...normalized];
}

export function hasMealTag(itemOrId: BagItem | string, tag: MealTag): boolean {
  return getItemMealTags(itemOrId).includes(tag);
}

export function isEdible(itemOrId: BagItem | string): boolean {
  return hasItemAttribute(itemOrId, ITEM_ATTRIBUTE.EDIBLE);
}

export function isConsumable(itemOrId: BagItem | string): boolean {
  return hasItemAttribute(itemOrId, ITEM_ATTRIBUTE.CONSUMABLE);
}

export function getConsumableCategory(itemOrId: BagItem | string): ConsumableCategory | null {
  if (typeof itemOrId !== "string" && itemOrId.consumableCategory) return itemOrId.consumableCategory;
  return ITEM_CATALOG[itemId(itemOrId)]?.consumableCategory ?? null;
}

export function getMealBaseSellPriceCopper(itemOrId: BagItem | string): number | null {
  if (!isEdible(itemOrId)) return null;
  const price = ITEM_CATALOG[itemId(itemOrId)]?.baseSellPriceCopper;
  if (!Number.isFinite(price)) return null;
  const seasonedStage = typeof itemOrId === "string" ? undefined : itemOrId.seasonedStage;
  const seasoningBonus = seasonedStage === 1 ? 10 : seasonedStage === 2 ? 15 : seasonedStage === 3 ? 20 : 0;
  return Math.max(0, Math.floor(price!)) + seasoningBonus + getGradePriceBonus(itemOrId);
}

export function hasItemGrade(item: BagItem): boolean {
  const attributes = getItemAttributes(item);
  return attributes.includes(ITEM_ATTRIBUTE.INGREDIENT) || !!ITEM_CATALOG[item.id]?.mealTags?.length ||
    (!!item.containedItem && item.id.startsWith("bag_"));
}

export function getGradePriceBonus(item: BagItem | string): number {
  return typeof item === "string" || !hasItemGrade(item) ? 0 :
    gradeLevel(item.grade) * 3 * Math.max(1, item.gradeIngredientCount ?? 1);
}

/** Round only fractions >= 0.51 up (integer hundredths avoid floating-point boundary errors). */
export function foodEffectivenessRecoveryBonus(recovery: number, effectiveness: number): number {
  const hundredths = Math.max(0, Math.floor(recovery)) * 3 * Math.max(0, Math.floor(effectiveness) - 1);
  return Math.floor(hundredths / 100) + (hundredths % 100 >= 51 ? 1 : 0);
}

export function foodRecoveryBonus(item: BagItem | string, effectiveness = 1, kind: "stamina" | "life" = "stamina"): number {
  const id = itemId(item);
  const attributes = ITEM_CATALOG[id]?.attributes ?? [];
  if (!attributes.includes(ITEM_ATTRIBUTE.EDIBLE) || getConsumableCategory(item) === CONSUMABLE_CATEGORY.POTION) return 0;
  const rankBonus = typeof item === "string" ? 0 : gradeLevel(item.grade) * 5;
  const base = ITEM_CATALOG[id]?.[kind === "stamina" ? "staminaRecovery" : "lifeRecovery"] ?? 0;
  return rankBonus + foodEffectivenessRecoveryBonus(base + rankBonus, effectiveness);
}

export function getGrantedStatusEffectId(itemOrId: BagItem | string): string | null {
  return ITEM_CATALOG[itemId(itemOrId)]?.grantedStatusEffectId ?? null;
}

export function getItemBuffPotency(item: BagItem, effectiveness: number): number | undefined {
  const potion = potionBuffPotency(item.id, effectiveness);
  if (potion !== undefined) return potion;
  const effectId = getGrantedStatusEffectId(item);
  const modifiers = effectId ? STATUS_EFFECT_DEFINITIONS[effectId]?.modifiers : undefined;
  if (!modifiers || !ITEM_CATALOG[item.id]?.mealTags?.length) return undefined;
  const base = Object.values(modifiers).find(value => value > 0);
  return base === undefined ? undefined : base + gradeLevel(item.grade);
}

export type StaminaRecoveryEffect = {
  amount: number;
  allowsOverflow: boolean;
};

/** Resolve recovery rules from the canonical catalog without requiring save migration. */
export function getStaminaRecoveryEffect(itemOrId: BagItem | string): StaminaRecoveryEffect | null {
  const entry = ITEM_CATALOG[itemId(itemOrId)];
  if (!entry?.staminaRecovery || entry.staminaRecovery <= 0) return null;
  return {
    amount: entry.staminaRecovery,
    allowsOverflow: entry.allowsStaminaOverflow === true,
  };
}

/** Buff-only consumables remain usable at full Stamina; ordinary food does not. */
export function canConsumeForStamina(
  itemOrId: BagItem | string,
  currentStamina: number,
  maximumStamina: number,
): boolean {
  const effect = getStaminaRecoveryEffect(itemOrId);
  return !effect || effect.allowsOverflow || currentStamina < maximumStamina;
}

/** Apply recovery and discard overflow unless the item's metadata explicitly permits it. */
export function applyStaminaRecovery(
  itemOrId: BagItem | string,
  currentStamina: number,
  maximumStamina: number,
  effectiveness = 1,
): number {
  const effect = getStaminaRecoveryEffect(itemOrId);
  if (!effect) return currentStamina;
  const bonus = itemId(itemOrId) === "potion_stamina_low_grade" ? potionRecoveryBonus(effectiveness) : 0;
  const recovered = currentStamina + effect.amount + bonus + foodRecoveryBonus(itemOrId, effectiveness);
  return effect.allowsOverflow ? recovered : Math.min(maximumStamina, recovered);
}

/** Apply Life recovery without exceeding maximum Life. */
export function applyLifeRecovery(
  itemOrId: BagItem | string,
  currentLife: number,
  maximumLife: number,
  effectiveness = 1,
): number {
  const recovery = ITEM_CATALOG[itemId(itemOrId)]?.lifeRecovery ?? 0;
  const bonus = itemId(itemOrId) === "potion_healing_low_grade" ? potionRecoveryBonus(effectiveness) : 0;
  return Math.min(maximumLife, Math.max(0, currentLife) + Math.max(0, recovery) + bonus +
    (recovery > 0 ? foodRecoveryBonus(itemOrId, effectiveness, "life") :
      typeof itemOrId !== "string" && ITEM_CATALOG[itemOrId.id]?.mealTags?.length && gradeLevel(itemOrId.grade) > 0
        ? foodRecoveryBonus(itemOrId, effectiveness, "life") : 0));
}
