// Before & After: explicit capture, bounded private persistence, real deltas and safe clear.
const fs = require('fs'), vm = require('vm'), assert = require('assert'), path = require('path');
const wait = () => new Promise(r => setTimeout(r, 15));
const names = {}, calls = [];
const before = { model: 'LM-V600TM', android: '14', build: 'UP1A.231005.007', patch: '2025-01-01', kernel: '4.19.325-user@example.com',
  battery: { percent: 70, tempDeciC: 314, voltageMv: 4123, currentUa: -234500, chargeUah: 3500000, status: 3, health: 2, imei: '123456789012345' },
  performance: { ramFree: 4 * 2 ** 30, ramSize: 8 * 2 ** 30, diskFree: 65 * 2 ** 30, diskSize: 128 * 2 ** 30, thermalStatus: 0, lowMemory: false, cpuCores: 8 },
  network: { cellBars: 4, connected: true, ssid: 'MY-PRIVATE-WIFI', ip: '192.168.1.9', rawLog: 'PRIVATE-LOG' }, serial: 'SERIAL-SECRET' };
const after = { ...before, android: '15', build: 'Private-build-user@example.com', kernel: '6.1.99-auth', battery: { percent: 75, tempDeciC: 333, voltageMv: 4200, currentUa: -300000, status: 2 },
  performance: { ...before.performance, ramFree: 3 * 2 ** 30, thermalStatus: 2, lowMemory: true },
  network: { connected: false } };
let sample = before, saveFails = false, enabled = true;
const ctx = {
  S: { lang: 'en', env: { set: {} } },
  DO: {}, document: { getElementById(id) { return names[id] === undefined ? null : { value: names[id] }; } },
  t: x => x, when: x => 'saved at ' + x,
  h: x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;'),
  act: (i, title, sub, method) => method + ' ' + title,
  btn: (label, method) => label + ' ' + method,
  note: (i, title, text, extra) => title + ' ' + text + ' ' + (extra || ''),
  toast: x => { ctx.message = x; }, openSheet: (title, body, o) => ctx.sheet = { title, body, ...o },
  drawSheet() {}, sheet: null, featureEnabled: () => enabled, featureOff: () => ctx.disabled = true,
  call: async (m, a) => { calls.push([m, a]); if (m === 'deviceLab') return sample; assert.equal(m, 'set'); assert.equal(a.key, 'snapshotLabV1'); if (saveFails) throw { code: 'E_STORAGE' }; return null; },
  errText: () => 'Storage error'
};
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../../assets/ui/snapshot-lab.js'), 'utf8'), ctx);
(async () => {
  // Merely opening the view neither captures nor writes anything.
  ctx.DO.snapshotLabOpen(); assert.equal(calls.length, 0);
  assert(ctx.sheet.title().includes('Before & After'));
  assert(ctx.sheet.body().includes('Not captured yet'));
  names['snapshot-name-before'] = 'Before ROM install';
  ctx.DO.snapshotCapture('before'); await wait();
  assert.equal(calls[0][0], 'deviceLab'); assert.equal(calls[1][0], 'set');
  let saved = JSON.parse(ctx.S.env.set.snapshotLabV1);
  assert.equal(saved.before.label, 'Before ROM install');
  assert.equal(saved.before.values.build, 'UP1A.231005.007');
  assert.equal(saved.before.values.kernel, '4.19.325');
  assert.equal(saved.before.values.thermalStatus, 0);
  assert.equal(saved.before.values.lowMemory, false);
  for (const secret of ['user@example.com', '123456789012345', 'MY-PRIVATE-WIFI', '192.168.1.9', 'PRIVATE-LOG', 'SERIAL-SECRET']) assert(!ctx.S.env.set.snapshotLabV1.includes(secret), secret);
  assert(ctx.S.env.set.snapshotLabV1.length < 4096);
  // Reopen reads persisted values without querying live device status.
  ctx.sheet = null; ctx.DO.snapshotLabOpen();
  assert.equal(calls.length, 2); assert(ctx.sheet.body().includes('Before ROM install'));
  sample = after; names['snapshot-name-after'] = 'After new ROM';
  ctx.DO.snapshotCapture('after'); await wait();
  saved = JSON.parse(ctx.S.env.set.snapshotLabV1);
  assert.equal(saved.after.label, 'After new ROM');
  assert.equal(saved.after.values.build, undefined); // Arbitrary build names are excluded, not fabricated.
  assert.equal(saved.after.values.chargeUah, undefined);
  const body = ctx.sheet.body();
  for (const expected of ['+5 pp', '+1.9 °C', '−1.00 GiB', 'Changed', 'Unavailable', 'After − Before']) assert(body.includes(expected), expected);
  assert(!ctx.S.env.set.snapshotLabV1.includes('Private-build-user'));
  // Replacing an existing snapshot is explicit and cancellable.
  const old = ctx.S.env.set.snapshotLabV1;
  const n = calls.length;
  ctx.DO.snapshotCapture('before'); assert(ctx.sheet.body().includes('Replace saved snapshot?'));
  assert.equal(calls.length, n); ctx.DO.snapshotCancel();
  assert.equal(ctx.S.env.set.snapshotLabV1, old);
  // Replacing with failed local storage keeps existing snapshot values.
  saveFails = true; ctx.DO.snapshotCapture('before'); ctx.DO.snapshotConfirm(); await wait();
  assert.equal(ctx.S.env.set.snapshotLabV1, old);
  assert(ctx.sheet.body().includes('Storage error'));
  saveFails = false; ctx.DO.snapshotClear('both'); assert(ctx.sheet.body().includes('Clear saved snapshot?'));
  ctx.DO.snapshotConfirm(); await wait();
  assert.equal(ctx.S.env.set.snapshotLabV1, '');
  assert(ctx.sheet.body().includes('Not captured yet'));
  // Restricted or corrupted native values never become measurements.
  const sanitized = vm.runInContext('snapshotMetrics({battery:{percent:1000, tempDeciC:-9999}, performance:{ramFree:20,ramSize:10}, build:"safe@example.com", model:"serial123"},false)', ctx);
  assert(!Object.hasOwn(sanitized, 'percent'));
  assert(!Object.hasOwn(sanitized, 'tempDeciC'));
  assert(!Object.hasOwn(sanitized, 'ramFree'));
  assert(!Object.hasOwn(sanitized, 'build'));
  assert(!Object.hasOwn(sanitized, 'model'));
  ctx.S.env.set.snapshotLabV1 = '{corrupt';
  ctx.DO.snapshotLabOpen(); assert(ctx.sheet.body().includes('Not captured yet'));
  ctx.S.lang = 'ur'; assert(ctx.sheet.body().includes('Snapshot ka naam'));
  ctx.sheet = null; enabled = false; ctx.DO.snapshotLabOpen(); assert(ctx.disabled); assert.equal(ctx.sheet, null);
  console.log('Before & After capture, private persistence, delta, missing values, confirmation, failure, clear and Urdu: PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
