const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Run the screen's actual orchestration with a queued animation bridge.
const source = fs.readFileSync(path.join(__dirname, '../src/KitchenScreenBase.tsx'), 'utf8');
const ast = ts.createSourceFile('KitchenScreenBase.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
const names = ['completeCraftOutput', 'landCraftOutput', 'flyNextCraftOutput', 'startCraftOutputFlight'];
const functions = new Map();
function visit(node) {
  if (ts.isFunctionDeclaration(node) && names.includes(node.name?.text)) functions.set(node.name.text, node.getText(ast));
  ts.forEachChild(node, visit);
}
visit(ast);
assert.equal(functions.size, names.length);
const code = ts.transpileModule([...functions.values()].join('\n'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText;
function harness(measured = true) {
  const ref = current => ({current});
  const callbacks = [], saved = [], finished = [];
  const state = {
    craftFlightBatchRef: ref(0), craftFlightOutputs: ref([]), craftFlightTargetSlots: ref([]),
    craftFlightTable: ref([]), craftOutputFlightActiveRef: ref(false), tableItemsRef: ref([]),
    craftResultSlotRef: ref({}), tableSlotRefs: ref(Array(8).fill({})),
    soupVis: {value:0}, soupX:{value:0}, soupY:{value:0}, soupScale:{value:0}, soupFlySize:{value:0},
    FLY_MS: 200, KITCHEN_TABLE_KEY:'table', layouts: {current:{tableSlots:Array(8).fill({})}},
    withTiming(value, options, callback) { if(callback) callbacks.push(callback); return value; },
    runOnJS: fn => fn,
    requestAnimationFrame: fn => callbacks.push(fn),
    measureCenterInRoot: (view, fallback, fn) => fn(measured ? {x:1,y:2,w:40} : null),
    setFlyingItemId(id) { state.flying = id; },
    setTableItems(table) { state.visible = table; }, setCraftResult() {},
    AsyncStorage: {setItem: async (key, value) => saved.push(JSON.parse(value))},
    finishCraft(tutorial, table) {
      state.craftOutputFlightActiveRef.current = false;
      state.tableItemsRef.current = table;
      state.visible = table;
      finished.push(table);
    },
  };
  const api = new Function(...Object.keys(state), code + '\nreturn {startCraftOutputFlight,landCraftOutput,completeCraftOutput};')(...Object.values(state));
  return {state, api, saved, finished, callbacks, flush() {
    let count=0;
    while(callbacks.length) { assert.ok(count++<100); callbacks.shift()(true); }
  }};
}
const item = (id, quantity=1) => ({id, itemType:id, name:id, quantity});
for (const measured of [true,false]) {
  for (const [first,second] of [['soup_potato','soup_herb'],['soup_herb','soup_potato']]) {
    const h=harness(measured);
    h.api.startCraftOutputFlight([item(first)],[0],Array(8).fill(null),false); h.flush();
    const table=h.state.visible.slice();
    h.api.startCraftOutputFlight([item(second,3),item('bucket')],[1,2],table,false);
    // Every product is persisted before any animation finishes.
    assert.equal(h.saved.at(-1)[1].id,second);
    assert.equal(h.saved.at(-1)[2].id,'bucket');
    // Late callbacks from an older batch must not overwrite the current craft.
    h.api.landCraftOutput(0,false,1); h.api.completeCraftOutput(0,false,1);
    h.flush();
    assert.deepEqual(h.state.visible.slice(0,3).map(x=>x.id),[first,second,'bucket']);
    assert.equal(h.state.visible[1].quantity,3);
    assert.equal(h.finished.length,2);
    assert.deepEqual(h.state.visible,h.saved.at(-1));
  }
}
const h=harness();
h.api.startCraftOutputFlight([item('soup_herb')],[0],Array(8).fill(null),false);
h.state.craftFlightBatchRef.current++; h.state.craftOutputFlightActiveRef.current=false; h.flush();
assert.equal(h.finished.length,0);
assert.equal(h.saved.at(-1)[0].id,'soup_herb');
console.log('Cooking animation regression passed: recipe switches, multiple outputs, late callbacks, missing layout and unmount.');
