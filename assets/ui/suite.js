'use strict';
// The 10-feature power-user suite:
// 1) Magisk/KernelSU module manager   6) Custom partition presets
// 2) Live logcat & crash viewer        7) Smart backup reminder (Android/slot change)
// 3) V60-Backup storage cleaner        8) Real-time charging / USB-C monitor
// 4) Local Wi-Fi .v60safe transfer     9) USB cable & mode troubleshooter
// 5) Download/ auto-detect card       10) Multi-phone USB history

const presets = () => { try { return JSON.parse(S.env && S.env.set && S.env.set.presets || '[]'); } catch (e) { return []; } };
const usbHist = () => { try { return JSON.parse(S.env && S.env.set && S.env.set.usbHist || '[]'); } catch (e) { return []; } };

// ---- 7. Smart backup reminder when Android version changed since last backup ----
function osChangeReminder() {
  const last = lastOwn();
  if (!last || !last.android || !S.env || !S.env.android) return '';
  if (String(last.android) === String(S.env.android)) return '';
  return `<div style="margin-top:12px">${note('update', t('os_rem_t'), t('os_rem_s', { a: h(last.android), b: h(S.env.android) }), btn(t('do_backup'), 'go', { cls: 'slim main', arg: 'backup', icon: 'backup' }))}</div>`;
}

// ---- 5. Download/ auto-detect card ----
async function readDownloads() {
  if (!S.env || !S.env.storage || S.dlBusy) return;
  S.dlBusy = true;
  try { S.downloads = await call('downloads'); } catch (e) { S.downloads = []; }
  S.dlBusy = false;
  if (S.page === 'home' && !W) draw();
}
function downloadsCard() {
  if (!S.env || !S.env.storage) return '';
  if (S.downloads === undefined) { later(readDownloads); return ''; }
  const l = S.downloads || [];
  if (!l.length) return '';
  return `<h2>${t('dl_t')}</h2>${rows(l.slice(0, 3).map(x => row('download', h(x.name), `${bytes(x.size)}, ${ago(x.time)}`, 'dlPick', { arg: x.name })).join(''))}`;
}

// ---- 6. Custom Partition Presets ----
function presetsBar(mode) {
  const l = presets().filter(p => p.mode === mode);
  return `<div class="chips" style="margin:10px 0 4px">`
    + l.map((p, i) => `<button class="chip" data-do="prLoad" data-arg="${h(mode + ':' + p.name)}">${h(p.name)}</button>`).join('')
    + `<button class="chip" data-do="prSave" data-arg="${mode}">${icon('add')}${t('pr_save')}</button>`
    + (l.length ? `<button class="chip" data-do="prManage" data-arg="${mode}">${icon('trash')}${t('pr_manage')}</button>` : '')
    + `</div>`;
}

