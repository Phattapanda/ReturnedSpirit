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
    if (id === './tithe-system') return { loadElapsedDays: async () => Number(storage.get('@game:elapsed_days') ?? 0) };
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
 const story=load(path.join(root,'src/game/ellie-story.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const pouch={id:'bag_herb',itemType:'bag_herb',name:'Herb Bag',quantity:1,containedItem:'herbs',containedQuantity:7,quality:'good'};
 function reset(qty=1){storage.clear();storage.set('@game:elapsed_days','20');storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:[{...pouch,quantity:qty},...Array(8).fill(null)]}));}
 async function reachChoice(){for(let n=0;n<6;n++)await story.advanceEllieStory();}
 const bag={...items.DEFAULT_BAG,unlocked:true,slots:[pouch]};
 assert.equal(story.eligibleHerbSlot(19,bag),-1);
 assert.equal(story.eligibleHerbSlot(20,bag),0);
 for(const amount of [1,11,50]) assert.equal(story.eligibleHerbSlot(20,{...bag,slots:[{...pouch,containedQuantity:amount}]}),0);
 assert.equal(story.eligibleHerbSlot(20,{...bag,slots:[{...pouch,containedQuantity:0}]}),-1);
 assert.equal(story.eligibleHerbSlot(20,{...bag,slots:[{...pouch,id:'herbs'}]}),-1);
 reset();await Promise.all([story.beginEllieStory(),story.beginEllieStory()]);
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0],null);
 await reachChoice();await Promise.all([story.chooseEllieStory('help'),story.chooseEllieStory('help')]);
 assert.equal(JSON.parse(storage.get('@game:progression')).karmaPoints,10);
 assert.equal((await story.beginEllieStory()).phase,'help','Resume chosen path after reopening');
 for(let n=0;n<5;n++)await story.advanceEllieStory();
 assert.equal((await story.beginEllieStory()).phase,'done','Never retrigger completed event');
 assert.equal((await story.loadEllieStory()).nameKnown,true);
 reset();await story.beginEllieStory();await reachChoice();await story.chooseEllieStory('guard');
 assert.deepEqual(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0],pouch,'Return original bag including contents and metadata');
 for(let n=0;n<3;n++)await story.advanceEllieStory();assert.equal((await story.loadEllieStory()).phase,'done');
 assert.equal(storage.has('@game:progression'),false,'Guard option grants no karma');
 reset(2);await story.beginEllieStory();await reachChoice();await story.chooseEllieStory('guard');assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].quantity,2);
 reset();await story.beginEllieStory();await reachChoice();await story.chooseEllieStory('kill');
 assert.equal(storage.has('@game:life'),false,'Execution follows guard dialogue');
 await story.advanceEllieStory();await story.advanceEllieStory();
 assert.equal(storage.get('@game:life'),'0');assert.equal((await story.beginEllieStory()).phase,'dead');
 assert.ok(fs.readFileSync(path.join(root,'src/game/save-manager.ts'),'utf8').includes(story.ELLIE_STORY_KEY));
 for(const mood of ['normal','laugh','sad']) {
  const png=fs.readFileSync(path.join(root,'assets/images/dialog/dialogue_ellie_'+mood+'.png'));
  assert.equal(png.readUInt32BE(20),1000);
 }
 console.log('Ellie tests passed: day 21, herb quantities, single theft, duplicate choice prevention, resume, all outcomes, karma, inventory preservation, death, save key and image heights.');
})().catch(e=>{console.error(e);process.exitCode=1;});
