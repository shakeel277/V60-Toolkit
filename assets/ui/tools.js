'use strict';
// App backups, the automatic backup, the check before flashing, IMEI help, the ROM library and donations.
const hasLibrary = () => D().switches.library && isLink(D().places.library);
const openSite = u => Native.site(u, getComputedStyle(root).getPropertyValue('--bg').trim());
const TYPED = {};
const sw3 = { ok: () => good, warn: () => icon('alert').replace('"i"', '"i look"'), bad: () => icon('error').replace('"i"', '"i wrong"') };

function toolKit() {
  const s = D().switches, one = (ic, k, arg) => `<button data-do="quick" data-arg="${arg}"><span class="orb">${icon(ic)}</span><b>${t(k)}</b></button>`;
  const main = (s.apps ? one('apps','q_apps','apps') : '') + (hasLibrary() ? one('library','q_library','library') : '') + one('flashcheck','q_check','check') + one('network','q_net','net');
  const advanced = (s.other ? one('rom','q_rom2','rom') : '') + (s.other && s.tools ? one('command','q_term','term') : s.pc ? one('pc','q_pc2','pc') : '') + (s.other && s.edl ? one('edl','q_edl','edl') : '') + (s.tools ? one('logs','q_logs','logs') : '');
  return `<div class="gl kit">${typeof setupDiscovery === 'function' ? setupDiscovery(main, advanced) : main+advanced}</div>` + newFeatureLabs() + (typeof newSmartTools === 'function' ? newSmartTools() : '');

}

