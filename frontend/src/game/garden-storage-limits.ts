export const GARDEN_STORAGE_ITEM_LIMIT = 99;
export const GARDEN_STORAGE_FULL_MESSAGE = "I have enough of these. There's no more space.";
export const GARDEN_FIND_FULL_MESSAGE = "You don't need more of these. There's no more space.";

export function gardenStorageRoom(owned: number): number {
  return Math.max(0, GARDEN_STORAGE_ITEM_LIMIT - Math.max(0, Math.floor(owned)));
}

export function gardenItemCount(inventory: readonly { id: string; quantity: number }[], id: string): number {
  return inventory.reduce((total, item) => item.id === id ? total + Math.max(0, item.quantity) : total, 0);
}

export function gardenStorageFits(owned: number, quantity: number): boolean {
  return Number.isFinite(quantity) && quantity > 0 && quantity <= gardenStorageRoom(owned);
}
