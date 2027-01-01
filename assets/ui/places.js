'use strict';
// The flash list: every place in the ROM under a name people know. Pick the place, give it a file or its twin from the
// other slot, answer one question, and only then something is written. The question stands before every flash in this app.
const TOP = [['boot', 'bootimg'], ['recovery', 'recovery'], ['kernelzip', 'kernel'], ['modem', 'network'], ['drm', 'finger'], ['dtbo', 'phone'], ['vbmeta', 'verity'], ['vbmeta_system', 'verity'], ['init_boot', 'bootimg'], ['vendor_boot', 'bootimg']];
const FIRMWARE = ['abl', 'xbl', 'xbl_config', 'tz', 'hyp', 'aop', 'keymaster', 'cmnlib', 'cmnlib64', 'devcfg', 'qupfw', 'uefisecapp', 'featenabler', 'storsec', 'imagefv', 'multiimgoem', 'spunvm', 'laf', 'dsp', 'bluetooth'];
const LGOWN = ['raw_resources', 'op', 'sid', 'ftm', 'persist', 'sns', 'p_persist_lg', 'power', 'mpt', 'els', 'eri', 'carrier', 'operatorlogging', 'srtc', 'persdata', 'encrypt', 'misc'];
/** With a wrong file in one of these the phone does not start any more. */
const STARTS = /^(abl|xbl|xbl_config|tz|hyp|aop|keymaster|devcfg|cmnlib|cmnlib64|qupfw|uefisecapp|imagefv)$/i;
const placeName = k => TEXT.en['pn_' + k] ? t('pn_' + k) : h(FIRMWARE.includes(k) || LGOWN.includes(k) ? k.toUpperCase() : k) + ' img', placeWhat = k => TEXT.en['ps_' + k] ? t('ps_' + k) : '';

/** The partitions of this phone by their place: recovery stands for recovery_a and recovery_b. */
function places() {
  const m = new Map();
  for (const x of everyPart()) { const ab = /_[ab]$/i.test(x.name), b = (ab ? x.name.slice(0, -2) : x.name).toLowerCase(), k = !ab && m.has(b) ? `${b} (${x.dev})` : b; if (m.has(k)) m.get(k).push(x); else m.set(k, [x]); }
  return m;
}
const placeRow = (k, ic, m) => { const g = m && m.get(k), own = isOwn(k); return row(own ? 'lock' : ic, placeName(k), placeWhat(k) + (own ? t('pl_own') : g ? `<span class="at">${g.map(x => nm(x.name)).join(', ')}, ${bytes(g[0].size).replace(' ', '&nbsp;')}</span>` : ''), own ? 'loadOwn' : 'place', { arg: k }); };
function placeList(m, keys) { return keys.filter(k => m.has(k)).map(k => placeRow(k, STARTS.test(k) ? 'bootloader' : k === 'bluetooth' ? 'network' : k === 'raw_resources' ? 'picture' : 'load', m)).join(''); }
const restOf = m => [...m.keys()].filter(k => !TOP.some(x => x[0] === k) && !FIRMWARE.includes(k) && !LGOWN.includes(k)).sort((a, b) => isOwn(a) - isOwn(b) || a.localeCompare(b));

