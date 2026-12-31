'use strict';
// The phone on the cable: the mode it is in, and everything this phone can do to it.
const MODE_ICON = { device: 'phone', recovery: 'recovery', sideload: 'sideload', rescue: 'sideload', fastboot: 'bootloader', fastbootd: 'fastbootd', edl: 'edl' };
const modeOf = u => !u || !u.connected ? '' : u.info.state === 'fastboot' && u.info.fastbootd ? 'fastbootd' : MODE_ICON[u.info.state] ? u.info.state : 'device';
const slotName = s => String(s || '').replace('_', '').toUpperCase();
const tag = (ic, x) => `<span class="tag">${icon(ic)}${x}</span>`;

/** Two phones and the cable between them. The line fills when they talk to each other. */
const cablePicture = on => `<svg class="cablepic${on ? ' on' : ''}" viewBox="0 0 300 84" aria-hidden="true"><defs><linearGradient id="linkfill" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>
  <path class="wire" d="M62 66v5q0 9 12 9h152q12 0 12-9v-5"/>${on ? '<path class="flow" d="M62 66v5q0 9 12 9h152q12 0 12-9v-5"/>' : ''}
  <rect class="body" x="44" y="4" width="36" height="62" rx="8"/><rect class="body far" x="220" y="4" width="36" height="62" rx="8"/><path class="mark" d="M56 11h12M232 11h12"/></svg>`;

function cableCard(u) {
  const i = u.info, m = modeOf(u), wait = S.connecting, own = i && i.known;
  const [title, text] = wait ? [S.allow ? t('look_allow') : t('connecting'), u.cable === 'edl' ? t('u_edl_busy') : t('u_adb')] : m ? [h(i.model || i.device || t('other_phone')), t('st_' + m)]
    : { none: [t('mode_none'), t('u_none')], nodebug: [t('u_nodebug_t'), t('u_nodebug')], adb: [t('u_adb_t'), t('u_adb')], fastboot: [t('u_fast_t'), t('u_fast')], edl: [t('u_edl_t'), t('u_edl')] }[u.cable];
  const tags = m ? [tag(MODE_ICON[m], t('st_' + m)), i.slot ? tag('slot', t('slot_n', { s: h(slotName(i.slot)) })) : '', i.unlocked === 'yes' ? tag('unlocked', t('unlocked')) : i.unlocked === 'no' ? tag('lock', t('locked')) : '', own ? tag('verify', t('is_mine')) : ''].join('') : '';
  return `<section class="gl cablecard${wait ? ' wait' : ''}">${cablePicture(!!m || wait)}<h1>${title}</h1>${tags ? `<div class="tags">${tags}</div>` : `<p class="soft">${text}</p>`}${!m && !wait && ['adb', 'fastboot', 'edl'].includes(u.cable) ? btn(t('connect'), 'connect', { cls: 'main', icon: 'usb' }) : ''}</section>`;
}

