const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ts = require('typescript');
const root = path.resolve(__dirname, '..');
function load(relative) {
 const filename=path.join(root,relative);
 const module={exports:{}};
 const code=ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 new Function('require','module','exports',code)(id=>{
  if(id.endsWith('.png')) { const asset=path.resolve(path.dirname(filename),id); assert.ok(fs.existsSync(asset),asset); return asset; }
  throw Error(id);
 },module,module.exports);
 return module.exports;
}
const avatars=load('src/game/player-avatar.ts');
const dialogs=load('src/assets/dialog-character-assets.ts');
for(const mood of ['normal','laugh','sad','sick','tired']){
 for(const level of [1,24,25,26,100]){
  assert.equal(avatars.getPlayerAvatarSource(1,mood,level).endsWith('_lv25.png'),level>=25);
  assert.equal(dialogs.getPlayerDialogCharacter(1,mood,'fallback',level).endsWith('_lv25.png'),level>=25);

 }
 assert.equal(avatars.getPlayerAvatarSource(1,mood),avatars.PLAYER_AVATARS[1][mood]);
}
for(const [stamina,mood] of [[0,'sick'],[9,'sick'],[10,'tired'],[29,'tired'],[30,'sad'],[59,'sad'],[60,'normal'],[89,'normal'],[90,'laugh'],[100,'laugh']]){
 for(const level of [24,25]) assert.equal(avatars.getPlayerAvatarForStamina(1,stamina,level),avatars.getPlayerAvatarSource(1,mood,level));
}
assert.equal(avatars.getPlayerAvatarSource(1,'normal',1),avatars.PLAYER_AVATARS[1].normal,'New low-level runs return to original variant');
console.log('Avatar level tests passed: all ten assets, level 24/25 boundary, every expression, stamina thresholds, other avatars and low-level fallback.');

assert.ok(avatars.PLAYER_AVATAR_IDS.includes(4));
assert.equal(avatars.normalizePlayerAvatarId('4'),4);
assert.equal(avatars.normalizePlayerAvatarId('999'),1);
for(const mood of ['normal','laugh','sad','sick','tired']) {
 for(const level of [1,24,25,100]) {
  const portrait=avatars.getPlayerAvatarSource(4,mood,level);
  const dialog=dialogs.getPlayerDialogCharacter(4,mood,'fallback',level);
  assert.ok(portrait.includes('avatar4_'));
  assert.ok(dialog.includes('dialogue_avatar4_'));
  assert.equal(portrait.endsWith('_lv25.png'),level>=25);
  assert.equal(dialog.endsWith('_lv25.png'),level>=25);
  const png=fs.readFileSync(dialog);
  assert.equal(png.readUInt32BE(20),1000);
  assert.equal(png.readUInt32BE(16),667);
 }
}
for(const [stamina,mood] of [[0,'sick'],[10,'tired'],[30,'sad'],[60,'normal'],[90,'laugh']]) {
 for(const level of [24,25]) assert.equal(avatars.getPlayerAvatarForStamina(4,stamina,level),avatars.getPlayerAvatarSource(4,mood,level));
}
console.log('Avatar 4 passed: selectable ID, saved ID normalization, all expressions, level 25 switch and ten dialog images at 667 x 1000.');

assert.ok(avatars.PLAYER_AVATAR_IDS.includes(3));
assert.equal(avatars.normalizePlayerAvatarId('3'),3);
assert.equal(avatars.normalizePlayerAvatarId('999'),1);
for(const mood of ['normal','laugh','sad','sick','tired']) {
 for(const level of [1,24,25,100]) {
  const portrait=avatars.getPlayerAvatarSource(3,mood,level);
  const dialog=dialogs.getPlayerDialogCharacter(3,mood,'fallback',level);
  assert.ok(portrait.includes('avatar3_'));
  assert.ok(dialog.includes('dialogue_avatar3_'));
  assert.equal(portrait.endsWith('_lv25.png'),level>=25);
  assert.equal(dialog.endsWith('_lv25.png'),level>=25);
  const png=fs.readFileSync(dialog);
  assert.equal(png.readUInt32BE(20),1000);
  assert.equal(png.readUInt32BE(16),667);
 }
}
for(const [stamina,mood] of [[0,'sick'],[10,'tired'],[30,'sad'],[60,'normal'],[90,'laugh']]) {
 for(const level of [24,25]) assert.equal(avatars.getPlayerAvatarForStamina(3,stamina,level),avatars.getPlayerAvatarSource(3,mood,level));
}
console.log('Avatar 3 passed: selectable ID, saved ID normalization, all expressions, level 25 switch and ten dialog images at 667 x 1000.');

assert.ok(avatars.PLAYER_AVATAR_IDS.includes(2));
assert.equal(avatars.normalizePlayerAvatarId('2'),2);
assert.equal(avatars.normalizePlayerAvatarId('999'),1);
for(const mood of ['normal','laugh','sad','sick','tired']) {
 for(const level of [1,24,25,100]) {
  const portrait=avatars.getPlayerAvatarSource(2,mood,level);
  const dialog=dialogs.getPlayerDialogCharacter(2,mood,'fallback',level);
  assert.ok(portrait.includes('avatar2_'));
  assert.ok(dialog.includes('dialogue_avatar2_'));
  assert.equal(portrait.endsWith('_lv25.png'),level>=25);
  assert.equal(dialog.endsWith('_lv25.png'),level>=25);
  const png=fs.readFileSync(dialog);
  assert.equal(png.readUInt32BE(20),1000);
  assert.equal(png.readUInt32BE(16),667);
 }
}
for(const [stamina,mood] of [[0,'sick'],[10,'tired'],[30,'sad'],[60,'normal'],[90,'laugh']]) {
 for(const level of [24,25]) assert.equal(avatars.getPlayerAvatarForStamina(2,stamina,level),avatars.getPlayerAvatarSource(2,mood,level));
}
console.log('Avatar 2 passed: selectable ID, saved ID normalization, all expressions, level 25 switch and ten dialog images at 667 x 1000.');

const death=load('src/assets/death-avatar-assets.ts');
for(const id of [1,2,3,4]) for(const level of [1,24,25,26,100]) {
 const asset=death.getDeathAvatarSource(id,level);
 assert.equal(path.basename(asset),'death_avatar'+id+(level>=25?'_lvl25':'')+'.png');
 const png=fs.readFileSync(asset);
 assert.equal(png.readUInt32BE(16),1024);
 assert.equal(png.readUInt32BE(20),1536);
}
console.log('Death avatars passed: all four avatars, image dimensions, level 24/25 boundary and higher levels.');
