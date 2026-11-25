import AsyncStorage from "@react-native-async-storage/async-storage";
import { CURRENCY_KEY, loadCurrencyCopper, notifyCurrencyChanged } from "./currency-system";
import { KITCHEN_TABLE_KEY, type BagItem } from "./item-system";
import { loadPostGuestTutorialState, getKitchenTableSlotCount } from "./post-guest-tutorial";
import { CRATE_DEFINITIONS, crateStorageKey, loadSmallCrateState, addPurchasedCrate, type CrateType } from "./kitchen-small-crate";

let purchasePending = false;
export async function buyCarpenterCrate(type: CrateType) {
  if (purchasePending) return { ok: false, message: "Please wait for the delivery." };
  purchasePending = true;
  try {
    const definition = CRATE_DEFINITIONS[type];
    const [state, balance, rawTable, crates] = await Promise.all([
      loadPostGuestTutorialState(), loadCurrencyCopper(), AsyncStorage.getItem(KITCHEN_TABLE_KEY), loadSmallCrateState(type),
    ]);
    const parsed: (BagItem | null)[] = rawTable ? JSON.parse(rawTable) : [];
    const table = Array.from({ length: Math.max(parsed.length, getKitchenTableSlotCount(state)) }, (_, i) => parsed[i] ?? null);
    const freeSlot = table.findIndex(item => item === null);
    if (freeSlot < 0) return { ok: false, message: "Make room on the Kitchen Table for the crate first." };
    if (balance < definition.price) return { ok: false, message: "I do not have enough coins." };
    table[freeSlot] = { id: type, itemType: type, name: definition.name, quantity: 1, attributes: ["storage"] };
    await AsyncStorage.multiSet([
      [KITCHEN_TABLE_KEY, JSON.stringify(table)],
      [crateStorageKey(type), JSON.stringify(addPurchasedCrate(crates))],
      [CURRENCY_KEY, String(balance - definition.price)],
    ]);
    notifyCurrencyChanged(balance - definition.price);
    return { ok: true, message: "The crate has been delivered to the Kitchen." };
  } finally { purchasePending = false; }
}
