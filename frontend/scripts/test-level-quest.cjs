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
 const quests=load(path.join(root,'src/game/tavern-quest-system.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const stats=load(path.join(root,'src/game/player-stats.ts'));
 const setLevel=level=>storage.set(stats.PLAYER_STATS_KEY,JSON.stringify({...stats.DEFAULT_PLAYER_STATS,level}));
 const emptyBag={...items.DEFAULT_BAG,unlocked:true,slots:Array(8).fill(null)};
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 storage.set(quests.TAVERN_QUEST_STATE_KEY,JSON.stringify({claimed:{serve_food:true}}));
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_5,false,'Old saves receive the new quest');
 for(const level of [1,4]){setLevel(level);assert.equal((await quests.claimTavernQuest('reach_level_5')).ok,false);}
 setLevel(5);
 const fullBag={...emptyBag,slots:Array(8).fill({id:'wood',itemType:'wood',name:'Wood',quantity:9})};
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(fullBag));
 assert.equal((await quests.claimTavernQuest('reach_level_5')).reason,'bag_full');
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_5,false);
 assert.deepEqual(JSON.parse(storage.get(items.PLAYER_BAG_KEY)),fullBag);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 const results=await Promise.all([quests.claimTavernQuest('reach_level_5'),quests.claimTavernQuest('reach_level_5')]);
 assert.deepEqual(results.map(x=>x.ok),[true,false]);
 const soup=results[0].playerBag.slots.filter(Boolean);
 assert.equal(soup.length,1);assert.equal(soup[0].id,'soup_potato');assert.equal(soup[0].quantity,2);
 assert.deepEqual(soup[0].mealTags,items.ITEM_CATALOG.soup_potato.mealTags);
 assert.equal((await quests.loadTavernQuestState()).claimed.serve_food,true);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_5,true);
 // Players already above the target can also claim the newly added quest.
 storage.delete(quests.TAVERN_QUEST_STATE_KEY);setLevel(12);
 assert.equal((await quests.claimTavernQuest('reach_level_5')).ok,true);
 // Level 10 remains locked until the Level 5 reward has been claimed.
 storage.delete(quests.TAVERN_QUEST_STATE_KEY);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_10,false);
 assert.equal((await quests.claimTavernQuest('reach_level_10')).reason,'not_ready');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 assert.equal((await quests.claimTavernQuest('reach_level_5')).ok,true);
 setLevel(9);
 assert.equal((await quests.claimTavernQuest('reach_level_10')).reason,'not_ready');
 setLevel(10);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(fullBag));
 assert.equal((await quests.claimTavernQuest('reach_level_10')).reason,'bag_full');
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_10,false);
 assert.deepEqual(JSON.parse(storage.get(items.PLAYER_BAG_KEY)),fullBag);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 const level10Results=await Promise.all([quests.claimTavernQuest('reach_level_10'),quests.claimTavernQuest('reach_level_10')]);
 assert.deepEqual(level10Results.map(x=>x.ok),[true,false]);
 assert.equal(level10Results[0].reward,'recipe');
 const recipes=level10Results[0].playerBag.slots.filter(Boolean);
 assert.equal(recipes.length,1);assert.equal(recipes[0].id,'recipe');assert.equal(recipes[0].quantity,2);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_10,true);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_5,true);
 storage.set(quests.TAVERN_QUEST_STATE_KEY,JSON.stringify({claimed:{reach_level_5:true}}));
 setLevel(15);
 assert.equal((await quests.claimTavernQuest('reach_level_10')).ok,true);
 storage.set(quests.TAVERN_QUEST_STATE_KEY,JSON.stringify({claimed:{reach_level_5:true}}));
 setLevel(25);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_25,false);
 assert.equal((await quests.claimTavernQuest('reach_level_25')).reason,'not_ready');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 assert.equal((await quests.claimTavernQuest('reach_level_10')).ok,true);
 setLevel(24);
 assert.equal((await quests.claimTavernQuest('reach_level_25')).reason,'not_ready');
 setLevel(25);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(fullBag));
 assert.equal((await quests.claimTavernQuest('reach_level_25')).reason,'bag_full');
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_25,false);
 assert.deepEqual(JSON.parse(storage.get(items.PLAYER_BAG_KEY)),fullBag);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));
 const level25Results=await Promise.all([quests.claimTavernQuest('reach_level_25'),quests.claimTavernQuest('reach_level_25')]);
 assert.deepEqual(level25Results.map(x=>x.ok),[true,false]);
 assert.equal(level25Results[0].reward,'outfit_leather');
 const leather=level25Results[0].playerBag.slots.filter(Boolean);
 assert.equal(leather.length,1);assert.equal(leather[0].id,'leather');assert.equal(leather[0].quantity,9);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_25,true);
 assert.equal((await quests.loadTavernQuestState()).claimed.reach_level_10,true);
 storage.set(quests.TAVERN_QUEST_STATE_KEY,JSON.stringify({claimed:{reach_level_10:true}}));
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(emptyBag));setLevel(30);
 assert.equal((await quests.claimTavernQuest('reach_level_25')).ok,true);
 console.log('Level quests passed: unlock order, level thresholds, old saves, full bag, rewards and duplicate claims.');
})().catch(error=>{console.error(error);process.exitCode=1;});