// ---- apps with their data ----
/** Logins can only be read with root. Over Shizuku there are the apps, their big files, messages and calls. */
const canLogin = () => canRead() && S.appFull !== false;
const KINDS = ['@contacts', '@sms', '@calls', '@wifi'], kindOf = p => p.slice(1), many = n => Number(n).toLocaleString('en');
const kindTile = (k, on, doit) => { const n = S.data ? S.data[k] : null; return `<button class="app" data-do="${doit}" data-arg="${k}" aria-pressed="${on}"${n === undefined ? ' disabled' : ''}><span class="orb">${icon(kindOf(k))}</span><b>${t('dt_' + kindOf(k))}</b><span>${n === undefined ? t(k === '@wifi' && !canLogin() ? 'dt_root' : 'dt_no') : n === null ? '&nbsp;' : many(n)}</span>${icon('check')}</button>`; };
const trio = (sel, doit) => `<div class="appgrid trio">${KINDS.map(k => kindTile(k, sel.has(k), doit)).join('')}</div>`;
async function readApps() {
  if (S.appsBusy) return;
  S.appsBusy = true; S.appErr = null;
  try {
    const l = await call('apps'); l.sort((a, b) => a.label.localeCompare(b.label));
    const x = await call('appSizes'); S.appFull = x.full !== false; S.appWhy = x.why; for (const a of l) { a.data = x.sizes[a.pkg] || 0; a.keys = x.keys[a.uid] || 0; }
    S.apps = l; const have = new Set(l.map(a => a.pkg)); for (const p of [...S.appSel]) if (!have.has(p) && p[0] !== '@') S.appSel.delete(p);
  } catch (e) { S.appErr = e; }
  S.appsBusy = false; draw();
  if (S.apps) { S.data = await call('phoneData').catch(() => ({})); for (const k of KINDS) if (S.data[k] === undefined) S.appSel.delete(k); if (S.page === 'apps') draw(); }
}
async function readSaved() { if (S.savedBusy) return; S.savedBusy = true; try { S.appFiles = await call('appFiles'); } catch (e) { S.appFiles = []; oops(e); } S.savedBusy = false; if (['backup', 'home'].includes(S.page) && !W) draw(); }
const later = f => { setTimeout(f, 0); };
const appIcon = p => `<img src="/icon/${encodeURIComponent(p)}" alt="" loading="lazy">`;
const appWeight = a => a.size + (a.data || 0);
const savedOf = pkg => (S.appFiles || []).filter(f => f.pkg === pkg).reduce((a, f) => Math.max(a, f.time), 0);
const appTile = (a, on, doit) => `<button class="app" data-do="${doit}" data-arg="${h(a.pkg)}" aria-pressed="${on}"><span class="pic">${appIcon(a.pkg)}${a.keys ? `<i>${icon('key')}</i>` : ''}</span><b>${h(a.label)}</b><span>${bytes(appWeight(a))}</span>${icon('check')}</button>`;
const appsShown = () => { const q = S.appQ.trim().toLowerCase(); return (S.apps || []).filter(a => (!q || (a.label + ' ' + a.pkg).toLowerCase().includes(q)) && (!S.appNew || !savedOf(a.pkg))); };
/** The part of the page that changes with every tapped app, so the icons themselves are not drawn again. */
function appsGo() {
  const l = (S.apps || []).filter(a => S.appSel.has(a.pkg)), k = l.filter(a => a.keys).map(a => a.label), d = KINDS.filter(x => S.appSel.has(x)).length, size = bytes(l.reduce((n, a) => n + appWeight(a), 0));
  return (k.length ? note('key', '', t('ap_keys_l', { l: h(k.slice(0, 6).join(', ') + (k.length > 6 ? ' +' + (k.length - 6) : '')) })) : '') + btn(d ? t(l.length ? 'dt_go_s' : 'dt_go', { n: d + l.length, s: size }) : l.length ? t('ap_go', { n: l.length, s: size }) : t('ap_go0'), 'appsBackup', { cls: 'main', icon: 'apps', off: !l.length && !d });
}
function appsTab() {
  // Root came later than the list: read it again, now with the logins.
  if (S.appFull === false && S.appWhy === 'shizuku' && canRead()) { S.apps = null; S.appFull = undefined; }
  const top = `<div class="head" style="margin-top:6px"><h1 style="flex:1">${t('apps_data_title')}</h1></div>`, l = appsShown(), all = l.length && l.every(a => S.appSel.has(a.pkg));
  let main;
  if (S.env.mode === 'none') main = note('root', '', t('ap_need'), btn(t('ap_show'), 'appsShow', { cls: 'slim main' }));
  else if (S.appErr) main = note('alert', '', errText(S.appErr), btn(t('nt_again'), 'appsAgain', { cls: 'slim' }), true);
  else if (!S.apps) { later(readApps); main = `<div class="gl pad busy">${icon('update').replace('"i"', '"i spin"')}<span>${t('ap_loading')}</span></div>`; }
  else {
    const part = S.appAll || S.appQ ? l : l.slice(0, 16);
    main = (S.appFull === false ? note('unlock', t('ap_light_t'), t(S.appWhy === 'hidden' ? 'ap_light_h' : 'ap_light'), btn(t(S.appWhy === 'hidden' ? 'nt_again' : 'allow_root'), S.appWhy === 'hidden' ? 'appsFresh' : 'appsRoot', { cls: 'slim' })) + '<div style="height:12px"></div>' : '') + `<section class="gl pad" style="padding:14px 14px 6px"><h3 style="margin:0 4px">${t('dt_t')}</h3>${trio(S.appSel, 'app')}</section><section class="gl pad" style="padding:16px 14px;margin-top:12px"><label><input type="text" id="aq" data-in="appQ" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(S.appQ)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>
        <div class="chips" style="margin:12px 0 4px"><button class="chip" data-do="appsAll" aria-pressed="${!!all}">${t(all ? 'select_none' : 'select_all')}</button><button class="chip" data-do="appsNew" aria-pressed="${S.appNew}">${t('ap_only_new')}</button></div>
        ${l.length ? `<div class="appgrid">${part.map(a => appTile(a, S.appSel.has(a.pkg), 'app')).join('')}</div>` : `<p class="soft" style="margin:12px 4px">${t('ap_none_found')}</p>`}
        ${l.length > 16 && !S.appQ ? btn(S.appAll ? t('ap_few') : t('ap_show_all', { n: l.length }), 'appsMore', { cls: 'slim', icon: S.appAll ? 'up' : 'down' }) : ''}</section>
      <section class="gl pad" style="margin-top:12px;padding-top:6px">${toggle(S.appBig, 'big', t('ap_big'), t('ap_big_s'), 'appBig')}${toggle(S.appSame, 'same', t('ap_same'), t('ap_same_s'), 'appSame')}${row('password', t('lk_t'), t(S.lock ? 'lk_on' : 'lk_off'), 'lockOpen')}<div id="appsgo">${appsGo()}</div><p class="soft small" style="margin-top:10px">${t('ap_close_note')}</p></section>`;
  }
  if (S.env.storage && S.appFiles === null) later(readSaved);
  const f = S.appFiles || [];
  return top + `<p class="soft" style="margin:-4px 4px 12px">${t(S.appFull === false ? 'ap_intro_l' : 'ap_intro')}</p>` + main
    + `<h2>${t('ap_files')}</h2>${f.length > 1 ? `<div style="margin-bottom:12px">${rows(row('many', t('mr_t'), t('mr_row'), 'manyOpen'))}</div>` : ''}${f.length ? rows(f.map((x, i) => `<button class="row" data-do="appOpen" data-arg="${i}">${x.pkg[0] === '@' ? `<span class="ico orb">${icon(kindOf(x.pkg))}</span>` : `<img class="ico" src="/saved/${encodeURIComponent(x.file)}" alt="" loading="lazy">`}<span class="grow"><b>${x.pkg[0] === '@' ? t('dt_n_' + kindOf(x.pkg), { n: many(x.count) }) : h(x.label)}</b><span>${when(x.time)}, ${bytes(x.size)}</span></span>${x.locked ? icon('lock').replace('"i"', '"i end"') : ''}${icon('next').replace('"i"', '"i end"')}</button>`).join('')) : `<p class="soft" style="margin:0 4px">${t('ap_files_none')}</p>`}
    <div style="height:12px"></div>${rows(row('cloud', t('cl_get'), t('cl_get_s'), 'cloudGet'))}`;
}
function appSheet(f) {
  const here = f.installed, there = here >= f.code, older = here >= 0 && here < f.code, o = { back: false, big: f.big };
  const fit = () => { o.light = !!f.light || !canLogin(); o.how = !o.light ? 'both' : !f.big ? 'app' : there ? 'data' : 'both'; }; fit();
  const way = (k, off) => { const light = o.light; return `<button class="pick" role="radio" aria-checked="${o.how === k}" data-do="appHow" data-arg="${k}"${off ? ' disabled style="opacity:.5"' : ''}><i></i><span class="grow"><b>${t((light ? 'al_' : 'as_') + k)}</b><span>${t((light ? 'al_' : 'as_') + k + '_s')}</span></span></button>`; };
  openSheet(() => h(f.label), () => {
    const light = o.light, about = `<p class="soft">${t('as_from', { v: h(f.version), d: when(f.time) })}. ${bytes(f.size)}${f.locked ? '. ' + t('as_locked') : ''}${f.light ? '. ' + t('al_file') : ''}</p>` + (f.apk ? `<div class="tags start">${[['app', t('sz_apk'), f.apk], ['key', t('sz_in'), f.inside], ['big', t('sz_big'), f.large]].filter(x => x[2]).map(x => `<span class="tag">${icon(x[0])}${x[1]} ${bytes(x[2])}</span>`).join('')}${f.allowed ? `<span class="tag">${icon('permission')}${t('sz_perm', { n: f.allowed })}</span>` : ''}</div>` : '');
    if (!o.back) return about + `<div style="margin-top:8px">${row('restore', t('as_restore'), t(light ? f.big ? 'al_both' : 'al_app' : 'as_both'), 'appBack')}${row('verify', t('as_check'), t('as_check_s'), 'appCheck')}${row('cloud', t('cl_send'), t('cl_send_s'), 'cloudApp')}${row('trash', t('delete'), '', 'appAsk')}</div>`;
    const no = light ? note('key', '', t(f.light ? 'al_none' : 'al_root')) : '';
    if (light && !f.big && there) return about + no + note('ok', '', t('al_there'));
    return about + `<div role="radiogroup" style="margin-top:14px">${light && !f.big ? '' : way('both', light && there) + way('data', here < 0 || older)}${way('app', there)}</div>${f.big && !light && o.how !== 'app' ? toggle(o.big, 'big', t('ap_big'), t('ap_big_s'), 'appBackBig') : ''}
      ${here < 0 ? note('app', '', t('as_missing')) : here > f.code ? note('app', '', t(light ? 'al_newer' : 'as_newer')) : ''}${no}${o.how !== 'app' && here >= 0 ? note('alert', '', t(light ? 'al_replaces' : 'as_replaces'), '', true) : ''}${f.keys && o.how !== 'app' && !light ? note('key', '', t('as_keys', { n: f.keys })) : ''}<div class="btns">${hold(t('as_hold'), 'appRestore')}</div>`;
  }, { app: f, o, fit });
}

