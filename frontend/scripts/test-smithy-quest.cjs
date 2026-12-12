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
    if (/\.(png|webp|mp4|mp3)$/.test(id)) return 1;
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
  const quest=load(path.join(root,'src/game/smithy-quest.ts'));
  const items=load(path.join(root,'src/game/item-system.ts'));
  const days=load(path.join(root,'src/game/tithe-system.ts'));
  const cal=load(path.join(root,'src/game/calendar.ts'));
  const mk=(id,quantity)=>({id,itemType:id,name:items.ITEM_CATALOG[id].name,quantity});
  const setBag=slots=>storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:[...slots,...Array(Math.max(0,items.DEFAULT_BAG.slotCount-slots.length)).fill(null)]}));
  const bag=()=>JSON.parse(storage.get(items.PLAYER_BAG_KEY));
  const count=id=>bag().slots.reduce((n,i)=>n+(i?.id===id?i.quantity:0),0);
  storage.set(days.ELAPSED_DAYS_KEY,'20');setBag([]);
  assert.equal((await quest.offerSmithyQuest()).status,'unseen');
  await quest.markSmithyGuildVisited();
  assert.equal((await quest.offerSmithyQuest()).status,'offered');
  setBag(Array(items.DEFAULT_BAG.slotCount).fill(mk('ore_gold',9)));
  const before=storage.get(items.PLAYER_BAG_KEY);
  assert.equal((await quest.chooseSmithyQuest(true)).ok,false);
  assert.equal(storage.get(items.PLAYER_BAG_KEY),before);
  assert.equal((await quest.loadSmithyQuest()).status,'offered');
  setBag([]);
  const accepted=await Promise.all([quest.chooseSmithyQuest(true),quest.chooseSmithyQuest(true)]);
  assert.equal(accepted.filter(r=>r.ok).length,1);assert.equal(count('mining_permit'),2);
  assert.equal((await quest.loadSmithyQuest()).dueDay,27);
  assert.equal((await quest.submitSmithyMaterials()).ok,false);
  setBag([mk('ore_copper',2),mk('ore_copper',5),mk('ore_iron',4)]);
  storage.set(days.ELAPSED_DAYS_KEY,'26');
  const completed=await Promise.all([quest.submitSmithyMaterials(),quest.submitSmithyMaterials()]);
  assert.equal(completed.filter(r=>r.ok).length,1);
  assert.equal(count('ore_copper'),1);assert.equal(count('ore_iron'),0);
  assert.equal(count('magical_paint'),3);assert.equal(count('mining_permit'),1);
  assert.equal((await quest.offerSmithyQuest()).status,'completed');
  const active={status:'active',guildVisited:true,dueDay:27};
  storage.set(quest.SMITHY_QUEST_KEY,JSON.stringify(active));
  setBag(Array(items.DEFAULT_BAG.slotCount).fill(mk('ore_gold',9)));const full=bag();full.slots[0]=mk('ore_copper',7);full.slots[1]=mk('ore_iron',5);storage.set(items.PLAYER_BAG_KEY,JSON.stringify(full));
  const fullBefore=storage.get(items.PLAYER_BAG_KEY);
  assert.equal((await quest.submitSmithyMaterials()).ok,false,'No partial removal when rewards do not fit');
  assert.equal(storage.get(items.PLAYER_BAG_KEY),fullBefore);
  storage.set(days.ELAPSED_DAYS_KEY,'27');
  assert.equal((await quest.loadSmithyQuest()).status,'expired');assert.equal((await quest.submitSmithyMaterials()).ok,false);
  storage.set(quest.SMITHY_QUEST_KEY,JSON.stringify({status:'offered',guildVisited:true,dueDay:null}));setBag([]);
  assert.equal((await quest.chooseSmithyQuest(false)).ok,true);assert.equal(count('mining_permit'),0);
  assert.equal((await quest.offerSmithyQuest()).status,'declined');
  const data=await cal.loadCalendarData();data.smithy=active;data.elapsed=24;data.contractDueDays=[];
  assert.equal(cal.calendarDay(data,2).questDeadline,true);
  assert.equal(cal.calendarDay(data,3).questDeadline,false);
  console.log('Smithy quest passed: guild gate, full bags, duplicate taps, split stacks, rewards, seven-day deadline, refusal and calendar.');
})().catch(error=>{console.error(error);process.exitCode=1;});