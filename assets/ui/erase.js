'use strict';
// Safe partition erase and factory reset with double-warning confirmation, explicit checkboxes, and hold-to-confirm.
// Protected partitions (IMEI/network calibration, FRP anti-theft lock, and primary bootloader firmware) are never erasable.
S.eraseSel = new Set();
S.eraseReplace = false;
S.eraseSave = true;

const ERASABLE = new Set(['boot', 'init_boot', 'vendor_boot', 'recovery', 'dtbo', 'vbmeta', 'vbmeta_system', 'cache', 'misc', 'system', 'system_ext', 'product', 'vendor', 'odm']);
const partBase = n => String(n || '').replace(/_[ab]$/i, '').toLowerCase();
const canErase = x => !!x && !x.missing && !isOwn(x.name) && ERASABLE.has(partBase(x.name));
const erasableHere = () => { const p = S.parts.here; return p ? (p.erase && p.erase.length ? p.erase : everyPart().filter(canErase)) : []; };

const chkRow = (id, on, label, act) => `<button class="chk" role="checkbox" aria-checked="${!!on}" data-do="${act}" data-arg="${id}"><span class="box">${on ? icon('check') : ''}</span><span class="grow">${label}</span></button>`;

function erasePage() {
  const p = S.parts.here, list = erasableHere(), chosen = list.filter(x => S.eraseSel.has(x.dev));
  const all = list.length && list.every(x => S.eraseSel.has(x.dev));
  const low = S.env.battery >= 0 && S.env.battery < 30 && !S.env.plugged;
  const locked = p ? listed(p).filter(x => isOwn(x.name)) : [];
  return `<p class="soft lead">${t('er_s')}</p>`
    + note('alert', t('er_rule_t'), t('er_rule'), '', true)
    + `<section class="gl pad group"><div class="head"><h2>${t('er_pick')}</h2>${list.length ? `<button class="link" data-do="erAll">${all ? t('select_none') : t('select_all')}</button>` : ''}</div>
      <div class="chips" style="margin:0 0 12px">
        <button class="chip" aria-pressed="${S.eraseReplace}" data-do="erReplace">${t('er_mode_replace')}</button>
        <button class="chip" aria-pressed="${!S.eraseReplace}" data-do="erMulti">${t('er_mode_multi')}</button>
        ${chosen.length ? `<button class="chip" data-do="erClear">${t('select_none')}</button>` : ''}
      </div>
      ${p ? presetsBar('erase') : ''}
      <p class="soft small" style="margin:-4px 2px 12px">${t(S.eraseReplace ? 'er_replace_s' : 'er_multi_s')}</p>
      ${!p ? `<div class="btns" style="margin-top:6px">${btn(t('er_load'), 'erLoad', { cls: 'main', icon: 'root' })}</div>` : list.length ? `<div class="tiles">${list.map(x => `<button class="tile" aria-pressed="${S.eraseSel.has(x.dev)}" data-do="erTile" data-arg="${h(x.dev)}"><b>${nm(x.name)}</b><span>${[bytes(x.size), partHint(x.name)].filter(Boolean).join(' · ')}</span>${icon('check')}</button>`).join('')}</div>` : `<p class="soft">${t('er_none')}</p>`}</section>`
    + (locked.length ? `<section class="gl pad group"><div class="head"><h2>${t('er_locked_t')}</h2></div><p class="soft small" style="margin:-4px 2px 10px">${t('er_locked_s')}</p><div class="tiles">${locked.map(x => `<button class="tile drop own" data-do="loadOwn" data-arg="${h(x.name)}"><b>${nm(x.name)}</b><span>${t('er_protected')}</span>${icon('lock')}</button>`).join('')}</div></section>` : '')
    + (chosen.length ? `<section class="gl pad" style="margin-top:12px;padding-top:6px">${toggle(S.eraseSave, 'backup', t('er_save'), t('er_save_s'), 'erSave')}${low ? note('battery', '', t('low_battery', { n: S.env.battery }), '', true) : ''}<div class="btns">${btn(t('er_next', { n: chosen.length }), 'erWarn1', { cls: 'red', icon: 'wipe', off: low })}</div></section>` : '')
    + `<h2>${t('fr_t')}</h2>${rows(row('wipe', t('fr_t'), t('fr_s_short'), 'frOpen', { arg: '' }))}`;
}