/** A saved file of messages, calls or networks. */
function dataSheet(f) {
  const k = kindOf(f.pkg);
  openSheet(() => t('dt_' + k), () => `<p class="soft">${t('dt_n_' + k, { n: many(f.count) })}, ${when(f.time)}. ${bytes(f.size)}${f.locked ? '. ' + t('as_locked') : ''}</p><p class="soft small" style="margin-top:8px">${t('dt_back_s')}${k === 'sms' ? ' ' + t('dt_mms') : k === 'wifi' ? ' ' + t('dt_wifi_l') : ''}</p>
    <div class="btns">${btn(t('dt_back'), 'dataBack', { cls: 'main', icon: 'restore' })}</div><div style="margin-top:8px">${k === 'wifi' ? row('show', t('dt_show'), '', 'dataShow') : ''}${row('verify', t('as_check'), t('as_check_s'), 'appCheck')}${row('cloud', t('cl_send'), t('cl_send_s'), 'cloudApp')}${row('trash', t('delete'), '', 'appAsk')}</div>`, { app: { ...f, label: t('dt_' + k) } });
}
async function showNetworks(file, password) {
  try {
    const l = await call('dataShow', { file, password });
    openSheet(() => t('dt_wifi'), () => l.map(o => `<div class="row">${icon(o.sec === 'other' ? 'users' : 'wifi')}<span class="grow"><b>${h(o.ssid)}</b><span class="val">${o.pass ? h(o.pass) : t(o.sec === 'other' ? 'dt_eap' : 'dt_open')}</span></span>${o.pass ? `<button class="tool" data-do="copy" data-arg="${h(o.pass)}" aria-label="${t('dt_pw', { n: h(o.ssid) })}">${icon('copy')}</button>` : ''}</div>`).join(''));
  } catch (e) { ['E_NEED_PASSWORD', 'E_BAD_PASSWORD'].includes(e.code) ? passSheet(e, p => showNetworks(file, p)) : oops(e); }
}

// ---- the password ----
const pwField = (id, label, hint) => `<label class="field"><span>${label}</span><input type="password" id="${id}" maxlength="100" autocomplete="off">${hint ? `<small>${hint}</small>` : ''}</label>`;
function lockSheet(why, next, without) { openSheet(() => t('lk_t'), () => `<p class="soft">${t(why || 'lk_why')}</p>${pwField('pw1', t('ad_pass'), t('ad_pass_h'))}${pwField('pw2', t('ad_pass2'))}${note('alert', '', t('lk_forget') + (S.lock ? ' ' + t('lk_new') : ''))}<div class="btns">${btn(t(S.lock ? 'lk_change' : 'lk_set'), 'lockSet', { cls: 'main', icon: 'password' })}${S.lock ? btn(t('lk_remove'), 'lockOff', { cls: 'red' }) : without ? btn(t('lk_without'), 'lockSkip') : ''}</div>`, { still: true, next }); }
function passSheet(e, go) { openSheet(() => t('pw_t'), () => `<p class="soft">${e.code === 'E_BAD_PASSWORD' ? errText(e) : t('pw_s')}</p>${pwField('pw1', t('ad_password'))}<div class="btns">${btn(t('pw_go'), 'passGo', { cls: 'main', icon: 'unlock' })}</div>`, { still: true, go }); $('pw1').focus(); }
/** Starts work on a locked file. Asks for its password only when the one kept on this phone does not fit. */
function startLocked(method, args, kind, tiles = []) { start(method, args, kind, tiles, e => (['E_NEED_PASSWORD', 'E_BAD_PASSWORD'].includes(e.code) ? passSheet(e, p => startLocked(method, { ...args, password: p }, kind, tiles)) : oops(e))); }
async function toCloud(what, name) {
  if (!S.lock) return lockSheet('lk_first', () => toCloud(what, name));
  try { const u = await ask3('create', name + '.v60safe'); if (u) need(['notify'], () => start('cloudSend', { ...what, token: u.token }, 'cloudSend')); } catch (e) { oops(e); }
}
async function fromCloud() { need(['files', 'notify'], async () => { try { const u = await ask3('fetch'); if (u) startLocked('cloudGet', { token: u.token, size: u.size, file: u.name }, 'cloudGet'); } catch (e) { oops(e); } }); }

