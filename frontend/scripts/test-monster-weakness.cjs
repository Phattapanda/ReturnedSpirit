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


(async()=>{
 const forest=load(path.join(root,'src/game/forest-dungeon-system.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const stats=load(path.join(root,'src/game/player-stats.ts'));
 const scrolls=load(path.join(root,'src/game/scroll-system.ts'));
 async function cast(id,scrollId){
  storage.set(stats.PLAYER_STATS_KEY,JSON.stringify({...stats.DEFAULT_PLAYER_STATS,accuracy:100}));
  storage.set('@game:life','100');storage.set('@game:stamina','100');
  storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:[{...scrolls.createCraftedScroll(scrollId,0),equipped:true},...Array(7).fill(null)]}));
  storage.set(forest.FOREST_DUNGEON_KEY,JSON.stringify({...forest.DEFAULT_FOREST_DUNGEON_STATE,active:true,floors:{'1':{monster:{id,life:100,maximumLife:100,phase:'combat'},pendingLoot:[],searched:false}}}));
  return forest.castEquippedForestScroll();
 }
 const original=Math.random;Math.random=()=>0.5;
 try {
  for(const id of ['ember_chick','ember_chicken','ember_rooster','elder_ember_rooster']){
   const result=await cast(id,'ice_field_scroll');
   assert.equal(result.playerAttack.damage,25,id+' receives 25 instead of 20 ice damage');
   assert.equal(result.state.floors['1'].monster.life,75,'Life reflects weakness damage');
  }
  assert.equal((await cast('wild_wolf','ice_field_scroll')).playerAttack.damage,18,'Wolf magical defense reduces ice damage');
  assert.equal((await cast('elder_ember_rooster','fire_bolt_scroll')).playerAttack.damage,0,'Boss remains fire immune');
  assert.equal((await cast('ember_chick','fire_bolt_scroll')).playerAttack.damage,15,'Fire defense unchanged');
  assert.equal((await cast('elder_ember_rooster','lightning_bolt_scroll')).playerAttack.damage,45,'Lightning unchanged');
  assert.equal((await cast('goblin_forager','fire_bolt_scroll')).playerAttack.damage,20,'Magical defense reduces fire');
  assert.equal((await cast('goblin_forager','lightning_bolt_scroll')).playerAttack.damage,40,'Magical defense reduces lightning');
  assert.equal((await cast('goblin_forager','gravitas_scroll')).playerAttack.damage,36,'Gravitas uses physical defense only');
  const monster=forest.FOREST_MONSTERS.ember_chick;
  const saved={...monster};
  try {
   monster.magicalDefense=4;
   assert.equal((await cast('ember_chick','ice_field_scroll')).playerAttack.damage,20,'Defense first: (20-4)*1.25');
   monster.fireResistancePercent=50;
   assert.equal((await cast('ember_chick','fire_bolt_scroll')).playerAttack.damage,5,'General + fire defense, then resistance: floor((25-4-10)*0.5)');
   monster.magicalDefense=100;
   assert.equal((await cast('ember_chick','ice_field_scroll')).playerAttack.damage,1,'Minimum damage without immunity');
  } finally {Object.keys(monster).forEach(key=>delete monster[key]);Object.assign(monster,saved);}
 } finally {Math.random=original;}
 console.log('Ember weakness passed: all four +25% ice damage, HP deduction, magical defense, elemental modifiers, rounding, physical Gravitas and immunity.');
})().catch(error=>{console.error(error);process.exitCode=1;});
