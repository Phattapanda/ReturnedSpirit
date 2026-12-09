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


(async () => {
 const bestiary=load(path.join(root,'src/game/bestiary-system.ts'));
 const currency=load(path.join(root,'src/game/currency-system.ts'));
 const monsters=load(path.join(root,'src/game/monster-definitions.ts'));
 storage.set(currency.CURRENCY_KEY,'20');
 assert.match(await bestiary.buyBestiaryEntry('wild_wolf'), /encounter/);
 assert.equal(storage.get(currency.CURRENCY_KEY),'20');
 await Promise.all([bestiary.recordMonsterEncounter('wild_wolf'),bestiary.recordMonsterEncounter('forest_slime'),bestiary.recordMonsterEncounter('wild_wolf')]);
 assert.deepEqual((await bestiary.loadBestiary()).encountered,['wild_wolf','forest_slime']);
 const results=await Promise.all([bestiary.buyBestiaryEntry('wild_wolf'),bestiary.buyBestiaryEntry('wild_wolf')]);
 assert.deepEqual(results,['Monster information purchased.','Already purchased.']);
 assert.equal(storage.get(currency.CURRENCY_KEY),'10');
 assert.deepEqual((await bestiary.loadBestiary()).purchased,['wild_wolf']);
 await bestiary.buyBestiaryEntry('forest_slime');
 assert.equal(storage.get(currency.CURRENCY_KEY),'0');
 await bestiary.recordMonsterEncounter('ember_rooster');
 assert.equal(await bestiary.buyBestiaryEntry('ember_rooster'),'Not enough Copper.');
 assert.equal((await bestiary.loadBestiary()).purchased.includes('ember_rooster'),false);
 assert.equal((await bestiary.loadBestiary()).encountered.includes('elder_ember_rooster'),false);
 assert.equal(Object.keys(monsters.FOREST_MONSTERS).length,9);
 assert.equal(fs.readFileSync(path.join(root,'src/game/save-manager.ts'),'utf8').includes(bestiary.BESTIARY_KEY),false);
 storage.set(bestiary.BESTIARY_KEY,'not json');
 assert.deepEqual(await bestiary.loadBestiary(),{encountered:[],purchased:[]});
 storage.set(bestiary.BESTIARY_KEY,JSON.stringify({encountered:['invalid','__proto__'],purchased:['wild_wolf','wild_wolf']}));
 assert.deepEqual(await bestiary.loadBestiary(),{encountered:['wild_wolf'],purchased:['wild_wolf']});
 console.log('Bestiary: encounters, purchase prerequisites, balance, concurrent purchases, persistence and malformed data passed.');
})().catch(error=>{console.error(error);process.exitCode=1;});
