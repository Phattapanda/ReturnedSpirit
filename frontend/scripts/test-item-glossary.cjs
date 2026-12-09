const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
const storage = new Map();
const asyncStorage = {
 getItem: async key => storage.get(key) ?? null,
 setItem: async (key,value) => {if(value==='FAIL')throw Error('write failed');storage.set(key,value);},
 multiGet: async keys => keys.map(key=>[key,storage.get(key)??null]),
 multiSet: async entries => entries.forEach(([key,value])=>storage.set(key,value)),
};
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
    if (id === '@/src/audio/audioEngine') return { audioEngine: {} };
    if (id === '@react-native-async-storage/async-storage') return asyncStorage;
    if (id.startsWith('@/')) return load(path.join(root, id.slice(2) + '.ts'));
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file), id + '.ts'));
    throw new Error(id);
  }, module, module.exports);
  return module.exports;
}


(async()=>{
const g=load(path.join(root,'src/game/item-glossary.ts'));
const item=(id,quantity=1,extra={})=>({id,itemType:id,name:id,quantity,...extra});
const ids=async()=> (await g.loadItemGlossary()).map(e=>e.id);
storage.set('@game:player_bag',JSON.stringify({unlocked:true,bagId:'bag1',slots:[item('herbs')]}));
g.installGlossaryDiscoveryTracking();g.installGlossaryDiscoveryTracking();
assert.ok((await ids()).includes('herbs'),'Existing inventory is imported');
await asyncStorage.setItem('@game:shop',JSON.stringify([item('soup_potato')]));
await asyncStorage.setItem('@game:forest_dungeon',JSON.stringify({pendingLoot:[item('soup_potato')]}));
assert.ok(!(await ids()).includes('soup_potato'),'Shop and ground loot are not owned');
await asyncStorage.setItem('@kitchen:table_items',JSON.stringify([item('soup_potato',2,{grade:'C'}),item('carrot',0)]));
assert.ok((await ids()).includes('soup_potato'));
assert.ok(!(await ids()).includes('carrot'));
await asyncStorage.setItem('@kitchen:table_items','[]');
assert.ok((await ids()).includes('soup_potato'),'Consumed items stay known');
await asyncStorage.multiSet([['@workshop:storage',JSON.stringify([item('leather')])],['@shared:resources',JSON.stringify({wood:5,stone:0})]]);
assert.ok((await ids()).includes('leather'));assert.ok((await ids()).includes('wood'));assert.ok(!(await ids()).includes('stone'));
await Promise.all([g.rememberOwnedItems([item('soup_potato',1,{grade:'B'})]),g.rememberOwnedItems([item('recipe')])]);
let entries=await g.loadItemGlossary();
assert.equal(entries.find(e=>e.id==='soup_potato').variants.length,2);
await g.rememberOwnedItems([item('soup_potato',9,{grade:'B'})]);
assert.equal((await g.loadItemGlossary()).find(e=>e.id==='soup_potato').variants.length,2);
assert.equal(g.glossaryCategory(item('soup_potato')),'Meals');
assert.equal(g.glossaryCategory(item('herbs')),'Ingredients');
assert.equal(g.glossaryCategory(item('leather')),'Materials');
assert.deepEqual(g.ownedItemsFromWrite('@game:shop',JSON.stringify([item('fish')])),[]);
assert.deepEqual(g.ownedItemsFromWrite('@garden:inventory','not json'),[]);
assert.equal(g.ownedItemsFromWrite('@game:player_bag',JSON.stringify({slots:[item('bag_herb',1,{containedItem:'herbs',containedQuantity:2})]})).length,2);
await assert.rejects(asyncStorage.setItem('@kitchen:table_items','FAIL'));
const before=await ids();for(const key of g.OWNED_ITEM_KEYS)storage.delete(key);
assert.deepEqual(await ids(),before,'Resetting run inventories preserves knowledge');
const saveSource=fs.readFileSync(path.join(root,'src/game/save-manager.ts'),'utf8');
assert.ok(!saveSource.includes(g.ITEM_GLOSSARY_KEY),'Knowledge is not rolled back with save snapshots');
console.log('Glossary tests passed: existing saves, successful ownership writes, no shop/loot spoilers, variants, concurrent writes, failures and rebirth persistence.');
})().catch(error=>{console.error(error);process.exitCode=1;});