function flashHere() {
  const s = D().switches, p = S.parts.here, m = p ? places() : null, slot = p && p.slot, seen = TOP.filter(x => x[0] === 'kernelzip' ? s.kernel : !['modem', 'drm'].includes(x[0]) || s.load).filter(x => m ? x[0] === 'kernelzip' || m.has(x[0]) : !['vbmeta_system', 'init_boot', 'vendor_boot'].includes(x[0]));
  const group = (k, ic, n) => row(ic, t('pl_' + k), t('pl_' + k + '_s') + (n === null ? '' : `. ${n}`), 'placeGroup', { arg: k });
  return (S.env.mode === 'shizuku_adb' ? needRoot() : '') + `<h1 style="margin:8px 4px 4px">${t('pl_t')}</h1><p class="soft" style="margin:0 4px 14px">${t('pl_s')}${slot ? ' ' + t('pl_slot', { s: slot.slice(1).toUpperCase() }) : ''}</p>` + rows(seen.map(x => x[0] === 'kernelzip' ? row(x[1], t('pn_kernelzip'), t('ps_kernelzip'), 'place', { arg: 'kernelzip' }) : placeRow(x[0], x[1], m)).join(''))
    + (s.load ? `<h2>${t('pl_more')}</h2>` + rows(group('firmware', 'bootloader', m ? FIRMWARE.filter(k => m.has(k)).length : null) + group('lg', 'phone', m ? LGOWN.filter(k => m.has(k)).length : null) + group('rest', 'load', m ? restOf(m).length : null)) : '')
    + `<h2>${t('pl_ways')}</h2>` + rows(row('files', t('pl_unsure'), t('pl_unsure_s'), 'pickHere') + (s.load ? row('load', t('pl_several'), t('ld_many_s'), 'goLoad') : '') + row('rom', t('f_rom'), t('f_rom_this'), 'romHere'))
    + (typeof premiumEntryRows === 'function' ? premiumEntryRows(['moduleManager','rescueCenter']) : '')
    + (s.rom || s.tools ? `<h2>${t('g_tools')}</h2>${rows((s.rom ? row('extract', t('ex_t'), t('ex_s'), 'extract') : '') + (s.tools ? row('verify', t('bc_t'), t('bc_row_s'), 'bootCheck') + row('compare', t('sd_t'), t('sd_s'), 'slotDiff') + row('chip', t('hl_t'), t('hl_row_s'), 'healthOpen') + row('kernel', t('md_m_t'), t('md_m_row_s'), 'modulesOpen') + row('logs', t('lc_t'), t('lc_row_s'), 'logcatOpen') + row('battery', t('ch_t'), t('ch_row_s'), 'chargingOpen') + row('disk', t('cln_t'), t('cln_row_s'), 'cleanerOpen') + row('wifi', t('lan_t'), t('lan_row_s'), 'lanOpen') + row('wipe', t('er_t'), t('er_s_short'), 'goErase') + row('trash', t('fr_t'), t('fr_s_short'), 'frOpen', { arg: '' }) + row('script', t('sc_t'), t('sc_label') + ', .sh', 'script') + row('logs', t('lg_here'), t('lg_s'), 'logsHere') : ''))}` : '');
}
function groupSheet(k) {
  let q = '';
  openSheet(() => t('pl_' + k), () => { const m = places(), l = (k === 'firmware' ? FIRMWARE : k === 'lg' ? LGOWN : restOf(m)).filter(x => m.has(x) && (x + ' ' + placeName(x)).toLowerCase().includes(q.trim().toLowerCase()));
    return `<p class="soft">${t('pl_' + k + '_w')}</p>${k === 'rest' ? `<label style="display:block;margin:12px 0 4px"><input type="text" id="find" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>` : ''}${placeList(m, l) || `<p class="soft" style="margin-top:14px">${t('pl_none')}</p>`}`; }, { find: v => { q = v; } });
}

/** One place: which slot, and what goes in. */
function placeSheet(k) {
  const g = places().get(k), slot = S.parts.here.slot, at = s => g.find(x => x.name.toLowerCase().endsWith(s)), on = at(slot || '_a'), off = at(slot === '_b' ? '_a' : '_b'), ab = !!(on && off);
  const o = { k, slots: ab ? 'active' : 'one', src: 'file', file: null, info: [], err: '', busy: false };
  o.to = () => !ab ? g : o.slots === 'active' ? [on] : o.slots === 'other' ? [off] : [on, off];
  o.twin = () => ab && o.slots !== 'both' ? (o.slots === 'active' ? off : on) : null;
  o.low = () => S.env.battery >= 0 && S.env.battery < 30 && !S.env.plugged;
  o.warn = () => [STARTS.test(k) ? t('ld_boot') : '', k === 'drm' ? t('pl_drm') : '', LGOWN.includes(k) ? t('pl_lg_n') : '', o.src === 'file' && o.info.some(i => !i.sure) ? t('ld_unsure') : ''].filter(Boolean);
  const chip = (v, x) => `<button class="chip" aria-pressed="${o.slots === v}" data-do="placeSlot" data-arg="${v}">${x}</button>`, way = (v, a, b) => `<button class="pick" role="radio" aria-checked="${o.src === v}" data-do="placeSrc" data-arg="${v}"><i></i><span class="grow"><b>${a}</b><span>${b}</span></span></button>`;
  openSheet(() => placeName(k), () => {
    const f = o.file, tw = o.twin(), copy = o.src === 'copy', ready = copy ? !!tw : !!f && !o.err && !o.busy;
    return `${placeWhat(k) ? `<p class="soft">${placeWhat(k)}</p>` : ''}<p class="sub">${t('pl_where')}</p>${ab ? `<div class="chips">${[at('_a'), at('_b')].map(x => chip(x === on ? 'active' : 'other', x.name)).join('')}${chip('both', t('pl_both'))}</div><p class="soft small" style="margin-top:9px">${t('pl_slot', { s: (slot || '_a').slice(1).toUpperCase() })}</p>` : `<p><b>${nm(g[0].name)}</b>, ${bytes(g[0].size)}</p>`}
      <p class="sub">${t('pl_what')}</p>${tw ? `<div role="radiogroup">${way('file', t('pl_file'), t('pl_file_s'))}${way('copy', t('pl_copy', { a: nm(tw.name) }), t('pl_copy_s', { a: tw.name, b: o.to()[0].name }))}</div>` : ''}
      ${copy ? '' : f ? `<div style="margin-top:12px">${rows(row(o.err ? 'alert' : o.busy ? 'update' : 'ok', h(f.name), o.busy ? t('pl_checking') : `${bytes(o.info[0] ? o.info[0].size : f.size)}${o.info[0] && o.info[0].rom ? '. ' + t('ld_from_rom') : ''}`, 'placePick', { end: `<span class="go">${icon('edit')}</span>` }))}</div>` : `<div class="btns" style="margin-top:14px">${btn(t('pl_pick'), 'placePick', { cls: 'main', icon: 'files' })}</div>`}
      ${o.err ? note('alert', '', o.err, '', true) : ''}${o.warn().map(w => note('alert', '', w, '', true)).join('')}${o.low() ? note('battery', '', t('low_battery', { n: S.env.battery }), '', true) : ''}
      ${f || copy ? `<div class="btns">${btn(t('sure_next'), 'sure', { cls: 'main', icon: 'flash', arg: 'placeGo', off: !ready || o.low() })}</div>` : ''}`;
  }, { place: o });
  return o;
}
/** Asks the engine whether the file belongs into each chosen partition. Nothing is written. */
async function checkPlace(o) {
  if (!o.file) return;
  const f = o.file; o.err = ''; o.info = []; o.busy = true; if (sheet && sheet.place === o) drawSheet();
  try { const l = []; for (const x of o.to()) l.push(await call('loadCheck', { dev: x.dev, token: f.token })); if (o.file === f) o.info = l; } catch (e) { if (o.file === f) o.err = errText(e); }
  o.busy = false; if (sheet && sheet.place === o) drawSheet();
}