const JOB_END = {
  vaultSeal:()=>[vaultWord('Encrypted copy saved','Encrypted copy save ho gayi'),[vaultWord('Original backup unchanged.','Original backup nahi badla.')]],
  vaultVerify:()=>[vaultWord('Integrity verified','Integrity verify ho gayi'),[]],
  vaultRestore:x=>[vaultWord('Separate backup imported','Alag backup import ho gaya'),[t('d_folder',{f:h(x.folder)})]],
  dataRestore: x => { const l = x.failed || [], sms = x.type === '@sms'; return [x.added ? t('dt_added', { n: many(x.added) }) : x.had && !x.lost ? t('dt_all_there') : t('dt_added', { n: 0 }), [x.had && x.added ? t('dt_had', { n: many(x.had) }) : '', l.length ? t('dt_left', { l: h(l.join(', ')) }) : x.lost ? t('dt_lost', { n: many(x.lost) }) : '', sms && x.added ? t('dt_soon') : ''].filter(Boolean), !x.lost]; },
  apps: (x, a) => { const f = x.failed || []; return [!x.saved && x.same ? t('d_all_same') : t((a.pkgs || []).some(p => p[0] === '@') ? 'd_items' : 'd_apps', { n: x.saved }), [x.same ? t('d_same', { n: x.same }) : '', f.length ? t('d_backup_part_s', { l: h(f.join(', ')) }) : '', t('d_apps_s'), x.light ? t('d_apps_l') : '', x.left ? t('d_apps_left', { n: many(x.left) }) : '', x.locked || x.light && !(a.pkgs || []).some(p => p[0] === '@') ? '' : t('d_apps_open')].filter(Boolean), !f.length]; },
  appRestore: x => [t('d_app', { n: h(x.label) }), x.light ? [t('d_app_l')].concat(x.later ? [t('d_app_later')] : []) : [t('d_app_s')].concat(x.keys ? [t('d_app_keys')] : []), !x.later, btn(t('as_open'), 'appLaunch', { cls: 'main', arg: x.pkg, icon: 'app' })],
  cloudSend: () => { if (S.env && S.env.set) S.env.set.lastCloud = String(Date.now()); return [t('cl_sent'), [t('cl_sent_s')]]; },
  cloudGet: x => [t('cl_got'), [t('d_folder', { f: h(x.folder) })]]
};

// ---- by itself ----
const autoSet = () => ({ on: false, days: 7, charging: true, keep: 3, parts: true, apps: [], ...(S.auto ? S.auto.auto : {}) });
async function saveAuto(change) { try { S.auto = await call('auto', { auto: { ...autoSet(), ...change } }); draw(); } catch (e) { oops(e); } }
function autoTab() {
  const a = autoSet(), last = S.auto && S.auto.last || {}, chips = (key, list, name) => `<div class="chips">${list.map(x => `<button class="chip" data-do="autoPick" data-arg="${key}:${x}" aria-pressed="${a[key] === x}">${name(x)}</button>`).join('')}</div>`;
  const apps = a.apps.length ? t('au_apps_n', { n: a.apps.length }) : t('au_apps_0');
  return `<div class="head" style="margin-top:6px"><h1 style="flex:1">${t('au_t')}</h1></div><section class="gl pad" style="padding-top:6px;padding-bottom:14px">${toggle(a.on, 'auto', t(a.on ? 'on' : 'off'), t('au_s'), 'autoOn')}
    ${a.on ? `<p class="sub" style="margin-top:12px">${t('au_every')}</p>${chips('days', [1, 7, 30], x => t('au_' + x))}<div style="margin-top:10px">${toggle(a.parts, 'chip', t('au_parts'), '', 'autoFlip', 'parts')}${D().switches.apps ? row('apps', t('au_apps'), apps, 'autoApps') : ''}${toggle(a.charging, 'battery', t('au_charge'), '', 'autoFlip', 'charging')}</div>
    <p class="sub" style="margin-top:12px">${t('au_keep')}</p>${chips('keep', [2, 3, 5, 10], String)}<p class="soft small" style="margin-top:8px">${t('au_keep_s')}</p>` : ''}</section>
    ${a.on ? note(canRead() ? 'root' : 'shizuku', '', t(canRead() ? 'au_root' : 'au_shizuku')) + rows(row('motion', t('au_now'), t('au_now_s'), 'autoNow', { off: !a.parts && !a.apps.length }) + row(last.ok === false ? 'alert' : 'save', t('au_last'), last.time ? t(last.ok ? 'au_last_ok' : 'au_last_bad', { d: when(last.time) }) + (last.ok ? '' : '. ' + errText({ code: last.code, detail: last.detail })) : t('au_last_none'), '', { end: ' ' })) : ''}
    ${S.auto && S.auto.used ? `<p class="soft small" style="margin:14px 4px 0">${t('au_used', { s: bytes(S.auto.used) })}</p>` : ''}`;
}
function autoAppsSheet() {
  const sel = new Set(autoSet().apps); let q = '';
  openSheet(() => t('ap_pick_auto'), () => { const l = (S.apps || []).filter(a => (a.label + ' ' + a.pkg).toLowerCase().includes(q.trim().toLowerCase())); return `<label style="display:block;margin:4px 0 12px"><input type="text" id="find" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(q)}" autocomplete="off" autocapitalize="off" spellcheck="false"></label>${q ? '' : trio(sel, 'autoApp')}${S.apps ? `<div class="appgrid">${l.map(a => appTile(a, sel.has(a.pkg), 'autoApp')).join('')}</div>` : `<p class="soft">${t('ap_loading')}</p>`}<div class="btns stuck">${btn(t('done') + (sel.size ? ' (' + sel.size + ')' : ''), 'autoAppsDone', { cls: 'main' })}</div>`; }, { find: v => { q = v; }, sel });
  if (!S.apps) readApps();
}