function eraseOtherSheet() {
  const u = S.usb, fast = u && u.connected && (u.info.state === 'fastboot' || (u.info.state === 'fastbootd'));
  const adb = u && u.connected && !fast && u.info.state !== 'edl';
  if (!fast && !adb) return toast(t('E_USB_NOT_CONNECTED'));
  const o = { sel: new Set(), replace: false, save: !fast, fast, items: [] };
  if (fast) {
    const slot = u.info.slot || '';
    o.items = [...ERASABLE].map(b => { const full = ['boot', 'init_boot', 'vendor_boot', 'recovery', 'dtbo', 'vbmeta', 'vbmeta_system', 'system', 'system_ext', 'product', 'vendor', 'odm'].includes(b) && slot ? b + slot : b; return { dev: full, name: full, size: 0 }; });
  } else {
    const p = S.parts.usb;
    o.items = p ? (p.erase && p.erase.length ? p.erase : p.main.concat(p.net, p.other).filter(canErase)) : [];
  }
  const drawOther = () => {
    const all = o.items.length && o.items.every(x => o.sel.has(x.dev));
    return `<p class="soft">${t(fast ? 'er_fast_s' : 'er_adb_s')}</p>${note('alert', t('er_rule_t'), t('er_rule'), '', true)}
      <div class="chips" style="margin:12px 0"><button class="chip" aria-pressed="${o.replace}" data-do="eoReplace">${t('er_mode_replace')}</button><button class="chip" aria-pressed="${!o.replace}" data-do="eoMulti">${t('er_mode_multi')}</button>${o.items.length ? `<button class="chip" data-do="eoAll">${all ? t('select_none') : t('select_all')}</button>` : ''}</div>
      ${o.items.length ? `<div class="tiles">${o.items.map(x => `<button class="tile" aria-pressed="${o.sel.has(x.dev)}" data-do="eoTile" data-arg="${h(x.dev)}"><b>${nm(x.name)}</b><span>${x.size ? bytes(x.size) : 'fastboot'}</span>${icon('check')}</button>`).join('')}</div>` : `<p class="soft">${t('er_none')}</p>`}
      ${!fast && o.sel.size ? `<div style="margin-top:10px">${toggle(o.save, 'backup', t('er_save'), t('er_save_s'), 'eoSave')}</div>` : ''}
      <div class="btns">${btn(t('er_next', { n: o.sel.size }), 'eoWarn1', { cls: 'red', icon: 'wipe', off: !o.sel.size })}</div>`;
  };
  if (adb && !S.parts.usb) {
    call('usbRoot').then(() => call('parts', { target: 'usb' })).then(p => { S.parts.usb = p; o.items = p.erase && p.erase.length ? p.erase : p.main.concat(p.net, p.other).filter(canErase); if (sheet && sheet.eo === o) drawSheet(); }).catch(e => { closeSheet(); oops(e); });
  }
  openSheet(() => t('er_other_t'), drawOther, { eo: o });
}

/** First of two mandatory warnings before erasing partitions. */
function eraseWarn1(ctx) {
  const o = { ...ctx, ack1: false, ack2: false };
  openSheet(() => t('er_w1_t'), () => `<p class="soft">${t('er_w1_s')}</p>
    ${note('alert', t('er_w1_head'), t('er_w1_body'), '', true)}
    <dl class="facts sure"><dt>${t('sure_phone')}</dt><dd>${t(o.target === 'usb' ? 'other_phone' : 'this_phone')}</dd><dt>${t('er_mode')}</dt><dd>${o.mode}</dd><dt>${t('sure_place')}</dt><dd>${o.items.map(x => nm(x.name)).join(', ')}</dd></dl>
    ${chkRow('ack1', o.ack1, t('er_ack1'), 'erTick')}
    <div class="btns">${btn(t('er_w1_next'), 'erWarn2', { cls: 'main', icon: 'alert', off: !o.ack1 })}${btn(t('cancel'), 'closeSheet')}</div>`, { er: o });
}