function flashOther() {
  const u = S.usb || { cable: 'none' }, i = u.info, s = D().switches, m = modeOf(u), at = u.connected && !S.connecting;
  if (!S.env.usbHost) return note('usb', '', t('u_nohost'));
  const part = (name, list) => { const x = list.filter(Boolean).join(''); return x ? `<h2>${t(name)}</h2>${rows(x)}` : ''; };
  let page = cableCard(u) + (s.tools && modeOf(u) !== 'edl' ? `<div style="margin-top:14px">${rows(row('command', t('tm_t'), t('tm_s'), 'terminal'))}</div>` : '');
  if (!at) {
    if (S.connecting || u.cable !== 'none') return page;
    // Shows what is possible before anything is plugged in.
    const idle = (ic, a, b) => row(ic, t(a), t(b), '', { end: ' ' });
    return page + part('g_flash', [s.rom && idle('rom', 'of_rom', 'of_rom_s'), idle('sideload', 'o_rom', 'o_rom_s'), idle('bootimg', 'o_boot', 'o_boot_s')]) + part('g_backup', [idle('backup', 'o_backup', 'o_backup_s'), s.edl && row('edl', t('e_t'), t('e_s'), 'edlGuide')]) + (s.tools ? part('g_tools', [row('usb', t('ud_t'), t('ud_row_s'), 'usbDiagOpen'), row('history', t('uh_t'), t('uh_row_s'), 'usbHistOpen'), idle('files', 'fs_t', 'fs_s'), idle('logs', 'lg_t', 'lg_s')]) : '');
  }
  if (m === 'edl') return page + note('verify', '', t('e_safe')) + edlChoices() + part('g_tools', [row('restart', t('e_restart'), t('e_restart_s'), 'askRestartOther', { arg: '' })]);
  const side = m === 'sideload' || m === 'rescue', fast = m === 'fastboot' || m === 'fastbootd', back = row('restart', t('o_restart'), t('o_restart_s'), 'restartOther');
  if (side) return page + part('g_flash', [row('rom', t('o_rom'), t('o_rom_s'), 'pickRom')]) + part('g_tools', [back]);
  return page + part('g_flash', [s.rom && row('rom', t('of_rom'), t('of_rom_s'), 'pickWhole'), !fast && row('sideload', t('o_rom'), t('o_rom_first'), 'askRestartOther', { arg: 'sideload' }), row('bootimg', t(fast ? 'of_one' : 'o_boot'), fast ? t(m === 'fastbootd' ? 'of_images' : 'of_boot_only') : t('o_boot_s'), 'pickOther'), !fast && s.kernel && row('kernel', t('o_kernel'), t('o_kernel_s'), 'pickOther')])
    + (fast ? '' : part('g_backup', [row('backup', t('o_backup'), t('o_backup_s'), 'backupOther'), s.edl && row('edl', t('e_t'), t('e_s'), 'edlGuide')]))
    + part('g_tools', [!fast && s.tools && row('files', t('fs_t'), t('fs_s'), 'files'), !fast && !side && s.tools && row('kernel', t('md_m_t'), t('md_m_row_s'), 'modulesOther'), !fast && !side && s.tools && row('logs', t('lc_t'), t('lc_row_s'), 'logcatOther'), m === 'fastboot' && row('fastbootd', t('to_fd'), t('to_fd_s'), 'toFd'), fast && i.slot && row('slot', t('sl_t'), t('sl_s'), 'slotAsk'), s.tools && row('wipe', t('er_other_t'), t('er_s_short'), 'eraseOther'), (fast || !side) && row('trash', t('fr_t'), t('fr_s_short'), 'frOpen', { arg: 'usb' }), s.tools && row('usb', t('ud_t'), t('ud_row_s'), 'usbDiagOpen'), s.tools && row('history', t('uh_t'), t('uh_row_s'), 'usbHistOpen'), s.tools && row('logs', t('lg_t'), t(fast ? 'lg_fast_s' : 'lg_s'), 'logsOther'), back]);
}