// ---- two backups side by side ----
function compareSheet(a) {
  const others = (S.history || []).filter(b => b.name !== a.name && b.parts.some(p => a.parts.some(x => x.name === p.name))), o = { b: others.find(b => b.time < a.time && own(b)) || others[0] };
  if (!others.length) return confirmSheet(() => t('cmp'), () => t('cmp_no'), () => btn(t('done'), 'closeSheet'));
  openSheet(() => t('cmp'), () => {
    const m = new Map(o.b.parts.map(p => [p.name, p])), l = a.parts.map(p => ({ name: p.name, size: p.size, s: !m.has(p.name) ? 'only_a' : m.get(p.name).sha === p.sha ? 'same' : 'diff' })).concat(o.b.parts.filter(p => !a.parts.some(x => x.name === p.name)).map(p => ({ name: p.name, size: p.size, s: 'only_b' })));
    const both = l.filter(x => x.s === 'same' || x.s === 'diff'), d = both.filter(x => x.s === 'diff'); l.sort((x, y) => 'dbas'.indexOf(x.s === 'diff' ? 'd' : x.s === 'same' ? 's' : 'b') - 'dbas'.indexOf(y.s === 'diff' ? 'd' : y.s === 'same' ? 's' : 'b'));
    return `<p class="soft">${h(a.name)}, ${when(a.time)}</p><p class="sub">${t('cmp_pick')}</p>${others.slice(0, 8).map(b => `<button class="pick" role="radio" aria-checked="${b === o.b}" data-do="cmpWith" data-arg="${h(b.name)}"><i></i><span class="grow"><b>${h(b.name)}</b><span>${when(b.time)}</span></span></button>`).join('')}
      <p style="font-weight:650;margin:18px 0 10px">${d.length ? t('cmp_some', { a: d.length, n: both.length }) : t('cmp_none', { n: both.length })}</p><div class="tiles">${l.map(x => `<div class="tile ${x.s}"><b>${nm(x.name)}</b><span>${t('cmp_' + x.s)}</span></div>`).join('')}</div>${d.some(x => /^modemst/.test(x.name)) ? `<p class="soft small" style="margin-top:12px">${t('cmp_hint')}</p>` : ''}`;
  }, { others, o });
}

