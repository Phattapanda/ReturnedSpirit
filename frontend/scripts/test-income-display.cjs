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
  const currency = load(path.join(root, 'src/game/currency-system.ts'));
  const stats = load(path.join(root, 'src/game/player-stats.ts'));
  const city = load(path.join(root, 'src/game/city-system.ts'));
  const items = load(path.join(root, 'src/game/item-system.ts'));
  for (const bonus of [0, 10, 30]) {
    storage.set(stats.PLAYER_STATS_KEY, JSON.stringify({ ...stats.DEFAULT_PLAYER_STATS, incomeBonusPercent: bonus }));
    for (const base of [1, 2, 9, 18, 25, 55, 300]) {
      storage.set(currency.CURRENCY_KEY, '0');
      const preview = currency.incomeCopper(base, bonus);
      assert.equal(preview, Math.ceil(base * (1 + bonus / 100)));
      assert.equal(await currency.addIncomeCopper(base), preview);
    }
    for (const seller of ['merchant', 'city']) {
      const ore = { id: 'ore_iron', itemType: 'ore_iron', name: 'Iron Ore', quantity: 1 };
      storage.set(items.PLAYER_BAG_KEY, JSON.stringify({ ...items.DEFAULT_BAG, slots: [ore, ...items.DEFAULT_BAG.slots.slice(1)] }));
      storage.set(currency.CURRENCY_KEY, '0');
      const preview = currency.incomeCopper(city.citySellPrice(ore), bonus);
      const result = await city.sellCityItem(0, seller);
      assert.equal(result.ok, true);
      assert.equal(await currency.loadCurrencyCopper(), preview);
      assert.ok(result.message.includes(currency.formatCurrencyAmount(preview)));
      assert.equal(city.buybackPrice(ore), 44, 'Income bonus must not change buyback prices');
    }
  }
  assert.equal(currency.incomeCopper(1 * 2, 30), 3, 'Double alcohol price before bonus rounding');
  console.log('Income previews match payouts, rounding, sale messages and unchanged buyback prices.');
})().catch(error => { console.error(error); process.exitCode = 1; });