// ---- EDL ----
const sum = l => l.reduce((a, x) => a + x.size, 0);
function edlChoices() {
  const p = S.parts.usb;
  if (!p) { if (!S.edlRead) readEdl(); return `<h2>${t('g_backup')}</h2>${rows(row('backup', t('e_reading'), '', '', { end: ' ' }))}`; }
  const l = listed(p), all = l.concat(p.other.filter(x => x.name !== 'super'));
  return `<h2>${t('g_backup')}</h2>${rows(row('backup', t('e_18'), bytes(sum(l)), 'edlSave', { arg: 'main' }) + row('disk', t('e_all'), t('e_all_s', { s: bytes(sum(all)) }), 'edlSave', { arg: 'all' }) + row('stack', t('e_pick'), t('e_pick_s'), 'edlPick'))}`;
}
async function readEdl() { S.edlRead = true; try { S.parts.usb = await call('parts', { target: 'usb' }); } catch (e) { oops(e); } S.edlRead = false; if (S.page === 'flash' && S.parts.usb) draw(); }
const edlStart = l => need(['files', 'notify'], () => start('backup', { target: 'usb', devs: l.map(x => x.dev), name: nowName().replace('V60_', 'V60-EDL_') }, 'backup', l));
function edlPickSheet() {
  const p = S.parts.usb, sel = new Set(listed(p).map(x => x.dev)), every = listed(p).concat(p.other); let q = '';
  openSheet(() => t('e_pick'), () => {
    const l = every.filter(x => x.name.toLowerCase().includes(q.trim().toLowerCase())), on = every.filter(x => sel.has(x.dev));
    return `<label style="display:block;margin:4px 0 12px"><input type="text" id="find" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div class="tiles">${l.map(x => `<button class="tile" aria-pressed="${sel.has(x.dev)}" data-do="edlTile" data-arg="${h(x.dev)}"><b>${nm(x.name)}</b><span>${bytes(x.size)}</span>${icon('check')}</button>`).join('')}</div><div class="btns stuck">${on.length ? btn(t('e_start', { n: on.length, s: bytes(sum(on)) }), 'edlSave', { cls: 'main', arg: 'own' }) : btn(t('choose_some'), '', { off: true })}</div>`;
  }, { find: v => { q = v; }, sel, every });
}
function edlGuide() {
  const m = modeOf(S.usb), up = ['device', 'recovery'].includes(m);
  openSheet(() => t('e_guide_t'), () => `<p class="soft">${t('e_safe')}</p>${up ? note('phone', '', t('e_g_root'), btn(t('e_g_go'), 'askRestartOther', { cls: 'slim main', arg: 'edl', icon: 'edl' })) : ''}<ol>${[1, 2, 3, 4].map(n => `<li>${t('e_g' + n)}</li>`).join('')}</ol><p class="soft small">${t('e_g_out')}</p><p class="soft small" style="margin-top:8px">${t('e_g_only')}</p><div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>`);
}

// ---- ROMs, image by image ----
const factsOf = f => `<dl class="facts" style="margin:4px 0 8px"><dt>${t('file')}</dt><dd>${h(f.name)}</dd><dt>${t('type')}</dt><dd>${TEXT.en['t_' + f.kind] ? t('t_' + f.kind) : t('slot_unknown')}</dd><dt>${t('size')}</dt><dd>${bytes(f.size)}</dd>${f.devices ? `<dt>${t('made_for')}</dt><dd>${h(f.devices)}</dd>` : ''}</dl>`;
const notFor = (f, dev) => !!(f.devices && dev && !/^(kona|sm8250)$/i.test(dev) && !f.devices.split(',').some(d => d.trim().toLowerCase() === dev.toLowerCase()));
const imageTiles = (l, on, doit) => `<div class="tiles">${l.map(x => `<button class="tile" aria-pressed="${on.has(x.name)}" data-do="${doit}" data-arg="${h(x.name)}"><b>${nm(x.name)}</b><span>${bytes(x.size)}</span>${icon('check')}</button>`).join('')}</div>`;
async function wholeRom(f) {
  if (!f.whole) return f.kind === 'rom' ? confirmSheet(() => t('rf_recovery_t'), () => t('rf_recovery'), () => btn(t('go_sideload'), 'askRestartOther', { cls: 'main', arg: 'sideload', icon: 'sideload' })) : confirmSheet(() => t('bad_file_t'), () => t('bad_file'), () => btn(t('done'), 'closeSheet'));
  const r = await call('romInfo', { token: f.token }), can = r.images.filter(x => x.group !== 'own'), left = r.images.filter(x => x.group === 'own').map(x => x.name), i = S.usb.info, wrong = notFor(f, i.device), locked = i.unlocked === 'no';
  const o = { on: new Set(can.map(x => x.name)), slot: 'same', wipe: false, noVerity: false }, now = slotName(i.slot), chip = (k, x) => `<button class="chip" aria-pressed="${o.slot === k}" data-do="rfSlot" data-arg="${k}">${x}</button>`;
  openSheet(() => t('of_rom'), () => factsOf(f) + (wrong ? note('alert', '', t('wrong_for', { a: h(f.devices), b: h(i.device) }), '', true) : '') + (locked ? note('lock', '', t('E_BOOT_LOCKED'), '', true) : '')
    + `<p class="sub">${t('rf_what')}</p>${imageTiles(can, o.on, 'rfTile')}${left.length ? `<p class="soft small" style="margin-top:10px">${t('rf_left', { l: h(left.join(', ')) })}</p>` : ''}
    <p class="sub">${t('rf_slot')}</p><div class="chips">${chip('same', t('rf_same') + (now ? ' (' + h(now) + ')' : ''))}${chip('other', t('rf_other') + (now ? ' (' + (now === 'A' ? 'B' : 'A') + ')' : ''))}</div><p class="soft small" style="margin-top:8px">${t(o.slot === 'same' ? 'rf_same_s' : 'rf_other_s')}</p>
    <div style="margin-top:12px">${toggle(o.wipe, 'wipe', t('rf_wipe'), t('rf_wipe_s'), 'rfFlip', 'wipe')}${toggle(o.noVerity, 'verity', t('rf_verity'), t('rf_verity_s'), 'rfFlip', 'noVerity')}</div>
    ${note('alert', '', t('rf_note'))}<div class="btns">${btn(t('sure_next'), 'sure', { cls: 'main', arg: 'rfGo', icon: 'flash', off: !o.on.size || wrong || locked })}</div>`, { file: f, o, can });
}
async function extractSheet(f) {
  const r = await call('romInfo', { token: f.token }), on = new Set(r.images.filter(x => x.group === 'start').map(x => x.name));
  openSheet(() => t('ex_t'), () => { const l = r.images.filter(x => on.has(x.name)); return factsOf(f) + imageTiles(r.images, on, 'exTile') + `<div class="btns stuck">${l.length ? btn(t('ex_go', { n: l.length, s: bytes(sum(l)) }), 'exGo', { cls: 'main', icon: 'extract' }) : btn(t('choose_some'), '', { off: true })}</div>`; }, { file: f, on, images: r.images });
}

