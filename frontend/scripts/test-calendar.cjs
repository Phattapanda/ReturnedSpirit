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
  const cal=load(path.join(root,'src/game/calendar.ts'));
  const guests=load(path.join(root,'src/game/guest-system.ts'));
  const post=load(path.join(root,'src/game/post-guest-tutorial.ts'));
  const tithe=load(path.join(root,'src/game/tithe-system.ts'));
  const city=load(path.join(root,'src/game/city-system.ts'));
  const data={elapsed:7,weekday:0,guests:{...guests.DEFAULT_GUEST_STATE,calendarDaySerial:7},unlocks:{...post.DEFAULT_POST_GUEST_TUTORIAL_STATE,guestAreaCleanSteps:99,guestAreaCompletedDaySerial:0},tithe:{...tithe.DEFAULT_TITHE_STATE},contractDueDays:[9]};
  assert.equal(cal.calendarDay(data,0).day,8);
  assert.equal(cal.calendarDay(data,0).weekday,'MONDAY');
  assert.equal(cal.calendarDay(data,0).guests.length,0,'Unknown guests are hidden');
  data.guests.knownGuestIds=['merchant'];
  assert.deepEqual(cal.calendarDay(data,0).guests.map(g=>g.id),['merchant']);
  assert.equal(cal.calendarDay(data,1).questDeadline,true,'Last day before contract expiry');
  assert.equal(cal.calendarDay(data,2).questDeadline,false);
  assert.equal(cal.calendarDay(data,7).day,15,'Eight days including today');
  assert.equal(cal.calendarDay(data,7).weekday,'MONDAY','Monday through next Monday');
  assert.equal(cal.calendarDay(data,8).day,15,'Cannot navigate beyond the eighth day');
  assert.equal(cal.calendarDay(data,99).day,15,'Maximum seven days ahead');
  assert.equal(cal.calendarDay(data,-3).day,8,'No past navigation');
  const sunday={...data,elapsed:13,weekday:6};
  assert.equal(cal.calendarDay(sunday,1).weekday,'MONDAY');
  assert.equal(cal.calendarDay(sunday,1).day,15);
  assert.equal(cal.calendarDay(sunday,1).titheDeadline,true);
  assert.equal(cal.calendarDay({...sunday,tithe:{...tithe.DEFAULT_TITHE_STATE,lastCompletedEventDay:14}},1).titheDeadline,false);
  storage.set(tithe.ELAPSED_DAYS_KEY,'7'); storage.set('@game:day_index','0');
  storage.set(city.CITY_STATE_KEY,JSON.stringify({activeMerchantContracts:[{id:'herb_bag',dueDay:9}]}));
  const before=JSON.stringify([...storage]);
  const loaded=await cal.loadCalendarData();
  cal.calendarDay(loaded,2);
  assert.equal(JSON.stringify([...storage]),before,'Calendar must not advance days, roll trades, deliver rewards or expire quests');
  console.log('Calendar passed: day count, weekdays, eight-day window, known visitors, deadlines and read-only loading.');
})().catch(error=>{console.error(error);process.exitCode=1;});