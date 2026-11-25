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

(async () => {
 const paint = load(path.join(root, 'src/game/magical-paint.ts'));
 const post = load(path.join(root, 'src/game/post-guest-tutorial.ts'));
 const items = load(path.join(root, 'src/game/item-system.ts'));
 const city = load(path.join(root, 'src/game/city-system.ts'));
 const currency = load(path.join(root, 'src/game/currency-system.ts'));
 const guests = load(path.join(root, 'src/game/guest-system.ts'));
 const crate = load(path.join(root, 'src/game/kitchen-small-crate.ts'));
 const originalRandom = Math.random;
 try {
  Math.random = () => 0.329;
  assert.equal((await paint.refreshMagicalPaintOffer(1)).magicalPaintOffered, false);
  assert.equal((await paint.acknowledgeMagicalPaintHint()).magicalPaintHintSeen, false);
  await post.savePostGuestTutorialState({...post.DEFAULT_POST_GUEST_TUTORIAL_STATE, kitchenTableUpgradeLevel:1});
  assert.equal((await paint.refreshMagicalPaintOffer(1)).magicalPaintOffered, false);
  await paint.acknowledgeMagicalPaintHint();
  assert.equal((await paint.refreshMagicalPaintOffer(1)).magicalPaintOffered, true);
  Math.random = () => 0.33;
  assert.equal((await paint.refreshMagicalPaintOffer(1)).magicalPaintOffered, true, 'Same day does not reroll');
  assert.equal((await paint.refreshMagicalPaintOffer(2)).magicalPaintOffered, false, '33% boundary');
  const guest = await guests.loadGuestState();
  Math.random = () => 0;
  await post.savePostGuestTutorialState({...await post.loadPostGuestTutorialState(), magicalPaintOfferDay:null});
  await city.saveCityState({...await city.loadCityState(), merchantRegistered:true});
  storage.set(items.PLAYER_BAG_KEY, JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
  storage.set(currency.CURRENCY_KEY, '500');
  assert.equal((await city.buyCityItem('magical_paint',1,99)).ok,true);
  assert.equal(await currency.loadCurrencyCopper(),0,'Fixed five silver price');
  let bag=JSON.parse(storage.get(items.PLAYER_BAG_KEY));
  assert.equal(bag.slots[0].quantity,1);
  assert.equal(await paint.useMagicalPaint(items.PLAYER_BAG_KEY,0,'garden'),null);
  assert.equal(await paint.useMagicalPaint(crate.KITCHEN_SMALL_CRATE_KEY,0,'kitchen'),null);
  const results=await Promise.all([paint.useMagicalPaint(items.PLAYER_BAG_KEY,0,'kitchen'),paint.useMagicalPaint(items.PLAYER_BAG_KEY,0,'kitchen')]);
  assert.equal(results.filter(Boolean).length,1);
  assert.equal(paint.getKitchenTableStackLimit(await post.loadPostGuestTutorialState()),25);
  assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0],null);
  storage.set(items.KITCHEN_TABLE_KEY,JSON.stringify([{id:'magical_paint',itemType:'magical_paint',name:'Magical Paint',quantity:2}]));
  const used=await paint.useMagicalPaint(items.KITCHEN_TABLE_KEY,0,'kitchen');
  assert.equal(used.slots[0].quantity,1);
  assert.equal(paint.getKitchenTableStackLimit(await post.loadPostGuestTutorialState()),30);
  const herbs={id:'herbs',itemType:'herbs',name:'Herbs',quantity:30};
  const filled=crate.addItemToSmallCrate(herbs,{...crate.DEFAULT_SMALL_CRATE_STATE,owned:true,count:1});
  assert.equal(filled.state.slots[0].quantity,9,'Small Crate remains at nine');
  const moved=crate.moveCrateSlotToKitchen(0,filled.state,[{...herbs,quantity:21}],30);
  assert.equal(moved.kitchenSlots[0].quantity,30,'Crate to table uses enhanced limit');
  assert.equal(moved.transferred,9);
  Math.random=()=>0.99;
  await post.savePostGuestTutorialState({...await post.loadPostGuestTutorialState(),magicalPaintOfferDay:null});
  assert.equal((await city.buyCityItem('magical_paint',500)).ok,false,'Unavailable offer cannot be purchased');
  console.log('Magical Paint tests passed: unlock, daily roll/cache, fixed price, kitchen-only use, consumption, duplicate taps, persistence, +5 per use and unchanged crate limit.');
 } finally { Math.random=originalRandom; }
})().catch(error=>{console.error(error);process.exitCode=1;});