// ---- files ----
async function openFolder(path) {
  const o = sheet && sheet.fs ? sheet.fs : { path, items: null };
  o.path = path; o.items = null;
  if (sheet && sheet.fs) drawSheet();
  else openSheet(() => t('fs_t'), () => {
    const l = o.items, few = l && l.slice(0, 300);
    return `<p class="path">${h(o.path)}</p><div class="btns nav">${btn(t('fs_up'), 'fsUp', { icon: 'parent', off: !l || o.path === '/' })}${btn(t('fs_send'), 'fsSend', { icon: 'send', off: !l })}</div>${!l ? `<p class="soft">${t('cm_busy')}</p>` : few.length ? few.map((x, k) => row(x.folder ? 'folder' : 'file', h(x.name), x.folder ? '' : bytes(x.size), 'fsOpen', { arg: k })).join('') : `<p class="soft">${t('fs_empty')}</p>`}${l && l.length > 300 ? `<p class="soft small" style="margin-top:10px">${t('fs_more', { n: l.length - 300 })}</p>` : ''}`;
  }, { fs: o });
  try { const r = await call('files', { path }); if (o.path === path) { o.items = r.items; if (sheet && sheet.fs === o) drawSheet(true); } } catch (e) { closeSheet(); oops(e); }
}
Object.assign(JOB, { romFlash: 'j_romFlash', extract: 'j_extract', wipeData: 'j_wipeData', fastbootd: 'j_fastbootd', fileGet: 'j_fileGet', fileSend: 'j_fileSend', logs: 'j_logs' });
Object.assign(JOB_END, {
  romFlash: x => [t('d_rom'), [x.slot ? t('d_rom_s', { s: h(x.slot.toUpperCase()) }) : '', x.wiped ? t('d_rom_recovery') : ''].filter(Boolean)],
  extract: x => [t('d_extract'), [t('d_folder', { f: h(x.folder) })], true, x.boot && canRead() ? btn(t('d_extract_flash'), 'exFlash', { cls: 'main', icon: 'bootimg', arg: x.folder }) : ''],
  wipeData: () => [t('d_wiped'), [t('d_rom_recovery')]], fastbootd: () => [t('d_fastbootd'), []],
  fileGet: x => [t('d_got'), [t('d_folder', { f: 'Files/' + h(x.file) })]], fileSend: x => [t('d_sent'), [t('d_sent_s', { f: h(x.to + '/' + x.file) })]],
  logs: x => [t('d_logs'), [t('d_folder', { f: 'Logs/' + h(x.file) }), t('d_logs_s')]]
});