// ---- 1. Magisk / KernelSU Module Manager ----
function modulesSheet(target) {
  const o = { target: target || '', list: null, err: '' };
  openSheet(() => t('md_m_t'), () => {
    if (o.err) return note('alert', '', o.err, '', true) + `<div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
    if (!o.list) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>`;
    if (!o.list.length) return `<p class="soft">${t('md_m_none')}</p><div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
    return `<p class="soft">${t('md_m_s')}</p><div style="margin-top:8px">${o.list.map(m => toggle(!m.disabled, 'kernel', h(m.name), [m.version, m.author, m.removed ? t('md_m_rem') : ''].filter(Boolean).join(' · ') || h(m.id), 'modFlip', m.id)).join('')}</div><div class="btns">${btn(t('nt_again'), 'modReload', { icon: 'update' })}${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
  }, { mod: o });
  const load = async () => { try { o.list = await call('modules', { target: o.target }); } catch (e) { o.err = errText(e); } if (sheet && sheet.mod === o) drawSheet(); };
  o.load = load;
  load();
}

// ---- 2. Live Logcat & Crash Viewer ----
function logcatSheet(target) {
  const o = { target: target || '', mode: 'crash', text: null, err: '' };
  const chip = (k, label) => `<button class="chip" aria-pressed="${o.mode === k}" data-do="lcMode" data-arg="${k}">${t(label)}</button>`;
  openSheet(() => t('lc_t'), () => `<div class="chips" style="margin:2px 0 12px">${chip('crash', 'lc_crash')}${chip('radio', 'lc_radio')}${chip('all', 'lc_all')}</div>`
    + (o.err ? note('alert', '', o.err, '', true) : o.text === null ? `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>` : `<div class="log tmlog" role="log">${h(o.text || t('lc_empty'))}</div>`)
    + `<div class="btns two">${btn(t('copy'), 'lcCopy', { icon: 'copy', off: !o.text })}${btn(t('nt_again'), 'lcLoad', { icon: 'update', cls: 'main' })}</div>`, { lc: o });
  o.load = async () => { o.text = null; o.err = ''; if (sheet && sheet.lc === o) drawSheet(); try { o.text = (await call('logcatView', { target: o.target, mode: o.mode })).text; } catch (e) { o.err = errText(e); } if (sheet && sheet.lc === o) drawSheet(); };
  o.load();
}

// ---- 3. V60-Backup Storage Cleaner ----
function cleanerSheet() {
  const o = { map: null, err: '' };
  const item = (k, ic, label, val, n, cleanable) => row(ic, label, `${bytes(val || 0)} (${n || 0})`, cleanable && val > 0 ? 'clnAsk' : '', { arg: k, end: cleanable && val > 0 ? `<span class="go">${icon('trash')}</span>` : ' ' });
  openSheet(() => t('cln_t'), () => {
    if (o.err) return note('alert', '', o.err, '', true);
    if (!o.map) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>`;
    const m = o.map;
    return `<p class="soft">${t('cln_s', { s: bytes(m.total || 0) })}</p><div style="margin-top:8px">`
      + item('full', 'save', t('cln_full'), m.full, m.fullN, false)
      + item('apps', 'apps', t('bt_apps'), m.apps, m.appsN, false)
      + item('cloud', 'cloud', t('cln_cloud'), m.cloud, m.cloudN, false)
      + item('before', 'history', t('cln_before'), m.before, m.beforeN, true)
      + item('images', 'extract', t('cln_images'), m.images, m.imagesN, true)
      + item('logs', 'logs', t('cln_logs'), m.logs, m.logsN, true)
      + item('files', 'files', t('cln_files'), m.files, m.filesN, true)
      + `</div><p class="soft small" style="margin-top:12px">${t('cln_safe')}</p><div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
  }, { cln: o });
  call('storageMap').then(m => { o.map = m; if (sheet && sheet.cln === o) drawSheet(); }).catch(e => { o.err = errText(e); if (sheet && sheet.cln === o) drawSheet(); });
}

// ---- 4. Local Wi-Fi PC Transfer (.v60safe) ----
function lanSheet() {
  const o = { st: null, err: '' };
  openSheet(() => t('lan_t'), () => {
    if (o.err) return note('alert', '', o.err, '', true);
    const s = o.st;
    if (!s) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>`;
    return `<p class="soft">${t('lan_s')}</p>`
      + (s.on ? note('wifi', t('lan_on'), `<b>${h(s.url)}</b><br>${t('lan_pin')}: <b>${h(s.pin)}</b>`)
        + `<div class="btns two">${btn(t('copy'), 'copy', { icon: 'copy', arg: s.url + '?pin=' + s.pin })}${btn(t('stop'), 'lanStop', { cls: 'red', icon: 'stop' })}</div>`
        : `<div class="btns">${btn(t('lan_start'), 'lanStart', { cls: 'main', icon: 'wifi' })}</div>`)
      + `<p class="soft small" style="margin-top:12px">${t('lan_note')}</p>`;
  }, { lan: o });
  call('lanStatus').then(s => { o.st = s; if (sheet && sheet.lan === o) drawSheet(); }).catch(e => { o.err = errText(e); if (sheet && sheet.lan === o) drawSheet(); });
}

// ---- 8. Real-Time Charging / USB-C Monitor ----
function chargingSheet() {
  const o = { r: null, err: '' };
  const ma = v => { const n = +v; return !n ? t('unknown') : (Math.abs(n) > 10000 ? Math.round(n / 1000) : n) + ' mA'; };
  const mv = v => { const n = +v; return !n ? t('unknown') : (n > 10000 ? (n / 1000000).toFixed(2) : (n / 1000).toFixed(2)) + ' V'; };
  openSheet(() => t('ch_t'), () => {
    if (o.err) return note('alert', '', o.err, '', true);
    const r = o.r;
    if (!r) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>`;
    const tmp = +r.TMP ? (+r.TMP / 10).toFixed(1) + ' °C' : t('unknown');
    return `<p class="soft">${t('ch_s')}</p><div style="margin-top:8px">`
      + row('battery', t('m_battery'), `${h(r.CAP || '?')}% · ${h(r.STS || t('unknown'))}`, '', { end: ' ' })
      + row('flash', t('ch_cur'), ma(r.CUR), '', { end: ' ' })
      + row('cockpit', t('ch_vol'), mv(r.VOL), '', { end: ' ' })
      + row('heat', t('ch_tmp'), tmp, '', { end: ' ' })
      + row('usb', t('ch_usb'), r.USB === '1' ? (r.UTY || t('on')) : t('off'), '', { end: ' ' })
      + `</div><div class="btns">${btn(t('nt_again'), 'chReload', { icon: 'update' })}${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
  }, { ch: o });
  o.load = () => call('charging').then(r => { o.r = r; if (sheet && sheet.ch === o) drawSheet(); }).catch(e => { o.err = errText(e); if (sheet && sheet.ch === o) drawSheet(); });
  o.load();
}

// ---- 9. USB Cable & Mode Troubleshooter ----
function usbDiagSheet() {
  const o = { d: null, err: '' };
  openSheet(() => t('ud_t'), () => {
    if (o.err) return note('alert', '', o.err, '', true);
    const d = o.d;
    if (!d) return `<div class="busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('cm_busy')}</span></div>`;
    const m = modeOf(S.usb), devs = d.devices || [];
    return `<dl class="facts sure"><dt>${t('ud_host')}</dt><dd>${t(d.host ? 'on' : 'off')}</dd><dt>${t('ud_count')}</dt><dd>${d.count}</dd><dt>${t('ud_mode')}</dt><dd>${m ? t('st_' + m) : t('mode_none')}</dd></dl>`
      + (devs.length ? devs.map(x => row('usb', h(x.product || 'USB device'), `VID:${h(x.vid)} PID:${h(x.pid)} · ${x.interfaces} interfaces`, '', { end: ' ' })).join('') : note('alert', '', t('ud_none')))
      + `<div class="btns">${btn(t('nt_again'), 'usbDiagOpen', { icon: 'update' })}${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`;
  }, { ud: o });
  call('usbDiag').then(d => { o.d = d; if (sheet && sheet.ud === o) drawSheet(); }).catch(e => { o.err = errText(e); if (sheet && sheet.ud === o) drawSheet(); });
}

// ---- 10. Multi-Phone USB History ----
function usbHistSheet() {
  const l = usbHist();
  openSheet(() => t('uh_t'), () => (l.length ? l.map(x => row('phone', h(x.model || x.device || t('other_phone')), [x.device, x.state, x.slot ? 'slot ' + x.slot.replace('_', '').toUpperCase() : '', x.unlocked === 'yes' ? t('unlocked') : '', ago(x.time)].filter(Boolean).join(' · '), '', { end: ' ' })).join('') : `<p class="soft">${t('uh_none')}</p>`)
    + `<div class="btns">${l.length ? btn(t('ac_clear'), 'usbHistClear', { cls: 'red' }) : ''}${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`);
}

Object.assign(DO, {
  modulesOpen: () => need(['root'], () => modulesSheet('')),
  modulesOther: () => modulesSheet('usb'),
  modReload() { if (sheet && sheet.mod) sheet.mod.load(); },
  async modFlip(id) {
    const o = sheet.mod, m = o.list.find(x => x.id === id);
    if (!m) return;
    try { m.disabled = (await call('moduleToggle', { target: o.target, id, disable: !m.disabled })).disabled; toast(t(m.disabled ? 'md_m_off' : 'md_m_on')); drawSheet(); } catch (e) { oops(e); }
  },
  logcatOpen: () => need(['shell'], () => logcatSheet('')),
  logcatOther: () => logcatSheet('usb'),
  lcMode(k) { sheet.lc.mode = k; sheet.lc.load(); },
  lcLoad() { sheet.lc.load(); },
  lcCopy() { if (sheet.lc.text) DO.copy(sheet.lc.text); },
  cleanerOpen: () => need(['files'], cleanerSheet),
  clnAsk(k) { confirmSheet(() => t('cln_t'), () => t('cln_q', { k: t('cln_' + k) }), () => hold(t('hold_delete'), 'clnGo', { cls: 'red', arg: k })); },
  async clnGo(k) { try { await call('storageClean', { kind: k }); closeSheet(); cleanerSheet(); if (S.env.storage) S.history = await call('history'); } catch (e) { oops(e); } },
  lanOpen: () => need(['files'], lanSheet),
  async lanStart() { try { sheet.lan.st = await call('lanStart'); drawSheet(); } catch (e) { oops(e); } },
  async lanStop() { try { sheet.lan.st = await call('lanStop'); drawSheet(); } catch (e) { oops(e); } },
  lanExportBackup() { const n = sheet.backup.name; if (!S.lock) return lockSheet('lk_first', () => DO.lanExportBackup()); need(['files', 'notify'], () => start('lanExport', { name: n }, 'cloudSend')); },
  async dlPick(name) { try { const f = await call('pickDownload', { name }); if (!S.parts.here && canRead()) await readParts(); fileSheet(f, '', S.parts.here); } catch (e) { oops(e); } },
  prSave(mode) {
    const names = mode === 'erase' ? erasableHere().filter(x => S.eraseSel.has(x.dev)).map(x => x.name) : S.parts.here ? listed(S.parts.here).concat(S.parts.here.other).filter(x => S.sel.has(x.dev)).map(x => x.name) : [];
    if (!names.length) return toast(t('choose_some'));
    openSheet(() => t('pr_save'), () => `<label class="field"><span>${t('name')}</span><input type="text" id="prname" maxlength="30" placeholder="My preset"></label><p class="soft small" style="margin-top:8px">${names.map(nm).join(', ')}</p><div class="btns">${btn(t('save'), 'prSaveGo', { cls: 'main', arg: mode })}</div>`);
    sheet.prNames = names;
  },
  prSaveGo(mode) {
    const n = ($('prname').value || '').trim();
    if (!n) return toast(t('v_name'));
    const l = presets().filter(p => !(p.mode === mode && p.name === n));
    l.unshift({ mode, name: n, parts: sheet.prNames });
    set('presets', JSON.stringify(l.slice(0, 12)));
    closeSheet(); toast(t('pr_saved')); draw();
  },
  prLoad(arg) {
    const [mode, ...rest] = arg.split(':'), n = rest.join(':'), p = presets().find(x => x.mode === mode && x.name === n);
    if (!p || !S.parts.here) return;
    if (mode === 'erase') { S.eraseSel = new Set(erasableHere().filter(x => p.parts.includes(x.name)).map(x => x.dev)); }
    else { S.sel = new Set(listed(S.parts.here).concat(S.parts.here.other).filter(x => p.parts.includes(x.name)).map(x => x.dev)); }
    toast(t('pr_loaded', { n: h(n) })); draw();
  },
  prManage(mode) {
    const l = presets().filter(p => p.mode === mode);
    openSheet(() => t('pr_manage'), () => l.map(p => row('stack', h(p.name), p.parts.join(', '), 'prDel', { arg: mode + ':' + p.name, end: `<span class="go">${icon('trash')}</span>` })).join('') + `<div class="btns">${btn(t('close'), 'closeSheet', { cls: 'main' })}</div>`);
  },
  prDel(arg) {
    const [mode, ...rest] = arg.split(':'), n = rest.join(':');
    set('presets', JSON.stringify(presets().filter(x => !(x.mode === mode && x.name === n))));
    closeSheet(); draw();
  },
  chargingOpen: () => need(['shell'], chargingSheet),
  chReload() { if (sheet && sheet.ch) sheet.ch.load(); },
  usbDiagOpen: usbDiagSheet,
  usbHistOpen: usbHistSheet,
  usbHistClear() { set('usbHist', '[]'); closeSheet(); }
});
