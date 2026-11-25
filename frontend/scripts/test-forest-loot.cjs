let questClaims = 0;
let supporterAvailable = false;
const city = {
  activeTempleBlessing: async () => null,
  hasActiveCampQuest: async () => false,
  activeLostItemSearchChance: async () => 0,
  activeSupporter: async () => null,
  addToSupporterFirst: async () => ({ stored: supporterAvailable }),
  markLostAdventurerItemFound: async () => { questClaims++; },
  markCampDocumentsFound: async () => { questClaims++; },
  recordMonsterDefeat: async () => {},
};const assert = require('node:assert/strict');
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
    if (id === '@/src/game/city-system') return city;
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
  const forest = load(path.join(root, 'src/game/forest-dungeon-system.ts'));
  const items = load(path.join(root, 'src/game/item-system.ts'));
  const item = (id, quantity=1) => ({ id, itemType:id, name:items.ITEM_CATALOG[id]?.name ?? id, quantity });
  const seed = (loot, slots=Array(20).fill(null)) => {
    storage.set(items.PLAYER_BAG_KEY, JSON.stringify({ ...items.DEFAULT_BAG, unlocked:true, rows:4, columns:5, slotCount:20, slots }));
    storage.set('@game:life','100'); storage.set('@game:stamina','100');
    storage.set(forest.FOREST_DUNGEON_KEY, JSON.stringify({ ...forest.DEFAULT_FOREST_DUNGEON_STATE, floors:{ '1':{ searched:false, searchesCompleted:0, searchAvailable:true, searchCost:5, searchLocation:'Herb Patch', monster:null, carcassPending:loot.length>0, pendingLoot:loot } } }));
  };
  seed([item('herbs'), item('coal')]);
  let result = await forest.collectPendingForestCarcass(1);
  assert.equal(result.ok,true);
  assert.equal(result.bag.slots.some(x=>x?.id==='coal'),true);
  assert.deepEqual(result.state.floors['1'].pendingLoot.map(x=>x.id),['herbs']);
  assert.equal((await forest.loadForestDungeonState()).floors['1'].pendingLoot.length,1);
  assert.equal((await forest.searchForestArea()).ok,false);
  assert.equal((await forest.goForwardInForest()).ok,false);
  result = await forest.collectPendingForestCarcass(0);
  assert.equal(result.state.floors['1'].carcassPending,false);
  assert.equal((await forest.collectPendingForestCarcass(0)).ok,false);
  seed([item('coal')],Array.from({length:20},()=>item('herbs',9)));
  result = await forest.collectPendingForestCarcass(0);
  assert.equal(result.ok,false);
  assert.equal(result.state.floors['1'].pendingLoot.length,1);
  supporterAvailable=true;
  result=await forest.collectPendingForestCarcass(0);
  assert.equal(result.ok,true);
  assert.equal(result.lootFlights[0].destination,'supporter');
  seed([item('quest_lost_adventurer_item')]);
  assert.equal(questClaims,0);
  result=await forest.collectPendingForestCarcass(0);
  assert.equal(questClaims,1);
  assert.equal(result.lootFlights[0].destination,'player');
  seed([item('coal'),item('herbs')]);
  result=await forest.dismissPendingForestLoot();
  assert.equal(result.state.floors['1'].pendingLoot.length,0);
  supporterAvailable=false;
  seed([]);
  let state=JSON.parse(storage.get(forest.FOREST_DUNGEON_KEY));
  state.floors['1'].monster={id:'forest_slime',life:1,maximumLife:20,phase:'noticed'};
  storage.set(forest.FOREST_DUNGEON_KEY,JSON.stringify(state));
  result=await forest.ambushHiddenForestMonster();
  assert.equal(result.state.floors['1'].monster.phase,'defeated');
  assert.ok(result.state.floors['1'].pendingLoot.length>0,'Battle drops must remain on ground');
  assert.equal(result.bag.slots.filter(Boolean).length,0,'No automatic battle pickup');
  seed([]);
  state=JSON.parse(storage.get(forest.FOREST_DUNGEON_KEY));
  state.floors['1'].monster={id:'forest_slime',life:1,maximumLife:20,phase:'avoided'};
  state.floors['1'].searchLocation='Wild Herb Patch';
  storage.set(forest.FOREST_DUNGEON_KEY,JSON.stringify(state));
  const originalRandom=Math.random;
  try {
    Math.random=()=>0.1;
    result=await forest.searchForestArea();
  } finally { Math.random=originalRandom; }
  assert.equal(result.state.floors['1'].pendingLoot[0].id,'herbs');
  assert.equal(result.bag.slots.filter(Boolean).length,0,'No automatic search pickup');
  console.log('Forest loot: battle/search drops, selected pickup, persistence, full bags, supporter, quest credit, dismissal passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