// ---- before flashing ----
function flashChecks() {
  const e = S.env, f = S.pf, sys = f.sys || {}, saved = savedNames(), n = ALL18.filter(x => saved.has(x)).length, mine = (S.history || []).filter(b => b.mine !== false), last = mine.find(own), old = last ? Math.floor((Date.now() - last.time) / 864e5) : 0;
  const boot = mine.some(b => b.parts.some(p => /^boot(_[ab])?$/.test(p.name))), low = e.battery >= 0 && e.battery < 30, bad = f.file && f.file.devices && e.device && !f.file.devices.split(',').some(d => d.trim().toLowerCase() === e.device.toLowerCase());
  const l = [['root', 'pf_root', canRead() ? ['ok', t('pf_ok')] : ['bad', t('s_root_no')], canRead() ? '' : 'pfRoot'],
    ['unlock', 'pf_lock', sys.unlocked === true ? ['ok', t('pf_lock_yes')] : sys.unlocked === false ? ['bad', t('pf_lock_no')] : ['warn', t('pf_unknown')]],
    ['battery', 'pf_battery', low ? [e.plugged ? 'warn' : 'bad', t('pf_battery_low', { n: e.battery })] : ['ok', e.battery >= 0 ? e.battery + '%' : t('pf_ok')]],
    ['backup', 'pf_backup', n < 18 && !(S.parts.here && ALL18.every(x => saved.has(x) || isMissing(x))) ? ['bad', t('pf_backup_no', { n })] : old > 60 ? ['warn', t('pf_backup_old', { d: old })] : ['ok', t('hero_last', { d: when(last.time) })], 'pfBackup'],
    ['bootimg', 'pf_boot', boot ? ['ok', t('pf_ok')] : ['warn', t('pf_boot_no')]],
    ['disk', 'pf_space', e.diskFree < 6e9 ? ['warn', t('pf_space_low', { s: bytes(e.diskFree) })] : ['ok', t('m_free', { a: bytes(e.diskFree), b: bytes(e.diskSize) })]]];
  if (!f.file) l.push(['rom', 'pf_file', ['warn', t('pf_file_no')], 'pfPick']);
  else l.push(['rom', 'pf_file', f.res && f.res.bad.length ? ['bad', t('pf_broken', { l: h(f.res.bad.slice(0, 4).join(', ')) })] : bad ? ['bad', t('pf_for', { a: h(f.file.devices), b: h(e.device) })] : f.want && f.res && !sameSha() ? ['bad', t('pf_sha_no')] : f.res ? ['ok', h(f.file.name) + '. ' + t('pf_fine')] : ['warn', h(f.file.name) + ', ' + bytes(f.file.size)], 'pfPick']);
  return l;
}
const cleanSha = s => (String(s || '').toLowerCase().match(/[0-9a-f]{64}/) || [''])[0], sameSha = () => cleanSha(S.pf.want) === S.pf.res.sha256;
function shaLine() { const f = S.pf; return f.want && f.res ? note(sameSha() ? 'ok' : 'alert', '', t(sameSha() ? 'pf_sha_ok' : 'pf_sha_no'), '', !sameSha()) : ''; }
async function preflight(keep) {
  if (!S.pf || !keep) S.pf = { ...(keep ? S.pf : {}) };
  openSheet(() => t('pf_t'), () => {
    const l = flashChecks(), f = S.pf, open = l.filter(x => x[2][0] !== 'ok').length;
    return `<p style="font-weight:650">${open ? t('pf_some', { n: open }) : t('pf_all_ok')}</p><p class="soft small" style="margin:2px 0 6px">${t('pf_s')}</p>${l.map(x => row(x[0], t(x[1]), x[2][1], x[3] || '', { end: sw3[x[2][0]]() })).join('')}
      ${f.file ? `${f.res ? `<p class="sub">${t('pf_sha')}</p><button class="code" data-do="copy" data-arg="${h(f.res.sha256)}">${h(f.res.sha256)}</button><label class="field" style="margin-top:12px"><span>${t('pf_sha_paste')}</span><input type="text" id="sha" data-in="sha" value="${h(f.want || '')}" maxlength="200" autocomplete="off" autocapitalize="off" spellcheck="false"></label><div id="shaline">${shaLine()}</div>` : ''}
      <div class="btns">${f.res ? '' : btn(t('pf_full'), 'pfFull', { icon: 'verify', cls: 'main' })}${btn(t('pf_next'), 'pfNext', { icon: 'flash', cls: f.res ? 'main' : '', off: !canRead() && f.file.kind !== 'rom' })}</div>` : `<div class="btns">${btn(t('pf_choose'), 'pfPick', { cls: 'main', icon: 'files' })}</div>`}`;
  }, { pf: true });
  try { const [sys, env] = [await call('preflight'), await call('env')]; S.pf.sys = sys; S.env = env; if (sheet && sheet.pf) drawSheet(); } catch (e) { oops(e); }
}
function inspected(r) { S.pf.res = { sha256: r.sha256, bad: r.bad || [], zip: r.zip }; closeWork(); preflight(true); }

// ---- IMEI and network ----
function netSheet() {
  S.net = null;
  openSheet(() => t('nt_t'), () => {
    const r = S.net; if (!r || r === 'busy') return `<p class="soft">${t('nt_s')}</p><div class="btns">${btn(t(r ? 'nt_busy' : 'nt_go'), 'netGo', { cls: 'main', icon: 'network', off: !!r })}</div>`;
    const sim = /LOADED|READY|PIN|PUK|LOCKED/.test(r.sim.replace(/NOT_READY/g, '')), nets = r.blank.filter(x => !x.startsWith('modem_')), st = (ok, a, b, un) => (ok === null ? sw3.warn() + '|' + un : ok ? sw3.ok() + '|' + a : sw3.bad() + '|' + b).split('|'), line = (ic, name, x) => row(ic, name, x[1], '', { end: x[0] });
    let words, steps, tools = '', want = null;
    if (r.airplane) { words = t('nt_air') + '. ' + t('nt_air_s'); steps = []; tools = btn(t('nt_airplane'), 'netAir', { icon: 'airplane', cls: 'main' }); }
    else if (!r.modem) { words = t('nt_m'); steps = ['nt_m1', 'nt_m2', 'nt_m3']; want = ['modem_a', 'modem_b']; }
    else if (r.imei === false) { words = t('nt_e'); steps = ['nt_e1', 'nt_e2', 'nt_e3']; want = ['modemst1', 'modemst2', 'fsg', 'fsc']; }
    else if (!sim) { words = ''; steps = ['nt_s1', 'nt_s2', 'nt_f3']; }
    else { words = t('nt_fine'); steps = ['nt_f1', 'nt_f2', 'nt_f3', 'nt_f4']; tools = btn(t('nt_apn'), 'netApn', { icon: 'settings', cls: 'main' }) + btn(t('nt_airplane'), 'netAir', { icon: 'airplane' }); }
    if (want) { const b = healthy(want); tools = b ? btn(t('nt_restore'), 'netRestore', { icon: 'restore', cls: 'main', arg: want.join() }) : note('alert', '', t('nt_no_backup'), '', true); }
    return line('chip', t('nt_modem'), st(r.modem, t('nt_yes'), t('nt_no_modem'))) + line('phone', t('nt_imei'), st(r.imei, t('nt_yes'), t('nt_no_imei'), t('nt_unknown') + '. ' + t('nt_dial'))) + line('sim', t('nt_sim'), st(sim, t('nt_sim_ok'), t('nt_sim_no'))) + line('disk', t('nt_efs'), st(!nets.length, t('nt_full'), t('nt_blank', { l: h(nets.join(', ')) })))
      + `<p class="sub">${t('nt_do')}</p>${words ? `<p>${words}</p>` : ''}${steps.length ? `<ol>${steps.map(x => `<li>${t(x)}</li>`).join('')}</ol>` : ''}<div class="btns">${tools}${isLink(D().places.guide) ? btn(t('nt_guide'), 'siteOpen', { icon: 'website', arg: D().places.guide }) : ''}${btn(t('nt_again'), 'netGo', { icon: 'update' })}</div>`;
  }, { net: true });
}
/** The newest backup of this very phone that holds one of these partitions, and not empty. */
const healthy = names => (S.history || []).find(b => b.mine === true && b.parts.some(p => names.includes(p.name) && !p.blank));

