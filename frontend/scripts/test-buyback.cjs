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
    if (id === '@/src/audio/audioEngine') return { audioEngine: {} };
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
  const guests = load(path.join(root, 'src/game/guest-system.ts'));
  const original = { id: 'weapon_iron_dagger', itemType: 'weapon_iron_dagger', name: 'Iron Dagger', quantity: 1, grade: 'B', durability: 7, maxDurability: 40, weaponEnhanced: true };
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify({ ...items.DEFAULT_BAG, slots: [original, ...items.DEFAULT_BAG.slots.slice(1)] }));
  storage.set(currency.CURRENCY_KEY, '1000');
  assert.equal((await city.sellCityItem(0, 'merchant')).ok, true);
  const [entry] = await city.loadBuybackEntries('merchant');
  assert.deepEqual(entry.item, original);
  assert.equal((await city.loadBuybackEntries('city')).length, 0);
  assert.equal((await city.buyBackItem(entry.id, 'city')).ok, false);
  storage.set(currency.CURRENCY_KEY, '0');
  assert.equal((await city.buyBackItem(entry.id, 'merchant')).ok, false);
  assert.equal((await city.loadBuybackEntries('merchant')).length, 1);
  storage.set(currency.CURRENCY_KEY, '1000');
  const emptyBag = JSON.parse(storage.get(items.PLAYER_BAG_KEY));
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify({ ...emptyBag, slots: emptyBag.slots.map(() => original) }));
  assert.equal((await city.buyBackItem(entry.id, 'merchant')).ok, false, 'Full bag must not consume stock or coins');
  assert.equal(await currency.loadCurrencyCopper(), 1000);
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify(emptyBag));
  const results = await Promise.all([city.buyBackItem(entry.id, 'merchant'), city.buyBackItem(entry.id, 'merchant')]);
  assert.equal(results[0].ok, true);
  assert.equal(results[1].ok, false);
  assert.equal(await currency.loadCurrencyCopper(), 1000 - entry.price);
  assert.deepEqual(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots.find(Boolean), { ...original, equipped: false });
  assert.equal((await city.loadBuybackEntries()).length, 0);
  assert.equal(city.buybackPrice({ id: 'tomato', itemType: 'tomato', name: 'Tomato', quantity: 1 }), 9, '8 full value + 10%, rounded up');
  await city.sellCityItem(0);
  const [expired] = await city.loadBuybackEntries('city');
  const guest = await guests.loadGuestState();
  await guests.saveGuestState({ ...guest, calendarDaySerial: guest.calendarDaySerial + 1 });
  assert.equal((await city.loadBuybackEntries()).length, 0);
  assert.equal((await city.buyBackItem(expired.id, 'city')).ok, false);
  const { groupBuybackEntries } = load(path.join(root, 'src/game/buyback-groups.ts'));
  const ore = { id: 'ore_iron', itemType: 'ore_iron', name: 'Iron Ore', quantity: 1 };
  const day = (await guests.loadGuestState()).calendarDaySerial;
  const ores = Array.from({ length: 7 }, (_, index) => ({ id: `ore-${index}`, seller: 'merchant', day, price: 44, item: { ...ore } }));
  const grouped = groupBuybackEntries(ores);
  assert.equal(grouped.length, 1);
  assert.equal(grouped[0].quantity, 7);
  assert.equal(grouped[0].entry.price, 44);
  const variants = [
    { ...ores[0], id: 'grade', item: { ...ore, grade: 'A' } },
    { ...ores[0], id: 'price', price: 45 },
    { ...ores[0], id: 'seller', seller: 'city' },
    { ...ores[0], id: 'durability', item: { ...ore, durability: 7 } },
  ];
  assert.equal(groupBuybackEntries([...ores, ...variants]).length, 5);
  assert.equal(groupBuybackEntries([ores[0], { ...ores[1], item: { quantity: 1, name: 'Iron Ore', itemType: 'ore_iron', id: 'ore_iron' } }]).length, 1);
  storage.set(city.BUYBACK_KEY, JSON.stringify(ores));
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify(emptyBag));
  storage.set(currency.CURRENCY_KEY, '1000');
  assert.equal((await city.buyBackItem(grouped[0].entry.id, 'merchant')).ok, true);
  const remaining = groupBuybackEntries(await city.loadBuybackEntries('merchant'));
  assert.equal(remaining.length, 1);
  assert.equal(remaining[0].quantity, 6);
  assert.equal(await currency.loadCurrencyCopper(), 956);
  assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots.filter(Boolean)[0].quantity, 1);
  console.log('Buyback tests passed: seller separation, exact item, price, full bag, funds, duplicate taps, expiry.');
})().catch(error => { console.error(error); process.exitCode = 1; });
