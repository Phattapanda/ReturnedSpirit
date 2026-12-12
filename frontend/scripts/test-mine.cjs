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
 const mine=load(path.join(root,'src/game/mine-system.ts'));
 const items=load(path.join(root,'src/game/item-system.ts'));
 const wave=[5,10,15,20,25,20,15,10,5,0];
 const chance=(floor,first)=>wave[floor-first]??0;
 for(let floor=1;floor<=25;floor++){
  const expected={coal:chance(floor,1)/100,copper:chance(floor,1)/100,iron:chance(floor,4)/100,silver:chance(floor,8)/100,gold:chance(floor,12)/100,ice:floor>=3?0.05:0,lightning:floor>=3?0.05:0,fire:floor>=3?0.05:0};
  assert.deepEqual(mine.mineChances(floor),expected,'Wave on floor '+floor);
  if(floor>15)continue;
  const state=mine.createMineFloor(floor,()=>0.5);
  assert.equal(state.tiles.length,floor>=11?49:floor>=6?36:25);
  assert.equal(state.tiles.filter(t=>t.content==='shaft').length,floor<15?1:0);
  const counts={coal:0,ore_copper:0,ore_iron:0,ore_silver:0,ore_gold:0,stone_ice:0,stone_lightning:0,stone_fire:0,empty:0};
  for(let n=0;n<100;n++){
   const tiles=mine.createMineFloor(floor,()=>(n+0.5)/100).tiles.filter(t=>t.content!=='shaft');
   assert.ok(tiles.every(t=>t.content===tiles[0].content));counts[tiles[0].content]++;
  }
  assert.deepEqual(counts,{coal:chance(floor,1),ore_copper:chance(floor,1),ore_iron:chance(floor,4),ore_silver:chance(floor,8),ore_gold:chance(floor,12),stone_ice:floor>=3?5:0,stone_lightning:floor>=3?5:0,stone_fire:floor>=3?5:0,empty:100-chance(floor,1)-chance(floor,1)-chance(floor,4)-chance(floor,8)-chance(floor,12)-(floor>=3?15:0)},'Actual loot distribution '+floor);
 }
 assert.deepEqual(mine.mineChances(100),{coal:0,copper:0,iron:0,silver:0,gold:0,ice:0.05,lightning:0.05,fire:0.05},'Does not restart');
 storage.set(mine.MINE_KEY,JSON.stringify(mine.createMineFloor(10,()=>0.2)));storage.set('@game:stamina','1');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
 assert.equal((await mine.tapMineTile(0,10)).message,'Silver Ore found. Tap it to collect.');
 assert.equal((await mine.loadActiveMine()).tiles[0].content,'ore_silver','Silver persists');
 assert.equal((await mine.tapMineTile(0,10)).message,'Silver Ore collected.');
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].id,'ore_silver');
 assert.equal(storage.get('@game:stamina'),'0','Silver pickup free');
 const ironBoard=mine.createMineFloor(4,()=>0.42);
 storage.set(mine.MINE_KEY,JSON.stringify(ironBoard));storage.set('@game:stamina','1');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
 assert.equal((await mine.tapMineTile(0,4)).message,'Iron Ore found. Tap it to collect.');
 assert.equal((await mine.loadActiveMine()).tiles[0].content,'ore_iron','Iron survives reload');
 assert.equal((await mine.tapMineTile(0,4)).message,'Iron Ore collected.');
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].id,'ore_iron');
 assert.equal(storage.get('@game:stamina'),'0','Iron pickup is free');
 storage.set(mine.MINE_KEY,JSON.stringify(mine.createMineFloor(12,()=>0.32)));storage.set('@game:stamina','1');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
 assert.equal((await mine.tapMineTile(0,12)).message,'Gold Ore found. Tap it to collect.');
 assert.equal((await mine.loadActiveMine()).tiles[0].content,'ore_gold','Gold persists');
 assert.equal((await mine.tapMineTile(0,12)).message,'Gold Ore collected.');
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].id,'ore_gold');
 assert.equal(storage.get('@game:stamina'),'0','Gold pickup free');

 for (const [id,name,roll] of [['stone_ice','Ice Stone',0.32],['stone_lightning','Lightning Stone',0.37],['stone_fire','Fire Stone',0.42]]) {
  storage.set(mine.MINE_KEY,JSON.stringify(mine.createMineFloor(3,()=>roll)));
  storage.set('@game:stamina','1');
  storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
  assert.equal((await mine.tapMineTile(0,3)).message,name+' found. Tap it to collect.');
  assert.equal((await mine.loadActiveMine()).tiles[0].content,id,'Element stone persists');
  assert.equal((await mine.tapMineTile(0,3)).message,name+' collected.');
  assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].id,id);
  assert.equal(storage.get('@game:stamina'),'0','Stone pickup free');
  await mine.tapMineTile(0,3);
  assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].quantity,1,'Stone not duplicated');
 }
 const board=mine.createMineFloor(1,()=>0);
 storage.set(mine.MINE_KEY,JSON.stringify(board));storage.set('@game:stamina','10');
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
 let result=await mine.tapMineTile(1,1);
 assert.equal(result.ok,true);assert.equal(result.state.tiles[1].dug,true);assert.equal(result.state.tiles[1].collected,false);
 assert.equal(storage.get('@game:stamina'),'9');
 assert.deepEqual(await mine.enterMine(),result.state,'Reload preserves exact floor');
 result=await mine.tapMineTile(1,1);assert.equal(result.state.tiles[1].collected,true);assert.equal(storage.get('@game:stamina'),'9');
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].id,'coal');
 await mine.tapMineTile(1,1);assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].quantity,1,'No duplicate pickup');
 await mine.tapMineTile(2,1);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:Array(8).fill({id:'ore_iron',itemType:'ore_iron',name:'Iron Ore',quantity:9})}));
 result=await mine.tapMineTile(2,1);assert.equal(result.ok,false);assert.equal(result.state.tiles[2].collected,false);
 storage.set('@game:stamina','0');result=await mine.tapMineTile(3,1);assert.equal(result.ok,false);assert.equal(result.state.tiles[3].dug,false);
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true}));
 result=await mine.tapMineTile(2,1);assert.equal(result.ok,true,'Collect even with zero stamina');
 storage.set('@game:stamina','20');
 await mine.tapMineTile(0,1);assert.equal((await mine.enterMine()).floor,1,'Revealing shaft does not descend');
 assert.equal(storage.get('@game:stamina'),'19');
 storage.set('@game:stamina','0');
 const spentBefore=storage.get('@game:stamina_spent_today');
 result=await mine.tapMineTile(0,1);assert.equal(result.state.floor,2);assert.equal(storage.get('@game:stamina'),'0','Descend with zero stamina');
 assert.equal(storage.get('@game:stamina_spent_today'),spentBefore,'Descent does not count as stamina spent');
 storage.set('@game:stamina','20');
 assert.ok(result.state.tiles.every(t=>!t.dug),'Fresh next floor');
 result=await mine.tapMineTile(0,1);assert.equal(result.ok,false,'Stale floor action rejected');
 for(let floor=2;floor<15;floor++){
  const current=await mine.enterMine();const shaft=current.tiles.findIndex(t=>t.content==='shaft');
  await mine.tapMineTile(shaft,floor);result=await mine.tapMineTile(shaft,floor);assert.equal(result.state.floor,floor+1);
 }
 assert.equal((await mine.enterMine()).tiles.some(t=>t.content==='shaft'),false,'No floor 16');
 const deep=mine.createMineFloor(10,()=>0);storage.set(mine.MINE_KEY,JSON.stringify(deep));storage.set('@game:stamina','5');
 assert.equal((await mine.tapMineTile(35,10)).ok,true,'Last cell of 6x6 can be dug');
 assert.equal((await mine.tapMineTile(35,10)).ok,true,'Last cell loot can be picked up');
 assert.equal((await mine.tapMineTile(36,10)).ok,false,'Bounds follow actual board size');
 const legacy=mine.createMineFloor(5,()=>0.9);legacy.tiles=legacy.tiles.map(t=>t.content==='shaft'?{content:'empty',dug:true,collected:false}:t);legacy.tiles[0]={content:'ore_iron',dug:true,collected:false};
 storage.set(mine.MINE_KEY,JSON.stringify(legacy));const migrated=await mine.loadActiveMine();
 assert.equal(migrated.floor,5);assert.equal(migrated.tiles.filter(t=>t.content==='shaft').length,1);assert.equal(migrated.tiles[0].content,'ore_iron','Migration retains loot');
 const oldTen=mine.createMineFloor(10,()=>0.9);oldTen.tiles=oldTen.tiles.map(t=>t.content==='shaft'?{content:'empty',dug:false,collected:false}:t);oldTen.tiles[0]={content:'ore_iron',dug:true,collected:false};
 storage.set(mine.MINE_KEY,JSON.stringify(oldTen));const migratedTen=await mine.loadActiveMine();
 assert.equal(migratedTen.floor,10);assert.equal(migratedTen.tiles.filter(t=>t.content==='shaft').length,1);assert.equal(migratedTen.tiles[0].content,'ore_iron');
 const last=mine.createMineFloor(15,()=>0);storage.set(mine.MINE_KEY,JSON.stringify(last));storage.set('@game:stamina','5');
 assert.equal((await mine.tapMineTile(48,15)).ok,true,'Last cell of 7x7 can be dug');
 assert.equal((await mine.tapMineTile(48,15)).ok,true,'Last cell of 7x7 loot can be collected');
 assert.equal((await mine.tapMineTile(49,15)).ok,false,'No cell outside 7x7');
 assert.equal((await mine.loadActiveMine()).tiles.length,49,'7x7 survives reload');
 const bagBefore=storage.get(items.PLAYER_BAG_KEY);
 await mine.leaveMine();assert.equal(await mine.loadActiveMine(),null,'Surface has no active floor');
 assert.equal(storage.get(items.PLAYER_BAG_KEY),bagBefore,'Surface retains collected loot');
 await assert.rejects(mine.enterMine(), /Mining Permit/, 'No ticket means no entry');
 await assert.rejects(mine.tapMineTile(0,1), /Mining Permit/, 'Tile taps cannot bypass admission');
 const permit={id:'mining_permit',itemType:'mining_permit',name:'Mining Permit',quantity:2};
 storage.set(items.PLAYER_BAG_KEY,JSON.stringify({...items.DEFAULT_BAG,unlocked:true,slots:[permit,...items.DEFAULT_BAG.slots.slice(1)]}));
 const visits=await Promise.all([mine.enterMine(),mine.enterMine()]);
 assert.deepEqual(visits[0],visits[1],'Duplicate entry resumes same visit');
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0].quantity,1,'Only one ticket charged');
 const restarted=await mine.enterMine();assert.equal(restarted.floor,1,'New visit starts over');assert.ok(restarted.tiles.every(t=>!t.dug),'New grid is untouched');
 const before=storage.get('@game:stamina');
 await Promise.all([mine.tapMineTile(-1,1),mine.tapMineTile(25,1)]);assert.equal(storage.get('@game:stamina'),before,'Invalid taps free');
 storage.set(mine.MINE_KEY,'broken');assert.equal((await mine.enterMine()).tiles.length,25);
 assert.equal(JSON.parse(storage.get(items.PLAYER_BAG_KEY)).slots[0],null,'New visit consumes remaining permit');
 await mine.leaveMine();
 await assert.rejects(mine.enterMine(), /Mining Permit/);
 console.log('Mine tests passed: probabilities, shafts, persistence, stamina, voluntary pickup, full bag, no duplicates, stale taps, floors 1-15 and reset.');
})().catch(error=>{console.error(error);process.exitCode=1;});