// ---- the library and donations ----
function librarySheet() {
  const d = D(), l = d.posts.filter(p => p.on !== false && p.icon === 'rom');
  openSheet(() => t('li_t'), () => `<p class="soft">${t('li_s', { u: h(d.places.library.split('/')[2]) })}</p><div class="btns" style="margin-bottom:6px">${btn(t('li_open'), 'siteOpen', { cls: 'main', icon: 'library', arg: d.places.library })}</div><p class="soft small">${t('li_none')}</p>${l.length ? `<p class="sub">${t('li_pinned', { n: h(d.owner.name) })}</p>${l.map(p => row('rom', h(two(p.title)), h(two(p.text)).slice(0, 120), 'openPost', { arg: d.posts.indexOf(p) })).join('')}` : ''}<p class="sub">${t('li_then')}</p>${row('flashcheck', t('pf_t'), t('li_then1'), 'quick', { arg: 'check' })}`);
}
function donateSection() {
  const d = D(), l = d.switches.donate ? shown(d.donate).filter(x => x.value) : [];
  return l.length ? `<h2>${t('dn_t', { n: h(d.owner.name) })}</h2><p class="soft" style="margin:-6px 4px 12px">${t('dn_s')}</p>${rows(l.map(x => { const name = h(two(x.title)); return `<div class="row">${icon(DONATE_ICONS.includes(x.icon) ? x.icon : 'donate')}<span class="grow"><b>${name}</b><span class="val">${h(x.value)}</span>${x.name ? `<span>${t('dn_name')}: ${h(x.name)}</span>` : ''}</span><button class="tool" data-do="${isLink(x.value) ? 'open' : 'copy'}" data-arg="${h(x.value)}" aria-label="${isLink(x.value) ? t('open') : t('dn_copy', { t: name })}">${icon(isLink(x.value) ? 'website' : 'copy')}</button></div>`; }).join(''))}` : '';
}

