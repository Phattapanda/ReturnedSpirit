const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');

// Exercise the viewport's real responder callbacks without a native device.
let handlers, position, cleanup;
const locks = [];
const react = {
  createElement: (type, props, ...children) => ({ type, props, children }),
  useRef: current => ({ current }),
  useMemo: fn => fn(),
  useEffect: fn => { cleanup = fn(); },
};
const native = {
  View: 'View',
  Animated: {
    View: 'AnimatedView',
    ValueXY: class {
      setValue(value) { position = value; }
      getTranslateTransform() { return []; }
    },
  },
  PanResponder: { create(value) { handlers = value; return { panHandlers: {} }; } },
};
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/components/mine-viewport.tsx'), 'utf8'), {
  compilerOptions: { jsx: ts.JsxEmit.React, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
const mod = { exports: {} };
new Function('require', 'module', 'exports', code)(name => {
  if (name === 'react') return react;
  if (name === 'react-native') return native;
  throw new Error(name);
}, mod, mod.exports);
const view = mod.exports.MineViewport({ children: null, viewportSize: 300, gridWidth: 420, margin: 60, onDragging: value => locks.push(value) });
const touch = count => ({ nativeEvent: { touches: Array(count).fill({}) } });
const gesture = (dx, dy, count = 1) => ({ dx, dy, numberActiveTouches: count });

assert.equal(handlers.onStartShouldSetPanResponderCapture(touch(1)), false, 'single tap remains available to tiles');
assert.equal(locks.at(-1), true, 'page scrolling locks before motion, even on empty tiles/gaps');
assert.equal(handlers.onMoveShouldSetPanResponderCapture(null, gesture(3, 2)), false);
assert.equal(handlers.onMoveShouldSetPanResponderCapture(null, gesture(0, 20)), true);
handlers.onPanResponderGrant();
handlers.onPanResponderMove(null, gesture(30, -40));
assert.deepEqual(position, { x: 30, y: -40 });
handlers.onPanResponderRelease();
assert.equal(locks.at(-1), false);

assert.equal(handlers.onStartShouldSetPanResponderCapture(touch(2)), true, 'second finger cancels tile press');
assert.equal(handlers.onMoveShouldSetPanResponderCapture(null, gesture(0, 0, 2)), true);
handlers.onPanResponderGrant();
handlers.onPanResponderMove(null, gesture(15, 20, 2));
assert.deepEqual(position, { x: 45, y: -20 }, 'two-finger pan continues from prior position');
handlers.onPanResponderMove(null, gesture(999, -999, 2));
assert.deepEqual(position, { x: 120, y: -120 }, 'movement stays inside the bounds');
view.props.onTouchEnd(touch(1));
assert.equal(locks.at(-1), true, 'lifting one finger keeps page scrolling locked');
view.props.onTouchEnd(touch(0));
assert.equal(locks.at(-1), false);
handlers.onStartShouldSetPanResponderCapture(touch(1));
view.props.onTouchCancel();
assert.equal(locks.at(-1), false);
handlers.onPanResponderTerminate();
assert.equal(locks.at(-1), false);
cleanup();
assert.equal(locks.at(-1), false);
console.log('Mine gestures passed: taps, one/two-finger drag, scroll locking, bounds and cancellation.');
