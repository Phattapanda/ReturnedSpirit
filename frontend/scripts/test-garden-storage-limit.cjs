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
 const limits=load(path.join(root,'src/game/garden-storage-limits.ts'));
 const garden=load(path.join(root,'src/game/tavern-return-storage.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const money=load(path.join(root,'src/game/currency-system.ts'));
 const merchant=load(path.join(root,'src/game/merchant-shop.ts'));
 const guest=load(path.join(root,'src/game/guest-system.ts'));
 const city=load(path.join(root,'src/game/city-system.ts'));
 const resources=load(path.join(root,'src/game/shared-resources.ts'));
 const seed=(quantity,id='seed_herb')=>({id,itemType:'seed',name:id,quantity});
 const bag={...items.DEFAULT_BAG,unlocked:true,slots:Array(items.DEFAULT_BAG.slots.length).fill(null)};
 const setInventory=(quantity,id='seed_herb')=>storage.set(garden.GARDEN_INVENTORY_KEY,JSON.stringify([seed(quantity,id)]));
 const count=()=>JSON.parse(storage.get(garden.GARDEN_INVENTORY_KEY))[0].quantity;
 assert.equal(limits.gardenStorageFits(98,1),true);
 assert.equal(limits.gardenStorageFits(98,2),false);
 assert.equal(limits.gardenStorageFits(99,1),false);
 assert.equal(limits.gardenStorageFits(150,1),false);
 assert.equal(limits.gardenStorageFits(0,100),false);
 assert.equal(limits.gardenStorageFits(0,NaN),false);
 setInventory(98);
 const found=await Promise.all([garden.storeItemDirectlyInGardenStorage(seed(1)),garden.storeItemDirectlyInGardenStorage(seed(1))]);
 assert.deepEqual(found,[true,false]); assert.equal(count(),99);
 setInventory(98);
 assert.equal(await garden.storeItemDirectlyInGardenStorage(seed(2)),false); assert.equal(count(),98);
 const returned=garden.planTavernReturnStorage({...bag,slots:[seed(5),seed(2),null]},resources.SHARED_RESOURCE_DEFAULTS,[seed(98)]);
 assert.equal(returned.gardenInventory[0].quantity,99);
 assert.equal(returned.bag.slots[0].quantity,4); assert.equal(returned.bag.slots[1].quantity,2);
 assert.equal(returned.storedQuantity,1);
 storage.set(resources.SHARED_RESOURCES_KEY,JSON.stringify({...resources.SHARED_RESOURCE_DEFAULTS,wood:99}));
 assert.equal(await garden.storeItemDirectlyInGardenStorage({id:'wood',itemType:'wood',name:'Wood',quantity:1}),false);
 // Rejected merchant purchases neither charge nor consume stock; queued taps stop at 99.
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify(bag));
 storage.set(money.CURRENCY_KEY,'1000');
 const day=(await guest.loadGuestState()).calendarDaySerial;
 const resetShop=()=>storage.set(merchant.MERCHANT_SHOP_KEY,JSON.stringify({version:1,daySerial:day,stockIds:['bag2','seed_herb','standard_fertilizer','nails'],purchased:{},purchasedOnce:{}}));
 resetShop(); setInventory(98);
 const bought=await Promise.all([merchant.purchaseMerchantItem('seed_herb'),merchant.purchaseMerchantItem('seed_herb')]);
 assert.equal(bought[0].ok,true); assert.equal(bought[1].reason,'garden_full');
 assert.equal(count(),99); assert.equal(await money.loadCurrencyCopper(),991);
 assert.equal(JSON.parse(storage.get(merchant.MERCHANT_SHOP_KEY)).purchased.seed_herb,1);
 resetShop(); setInventory(99,'standard_fertilizer');
 assert.equal((await merchant.purchaseMerchantItem('standard_fertilizer')).reason,'garden_full');
 assert.equal(await money.loadCurrencyCopper(),991);
 setInventory(99);
 assert.equal((await city.buyCityMarketItem('farm','seed_herb',9,5)).message,limits.GARDEN_STORAGE_FULL_MESSAGE);
 assert.equal(await money.loadCurrencyCopper(),991);
 setInventory(98);
 assert.equal((await city.buyCityItem('seed_herb',18,2)).message,limits.GARDEN_STORAGE_FULL_MESSAGE);
 assert.equal(await money.loadCurrencyCopper(),991);
 setInventory(99,'standard_fertilizer');
 assert.equal((await city.buyCityMarketItem('farm','standard_fertilizer',20,5)).message,limits.GARDEN_STORAGE_FULL_MESSAGE);
 assert.equal(await money.loadCurrencyCopper(),991);
 const quests=load(path.join(root,'src/game/tavern-quest-system.ts'));
 setInventory(99,'seed_carrot');
 assert.equal((await quests.claimTavernQuest('build_second_plot')).reason,'garden_full');
 assert.equal((await quests.loadTavernQuestState()).claimed.build_second_plot,false);
 setInventory(98,'seed_carrot');
 assert.equal((await quests.claimTavernQuest('build_second_plot')).ok,true); assert.equal(count(),99);
 const mailbox=load(path.join(root,'src/game/mailbox-system.ts'));
 const letter={id:'capacity-test',sender:'Test',senderKind:'system',subject:'Test',body:'Test',deliveredAt:1,read:false,claimed:false,rewards:[{type:'garden_item',itemId:'seed_carrot',itemType:'seed',quantity:2},{type:'copper',amount:10}]};
 storage.set(mailbox.MAILBOX_STATE_KEY,JSON.stringify({...mailbox.DEFAULT_MAILBOX_STATE,messages:[letter]}));
 assert.equal((await mailbox.claimMailboxMessage(letter.id)).reason,'garden_full');
 assert.equal(await money.loadCurrencyCopper(),991);
 assert.equal(JSON.parse(storage.get(mailbox.MAILBOX_STATE_KEY)).messages.find(x=>x.id===letter.id).claimed,false);
 setInventory(97,'seed_carrot');
 assert.equal((await mailbox.claimMailboxMessage(letter.id)).ok,true); assert.equal(count(),99);
 assert.equal(await money.loadCurrencyCopper(),1001);
 setInventory(150);
 assert.equal(await garden.storeItemDirectlyInGardenStorage(seed(1)),false); assert.equal(count(),150);
 console.log('Garden capacity passed: 98/99 boundary, quantity purchases, concurrent taps, unchanged coins/stock on rejection, finds, materials, return overflow and legacy stock.');
})().catch(error=>{console.error(error);process.exitCode=1;});