const flip = (set, x) => { set.has(x) ? set.delete(x) : set.add(x); drawSheet(); };
const picked = async next => { try { const f = await pick(); if (f) await next(f); } catch (e) { oops(e); } };
Object.assign(DO, {
  edlGuide, edlPick() { edlPickSheet(); }, edlTile(d) { flip(sheet.sel, d); },
  edlSave(k) { const p = S.parts.usb; if (!p) return; edlStart(k === 'own' ? sheet.every.filter(x => sheet.sel.has(x.dev)) : k === 'all' ? listed(p).concat(p.other.filter(x => x.name !== 'super')) : listed(p)); },
  pickWhole() { picked(wholeRom); }, rfTile(n) { flip(sheet.o.on, n); }, rfSlot(k) { sheet.o.slot = k; drawSheet(); }, rfFlip(k) { sheet.o[k] = !sheet.o[k]; drawSheet(); },
  rfGo() { const { file, o, can } = sheet, l = can.filter(x => o.on.has(x.name)); need(['notify'], () => start('romFlash', { target: 'usb', token: file.token, images: l.map(x => x.name), slot: o.slot, wipe: o.wipe, noVerity: o.noVerity }, 'romFlash', l.map(x => ({ ...x, dev: x.name })))); },
  extract() { need(['files'], () => picked(f => f.pieces ? extractSheet(f) : toast(t('E_ROM_TYPE')))); }, exTile(n) { flip(sheet.on, n); },
  exGo() { const { file, on, images } = sheet, l = images.filter(x => on.has(x.name)); need(['files', 'notify'], () => start('extract', { token: file.token, images: l.map(x => x.name) }, 'extract', l.map(x => ({ ...x, dev: x.name })))); },
  async exFlash(folder) { closeWork(); try { const f = await call('imageFile', { folder, name: 'boot.img' }); if (!S.parts.here) await readParts(); fileSheet(f, '', S.parts.here); } catch (e) { oops(e); } },
  toFd() { need(['notify'], () => start('toFastbootd', { target: 'usb' }, 'fastbootd')); },
  slotAsk() { const a = slotName(S.usb.info.slot), b = a === 'A' ? 'B' : 'A'; confirmSheet(() => t('sl_t'), () => t('sl_q', { a, b }), () => hold(t('sl_go', { b }), 'slotGo', { arg: b.toLowerCase() })); },
  async slotGo(b) { closeSheet(); try { S.usb = await call('setSlot', { to: b }); toast(t('sl_done', { b: b.toUpperCase() })); draw(); } catch (e) { oops(e); } },
  wipeAsk() { confirmSheet(() => t('wd_t2'), () => t('wd_q'), () => hold(t('wd_go'), 'wipeGo', { cls: 'red' })); }, wipeGo() { start('wipeData', { target: 'usb' }, 'wipeData'); },
  files() { openFolder('/sdcard'); }, fsUp() { const p = sheet.fs.path; openFolder(p.slice(0, p.lastIndexOf('/')) || '/'); },
  fsOpen(k) { const o = sheet.fs, x = o.items[k], p = (o.path === '/' ? '' : o.path) + '/' + x.name; if (x.folder) return openFolder(p); confirmSheet(() => h(x.name), () => bytes(x.size) + (x.time ? ', ' + when(x.time) : ''), () => btn(t('fs_get'), 'fsGet', { cls: 'main', icon: 'download' })); sheet.get = { path: p, size: x.size }; },
  fsGet() { const g = sheet.get; need(['files', 'notify'], () => start('fileGet', { target: 'usb', ...g }, 'fileGet')); }, fsSend() { const path = sheet.fs.path; picked(f => start('fileSend', { target: 'usb', token: f.token, path: path === '/' ? '' : path }, 'fileSend')); },
  logsOther() { need(['files', 'notify'], () => start('logs', { target: 'usb' }, 'logs')); }, logsHere() { need(['shell', 'files', 'notify'], () => start('logs', {}, 'logs')); }
});