// ---- the question before anything is written ----
const names = l => l.map(x => nm(x.name || x)).join(', ');
const SURE = {
  placeGo: s => { const o = s.place, tw = o.twin(), copy = o.src === 'copy'; return { rows: [[t('file'), copy ? t('pl_copy', { a: nm(tw.name) }) : h(o.file.name)], [t('size'), bytes(copy ? tw.size : o.info[0].size)], [t('sure_place'), names(o.to())]], warn: o.warn(), saved: true }; },
  flashGo: s => { const { file, o, kernel, target } = s, fast = target === 'usb' && S.usb.info.state === 'fastboot'; return { rows: [[t('file'), h(file.name)], [t('size'), bytes(file.size)], [t('sure_place'), kernel ? t('sure_kernel') : names(o.names())]].concat(target === 'usb' ? [[t('sure_phone'), t('other_phone')]] : []), warn: o.how === 'both' ? [] : [t(fast ? 'o_boot_fast' : 'sure_nosave')], saved: o.how === 'both' }; },
  loadGo: () => { const l = loads(); return { rows: l.map(x => [nm(x.name), `${h(x.f.name)}, ${bytes(x.f.info.size)}`]), warn: [l.some(x => STARTS.test(x.name.replace(/_[ab]$/i, ''))) ? t('ld_boot') : '', l.some(x => !x.f.info.sure) ? t('ld_unsure') : ''].filter(Boolean), saved: true }; },
  sideload: s => ({ rows: [[t('file'), h(s.file.name)], [t('size'), bytes(s.file.size)], [t('sure_place'), t('sure_rom')], [t('sure_phone'), t('other_phone')]], warn: [t('rom_data')], yes: t('hold_rom') }),
  rfGo: s => ({ rows: [[t('file'), h(s.file.name)], [t('sure_place'), names([...s.o.on])], [t('rf_slot'), t(s.o.slot === 'same' ? 'rf_same' : 'rf_other')], [t('sure_phone'), t('other_phone')]], warn: [t(s.o.wipe ? 'sure_wipe' : 'rf_note')], yes: t(s.o.wipe ? 'rf_go_wipe' : 'rf_go'), red: s.o.wipe }),
  restore: s => ({ rows: [[t('sure_backup'), h(s.backup.name)], [t('sure_place'), names([...s.open.sel])]], warn: [[...s.open.sel].some(n => n.startsWith('abl')) ? t('restore_abl') : ''].filter(Boolean), saved: true, yes: t('hold_restore') })
};
function sureSheet(act) {
  const s = sheet, q = SURE[act](s), { title, body, after, find, ...keep } = s || {};
  openSheet(() => t(q.title || (act === 'restore' ? 'sure_t2' : 'sure_t')), () => `${q.soft ? '' : `<p class="soft">${t('sure_s')}</p>`}<dl class="facts sure">${q.rows.map(r => `<dt>${r[0]}</dt><dd>${r[1]}</dd>`).join('')}</dl>${q.warn.map(w => note('alert', '', w, '', true)).join('')}${q.saved ? `<p class="soft small" style="margin-top:14px">${t('sure_saved')}</p>` : ''}<div class="btns">${hold(q.yes || t('sure_yes'), act, { cls: q.red ? 'red' : 'main' })}${btn(t('sure_no'), 'sureNo')}</div>`, { ...keep, asked: s });
}

