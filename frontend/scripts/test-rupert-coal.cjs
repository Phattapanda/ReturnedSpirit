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
  const quests = load(path.join(root, 'src/game/tavern-quest-system.ts'));
  const items = load(path.join(root, 'src/game/item-system.ts'));
  const post = load(path.join(root, 'src/game/post-guest-tutorial.ts'));
  const guests = load(path.join(root, 'src/game/guest-system.ts'));
  assert.equal((await quests.loadTavernQuestState()).coalQuestUnlocked, false);
  assert.equal((await quests.claimTavernQuest('rupert_coal')).ok, false);
  await quests.unlockRupertCoalQuest();
  assert.equal((await quests.claimTavernQuest('rupert_coal')).ok, false);
  const coal = quantity => ({ id: 'coal', itemType: 'material', name: 'Coal', quantity });
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify({ ...items.DEFAULT_BAG, slots: [coal(4), ...items.DEFAULT_BAG.slots.slice(1)] }));
  storage.set('@garden:inventory', JSON.stringify([coal(8)]));
  assert.equal(await quests.countRupertQuestCoal(), 12);
  const results = await Promise.all([quests.claimTavernQuest('rupert_coal'), quests.claimTavernQuest('rupert_coal')]);
  assert.equal(results[0].ok, true);
  assert.equal(results[1].ok, false, 'Double claim must not spend again');
  assert.equal(await quests.countRupertQuestCoal(), 2);
  assert.equal((await quests.loadTavernQuestState()).claimed.rupert_coal, true);
  assert.equal((await post.loadPostGuestTutorialState()).warmTavernUnlocked, true);
  const state = await guests.loadGuestState();
  const base = { ...post.DEFAULT_POST_GUEST_TUTORIAL_STATE, guestAreaCleanSteps: 5, guestAreaCompletedDaySerial: 0, outsideCleanSteps: 5, tableAndChairsCompletedDaySerial: 0 };
  let increased = false;
  for (let day = 1; day < 15; day++) {
    const daily = { ...state, calendarDaySerial: day };
    const before = guests.countPresentGuests(daily, base, day % 7);
    const after = guests.countPresentGuests(daily, { ...base, warmTavernUnlocked: true }, day % 7);
    assert.ok(after >= before);
    if (after > before) increased = true;
  }
  assert.ok(increased, 'Reward must actually allow more guests');
  console.log('Rupert coal tests passed: unlock, missing materials, split stacks, exact deduction, double claim, persistence, guest bonus.');
})().catch(error => { console.error(error); process.exitCode = 1; });
