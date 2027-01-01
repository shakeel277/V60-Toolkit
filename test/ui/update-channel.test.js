// Focused channel logic/action regression without browser or network.
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');
const stable = { code: 15, version: '5.6', size: 900000, file: 'V60-Toolkit-15.apk', sha256: 'a'.repeat(64) };
const beta = { ...stable, code: 16, version: '5.7', file: 'V60-Toolkit-beta-16.apk', sha256: 'b'.repeat(64), must: true };
const calls = [], errors = [], shown = [];
const env = { code: 14, set: {} }, state = { env, lang: 'en', update: '' };
const data = { update: stable, betaUpdate: beta };
const ctx = vm.createContext({
  S: state, D: () => data, DO: {},
  row: (_ic, title, sub, action) => [title, sub, action].join('|'),
  openSheet: (title, body) => shown.push([title(), body()]), note: (_ic, _t, body) => body, btn: (label) => label, t: k => k,
  draw: () => {}, readCloud: async () => {}, oops: e => errors.push(e), sheet: null, closeSheet: () => { ctx.sheet = null; },
  call: async (method, args) => { calls.push([method, JSON.parse(JSON.stringify(args))]); },
  newer: () => vm.runInContext('updateCandidate(D(), S.env.set, S.env.code)', ctx)
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../../assets/ui/update-channel.js'), 'utf8'), ctx);
const candidate = (d = data, preference, installed = 14) => {
  ctx.input = [d, { updateChannel: preference }, installed];
  return vm.runInContext('updateCandidate(...input)', ctx);
};
(async () => {
  assert.equal(candidate().channel, 'stable');
  assert.equal(candidate(data, 'unknown').channel, 'stable');
  assert.equal(candidate(data, 'beta').channel, 'beta');
  assert.equal(candidate(data, 'beta').must, false);
  assert.equal(candidate(data, 'beta').version, '5.7 (Beta)');
  assert.equal(candidate({ update: stable }, 'beta').channel, 'stable');
  assert.equal(candidate({ update: stable, betaUpdate: { ...beta, code: 15 } }, 'beta').channel, 'stable');
  for (const bad of [{ ...beta, sha256: 'x' }, { ...beta, file: '../bad.apk' }, { ...beta, file: 'bad.apk\n' }, { ...beta, size: 64 * 1024 * 1024 + 1 }, { ...beta, code: '16' }])
    assert.equal(candidate({ update: stable, betaUpdate: bad }, 'beta').channel, 'stable');
  assert.equal(candidate({ betaUpdate: beta }, 'stable'), null);
  assert.equal(candidate(data, 'stable', 16), null);
  assert.equal(candidate(data, 'beta', 16), null);
  await vm.runInContext("DO.updateChannelSet('beta')", ctx);
  assert.equal(env.set.updateChannel, undefined); assert.equal(calls.length, 0);
  assert(shown.at(-1)[0].includes('Join Beta'));
  await vm.runInContext("DO.updateChannelApply('beta')", ctx);
  assert.equal(env.set.updateChannel, 'beta'); assert.deepEqual(calls[0], ['set', { key: 'updateChannel', value: 'beta' }]);
  await vm.runInContext("DO.install()", ctx);
  assert.deepEqual(calls[1], ['install', { code: 16, file: beta.file, sha256: beta.sha256, channel: 'beta' }]);
  await vm.runInContext("DO.updateChannelApply('stable')", ctx);
  await vm.runInContext("DO.install()", ctx);
  assert.deepEqual(calls[3], ['install', { code: 15, file: stable.file, sha256: stable.sha256, channel: 'stable' }]);
  env.code = 16; await vm.runInContext("DO.install()", ctx);
  assert.equal(calls.length, 4); assert.equal(errors.length, 0);
  env.code = 14;
  state.preview = true;
  await vm.runInContext("DO.install()", ctx);
  assert.equal(calls.length, 4, 'preview cannot install an APK');
  state.preview = null;
  ctx.sheet = { updateOffer: { ...stable, channel: 'stable' } };
  data.update = { ...stable, code: 17, file: 'V60-Toolkit-17.apk', sha256: 'c'.repeat(64) };
  await vm.runInContext("DO.install()", ctx);
  assert.equal(calls.length, 4, 'old visible modal cannot install an unseen newer APK');
  assert.equal(ctx.sheet, null); assert.equal(errors.at(-1).code, 'E_BAD_UPDATE');
  ctx.sheet = { updateOffer: { ...data.update, channel: 'stable' } };
  await vm.runInContext("DO.install()", ctx);
  assert.deepEqual(calls[4], ['install', { code: 17, file: data.update.file, sha256: data.update.sha256, channel: 'stable' }]);
  const before = calls.length, previous = ctx.call;
  let release;
  ctx.call = (method, args) => method === 'set' ? new Promise(resolve => { release = () => resolve(previous(method, args)); }) : previous(method, args);
  const firstWrite = vm.runInContext("DO.updateChannelApply('beta')", ctx);
  await vm.runInContext("DO.updateChannelApply('stable')", ctx);
  assert.equal(calls.length, before);
  release(); await firstWrite;
  assert.equal(calls.length, before + 1, 'duplicate selection ignored while settings write is pending');
  assert.equal(env.set.updateChannel, 'beta');
  console.log('Stable/Beta selection, opt-in, fallback, stale-offer pinning, preview and no-downgrade checks passed.');
})().catch(e => { console.error(e); process.exit(1); });