// ---- a new version, shown to everybody once it is published ----
function offerUpdate() {
  const u = newer(), day = Math.floor(Date.now() / 864e5); if (!u || W || sheet || Admin.shown() || S.preview || $('splash') || document.hidden) return;
  if (S.offered === u.code || !u.must && S.env.set.upLater === `${u.code}:${day}`) return;
  S.offered = u.code;
  openSheet(() => t('uo_t'), () => `<div class="upnew premium-update"><span class="logo">${LOGO_MARK}</span><div><span class="update-eyebrow">${t('up_section')}</span><b>${t('version', { v: h(u.version) })}</b><span class="soft">${t('uo_have', { v: h(S.env.version) })}. ${bytes(u.size)}</span></div></div>${two(u.text) ? `<div class="para" style="margin-top:14px">${para(two(u.text))}</div>` : ''}${u.must ? note('alert', '', t('uo_must'), '', true) : ''}
    ${S.auto && !S.auto.news ? `<div style="margin-top:10px">${toggle(false, 'notice', t('uo_tell'), t('uo_tell_s'), 'newsToggle')}</div>` : ''}<div class="btns">${btn(t(S.update === 'busy' ? 'up_download' : 'uo_now'), 'install', { cls: 'main', icon: 'download', off: S.update === 'busy' })}${btn(t('uo_later'), 'upLater')}</div>`, { offer: true, updateOffer: u });
}

Object.assign(JOB_END, {
  load: (x, a) => { if (!a.place) S.load = {}; return [a.place ? t('d_place', { n: h(x.names) }) : t('d_load', { n: x.count }), [t('d_old', { f: h(x.folder) })], true, a.place === 'recovery' ? btn(t('d_to_rec'), 'toRecovery', { icon: 'recovery' }) : '']; }
});
Object.assign(DO, {
  place(k) {
    need(['root'], async () => {
      if (!S.parts.here) await readParts();
      if (!S.parts.here) return;
      if (k === 'kernelzip') return picked(f => f.kind === 'kernel_zip' ? fileSheet(f, '', S.parts.here) : confirmSheet(() => t('pn_kernelzip'), () => t('E_NOT_KERNEL', { d: h(f.name) }), () => btn(t('done'), 'closeSheet', { cls: 'main' })));
      if (!places().has(k)) { draw(); return toast(t('E_NOT_FOUND', { d: h(k) })); }
      placeSheet(k);
    });
  },
  placeGroup(k) { need(['root'], async () => { if (!S.parts.here) await readParts(); if (S.parts.here) groupSheet(k); }); },
  placeSlot(v) { const o = sheet.place; o.slots = v; if (v === 'both') o.src = 'file'; drawSheet(); checkPlace(o); }, placeSrc(v) { sheet.place.src = v; drawSheet(); },
  async placePick() { const s = sheet, o = s.place; let f; try { f = await pick(); } catch (e) { return oops(e); } if (!f) return; if (sheet !== s) { sheet = s; } if (f.kind === 'kernel_zip' && o.k === 'boot') return fileSheet(f, '', S.parts.here); o.file = f; o.src = 'file'; drawSheet(); checkPlace(o); },
  placeGo() { const o = sheet.place, tw = o.src === 'copy' ? o.twin() : null, to = o.to(); need(['root', 'files', 'notify'], () => start('load', { place: o.k, items: to.map(x => tw ? { dev: x.dev, from: tw.dev } : { dev: x.dev, token: o.file.token }) }, 'load', to.map((x, i) => ({ dev: 'L:' + x.dev, name: x.name, size: tw ? tw.size : o.info[i].size })))); },
  sure: sureSheet, sureNo() { const s = sheet && sheet.asked; if (!s) return closeSheet(); sheet = s; drawSheet(true); },
  toRecovery() { closeWork(); doRestart('', 'recovery'); },
  upLater() { const u = sheet && sheet.updateOffer || newer(); if (u) { S.env.set.upLater = `${u.code}:${Math.floor(Date.now() / 864e5)}`; set('upLater', S.env.set.upLater); } closeSheet(); }
});
