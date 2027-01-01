'use strict';
// Before/after snapshots: only explicitly requested, allowlisted diagnostic values in private UI preferences.
const SNAPSHOT_KEY = 'snapshotLabV1';
const snapshotText = (en, ur) => S.lang === 'ur' ? ur : en;
const snapshotMissing = () => snapshotText('Unavailable', 'Dastiyab nahi');
const snapshotInt = (v, min, max) => Number.isSafeInteger(v) && v >= min && v <= max ? v : null;
const snapshotMatch = (v, re) => typeof v === 'string' && v.length <= 64 && re.test(v) ? v : null;
const snapshotFlag = v => typeof v === 'boolean' ? v : null;
const snapshotKernel = v => typeof v === 'string' ? ((/^\d{1,3}(?:\.\d{1,6}){1,3}/.exec(v) || [])[0] || null) : null;
// Preserve ordinary public build identifiers or a recognized ROM family/version, not arbitrary custom label tails.
function snapshotBuild(v) {
  if (typeof v !== 'string' || v.length > 128) return null;
  const aosp = snapshotMatch(v, /^[A-Z0-9]{3,6}\.\d{6}\.\d{3}(?:\.[A-Z0-9]{1,5}){0,2}$/i);
  if (aosp) return aosp;
  const stock = snapshotMatch(v, /^V\d{1,3}[A-Z]\d{0,3}(?:-[A-Z0-9]{2,5})?$/i);
  if (stock) return stock;
  const rom = /^(lineage(?:os)?|crdroid|aosp|pixelos|pixelexperience|evolution(?:\s*x)?|thunder\s*os|lunaris)[\s_-]*(\d{1,3}(?:\.\d{1,3}){0,3})(?:$|[\s_-])/i.exec(v);
  return rom ? rom[1] + ' ' + rom[2] : null;
}
const snapshotLabel = (v, fallback) => {
  const s = typeof v === 'string' ? v.trim().replace(/[<>&"'\u0000-\u001f\u007f]/g, '').trim().slice(0, 32) : '';
  return s || fallback;
};
const snapshotFormatBytes = n => n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KiB' : n < 1073741824 ? (n / 1048576).toFixed(1) + ' MiB' : (n / 1073741824).toFixed(2) + ' GiB';
const snapshotSigned = (n, f) => (n > 0 ? '+' : n < 0 ? '−' : '') + f(Math.abs(n));
const snapshotState = n => (typeof labThermal === 'function' ? labThermal(n) : String(n));
const snapshotBatteryState = n => (typeof labStatus === 'function' ? labStatus(n) : String(n));
const snapshotBatteryHealth = n => (typeof labHealth === 'function' ? labHealth(n) : String(n));
const snapshotYesNo = v => v ? snapshotText('Yes', 'Haan') : snapshotText('No', 'Nahi');
const snapshotScalar = (n, divis, dec, unit) => (n / divis).toFixed(dec) + unit;
const SNAPSHOT_FIELDS = [
  { key: 'model', group: 0, en: 'Reported model', ur: 'Phone ka model', get: d => d.model, valid: v => snapshotMatch(v, /^(?:LM[- ]?V600[A-Z0-9]{0,8}|LG[- ]?V60(?: THINQ(?: 5G)?)?|L-51A)$/i) },
  { key: 'android', group: 0, en: 'Android version', ur: 'Android version', get: d => d.android, valid: v => snapshotMatch(v, /^\d{1,3}(?:\.\d{1,3}){0,2}$/) },
  { key: 'build', group: 0, en: 'Recognized Android build / ROM version', ur: 'Pehchana gaya Android build / ROM version', get: d => d.build, valid: snapshotBuild },
  { key: 'patch', group: 0, en: 'Security patch', ur: 'Security patch', get: d => d.patch, valid: v => snapshotMatch(v, /^\d{4}-\d{2}-\d{2}$/) },
  { key: 'kernel', group: 0, en: 'Kernel numeric version', ur: 'Kernel numeric version', get: d => d.kernel, valid: snapshotKernel },
  { key: 'percent', group: 1, en: 'Battery level', ur: 'Battery charge', get: d => (d.battery || {}).percent, valid: v => snapshotInt(v, 0, 100), format: n => n + '%', delta: n => snapshotSigned(n, a => a + ' pp') },
  { key: 'tempDeciC', group: 1, en: 'Battery temperature', ur: 'Battery temperature', get: d => (d.battery || {}).tempDeciC, valid: v => snapshotInt(v, -500, 1500), format: n => snapshotScalar(n, 10, 1, ' °C'), delta: n => snapshotSigned(n, a => snapshotScalar(a, 10, 1, ' °C')) },
  { key: 'voltageMv', group: 1, en: 'Battery voltage', ur: 'Battery voltage', get: d => (d.battery || {}).voltageMv, valid: v => snapshotInt(v, 1000, 10000), format: n => snapshotScalar(n, 1000, 3, ' V'), delta: n => snapshotSigned(n, a => a + ' mV') },
  { key: 'currentUa', group: 1, en: 'Battery current', ur: 'Battery current', get: d => (d.battery || {}).currentUa, valid: v => snapshotInt(v, -20000000, 20000000), format: n => snapshotScalar(n, 1000, 1, ' mA'), delta: n => snapshotSigned(n, a => snapshotScalar(a, 1000, 1, ' mA')) },
  { key: 'chargeUah', group: 1, en: 'Remaining charge counter', ur: 'Baqi charge counter', get: d => (d.battery || {}).chargeUah, valid: v => snapshotInt(v, 1, 50000000), format: n => snapshotScalar(n, 1000, 1, ' mAh'), delta: n => snapshotSigned(n, a => snapshotScalar(a, 1000, 1, ' mAh')) },
  { key: 'status', group: 1, en: 'Android battery status', ur: 'Android battery status', get: d => (d.battery || {}).status, valid: v => snapshotInt(v, 2, 5), format: snapshotBatteryState },
  { key: 'health', group: 1, en: 'Android battery condition', ur: 'Android battery ki halat', get: d => (d.battery || {}).health, valid: v => snapshotInt(v, 2, 7), format: snapshotBatteryHealth },
  { key: 'ramFree', group: 2, en: 'Available RAM', ur: 'Khali RAM', get: d => (d.performance || {}).ramFree, valid: v => snapshotInt(v, 0, 2 ** 40), format: snapshotFormatBytes, delta: n => snapshotSigned(n, snapshotFormatBytes) },
  { key: 'ramSize', group: 2, en: 'Total RAM', ur: 'Total RAM', get: d => (d.performance || {}).ramSize, valid: v => snapshotInt(v, 1, 2 ** 40), format: snapshotFormatBytes, delta: n => snapshotSigned(n, snapshotFormatBytes) },
  { key: 'diskFree', group: 2, en: 'Available storage', ur: 'Khali storage', get: d => (d.performance || {}).diskFree, valid: v => snapshotInt(v, 0, 2 ** 50), format: snapshotFormatBytes, delta: n => snapshotSigned(n, snapshotFormatBytes) },
  { key: 'diskSize', group: 2, en: 'Total storage', ur: 'Total storage', get: d => (d.performance || {}).diskSize, valid: v => snapshotInt(v, 1, 2 ** 50), format: snapshotFormatBytes, delta: n => snapshotSigned(n, snapshotFormatBytes) },
  { key: 'thermalStatus', group: 2, en: 'Thermal stress', ur: 'Garmi ka status', get: d => (d.performance || {}).thermalStatus, valid: v => snapshotInt(v, 0, 6), format: snapshotState },
  { key: 'lowMemory', group: 2, en: 'Low-memory warning', ur: 'Kam RAM warning', get: d => (d.performance || {}).lowMemory, valid: snapshotFlag, format: snapshotYesNo },
  { key: 'cpuCores', group: 2, en: 'Processor cores available to app', ur: 'App ko dastiyab processor cores', get: d => (d.performance || {}).cpuCores, valid: v => snapshotInt(v, 1, 256), delta: n => snapshotSigned(n, String) },
  { key: 'cellBars', group: 3, en: 'Cell signal level', ur: 'Cell signal level', get: d => (d.network || {}).cellBars, valid: v => snapshotInt(v, 0, 4), format: n => n + ' / 4', delta: n => snapshotSigned(n, String) },
  { key: 'connected', group: 3, en: 'Network connected', ur: 'Network connected', get: d => (d.network || {}).connected, valid: snapshotFlag, format: snapshotYesNo }
];
function snapshotMetrics(d, flat) {
  const out = {};
  const v = d && typeof d === 'object' && !Array.isArray(d) ? d : {};
  for (const f of SNAPSHOT_FIELDS) {
    const value = f.valid(flat ? v[f.key] : f.get(v));
    if (value !== null) out[f.key] = value;
  }
  // Reject inconsistent memory totals instead of displaying misleading free-space changes.
  if (out.ramFree > out.ramSize) delete out.ramFree;
  if (out.diskFree > out.diskSize) delete out.diskFree;
  return out;
}
function snapshotStoredRecord(o) {
  if (!o || typeof o !== 'object' || !Number.isSafeInteger(o.time) || o.time < 1 || o.time > 8640000000000000) return null;
  const values = snapshotMetrics(o.values, true);
  if (!Object.keys(values).length) return null;
  return { time: o.time, label: snapshotLabel(o.label, 'Snapshot'), values };
}
function snapshotStored(raw) {
  const empty = { v: 1, before: null, after: null };
  if (typeof raw !== 'string' || raw.length > 4096) return empty;
  try {
    const o = JSON.parse(raw);
    if (!o || o.v !== 1) return empty;
    return { v: 1, before: snapshotStoredRecord(o.before), after: snapshotStoredRecord(o.after) };
  } catch (_) { return empty; }
}
function snapshotFormat(f, v) {
  return v === undefined || v === null ? snapshotMissing() : f.format ? f.format(v) : String(v);
}
function snapshotDifference(f, a, b) {
  if (a === undefined || a === null || b === undefined || b === null) return snapshotMissing();
  if (a === b) return snapshotText('No change', 'Tabdeeli nahi');
  if (f.delta && typeof a === 'number' && typeof b === 'number') return f.delta(b - a);
  return snapshotText('Changed', 'Tabdeel');
}

function snapshotLabTile() {
  return act('compare', snapshotText('Before & After', 'Before aur After'), snapshotText('Capture and compare device readings', 'Phone readings capture aur compare'), 'snapshotLabOpen');
}
let snapshotLabBusy = false;
function snapshotLabOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('snapshotLab')) return featureOff();
  if (snapshotLabBusy) return toast(h(snapshotText('Snapshot operation in progress', 'Snapshot ka kaam chal raha hai')));
  const saved = snapshotStored(S.env && S.env.set && S.env.set[SNAPSHOT_KEY]);
  const slotTitle = k => k === 'before' ? snapshotText('Before', 'Pehle') : snapshotText('After', 'Baad');
  const o = { saved, labels: { before: saved.before ? saved.before.label : slotTitle('before'), after: saved.after ? saved.after.label : slotTitle('after') }, pending: null, busy: false, err: '' };
  const redraw = () => { if (sheet && sheet.snapshotLab === o) drawSheet(); };
  const readLabels = () => {
    for (const k of ['before', 'after']) {
      const input = document.getElementById('snapshot-name-' + k);
      if (input) o.labels[k] = snapshotLabel(input.value, slotTitle(k));
    }
  };
  const persist = async next => {
    const value = next.before || next.after ? JSON.stringify(next) : '';
    if (value.length > 4096) throw new Error('Snapshot too large');
    await call('set', { key: SNAPSHOT_KEY, value });
    if (S.env && S.env.set) S.env.set[SNAPSHOT_KEY] = value;
    o.saved = next;
  };
  o.perform = async (action, slot) => {
    if (o.busy || snapshotLabBusy) return;
    if (typeof featureEnabled === 'function' && !featureEnabled('snapshotLab')) return featureOff();
    const next = { ...o.saved };
    o.pending = null; o.busy = true; snapshotLabBusy = true; o.err = '';
    redraw();
    try {
      if (action === 'capture') {
        const data = await call('deviceLab');
        const values = snapshotMetrics(data, false);
        if (!Object.keys(values).length) throw new Error('No supported readings were returned');
        next[slot] = { time: Date.now(), label: snapshotLabel(o.labels[slot], slotTitle(slot)), values };
      } else if (action === 'clear') {
        if (slot === 'both') { next.before = null; next.after = null; }
        else next[slot] = null;
      } else return;
      await persist(next);
      if (action === 'capture') toast(h(snapshotText('Snapshot saved locally', 'Snapshot phone mein save ho gaya')));
      else {
        if (slot === 'both') { o.labels.before = slotTitle('before'); o.labels.after = slotTitle('after'); }
        else o.labels[slot] = slotTitle(slot);
        toast(h(snapshotText('Saved snapshot cleared', 'Saved snapshot hata diya')));
      }
    } catch (e) {
      o.err = e && e.code && typeof errText === 'function' ? errText(e) : h(snapshotText('Could not complete snapshot operation. Existing snapshots kept.', 'Snapshot ka kaam nahi hua. Purane snapshots mehfooz hain.'));
    } finally { o.busy = false; snapshotLabBusy = false; redraw(); }
  };
  o.request = (action, slot) => {
    if (o.busy || snapshotLabBusy) return;
    readLabels(); o.err = '';
    if (action === 'capture' && !o.saved[slot]) return o.perform(action, slot);
    if (action === 'clear' && slot !== 'both' && !o.saved[slot]) return;
    if (action === 'clear' && slot === 'both' && !o.saved.before && !o.saved.after) return;
    o.pending = { action, slot }; redraw();
  };
  const slotCard = k => {
    const rec = o.saved[k];
    const action = btn(h(rec ? snapshotText('Replace snapshot', 'Snapshot badlein') : snapshotText('Capture ' + slotTitle(k), slotTitle(k) + ' capture karein')), 'snapshotCapture', { arg: k, icon: 'save', cls: 'main', off: o.busy || !!o.pending });
    return '<section class="gl pad" style="margin:12px 0"><h3>' + h(slotTitle(k)) + '</h3>'
      + (rec ? '<p class="soft small" style="margin-top:5px;overflow-wrap:anywhere">' + h(rec.label) + ' · ' + h(when(rec.time)) + '</p>' : '<p class="soft small" style="margin-top:5px">' + h(snapshotText('Not captured yet', 'Abhi capture nahi hua')) + '</p>')
      + '<label for="snapshot-name-' + k + '" style="display:block;margin:12px 0 4px">' + h(snapshotText('Snapshot name', 'Snapshot ka naam')) + '</label>'
      + '<input id="snapshot-name-' + k + '" type="text" maxlength="32" autocomplete="off" spellcheck="false" value="' + h(o.labels[k]) + '"' + (o.busy || o.pending ? ' disabled' : '') + '>'
      + '<div class="btns' + (rec ? ' two' : '') + '">' + action + (rec ? btn(h(snapshotText('Clear', 'Hata dein')), 'snapshotClear', { arg: k, icon: 'trash', off: o.busy || !!o.pending }) : '') + '</div></section>';
  };
  const groups = [[snapshotText('Software & model', 'Software aur model')], [snapshotText('Battery & charging', 'Battery aur charging')], [snapshotText('Memory & thermal', 'Memory aur garmi')], [snapshotText('Network summary', 'Network summary')]];
  const compare = () => {
    const a = o.saved.before && o.saved.before.values, b = o.saved.after && o.saved.after.values;
    if (!a && !b) return '';
    return '<h3 style="margin:16px 0 4px">' + h(snapshotText('Captured readings', 'Capture ki gayi readings')) + '</h3>'
      + '<p class="soft small">' + h(a && b ? snapshotText('Differences are After − Before. pp means percentage points. Values vary with workload, charging and connection; no cause or improvement is inferred.', 'Farq After − Before hai. pp percentage points hain. Readings workload, charging aur connection se badalti hain; wajah ya behtari ka andaza nahi lagaya gaya.') : snapshotText('Capture both snapshots to see differences.', 'Farq ke liye dono snapshots capture karein.')) + '</p>'
      + (o.saved.before && o.saved.after && (o.saved.after.time < o.saved.before.time) ? note('alert', '', h(snapshotText('After was captured earlier than Before. Check your snapshot order.', 'After pehle capture hua tha. Snapshots ki tarteeb check karein.')), '', true) : '')
      + groups.map((g, i) => '<section class="gl pad" style="margin:12px 0"><h3 style="margin-bottom:10px">' + h(g[0]) + '</h3>'
        + SNAPSHOT_FIELDS.filter(f => f.group === i).map(f => {
          const av = a ? a[f.key] : undefined, bv = b ? b[f.key] : undefined;
          return '<div style="padding:9px 0;overflow-wrap:anywhere"><b>' + h(S.lang === 'ur' ? f.ur : f.en) + '</b>'
            + '<dl class="facts sure" style="margin:4px 0"><dt>' + h(slotTitle('before')) + '</dt><dd>' + h(a ? snapshotFormat(f, av) : '—') + '</dd>'
            + '<dt>' + h(slotTitle('after')) + '</dt><dd>' + h(b ? snapshotFormat(f, bv) : '—') + '</dd>'
            + (a && b ? '<dt>' + h(snapshotText('Difference', 'Farq')) + '</dt><dd>' + h(snapshotDifference(f, av, bv)) + '</dd>' : '')
            + '</dl></div>';
        }).join('<hr>') + '</section>').join('');
  };
  const render = () => {
    const p = o.pending;
    return '<p class="soft">' + h(snapshotText('Capture one local snapshot before a change and one after. Nothing runs automatically. Only selected readings are stored on this phone; no logs, serials, IMEI, network IDs or private device labels. Avoid personal details in snapshot names.', 'Tabdeeli se pehle aur baad ek local snapshot capture karein. Kuch automatic nahi chalta. Sirf selected readings is phone mein rehti hain; logs, serial, IMEI, network IDs ya private device labels nahi. Snapshot ke naam mein personal maloomat na likhein.')) + '</p>'
      + '<p class="soft small" style="margin-top:8px">' + h(snapshotText('Unrecognized build labels are omitted. Clearing app data or a clean install can remove snapshots.', 'Unknown build labels hide kiye gaye hain. App data clear ya clean install se snapshots hat sakte hain.')) + '</p>'
      + (o.err ? note('alert', '', o.err, '', true) : '') + (o.busy ? '<div class="busy" role="status">' + h(snapshotText('Working…', 'Kaam ho raha hai…')) + '</div>' : '')
      + slotCard('before') + slotCard('after')
      + (p ? note('alert', h(p.action === 'capture' ? snapshotText('Replace saved snapshot?', 'Saved snapshot badalna hai?') : snapshotText('Clear saved snapshot?', 'Saved snapshot hatana hai?')), h(p.slot === 'both' ? snapshotText('Both saved snapshots will be removed.', 'Dono saved snapshots hata diye jayenge.') : slotTitle(p.slot) + ': ' + (o.saved[p.slot] ? o.saved[p.slot].label : '')), '<div class="btns two">' + btn(h(snapshotText('Cancel', 'Cancel')), 'snapshotCancel') + btn(h(snapshotText('Confirm', 'Confirm')), 'snapshotConfirm', { cls: 'main', icon: 'check', off: o.busy }) + '</div>', true) : '')
      + compare() + '<div class="btns two">' + btn(h(snapshotText('Clear both', 'Dono hata dein')), 'snapshotClear', { arg: 'both', icon: 'trash', off: o.busy || !!o.pending || (!o.saved.before && !o.saved.after) }) + btn(t('close'), 'closeSheet') + '</div>';
  };
  openSheet(() => snapshotText('Before & After Comparison', 'Before aur After Comparison'), render, { snapshotLab: o, still: true });
}
Object.assign(DO, {
  snapshotLabOpen() { snapshotLabOpen(); },
  snapshotCapture(slot) { if (sheet && sheet.snapshotLab && ['before', 'after'].includes(slot)) sheet.snapshotLab.request('capture', slot); },
  snapshotClear(slot) { if (sheet && sheet.snapshotLab && ['before', 'after', 'both'].includes(slot)) sheet.snapshotLab.request('clear', slot); },
  snapshotCancel() { if (sheet && sheet.snapshotLab && !sheet.snapshotLab.busy) { sheet.snapshotLab.pending = null; drawSheet(); } },
  snapshotConfirm() { if (sheet && sheet.snapshotLab && sheet.snapshotLab.pending) { const o = sheet.snapshotLab, p = o.pending; o.perform(p.action, p.slot); } }
});
