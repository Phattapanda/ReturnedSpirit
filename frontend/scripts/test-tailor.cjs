const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
const storage = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
    if (id === '@/src/audio/audioEngine') return { audioEngine: { playSoundEffect() {} } };
    if (id === '@react-native-async-storage/async-storage') return {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => { storage.set(key, value); },
      multiGet: async keys => keys.map(key => [key, storage.get(key) ?? null]),
      multiSet: async entries => entries.forEach(([key, value]) => storage.set(key, value)),
    };
    if (id.startsWith('@/')) return load(path.join(root, id.slice(2) + '.ts'));
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file), id + '.ts'));
    throw new Error(id);
  }, module, module.exports);
  return module.exports;
}
(async () => {
  const city = load(path.join(root, 'src/game/city-system.ts'));
  const items = load(path.join(root, 'src/game/item-system.ts'));
  const currency = load(path.join(root, 'src/game/currency-system.ts'));
  const bag = () => JSON.parse(storage.get(items.PLAYER_BAG_KEY));
  const putBag = value => storage.set(items.PLAYER_BAG_KEY, JSON.stringify(value));
  const leatherCount = () => bag().slots.reduce((n, item) => n + (item?.id === 'leather' ? item.quantity : 0), 0);
  putBag({ ...items.DEFAULT_BAG, unlocked: true });
  assert.equal((await city.unlockTailorShop()).tailorUnlocked, false);
  assert.equal((await city.upgradeBagStackSize()).ok, false);
  assert.equal((await city.tanMaterial('fur')).ok, false);
  assert.equal((await city.loadCityState()).tanneryUsed, false);
  putBag({ ...bag(), slots: [{ id: 'fur', itemType: 'fur', name: 'Fur', quantity: 1 }, ...bag().slots.slice(1)] });
  storage.set(currency.CURRENCY_KEY, '0');
  assert.equal((await city.tanMaterial('fur')).ok, false);
  assert.equal((await city.loadCityState()).tanneryUsed, false);
  storage.set(currency.CURRENCY_KEY, '100');
  assert.equal((await city.tanMaterial('fur')).ok, true);
  assert.equal((await city.loadCityState()).tanneryUsed, true);
  assert.equal((await city.loadCityState()).tailorUnlocked, false);
  assert.equal((await city.unlockTailorShop()).tailorUnlocked, true);
  for (let cost = 1; cost <= 11; cost++) {
    assert.equal(city.tailorUpgradeLeatherCost(bag()), cost);
    putBag({ ...bag(), slots: bag().slots.map(() => null) });
    const before = storage.get(items.PLAYER_BAG_KEY);
    assert.equal((await city.upgradeBagStackSize()).ok, false);
    assert.equal(storage.get(items.PLAYER_BAG_KEY), before);
    const leather = { id: 'leather', itemType: 'leather', name: 'Leather', quantity: 1 };
    putBag({ ...bag(), slots: [{ ...leather, quantity: 1 }, ...(cost > 1 ? [{ ...leather, quantity: cost - 1 }] : []), ...bag().slots.slice(cost > 1 ? 2 : 1)] });
    assert.equal((await city.upgradeBagStackSize()).ok, true);
    assert.equal(bag().maxStackSize, 9 + cost);
    assert.equal(leatherCount(), 0);
    assert.equal(items.normalizePlayerBagData(bag()).maxStackSize, 9 + cost);
  }
  for (let manaCost = 1; manaCost <= 15; manaCost++) {
    const cost = 11 + manaCost;
    assert.equal(city.tailorUpgradeLeatherCost(bag()), cost);
    assert.equal(city.tailorUpgradeManaCost(bag()), manaCost);
    const leather = { id: 'leather', itemType: 'leather', name: 'Leather', quantity: cost };
    const mana = { id: 'stone_mana', itemType: 'stone_mana', name: 'Mana Stone', quantity: manaCost };
    for (const missing of ['leather', 'mana']) {
      putBag({ ...bag(), slots: [missing === 'leather' ? null : leather, missing === 'mana' ? null : mana, ...bag().slots.slice(2)] });
      const before = storage.get(items.PLAYER_BAG_KEY);
      assert.equal((await city.upgradeBagStackSize()).ok, false);
      assert.equal(storage.get(items.PLAYER_BAG_KEY), before, 'Missing either ingredient must consume nothing');
    }
    putBag({ ...bag(), slots: [leather, mana, ...bag().slots.slice(2)] });
    assert.equal((await city.upgradeBagStackSize()).ok, true);
    assert.equal(bag().maxStackSize, 20 + 2 * manaCost);
    assert.equal(leatherCount(), 0);
    assert.equal(bag().slots.filter(Boolean).length, 0);
    assert.equal(items.normalizePlayerBagData(bag()).maxStackSize, 20 + 2 * manaCost);
  }
  const capped = storage.get(items.PLAYER_BAG_KEY);
  assert.equal((await city.upgradeBagStackSize()).ok, false);
  assert.equal(storage.get(items.PLAYER_BAG_KEY), capped);
  const backpack = items.upgradeToBackpack(bag());
  assert.equal(backpack.maxStackSize, 50);
  const bigBackpack = items.upgradeToBigBackpack(backpack);
  assert.equal(bigBackpack.maxStackSize, 50);
  assert.equal(items.normalizePlayerBagData(bigBackpack).maxStackSize, 50);
  const stack = items.planAddToBag({ ...{ id: 'leather', itemType: 'leather', name: 'Leather', quantity: 1 }, quantity: 50 }, bigBackpack);
  assert.equal(stack.canTransfer, true);
  assert.equal(stack.updatedSlots.filter(Boolean).length, 1);
  assert.equal(stack.updatedSlots.find(Boolean).quantity, 50);
  console.log('Tailor tests passed: unlock, unsuccessful tanning, costs 1–11, insufficient materials, split stacks, mana costs 1–15, leather costs 12–26, cap 50, persistence, bag upgrades and stacking.');
})().catch(error => { console.error(error); process.exitCode = 1; });