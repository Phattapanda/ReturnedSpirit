import AsyncStorage from "@react-native-async-storage/async-storage";
import { KITCHEN_TABLE_KEY, PLAYER_BAG_KEY, normalizePlayerBagData, type BagItem } from "./item-system";
import { loadPostGuestTutorialState, savePostGuestTutorialState, POST_GUEST_TUTORIAL_STATE_KEY, type PostGuestTutorialState } from "./post-guest-tutorial";

export const MAGICAL_PAINT_DIALOG = "I’ve heard that, every now and then, there’s a magical paint that can increase the capacity of tables. The Merchants’ Guild sometimes offers it.";
export const getKitchenTableStackLimit = (state: PostGuestTutorialState) => 20 + state.kitchenTablePaintUses * 5;

export async function acknowledgeMagicalPaintHint() {
  const state = await loadPostGuestTutorialState();
  if (state.kitchenTableUpgradeLevel < 1) return state;
  return savePostGuestTutorialState({ ...state, magicalPaintHintSeen: true });
}

// Cache the roll in the save so reopening the shop cannot reroll today's offer.
let offerPending: Promise<PostGuestTutorialState> | null = null;
export function refreshMagicalPaintOffer(day: number): Promise<PostGuestTutorialState> {
  if (offerPending) return offerPending;
  offerPending = (async () => {
    const state = await loadPostGuestTutorialState();
    if (!state.magicalPaintHintSeen || state.kitchenTableUpgradeLevel < 1 || state.magicalPaintOfferDay === day) return state;
    return savePostGuestTutorialState({ ...state, magicalPaintOfferDay: day, magicalPaintOffered: Math.random() < 0.33 });
  })().finally(() => { offerPending = null; });
  return offerPending;
}

let paintBusy = false;
export async function useMagicalPaint(sourceKey: string, slot: number, context: string) {
  if (paintBusy || context !== "kitchen" || ![PLAYER_BAG_KEY, KITCHEN_TABLE_KEY].includes(sourceKey)) return null;
  paintBusy = true;
  try {
    const raw = await AsyncStorage.getItem(sourceKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const bag = sourceKey === PLAYER_BAG_KEY ? normalizePlayerBagData(parsed) : null;
    const slots: (BagItem | null)[] = bag ? [...bag.slots] : [...parsed];
    const item = slots[slot];
    if (item?.id !== "magical_paint" || item.quantity < 1) return null;
    const state = await loadPostGuestTutorialState();
    const next = { ...state, kitchenTablePaintUses: state.kitchenTablePaintUses + 1 };
    slots[slot] = item.quantity > 1 ? { ...item, quantity: item.quantity - 1 } : null;
    const nextBag = bag ? { ...bag, slots } : null;
    await AsyncStorage.multiSet([
      [sourceKey, JSON.stringify(nextBag ?? slots)],
      [POST_GUEST_TUTORIAL_STATE_KEY, JSON.stringify(next)],
    ]);
    return { state: next, slots, bag: nextBag };
  } finally { paintBusy = false; }
}