/** Second and final confirmation before erasing partitions. */
function eraseWarn2() {
  const o = sheet.er;
  openSheet(() => t('er_w2_t'), () => `<p class="soft">${t('er_w2_s')}</p>
    ${note('alert', '', o.save ? t('er_w2_backup') : t('er_w2_noback'), '', !o.save)}
    <dl class="facts sure"><dt>${t('sure_phone')}</dt><dd>${t(o.target === 'usb' ? 'other_phone' : 'this_phone')}</dd><dt>${t('er_mode')}</dt><dd>${o.mode}</dd><dt>${t('sure_place')}</dt><dd>${o.items.map(x => nm(x.name)).join(', ')}</dd></dl>
    ${chkRow('ack2', o.ack2, t('er_ack2'), 'erTick')}
    <div class="btns">${hold(t('er_hold', { n: o.items.length }), 'erGo', { cls: 'red', off: !o.ack2 })}${btn(t('sure_no'), 'closeSheet')}</div>`, { er: o });
}

// ---- Factory Reset (This phone or Other phone) ----
function frAccess(target) {
  if (target === 'usb') {
    const u = S.usb;
    if (!u || !u.connected) return { ok: false, key: 'fr_no_usb' };
    if (u.info.state === 'fastboot' || u.info.state === 'fastbootd') return { ok: true, mode: 'Fastboot', cmd: 'fastboot -w (erase:userdata + erase:metadata)' };
    if (u.info.state === 'sideload' || u.info.state === 'edl') return { ok: false, key: 'fr_bad_mode' };
    return u.info.root ? { ok: true, mode: 'ADB (root)', cmd: '/cache/recovery/command --wipe_data && reboot recovery' } : { ok: false, reboot: true, key: 'fr_adb_noroot' };
  }
  if (canRead()) return { ok: true, mode: S.env.mode === 'root' ? 'Root (su)' : 'Shizuku (root)', cmd: '/cache/recovery/command --wipe_data && reboot recovery' };
  if (S.env.mode === 'shizuku_adb') return { ok: false, reboot: true, key: 'fr_shizuku_adb' };
  return { ok: false, key: 'fr_need_root' };
}

function frOpen(target) {
  const a = frAccess(target), o = { target: target || '', acc: a, ack1: false, ack2: false };
  if (!a.ok) {
    return openSheet(() => t('fr_t'), () => `<p class="soft">${t(a.key)}</p>${a.reboot ? `<div class="btns">${btn(t('d_to_rec'), 'frToRec', { cls: 'main', icon: 'recovery' })}${btn(t('close'), 'closeSheet')}</div>` : `<div class="btns">${target ? btn(t('close'), 'closeSheet', { cls: 'main' }) : btn(t('allow_root'), 'root', { cls: 'main', icon: 'root' }) + btn(t('close'), 'closeSheet')}</div>`}`, { fr: o });
  }
  openSheet(() => t('fr_w1_t'), () => `<p class="soft">${t('fr_s')}</p>
    ${note('alert', t('fr_w1_head'), t('fr_w1_body'), '', true)}
    <dl class="facts sure"><dt>${t('sure_phone')}</dt><dd>${t(o.target === 'usb' ? 'other_phone' : 'this_phone')}</dd><dt>${t('er_mode')}</dt><dd>${h(a.mode)}</dd><dt>${t('cm_label')}</dt><dd><code>${h(a.cmd)}</code></dd></dl>
    ${chkRow('ack1', o.ack1, t('fr_ack1'), 'frTick')}
    <div class="btns">${btn(t('er_w1_next'), 'frWarn2', { cls: 'main', icon: 'alert', off: !o.ack1 })}${btn(t('cancel'), 'closeSheet')}</div>`, { fr: o });
}

function frWarn2() {
  const o = sheet.fr;
  openSheet(() => t('fr_w2_t'), () => `<p class="soft">${t('fr_w2_s')}</p>
    ${note('alert', '', t('sure_wipe'), '', true)}
    <dl class="facts sure"><dt>${t('sure_phone')}</dt><dd>${t(o.target === 'usb' ? 'other_phone' : 'this_phone')}</dd><dt>${t('er_mode')}</dt><dd>${h(o.acc.mode)}</dd></dl>
    ${chkRow('ack2', o.ack2, t('fr_ack2'), 'frTick')}
    <div class="btns">${hold(t('fr_hold'), 'frGo', { cls: 'red', off: !o.ack2 })}${btn(t('sure_no'), 'closeSheet')}</div>`, { fr: o });
}

