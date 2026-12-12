const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
const cache = new Map();
const storage = new Map();
const deliveries = [];
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const module = { exports: {} };
  cache.set(file, module);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  new Function('require', 'module', 'exports', code)(id => {
    if (/\.(png|webp|mp4|mp3)$/.test(id)) return 1;
    if (id === '@/src/game/save-manager') return { ALL_SNAPSHOT_KEYS: ['@game:player_stats', '@game:currency_copper', '@game:progression'], createSnapshot: async () => {} };
    if (id === '@/src/game/starting-package-purchase') return { ensureStartingPackageForCurrentRun: async () => {} };
    if (id === '@/src/game/mailbox-system') return { deliverMailboxMessage: async message => { deliveries.push(message); } };
    if (id === '@/src/game/run-system') return { advanceToNextRun: async () => load(path.join(root, 'src/game/progression.ts')).beginNextRun() };
    if (id === '@/src/game/forest-dungeon-system') return {};
    if (id === '@/src/audio/audioEngine') return { audioEngine: {} };
    if (id === '@react-native-async-storage/async-storage') return {
      getItem: async key => storage.get(key) ?? null,
      setItem: async (key, value) => { storage.set(key, value); },
      multiGet: async keys => keys.map(key => [key, storage.get(key) ?? null]),
      multiRemove: async keys => keys.forEach(key => storage.delete(key)),
      multiSet: async entries => entries.forEach(([key, value]) => storage.set(key, value)),
    };
    if (id.startsWith('@/')) return load(path.join(root, id.slice(2) + '.ts'));
    if (id.startsWith('.')) return load(path.resolve(path.dirname(file), id + '.ts'));
    throw new Error(id);
  }, module, module.exports);
  return module.exports;
}
(async () => {
  const progression=load(path.join(root,'src/game/progression.ts'));
  const next=load(path.join(root,'src/game/next-run.ts'));
  const death=load(path.join(root,'src/game/death-angel-system.ts'));
  const stats=load(path.join(root,'src/game/player-stats.ts'));
  assert.equal(progression.normalizeProgressionState({karmaPoints:52,runNumber:2}).freeSupplyUpgrades,0,'Old saves start with one choice');
  assert.equal(progression.normalizeProgressionState({freeSupplyUpgrades:99}).freeSupplyUpgrades,5);
  storage.set(progression.PROGRESSION_STATE_KEY,JSON.stringify({...progression.DEFAULT_PROGRESSION_STATE,karmaPoints:500}));
  const all=['mining_permit','stamina_potions','healing_potions','energy_potions','onion_bag','nails','paint','seeds'];
  for(let level=0;level<5;level++) {
    assert.equal(death.nextRunBonusCost({extraFreeSupply:true},level),15+level*5);
    const before=(await progression.loadProgressionState()).karmaPoints;
    assert.equal(await death.beginChosenNextRun(1,{extraFreeSupply:true,growthPointPacks:1,freeItems:all}), 'ok');
    const saved=await progression.loadProgressionState();
    assert.equal(saved.freeSupplyUpgrades,level+1);
    assert.equal(saved.karmaPoints,before-(15+level*5)-3);
    assert.equal(JSON.parse(storage.get(stats.PLAYER_STATS_KEY)).growthPoints,20);
    assert.equal(deliveries.at(-1).rewards.length,level+1,'Upgrade applies only on following death');
    assert.equal(deliveries.at(-1).rewards[0].itemId,'mining_permit');
  }
  const before=(await progression.loadProgressionState()).karmaPoints;
  assert.equal(await death.beginChosenNextRun(1,{extraFreeSupply:true,freeItems:all}),'ok');
  assert.equal((await progression.loadProgressionState()).freeSupplyUpgrades,5);
  assert.equal((await progression.loadProgressionState()).karmaPoints,before,'No charge at cap');
  assert.equal(deliveries.at(-1).rewards.length,6);
  await next.prepareNextRun(1,{});
  assert.equal((await progression.loadProgressionState()).freeSupplyUpgrades,5,'Persists across ordinary rebirths');
  storage.set(progression.PROGRESSION_STATE_KEY,JSON.stringify({...progression.DEFAULT_PROGRESSION_STATE,karmaPoints:14}));
  const runs=(await progression.loadProgressionState()).runNumber;
  assert.equal(await death.beginChosenNextRun(1,{extraFreeSupply:true}),'insufficient_kp');
  assert.equal((await progression.loadProgressionState()).runNumber,runs);
  assert.equal((await progression.loadProgressionState()).karmaPoints,14);
  console.log('Next-run supplies passed: migration, escalating cost, next-death limit, cap, persistence, 20 GP and permit delivery.');
})().catch(error=>{console.error(error);process.exitCode=1;});
