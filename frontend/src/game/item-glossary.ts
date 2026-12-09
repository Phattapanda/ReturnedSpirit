import AsyncStorage from "@react-native-async-storage/async-storage";
import { ITEM_CATALOG, normalizeBagItem, type BagItem } from "@/src/game/item-system";

// Account knowledge, deliberately outside ALL_SNAPSHOT_KEYS and next-run resets.
export const ITEM_GLOSSARY_KEY = "@knowledge:item_glossary:v1";
export const OWNED_ITEM_KEYS = [
  "@game:player_bag", "@kitchen:table_items", "@kitchen:craft_ingredients", "@kitchen:craft_tool_slot",
  "@kitchen:small_crate", "@kitchen:crate2", "@kitchen:crate3", "@room:storage",
  "@workshop:storage", "@game:supporter_bag", "@garden:inventory", "@shared:resources",
] as const;
const ownedKeys = new Set<string>(OWNED_ITEM_KEYS);
export type GlossaryEntry = { id: string; variants: BagItem[] };
export const GLOSSARY_CATEGORIES = ["All", "Ingredients", "Meals", "Materials", "Equipment", "Tools", "Special Items"] as const;
export type GlossaryCategory = typeof GLOSSARY_CATEGORIES[number];

export function glossaryCategory(item: BagItem): GlossaryCategory {
  const c = ITEM_CATALOG[item.id];
  const attrs = c?.attributes ?? item.attributes ?? [];
  if (attrs.includes("weapon") || attrs.includes("armor")) return "Equipment";
  if (attrs.includes("quest_item")) return "Special Items";
  if (c?.mealTags?.length) return "Meals";
  if (attrs.includes("ingredient")) return "Ingredients";
  if (attrs.includes("material")) return "Materials";
  if (attrs.includes("tool") || attrs.includes("vessel") || attrs.includes("storage")) return "Tools";
  return "Special Items";
}

export function ownedItemsFromWrite(key: string, raw: string): BagItem[] {
  if (!ownedKeys.has(key)) return [];
  let value: unknown;
  try { value = JSON.parse(raw); } catch { return []; }
  const found: BagItem[] = [];
  const add = (input: unknown) => {
    const item = normalizeBagItem(input as BagItem);
    if (item && item.quantity > 0 && ITEM_CATALOG[item.id]) found.push(item);
  };
  const walk = (v: unknown) => {
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (!v || typeof v !== "object") return;
    const o = v as Record<string, unknown>;
    if (typeof o.id === "string" && Number(o.quantity) > 0) {
      add(o);
      if (typeof o.containedItem === "string" && Number(o.containedQuantity) > 0) {
        add({ id: o.containedItem, itemType: o.containedItem, name: ITEM_CATALOG[o.containedItem]?.name, quantity: o.containedQuantity });
      }
    } else if (Array.isArray(o.slots)) walk(o.slots);
  };
  if (key === "@shared:resources" && value && typeof value === "object") {
    for (const [id, quantity] of Object.entries(value)) {
      if (Number(quantity) > 0) add({ id, itemType: id, name: ITEM_CATALOG[id]?.name, quantity });
    }
  } else {
    walk(value);
    const bag = value as { unlocked?: boolean; bagId?: string } | null;
    if (key === "@game:player_bag" && bag?.unlocked && bag.bagId) {
      add({ id: bag.bagId, itemType: bag.bagId, name: ITEM_CATALOG[bag.bagId]?.name, quantity: 1 });
    }
  }
  return found;
}

const variantKey = (item: BagItem) => JSON.stringify([item.id, item.monsterId, item.grade ?? "D", item.quality,
  item.seasonedStage, !!item.weaponEnhanced, !!item.armorEnhanced, item.maxUses]);
let queue: Promise<unknown> = Promise.resolve();
async function readEntries(): Promise<GlossaryEntry[]> {
  try {
    const raw = await AsyncStorage.getItem(ITEM_GLOSSARY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter(e => ITEM_CATALOG[e.id] && Array.isArray(e.variants) && e.variants.length) : [];
  } catch { return []; }
}
export function rememberOwnedItems(items: BagItem[]): Promise<void> {
  if (!items.length) return Promise.resolve();
  const task = queue.then(async () => {
    const entries = await readEntries();
    let changed = false;
    for (const item of items) {
      if (!ITEM_CATALOG[item.id] || item.quantity <= 0) continue;
      let entry = entries.find(e => e.id === item.id);
      if (!entry) { entry = { id: item.id, variants: [] }; entries.push(entry); }
      if (entry.variants.some(v => variantKey(v) === variantKey(item))) continue;
      // Knowledge stores discovered variants, not a second live inventory.
      entry.variants.push({ ...item, quantity: 1, equipped: false, durability: item.maxDurability ?? item.durability });
      changed = true;
    }
    if (changed) await AsyncStorage.setItem(ITEM_GLOSSARY_KEY, JSON.stringify(entries));
  });
  queue = task.catch(() => undefined);
  return task;
}
export async function syncOwnedGlossaryItems(): Promise<void> {
  const pairs = await AsyncStorage.multiGet([...OWNED_ITEM_KEYS]);
  await rememberOwnedItems(pairs.flatMap(([key, raw]) => raw ? ownedItemsFromWrite(key, raw) : []));
}
export async function loadItemGlossary(): Promise<GlossaryEntry[]> {
  await syncOwnedGlossaryItems();
  await queue;
  return (await readEntries()).sort((a, b) => ITEM_CATALOG[a.id].name.localeCompare(ITEM_CATALOG[b.id].name));
}

/** Observe successful ownership writes, not recipe previews, shop stock or ground loot.
 * Installed once before gameplay mounts; covers all existing acquisition paths.
 */
export function installGlossaryDiscoveryTracking(): void {
  const storage = AsyncStorage as typeof AsyncStorage & { glossaryTrackingInstalled?: boolean };
  if (storage.glossaryTrackingInstalled) return;
  storage.glossaryTrackingInstalled = true;
  const setItem = storage.setItem.bind(storage);
  const multiSet = storage.multiSet.bind(storage);
  storage.setItem = async (...args: Parameters<typeof storage.setItem>) => {
    await setItem(...args);
    await rememberOwnedItems(ownedItemsFromWrite(args[0], args[1])).catch(() => undefined);
  };
  storage.multiSet = async (...args: Parameters<typeof storage.multiSet>) => {
    await multiSet(...args);
    await rememberOwnedItems(args[0].flatMap(([key, raw]) => ownedItemsFromWrite(key, raw))).catch(() => undefined);
  };
  void syncOwnedGlossaryItems().catch(() => undefined);
}
