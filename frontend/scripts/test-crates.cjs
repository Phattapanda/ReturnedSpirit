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

(async()=>{
 const crates=load(path.join(root,'src/game/kitchen-small-crate.ts'));
 const shop=load(path.join(root,'src/game/carpenter-crates.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const money=load(path.join(root,'src/game/currency-system.ts'));
 const post=load(path.join(root,'src/game/post-guest-tutorial.ts'));
 const transfer=load(path.join(root,'src/game/kitchen-bag-transfer.ts'));
 const herbs={id:'herbs',itemType:'herbs',name:'Herbs',quantity:1000};
 const legacy=crates.normalizeSmallCrateState({owned:true,count:2,slots:[{...herbs,quantity:9},...Array(11).fill(null)]});
 assert.equal(legacy.crateType,'crate1'); assert.equal(legacy.slots.length,12); assert.equal(legacy.slots[0].quantity,9);
 storage.set(money.CURRENCY_KEY,'1000');
 storage.set(items.KITCHEN_TABLE_KEY,JSON.stringify(Array(12).fill({...herbs,quantity:1})));
 assert.equal((await shop.buyCarpenterCrate('crate2')).ok,false);
 assert.equal(await money.loadCurrencyCopper(),1000);
 assert.equal((await crates.loadSmallCrateState('crate2')).owned,false);
 storage.set(items.KITCHEN_TABLE_KEY,JSON.stringify(Array(12).fill(null)));
 storage.set(money.CURRENCY_KEY,'119');
 assert.equal((await shop.buyCarpenterCrate('crate2')).ok,false);
 assert.equal(JSON.parse(storage.get(items.KITCHEN_TABLE_KEY)).filter(Boolean).length,0);
 storage.set(money.CURRENCY_KEY,'1000');
 assert.equal((await shop.buyCarpenterCrate('crate2')).ok,true);
 assert.equal((await shop.buyCarpenterCrate('crate3')).ok,true);
 assert.equal(await money.loadCurrencyCopper(),640);
 const table=JSON.parse(storage.get(items.KITCHEN_TABLE_KEY));
 assert.deepEqual(table.filter(Boolean).map(x=>x.id),['crate2','crate3']);
 for(const [type,slots,limit] of [['crate1',6,9],['crate2',9,20],['crate3',12,50]]){
   const state=crates.normalizeSmallCrateState({crateType:type,owned:true,count:1});
   assert.equal(state.slots.length,slots);
   const filled=crates.addItemToSmallCrate(herbs,state);
   assert.equal(filled.transferred,slots*limit);
   assert.equal(filled.state.slots.every(x=>x.quantity===limit),true);
   await crates.saveSmallCrateState(filled.state);
   assert.deepEqual((await crates.loadSmallCrateState(type)).slots,filled.state.slots);
   const crateItem={id:type,itemType:type,name:type,quantity:1,attributes:['storage']};
   const bag={...items.DEFAULT_BAG,unlocked:true};
   assert.equal(items.planAddToBag(crateItem,bag).canTransfer,false);
   assert.equal(items.planAddToNextFreeBagSlot(crateItem,bag).ok,false);
   assert.equal(transfer.planKitchenItemToBag(0,bag,{tableItems:[crateItem],craftIngredients:[],craftTool:null}).canTransfer,false);
   assert.equal(crates.addItemToSmallCrate(crateItem,state).transferred,0);
   assert.equal(items.canStack(crateItem,crateItem),false);
 }
 const large=await crates.loadSmallCrateState('crate3');
 const moved=crates.moveCrateSlotToKitchen(0,large,[null],20);
 assert.equal(moved.transferred,20); assert.equal(moved.state.slots[0].quantity,30);
 assert.equal(moved.kitchenSlots[0].quantity,20);
 // A second crate extends only its own storage type and preserves contents.
 const beforeSmall=await crates.loadSmallCrateState('crate1');
 const beforeBig=await crates.loadSmallCrateState('crate3');
 assert.equal((await shop.buyCarpenterCrate('crate2')).ok,true);
 const medium=await crates.loadSmallCrateState('crate2');
 assert.equal(medium.slots.length,18);assert.equal(medium.slots[0].quantity,20);
 assert.deepEqual(await crates.loadSmallCrateState('crate1'),beforeSmall);
 assert.deepEqual(await crates.loadSmallCrateState('crate3'),beforeBig);
 // Expanded tables can receive deliveries into their added rows.
 await post.savePostGuestTutorialState({...post.DEFAULT_POST_GUEST_TUTORIAL_STATE,kitchenTableUpgradeLevel:1});
 storage.set(items.KITCHEN_TABLE_KEY,JSON.stringify(Array(12).fill({...herbs,quantity:1})));
 assert.equal((await shop.buyCarpenterCrate('crate2')).ok,true);
 assert.equal(JSON.parse(storage.get(items.KITCHEN_TABLE_KEY))[12].id,'crate2');
 console.log('Crate tests passed: legacy saves, all capacities, stacking limits, separate persistent storage, fixed prices, direct delivery, full table, funds, expanded table, partial withdrawal and bag/nested-crate rejection.');
})().catch(error=>{console.error(error);process.exitCode=1;});
