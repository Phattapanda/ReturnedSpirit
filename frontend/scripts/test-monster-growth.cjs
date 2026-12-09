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
 const growth=load(path.join(root,'src/game/monster-growth.ts'));
 const expected={forest_slime:1,feral_rabbit:2,wild_boar:3,wild_wolf:4,ember_chick:5,ember_chicken:6,ember_rooster:7,goblin_forager:4,elder_ember_rooster:27};
 assert.deepEqual(growth.MONSTER_GROWTH_POINTS,expected);
 function seed(id,phase='noticed',life=1){
  storage.set(stats.PLAYER_STATS_KEY,JSON.stringify({...stats.DEFAULT_PLAYER_STATS,growthPoints:10,strength:100}));
  storage.set('@game:life','100');storage.set('@game:stamina','100');
  storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:Array(8).fill({id:'herbs',itemType:'herbs',name:'Herbs',quantity:9})}));
  storage.set(forest.FOREST_DUNGEON_KEY,JSON.stringify({...forest.DEFAULT_FOREST_DUNGEON_STATE,active:true,floors:{'1':{monster:{id,life,maximumLife:life,phase},pendingLoot:[],searched:false}}}));
 }
 const points=()=>JSON.parse(storage.get(stats.PLAYER_STATS_KEY)).growthPoints;
 const random=Math.random;Math.random=()=>0.01;
 try{
 for(const [id,amount] of Object.entries(expected)){
  seed(id);
  const result=await forest.ambushHiddenForestMonster();
  assert.equal(result.state.floors['1'].monster.phase,'defeated');
  assert.equal(points(),10+amount,id);
  assert.ok(result.message.includes('+'+amount+' Growth Points.'));
  await forest.ambushHiddenForestMonster();await forest.attackForestMonster('body');
  assert.equal(points(),10+amount,'No duplicate reward after reload or repeated attacks');
  await forest.dismissPendingForestLoot();assert.equal(points(),10+amount,'Loot is independent');
 }
 seed('wild_wolf','combat');await forest.attackForestMonster('body');assert.equal(points(),14);
 seed('forest_slime','combat',10000);await forest.attackForestMonster('body');assert.equal(points(),10,'Nonlethal attacks award nothing');
 seed('forest_slime','avoided');await forest.attackForestMonster('body');assert.equal(points(),10,'Avoided enemies award nothing');
 seed('forest_slime');
 await Promise.all([growth.grantMonsterGrowthPoints('wild_wolf'),growth.grantMonsterGrowthPoints('elder_ember_rooster')]);
 assert.equal(points(),41,'Queued rewards accumulate');
 assert.equal(JSON.parse(storage.get(stats.PLAYER_STATS_KEY)).maximumStamina,stats.DEFAULT_PLAYER_STATS.maximumStamina);
 }finally{Math.random=random;}
 console.log('Monster Growth Points passed: all nine amounts, full bags, normal/ambush kills, persistence, repeat prevention and nonlethal attacks.');
})().catch(error=>{console.error(error);process.exitCode=1;});