const typedAgain = id => { const e = $(id); if (e) { e.focus({ preventScroll: true }); e.setSelectionRange(e.value.length, e.value.length); } };
TYPED.appQ = (v, x) => { S.appQ = v; const at = x.selectionStart; draw(); const e = $('aq'); if (e) { e.focus({ preventScroll: true }); e.setSelectionRange(at, at); } };
TYPED.sha = v => { S.pf.want = v; $('shaline').innerHTML = shaLine(); };
Object.assign(DO, {
  appsShow() { need(['shell'], readApps); }, appsFresh() { S.apps = null; S.appErr = null; S.appFull = undefined; draw(); }, appsRoot() { need(['root'], draw); }, appsAgain() { S.appErr = null; draw(); },
  app(p) { const on = !S.appSel.has(p); on ? S.appSel.add(p) : S.appSel.delete(p); document.querySelectorAll('#page .app').forEach(b => { if (b.dataset.arg === p) b.setAttribute('aria-pressed', on); }); $('appsgo').innerHTML = appsGo(); },
  appsAll() { const l = appsShown(), all = l.every(a => S.appSel.has(a.pkg)); l.forEach(a => all ? S.appSel.delete(a.pkg) : S.appSel.add(a.pkg)); draw(); }, appsNew() { S.appNew = !S.appNew; draw(); }, appsMore() { S.appAll = !S.appAll; draw(); }, appBig() { S.appBig = !S.appBig; draw(); }, appSame() { S.appSame = !S.appSame; draw(); },
  appsBackup() {
    const go = () => need(['shell', 'files', 'notify'], () => { const l = S.apps.filter(a => S.appSel.has(a.pkg)); const k = KINDS.filter(x => S.appSel.has(x)); start('appsBackup', { pkgs: k.concat(l.map(a => a.pkg)), big: S.appBig, same: S.appSame }, 'apps', k.map(x => ({ dev: x, name: t('dt_' + kindOf(x)), size: 0, sub: S.data && S.data[x] !== undefined ? many(S.data[x]) : ' ' })).concat(l.map(a => ({ dev: a.pkg, name: a.label, size: appWeight(a) })))); });
    if (!S.lock && S.env.set.lockAsked !== '1') { set('lockAsked', '1'); lockSheet('lk_why', go, true); } else go();
  },
  appOpen(i) { const f = S.appFiles[i]; f.pkg[0] === '@' ? dataSheet(f) : appSheet(f); }, dataBack() { const f = sheet.app.file; need(['shell', 'files', 'notify'], () => startLocked('appRestore', { file: f }, 'dataRestore')); }, dataShow() { showNetworks(sheet.app.file); }, appBack() { const s = sheet; need(['shell'], () => { sheet = s; s.fit(); s.o.back = true; drawSheet(true); }); }, appHow(k) { sheet.o.how = k; drawSheet(); }, appBackBig() { sheet.o.big = !sheet.o.big; drawSheet(); },
  appRestore() { const { app, o } = sheet; need([o.light || o.how === 'app' ? 'shell' : 'root', 'files', 'notify'], () => startLocked('appRestore', { file: app.file, app: o.how !== 'data', data: !o.light && o.how !== 'app', big: o.how !== 'app' && !!app.big && (o.light || o.big) }, 'appRestore')); },
  appCheck() { startLocked('appCheck', { file: sheet.app.file, label: sheet.app.label }, 'verify'); }, cloudApp() { const f = sheet.app.file; toCloud({ file: f }, f.replace(/\.v60app$/, '')); }, cloudBackup() { const n = sheet.backup.name; toCloud({ name: n }, n); }, cloudGet: fromCloud,
  appAsk() { const f = sheet.app; confirmSheet(() => t('delete'), () => t('delete_q', { n: h(f.label) }).split('?')[0] + '?', () => hold(t('hold_delete'), 'appDelete', { cls: 'red', arg: f.file })); }, async appDelete(file) { try { S.appFiles = await call('appDelete', { file }); closeSheet(); draw(); } catch (e) { oops(e); } }, appLaunch(p) { closeWork(); Native.launch(p); },
  lockOpen() { lockSheet(); }, async lockSet() { const a = $('pw1').value, b = $('pw2').value, next = sheet.next; if (a.length < 8) return toast(t('E_PASSWORD_SHORT')); if (a !== b) return toast(t('ad_pass_diff')); try { S.lock = (await call('lock', { password: a })).on; closeSheet(); toast(t('lk_done')); draw(); if (next) next(); } catch (e) { oops(e); } },
  async lockOff() { try { S.lock = (await call('lock', { off: true })).on; closeSheet(); toast(t('lk_gone')); draw(); } catch (e) { oops(e); } }, lockSkip() { const n = sheet.next; closeSheet(); n(); }, passGo() { const p = $('pw1').value, go = sheet.go; closeSheet(); go(p); },
  autoOn() { const on = !autoSet().on, sh = S.env.mode === 'shizuku_adb'; if (!on) return saveAuto({ on }); need([sh ? 'shell' : 'root', 'files', 'tell'], () => saveAuto(S.env.mode === 'shizuku_adb' ? { on, parts: false } : { on })); }, autoPick(a) { const [k, v] = a.split(':'); saveAuto({ [k]: +v }); }, autoFlip(k) { const v = !autoSet()[k], go = () => saveAuto({ [k]: v }); k === 'parts' && v ? need(['root'], go) : go(); }, autoApps: autoAppsSheet,
  autoApp(p) { const s = sheet.sel; s.has(p) ? s.delete(p) : s.add(p); document.querySelectorAll('#sheet .app').forEach(b => { if (b.dataset.arg === p) b.setAttribute('aria-pressed', s.has(p)); }); document.querySelector('#sheet .btns .btn span').textContent = t('done') + (s.size ? ' (' + s.size + ')' : ''); }, autoAppsDone() { const apps = [...sheet.sel]; closeSheet(); saveAuto({ apps }); },
  async autoNow() { try { await call('autoNow'); toast(t('au_running')); } catch (e) { oops(e); } },
  newsToggle() { const s = sheet, news = !(S.auto && S.auto.news), go = async () => { try { S.auto = await call('auto', { news }); if (sheet !== s) { sheet = s; drawSheet(true); } draw(); } catch (e) { oops(e); } }; news ? need(['tell'], go) : go(); }, widget() { Native.widget(); },
  compare() { compareSheet(sheet.backup); }, cmpWith(n) { sheet.o.b = sheet.others.find(b => b.name === n); drawSheet(); },
  pfRoot() { need(['root'], () => preflight(true)); }, pfBackup() { closeSheet(); S.backupTab = 'parts'; go('backup'); }, async pfPick() { try { const f = await pick(); if (f) { S.pf.file = f; S.pf.res = null; S.pf.want = ''; if (sheet && sheet.pf) drawSheet(); } } catch (e) { oops(e); } }, pfFull() { start('inspect', { token: S.pf.file.token }, 'inspect'); }, pfNext() { fileSheet(S.pf.file, '', S.parts.here); },
  netGo() { const s = sheet; need(['root'], async () => { sheet = s; S.net = 'busy'; drawSheet(true); try { S.net = await call('network'); } catch (e) { S.net = null; oops(e); } if (sheet === s) drawSheet(true); }); }, netAir() { Native.settings('airplane'); }, netApn() { Native.settings('apn'); },
  netRestore(a) { const names = a.split(','), b = healthy(names); backupSheet(b); sheet.open.sel = new Set(b.parts.filter(p => names.includes(p.name) && !p.blank).map(p => p.name)); sheet.open.restore = true; drawSheet(true); }, siteOpen(u) { openSite(u); }
});
