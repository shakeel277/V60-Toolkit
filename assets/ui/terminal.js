'use strict';
// A terminal for the phone on the USB cable. It takes the adb and fastboot commands people know from the PC and runs them
// over USB from this phone, without root on either of them. A command that needs a file opens the file list, and whatever
// writes or erases is asked about first.
S.term = { lines: [], text: '', files: new Map(), past: [], busy: false };
const TIPS = {
  '': ['adb devices', 'fastboot devices', 'help'],
  adb: ['adb devices', 'adb reboot sideload', 'adb reboot bootloader', 'adb reboot recovery', 'adb install', 'adb shell getprop ro.product.model'],
  sideload: ['adb sideload', 'adb devices', 'adb reboot'],
  fastboot: ['fastboot devices', 'fastboot flash boot', 'fastboot flash recovery', 'fastboot flash dtbo', 'fastboot flash vbmeta', 'fastboot boot', 'fastboot getvar all', 'fastboot reboot recovery', 'fastboot reboot fastboot', 'fastboot reboot']
};
const HELP = ['adb devices', 'adb reboot [recovery|sideload|bootloader|fastboot|edl]', 'adb sideload <zip>', 'adb install <apk>', 'adb push <file> /sdcard/', 'adb shell <command>', '', 'fastboot devices', 'fastboot flash <partition> <img>', 'fastboot flash --slot=all <partition> <img>', 'fastboot --disable-verity --disable-verification flash vbmeta <img>', 'fastboot boot <img>', 'fastboot getvar all', 'fastboot set_active a|b', 'fastboot erase <partition>', 'fastboot -w', 'fastboot oem unlock', 'fastboot reboot [recovery|bootloader|fastboot]', '', 'clear'];
const termOpen = () => sheet && sheet.term && !sheet.asked, side = m => m === 'sideload' || m === 'rescue', isFast = m => m === 'fastboot' || m === 'fastbootd', isAdb = m => m === 'device' || m === 'recovery';
const say = (kind, x) => { S.term.lines.push([kind, String(x)]); if (S.term.lines.length > 400) S.term.lines.splice(0, 100); paint(); };
const tip = (k, v) => say('tip', plain(t(k, v)));
const plain = s => { const e = document.createElement('textarea'); e.innerHTML = String(s).replace(/<[^>]*>/g, ''); return e.value; };

function termState() { const m = modeOf(S.usb), i = S.usb && S.usb.info; return S.connecting ? [t(S.allow ? 'look_allow' : 'connecting'), 'wait'] : m ? [`${h(i.model || i.device || t('other_phone'))}, ${t('st_' + m)}`, 'on'] : [t(S.usb && S.usb.cable !== 'none' ? 'tm_plugged' : 'tm_none'), '']; }
function termChips() { const m = modeOf(S.usb), l = TIPS[isFast(m) ? 'fastboot' : side(m) ? 'sideload' : isAdb(m) ? 'adb' : '']; return [...new Set(S.term.past.slice(-2).reverse().concat(l))].map(x => `<button class="chip" data-do="tmTip" data-arg="${h(x)}">${h(x)}</button>`).join(''); }
/** Only the parts that change are drawn, so the keyboard stays where it is. */
function paint() {
  if (!termOpen()) return;
  const [x, c] = termState(), log = $('tmlog');
  $('tmstate').className = 'tmstate ' + c; $('tmstate').innerHTML = `<i></i><span>${x}</span>`;
  log.innerHTML = S.term.lines.map(l => `<div class="${l[0]}">${h(l[1])}</div>`).join('') || `<div class="tip">${t('tm_hello')}</div>`; log.scrollTop = log.scrollHeight;
  $('tmtips').innerHTML = termChips(); $('tmrun').disabled = S.term.busy;
}
function terminal() {
  openSheet(() => t('tm_t'), () => `<p class="tmstate" id="tmstate"></p><div class="log tmlog" id="tmlog" role="log" tabindex="0" aria-label="${t('tm_t')}"></div>
    <div class="tmline"><input type="text" id="tmcmd" data-in="tm" value="${h(S.term.text)}" placeholder="adb devices" aria-label="${t('cm_label')}" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go"><button class="btn main" id="tmrun" data-do="tmRun" aria-label="${t('cm_run')}">${icon('next')}</button></div>
    <div class="chips tmtips" id="tmtips"></div><div class="btns two">${btn(t('tm_copy'), 'tmCopy', { cls: 'slim', icon: 'copy' })}${btn(t('tm_clear'), 'tmClear', { cls: 'slim', icon: 'trash' })}</div>`, { term: true, still: true, after: paint });
  readUsb().then(() => { paint(); autoLink(); });
}
TYPED.tm = v => { S.term.text = v; };
/** With the terminal open, a phone that comes to the cable is connected at once, also after a restart into another mode. Once per plug-in. */
function autoLink() {
  if (!S.usb || !S.usb.cable || ['none', 'nodebug'].includes(S.usb.cable)) S.termTried = false;
  if (!termOpen() || S.term.busy || S.termTried || S.connecting || W || !S.usb || S.usb.connected || !['adb', 'fastboot'].includes(S.usb.cable)) return paint();
  S.termTried = true; link(true);
}
async function link(quiet) {
  S.connecting = true; S.allow = false; paint(); let bad;
  try { S.usb = await call('usbConnect'); } catch (e) { bad = e; S.usb = await call('usb').catch(() => null); }
  S.connecting = false; S.termTried = true;
  if (bad) { say('err', plain(errText(bad))); return ''; }
  const m = modeOf(S.usb); if (quiet) tip('tm_on', { m: plain(t('st_' + m)) }); paint(); if (S.page === 'flash') draw(); return m;
}
async function modeNow() { S.usb = await call('usb'); return S.usb.connected || !['adb', 'fastboot'].includes(S.usb.cable) ? modeOf(S.usb) : link(); }
/** What to do when the phone is not in the mode this command needs. */
function noPhone(tool, m) {
  say('err', tool === 'adb' ? 'error: no devices/emulators found' : '< waiting for any device >');
  tip(m === 'edl' ? 'st_edl' : isFast(m) ? 'tm_in_fast' : m ? 'tm_in_adb' : !S.env.usbHost ? 'u_nohost' : S.usb.cable === 'nodebug' ? 'u_nodebug' : 'tm_plug');
}

