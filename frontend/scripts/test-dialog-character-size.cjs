const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require('typescript');
const m = { exports: {} };
const code = ts.transpileModule(fs.readFileSync(path.join(__dirname, '../src/ui/dialog-character-size.ts'), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS },
}).outputText;
new Function('exports', 'module', code)(m.exports, m);
const size = m.exports.getDialogCharacterSize;
for (const ratio of [0.45, 0.56, 0.8, 1]) {
  for (const scale of [0.776, 0.8, 0.9, 0.9785, 1]) {
    const portrait = size(390, 844, scale, ratio);
    assert.deepEqual(size(844, 844, scale, ratio), portrait);
    assert.deepEqual(size(1200, 1000, scale, ratio), portrait);
    for (const [w, h] of [[844, 390], [320, 568]]) {
      const smaller = size(w, h, scale, ratio);
      assert.ok(smaller.width <= portrait.width && smaller.height <= portrait.height);
      assert.ok(Math.abs(smaller.width / smaller.height - ratio) < 1e-10);
    }
  }
}
assert.deepEqual(size(390, 844, 1), size(844, 844, 1));
console.log('Dialog sizes passed: wide windows, rotation, small screens and aspect ratios.');