Object.assign(JOB, { eraseParts: 'j_eraseParts', factoryReset: 'j_factoryReset' });
Object.assign(JOB_END, {
  eraseParts: (x, a) => { if (!a.target) S.eraseSel.clear(); return [t('d_erased_n', { n: x.count || 0 }), [x.folder ? t('d_old', { f: h(x.folder) }) : t('d_erased_noback')].filter(Boolean), true]; },
  factoryReset: x => [t('d_fr_done'), [x.reboot ? t('d_rom_recovery') : t('d_fr_wait')], true]
});
Object.assign(DO, {
  goErase() { S.partMode = 'erase'; S.backupTab = 'parts'; go('backup'); },
  erLoad() { need(['root'], async () => { await readParts(); draw(); }); },
  erTile(dev) { if (S.eraseReplace) S.eraseSel = new Set(S.eraseSel.has(dev) ? [] : [dev]); else S.eraseSel.has(dev) ? S.eraseSel.delete(dev) : S.eraseSel.add(dev); draw(); },
  erReplace() { S.eraseReplace = true; if (S.eraseSel.size > 1) S.eraseSel = new Set([[...S.eraseSel].pop()]); draw(); },
  erMulti() { S.eraseReplace = false; draw(); },
  erAll() { const l = erasableHere(), all = l.every(x => S.eraseSel.has(x.dev)); S.eraseSel = new Set(all ? [] : l.map(x => x.dev)); draw(); },
  erClear() { S.eraseSel.clear(); draw(); },
  erSave() { S.eraseSave = !S.eraseSave; draw(); },
  erWarn1() { const items = erasableHere().filter(x => S.eraseSel.has(x.dev)); if (!items.length) return; eraseWarn1({ target: '', mode: S.env.mode === 'root' ? 'Root (su)' : 'Shizuku (root)', save: S.eraseSave, items }); },
  erWarn2: eraseWarn2,
  erTick(k) { sheet.er[k] = !sheet.er[k]; drawSheet(); },
  erGo() {
    const o = sheet.er, req = o.target === 'usb' ? ['notify'] : o.save ? ['root', 'files', 'notify'] : ['root', 'notify'];
    need(req, () => start('eraseParts', { target: o.target, parts: o.items.map(x => x.name), devs: o.items.map(x => x.dev), save: o.save }, 'eraseParts', o.items));
  },
  eraseOther: eraseOtherSheet,
  eoTile(dev) { const o = sheet.eo; if (o.replace) o.sel = new Set(o.sel.has(dev) ? [] : [dev]); else o.sel.has(dev) ? o.sel.delete(dev) : o.sel.add(dev); drawSheet(); },
  eoReplace() { const o = sheet.eo; o.replace = true; if (o.sel.size > 1) o.sel = new Set([[...o.sel].pop()]); drawSheet(); },
  eoMulti() { sheet.eo.replace = false; drawSheet(); },
  eoAll() { const o = sheet.eo, all = o.items.every(x => o.sel.has(x.dev)); o.sel = new Set(all ? [] : o.items.map(x => x.dev)); drawSheet(); },
  eoSave() { sheet.eo.save = !sheet.eo.save; drawSheet(); },
  eoWarn1() { const o = sheet.eo, items = o.items.filter(x => o.sel.has(x.dev)); if (!items.length) return; eraseWarn1({ target: 'usb', mode: o.fast ? 'Fastboot' : 'ADB (root)', save: !o.fast && o.save, items }); },
  frOpen, frWarn2,
  frTick(k) { sheet.fr[k] = !sheet.fr[k]; drawSheet(); },
  frGo() {
    const o = sheet.fr, fast = o.target === 'usb' && S.usb && S.usb.connected && (S.usb.info.state === 'fastboot' || S.usb.info.state === 'fastbootd');
    need(o.target === 'usb' ? ['notify'] : ['root', 'notify'], () => start('factoryReset', { target: o.target }, fast ? 'wipeData' : 'factoryReset'));
  },
  frToRec() { const t0 = sheet.fr.target; closeSheet(); askRestart('recovery', t0); }
});