const words = s => (s.match(/"[^"]*"|'[^']*'|\S+/g) || []).map(x => x.replace(/^(["'])(.*)\1$/, '$2')), baseName = x => x.split(/[\\/]/).pop();
/** The file a command names: one picked before, or picked now. */
async function fileFor(name) {
  const had = name && S.term.files.get(baseName(name)); if (had) return had;
  tip(name ? 'tm_pick_n' : 'tm_pick', { n: name || '' });
  const f = await pick(); if (!f) { tip('tm_no_file'); return null; }
  S.term.files.set(f.name, f); return f;
}
const askTerm = plan => { if (termOpen()) { sheet.plan = plan; sureSheet('termGo'); } };
const phoneName = () => { const i = S.usb.info; return h([i.model || i.device, i.serial].filter(Boolean).join(', ')); };
SURE.termGo = s => ({ title: s.plan.title, rows: [[t('cm_label'), `<code>${h(s.plan.text)}</code>`]].concat(s.plan.rows || [], [[t('sure_phone'), phoneName() || t('other_phone')]]), warn: s.plan.warn || [], yes: s.plan.yes && t(s.plan.yes), red: s.plan.red, soft: !s.plan.rows });

async function runTerm(text) {
  const w = words(text.replace(/[\u2014\u2013]/g, '--')), tool = (w[0] || '').toLowerCase().replace(/\.exe$/, '');
  if (tool === 'help' || w.length === 1 && ['adb', 'fastboot'].includes(tool)) return say('out', HELP.join('\n'));
  if (tool === 'adb') return runAdb(w.slice(1), text);
  if (tool === 'fastboot') return runFast(w.slice(1), text);
  // Without a tool in front it is meant for the phone as it is now.
  const m = await modeNow(); if (isFast(m)) return runFast(w, 'fastboot ' + text); if (isAdb(m)) return typed(text); return tip(side(m) ? 'tm_side_only' : 'tm_start');
}
async function typed(text, sure) { const r = await call('command', sure ? { text, sure: true } : { text }); if (r.text) say('out', r.text); else if (!r.code) say('ok', 'OKAY'); if (r.code) say('err', plain(t('cm_code', { n: r.code }))); return r; }
async function restartTo(to, tool) { await call('reboot', { target: 'usb', to }); S.termTried = false; say('ok', tool === 'adb' ? 'rebooting' : 'OKAY'); if (to !== 'off') tip('tm_back'); }

async function runAdb(a, text) {
  const c = (a[0] || '').toLowerCase(), m = await modeNow();
  if (c === 'devices') { say('out', 'List of devices attached' + (m && !isFast(m) && m !== 'edl' ? `\n${S.usb.info.serial || S.usb.info.model || '?'}\t${S.usb.info.state}` : '')); if (!m || isFast(m) || m === 'edl') tip(isFast(m) ? 'tm_in_fast' : m === 'edl' ? 'st_edl' : S.usb && S.usb.cable === 'nodebug' ? 'u_nodebug' : 'tm_plug'); return; }
  if (!isAdb(m) && !side(m)) return noPhone('adb', m);
  if (c === 'get-state' || c === 'get-serialno') return say('out', c === 'get-state' ? S.usb.info.state : S.usb.info.serial || '?');
  if (c === 'reboot') { const to = { '': '', system: '', recovery: 'recovery', sideload: 'sideload', 'sideload-auto-reboot': 'sideload', bootloader: 'bootloader', fastboot: 'fastboot', edl: 'edl' }[(a[1] || '').toLowerCase()]; return to === undefined ? say('err', plain(t('E_COMMAND'))) : restartTo(to, 'adb'); }
  if (c === 'sideload') {
    if (!side(m)) { say('err', 'error: device is not in sideload'); return tip('tm_go_side'); }
    const f = await fileFor(a.slice(1).join(' ')); if (!f) return;
    const known = ['rom', 'kernel_zip', 'module', 'zip'].includes(f.kind);
    return askTerm({ text: 'adb sideload ' + f.name, rows: [[t('file'), h(f.name)], [t('size'), bytes(f.size)]], warn: [f.kind === 'rom' ? t('rom_data') : '', known ? '' : t('tm_not_zip'), notFor(f, S.usb.info.device) ? t('wrong_for', { a: h(f.devices), b: h(S.usb.info.device) }) : ''].filter(Boolean), yes: 'tm_yes_send', job: ['sideload', { token: f.token, target: 'usb' }, 'sideload'] });
  }
  if (side(m)) return tip('tm_side_only');
  if (c === 'shell') { const x = text.replace(/^\s*\S+\s+shell\s*/i, ''); return x ? typed(x) : tip('tm_shell'); }
  if (c === 'install') { const f = await fileFor(a.slice(1).filter(x => !/^-/.test(x)).join(' ')); return f && askTerm({ title: 'tm_install_q', text: 'adb install ' + f.name, rows: [[t('file'), h(f.name)], [t('size'), bytes(f.size)]], warn: /\.apk$/i.test(f.name) ? [] : [t('tm_not_apk')], yes: 'tm_yes_install', job: ['adbInstall', { token: f.token, target: 'usb' }, 'adbInstall'] }); }
  if (c === 'push') { const to = a.length > 1 && a[a.length - 1].startsWith('/') ? a[a.length - 1].replace(/\/+$/, '') : '/sdcard', f = await fileFor(a.slice(1).filter(x => !x.startsWith('/')).join(' ')); return f && runJob({ text: `adb push ${f.name} ${to}/`, job: ['fileSend', { target: 'usb', token: f.token, path: to }, 'fileSend'] }); }
  say('err', plain(t('E_COMMAND'))); tip('tm_help');
}

async function runFast(a, text) {
  let slot = '', noVerity = false; const rest = [];
  for (let i = 0; i < a.length; i++) { const x = a[i], s = /^--slot(?:=(.+))?$/.exec(x), act = /^(?:--set-active|-a)(?:=(.+))?$/.exec(x); if (s) slot = (s[1] || a[++i] || '').toLowerCase(); else if (act) rest.push('set_active', act[1] || (i + 1 < a.length ? a[++i] : 'other')); else if (x === '--disable-verity' || x === '--disable-verification') noVerity = true; else rest.push(x); }
  const c = (rest[0] || '').toLowerCase(), m = await modeNow();
  if (c === 'devices') { if (isFast(m)) return say('out', `${S.usb.info.serial || S.usb.info.model || '?'}\t${m}`); say('out', ''); return tip(m === 'edl' ? 'st_edl' : m ? 'tm_in_adb' : S.usb && S.usb.cable === 'nodebug' ? 'u_nodebug' : 'tm_plug'); }
  if (!isFast(m)) return noPhone('fastboot', m);
  if (c === 'flash') {
    const part = rest[1]; if (!part) return tip('tm_flash_what');
    // Asked before the file, so that a wrong name is said at once.
    await call('typedFlash', { part, slot });
    const f = await fileFor(rest.slice(2).join(' ')); if (!f) return;
    const r = await call('typedFlash', { part, slot, token: f.token }), base = part.replace(/_[ab]$/, '');
    return askTerm({ text: `fastboot ${noVerity ? '--disable-verity --disable-verification ' : ''}flash ${part} ${f.name}`, rows: [[t('file'), h(f.name)], [t('size'), bytes(f.size)], [t('sure_place'), names(r.parts)]], warn: [STARTS.test(base) ? t('ld_boot') : '', r.sure ? '' : t('ld_unsure'), notFor(f, S.usb.info.device) ? t('wrong_for', { a: h(f.devices), b: h(S.usb.info.device) }) : '', t('sure_nosave')].filter(Boolean), job: ['flash', { target: 'usb', token: f.token, how: 'flash', parts: r.parts, any: true, noVerity }, 'flash'] });
  }
  if (c === 'boot') { const f = await fileFor(rest.slice(1).join(' ')); return f && askTerm({ title: 'tm_boot_q', text: 'fastboot boot ' + f.name, rows: [[t('file'), h(f.name)], [t('size'), bytes(f.size)]], warn: f.kind === 'boot' || f.kind === 'recovery' ? [] : [t('ld_unsure')], yes: 'tm_yes_boot', job: ['tryBoot', { token: f.token, target: 'usb' }, 'tryBoot'] }); }
  if (c === 'reboot' || c === 'reboot-bootloader') { const to = c === 'reboot' ? { '': '', system: '', recovery: 'recovery', bootloader: 'bootloader', fastboot: 'fastboot', fastbootd: 'fastboot' }[(rest[1] || '').toLowerCase()] : 'bootloader'; return to === undefined ? say('err', plain(t('E_COMMAND'))) : restartTo(to, 'fastboot'); }
  if (c === 'set_active') { const now = slotName(S.usb.info.slot).toLowerCase(), to = (rest[1] || '').toLowerCase().replace('_', ''), x = to === 'other' ? now === 'a' ? 'b' : 'a' : to; if (!/^[ab]$/.test(x)) return tip('tm_slot'); S.usb = await call('setSlot', { to: x }); return say('ok', plain(t('sl_done', { b: x.toUpperCase() }))); }
  if (c === '-w' || c === 'erase' && ['userdata', 'data'].includes(rest[1])) return askTerm({ title: 'tm_erase_q', text: 'fastboot -w', warn: [t('sure_wipe')], yes: 'tm_yes_erase', red: true, job: ['wipeData', { target: 'usb' }, 'wipeData'] });
  if (c === 'erase') { if (!rest[1]) return tip('tm_erase_what'); await call('typedFlash', { part: rest[1] }); return askTerm({ title: 'tm_erase_q', text: 'fastboot erase ' + rest[1], warn: [t('tm_erase_w', { p: h(rest[1]) })], yes: 'tm_yes_erase', red: true, run: 'erase ' + rest[1] }); }
  if (['oem', 'flashing'].includes(c) && rest[1] === 'unlock') return askTerm({ title: 'tm_unlock_q', text: `fastboot ${c} unlock`, warn: [t('tm_unlock_w')], yes: 'tm_yes_unlock', red: true, run: c + ' unlock' });
  if (['getvar', 'oem', 'flashing', 'continue'].includes(c) || c.startsWith('getvar:')) return typed('fastboot ' + rest.join(' '));
  say('err', plain(t('E_COMMAND'))); tip('tm_help');
}

function runJob(p) { need(p.job[0] === 'fileSend' ? ['notify'] : [], () => { start(...p.job, undefined, e => { terminal(); say('err', plain(errText(e))); }); if (W) W.term = p.text; }); }
/** Work that began here ends here too, with one line that says how. */
function termDone(r) { const l = S.term.lines; if (r.ok) l.push(['ok', 'OKAY  ' + W.term]); else l.push(['err', 'FAILED  ' + W.term], ['err', plain(errText({ code: r.code, detail: r.detail }))]); }

Object.assign(JOB, { tryBoot: 'j_tryBoot', adbInstall: 'j_adbInstall' });
Object.assign(JOB_END, { tryBoot: x => [t('d_tryBoot'), [t('d_tryBoot_s', { f: h(x.file) })]], adbInstall: x => [t('d_adbInstall'), [h(x.file)]] });
Object.assign(DO, {
  terminal, tmTip(x) { S.term.text = $('tmcmd').value = x; }, tmClear() { S.term.lines = []; paint(); },
  tmCopy() { Native.copy(S.term.lines.map(l => l[1]).join('\n')); toast(t('copied')); },
  async tmRun() {
    const o = S.term, x = o.text.trim(); if (!x || o.busy || S.connecting) return;
    o.text = o.last = x; if (termOpen()) { $('tmcmd').blur(); $('tmcmd').value = ''; } o.text = '';
    if (x.toLowerCase() === 'clear') return DO.tmClear();
    o.past = o.past.filter(p => p !== x).concat(x).slice(-6); o.busy = true; say('in', x);
    try { await runTerm(x); } catch (e) { if (e && e.code) say('err', plain(errText(e))); else oops(e); }
    o.busy = false; paint(); autoLink();
  },
  async termGo() {
    const p = sheet.plan; if (p.job) return runJob(p);
    terminal(); S.term.busy = true; paint(); try { await typed(p.run, true); } catch (e) { say('err', plain(errText(e))); } S.term.busy = false; paint();
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'tmcmd') { e.preventDefault(); DO.tmRun(); } });
