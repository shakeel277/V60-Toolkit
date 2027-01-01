'use strict';
const MAIN = ['abl_a', 'abl_b', 'ftm', 'op_a', 'op_b', 'modem_a', 'modem_b', 'sid_a', 'sid_b'];
const NET = ['ALIGN_TO_128K_2', 'modemst1', 'modemst2', 'fsg', 'fsc', 'mdm1m9kefs1', 'mdm1m9kefs2', 'mdm1m9kefs3', 'last_parti'];
const ALL18 = MAIN.concat(NET), PAGE_LIST = ['home', 'backup', 'apps', 'flash', 'restart', 'about'];
const $ = id => document.getElementById(id), root = document.documentElement;
const S = { page: 'home', lang: 'en', look: { design: 'command', light: 'commandlight', mode: 'dark', warm: false, dash: 'commanddeck', layoutGeneration: 0, ownerRolloutRev: 0, ownerDefaultsPending: false, motion: true, glass: true, drift: true, touch: true, count: true }, env: null, parts: {}, history: null, sel: null, name: '', zip: false, flashTab: 'here', restartTab: 'here', usb: null, connecting: false, allow: false, cloud: null, online: null, preview: null, spot: '', update: '', hidden: '', backupTab: 'parts', apps: null, appsBusy: false, appErr: null, appSel: new Set(), appQ: '', appAll: false, appNew: false, appBig: false, appSame: true, did: null, appFiles: null, data: null, lock: false, auto: null, pf: null, net: null };
let sheet = null, W = null, pending = {}, nextId = 1, toastTimer, waiting = null;

// ---- words ----
const t = (k, o) => { let s = TEXT[S.lang][k]; if (s === undefined) throw new Error('text ' + k); if (o) for (const x in o) s = s.split('{' + x + '}').join(o[x]); return S.lang === 'en' ? s.replace(/\b1 (other )?partitions\b/g, '1 $1partition').replace(/\b1 changes\b/, '1 change').replace(/\b1 (app|key|thing|item|message|call|network)s\b/g, '1 $1').replace('1 thing need ', '1 thing needs ') : s; };
const h = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
// Long names such as ALIGN_TO_128K_2 may break after an underscore only.
const nm = s => h(s).replace(/_(?=.)/g, '_<wbr>');
const two = o => (typeof o === 'string' ? o : o ? (S.lang === 'ur' && o.ur) || o.en || o.ur || '' : '');
const para = s => String(s).split(/\n+/).filter(Boolean).map(p => `<p>${h(p)}</p>`).join('');
const bytes = n => !Number.isFinite(n) || n < 0 ? '—' : n === 0 ? '0 B' : n >= 1073741824 ? (n / 1073741824).toFixed(n >= 10737418240 ? 0 : 2) + ' GB' : n >= 1048576 ? (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB';
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], p2 = n => String(n).padStart(2, '0');
const when = ms => { const d = new Date(ms); return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}, ${p2(d.getHours())}:${p2(d.getMinutes())}`; };
const errText = e => { const d = e.code === 'E_SPACE' ? '' : h(e.detail || ''); return TEXT[S.lang][e.code] ? t(e.code, { d, s: bytes(+e.detail || 0) }) : t('E_OTHER', { d: h(e.code + ' ' + (e.detail || '')) }); };
const nowName = () => { const d = new Date(); return `V60_${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}_${p2(d.getHours())}-${p2(d.getMinutes())}`; };
const isLink = u => /^https:\/\/[^\s"'<>]+\.[^\s"'<>]+$/i.test(u || '');

// ---- talking to the app ----
const call = (m, a) => new Promise((ok, no) => { const id = String(nextId++); pending[id] = [ok, no]; Native.call(id, m, JSON.stringify(a || {})); });
const ask3 = (how, ...a) => new Promise((ok, no) => { const id = String(nextId++); pending[id] = [ok, no]; Native[how](id, ...a); });
const pick = () => new Promise((ok, no) => { const id = String(nextId++); pending[id] = [ok, no]; Native.pick(id); });
window.V60 = {
  reply(id, r) { const p = pending[id]; if (!p) return; delete pending[id]; r.code ? p[1](r) : p[0](r.ok); },
  push(type, d) {
    if (type === 'activity') readDid(); else if (type === 'env') { refresh(); newApps(); if (['flash', 'restart'].includes(S.page)) readUsb(); }
    else if (type === 'usb') { S.allow = false; readUsb(true); } else if (type === 'allow') { S.allow = true; draw(); paint(); }
    else if (type === 'toast') { S.update = ''; toast(errText({ code: d }), 'error'); draw(); } else if (type === 'job') onJob(d); else if (type === 'done') onDone(d);
    else if (type === 'updateCenter' && typeof updateCenterEvent === 'function') updateCenterEvent(d);
    else if (type === 'pub') { if (d.step === 'download') { S.update = 'busy'; draw(); } else Admin.step(d.step); }
  },
  back() { if (W) { if (W.end) closeWork(); return true; } if (sheet) { sheet.asked ? DO.sureNo() : closeSheet(); return true; } if (Admin.back()) return true; if (S.page !== 'home') { go('home'); return true; } return false; }
};
const set = (key, value) => { S.env.set[key] = value; call('set', { key, value }).catch(oops); };
function toastClose() { clearTimeout(toastTimer); const e = $('toast'); if (e) { e.hidden = true; e.innerHTML = ''; } }
function toast(x, kind = 'info') {
  const e = $('toast');
  if (!e) return;
  const k = ['info','error','success'].includes(kind) ? kind : 'info';
  e.hidden = true; e.offsetWidth; e.dataset.kind = k;
  e.setAttribute('role', k === 'error' ? 'alert' : 'status');
  e.setAttribute('aria-live', k === 'error' ? 'assertive' : 'polite');
  e.setAttribute('aria-atomic','true');
  e.innerHTML = `<span class="toast-symbol">${icon(k === 'error' ? 'alert' : k === 'success' ? 'ok' : 'notice')}</span><div class="toast-copy"><b>${t('toast_' + k)}</b><span>${x}</span></div><button class="toast-dismiss" data-do="toastClose" aria-label="${t('close')}">${icon('close')}</button>`;
  e.hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(toastClose, k === 'error' ? 7000 : 4500);
}
const oops = e => { if (e && e.code) toast(errText(e), 'error'); else { console.error(e); toast(t('E_OTHER', { d: h(e && e.message) }), 'error'); } };
const tick = () => { if (S.look.touch) Native.tick(); };

async function refresh() {
  try {
    S.env = await call('env'); if (root.dataset.theme !== theme()) mood();
    if (canRead() && !S.parts.here) await readParts();
    if (S.env.storage) S.history = await call('history');
    S.auto = await call('auto', {}); S.lock = (await call('lock', {})).on; if (!S.did) S.did = await call('activity', {});
  } catch (e) { oops(e); }
  draw(); goOn();
}
const canRead = () => S.env && (S.env.mode === 'root' || S.env.mode === 'shizuku_root');
async function readParts() { try { S.parts.here = await call('parts', {}); if (!S.sel) S.sel = new Set(listed(S.parts.here).map(p => p.dev)); } catch (e) { oops(e); } }
const listed = p => p.main.concat(p.net).filter(x => !x.missing);
async function readUsb(fresh) {
  try { S.usb = await call('usb'); if (!S.usb.connected) S.parts.usb = null; } catch (e) { return oops(e); }
  // A phone in EDL mode waits only a moment, so the app goes there and connects without being asked. Once per plug-in.
  const edl = S.usb.cable === 'edl' && !S.usb.connected && D().switches.other && D().switches.edl;
  if (!edl) S.edlTried = false;
  else if (!S.edlTried && !S.connecting && !W && !Admin.shown() && (fresh || S.page === 'flash')) { S.edlTried = true; closeSheet(); S.flashTab = 'other'; if (S.page !== 'flash') go('flash'); return DO.connect(); }
  if (['flash', 'restart'].includes(S.page) || (S.page === 'home' && ['workspace', 'commanddeck'].includes(S.look.dash))) draw();
  if (fresh) autoLink();
}

// ---- published data ----
/** Defaults, with every part the owner has published in their place. */
// Normalize public appearance independently of each person's preferences.
function lookFields(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  let design = DESIGNS.some(v => v[0] === x.design) && !LIGHT.includes(x.design) ? x.design : 'command';
  let light = LIGHT.includes(x.light) ? x.light : LIGHT.includes(x.design) ? x.design : 'commandlight';
  let mode = ['dark','light','auto'].includes(x.mode) ? x.mode : LIGHT.includes(x.design) ? 'light' : 'dark';
  const dash = DASHES.includes(x.dash) ? x.dash : 'commanddeck';
  return {design,light,mode,dash};
}
function validLookRollout(x) {
  if (!x || typeof x !== 'object' || Array.isArray(x) || !Number.isSafeInteger(x.rev) || x.rev < 1) return null;
  const f = lookFields(x);
  if (f.design !== x.design || f.light !== x.light || f.mode !== x.mode || f.dash !== x.dash) return null;
  return {rev:x.rev,...f};
}
// Names are presentation only: immutable IDs continue to drive navigation, styling and safety.
function cleanAppearanceText(value, limit) {
  return typeof value === 'string' ? value.replace(/[\x00-\x1f\x7f-\x9f]/g, ' ').trim().slice(0,limit) : '';
}
function normalizeAppearance(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const pair=(v,n)=>({en:cleanAppearanceText(v && v.en,n),ur:cleanAppearanceText(v && v.ur,n)});
  const names=(v,ids)=>{const out={};for(const id of ids)out[id]=cleanAppearanceText(v && Object.prototype.hasOwnProperty.call(v,id) ? v[id] : '',36);return out;};
  return {title:pair(x.title,52),subtitle:pair(x.subtitle,110),badge:pair(x.badge,28),themeNames:names(x.themeNames,DESIGNS.map(v=>v[0])),dashboardNames:names(x.dashboardNames,DASHES)};
}
function ownerAppearance() { return D().look.appearance || normalizeAppearance(null); }
function designName(id, appearance=ownerAppearance()) { const x=DESIGNS.find(v=>v[0]===id); return cleanAppearanceText(appearance && appearance.themeNames && appearance.themeNames[id],36) || (x ? x[1] : t('unknown')); }
function dashboardName(id, appearance=ownerAppearance()) { return cleanAppearanceText(appearance && appearance.dashboardNames && appearance.dashboardNames[id],36) || (DASHES.includes(id) ? t('d_'+id) : t('unknown')); }
function homeText(key, fallback='') {
  const a=ownerAppearance();
  return D().switches.homeHeaderText !== false && a[key] ? two(a[key]) || fallback : fallback;
}
const homeCardEnabled = key => D().switches[key] !== false;
function normalizeOwnerLook(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const old = x.format !== 2 && x.design === 'classy' && x.dash === 'duo' && !validLookRollout(x.rollout);
  return {format:2,...lookFields(old ? null : x),rollout:validLookRollout(x.rollout),appearance:normalizeAppearance(x.appearance)};
}
function merge(d) {
  const o = {};
  for (const k in DEFAULTS) o[k] = d && d[k] !== undefined && d[k] !== null ? (['switches','owner','notice','places','placeStash'].includes(k) ? {...DEFAULTS[k],...d[k]} : d[k]) : DEFAULTS[k];
  o.look = normalizeOwnerLook(d && d.look); o.rev = d ? d.rev || 0 : 0; o.time = d ? d.time || 0 : 0;
  return o;
}
const D = () => S.preview || S.cloud || (S.cloud = merge(null));
const shown = l => (l || []).filter(x => x.on !== false);
const visiblePages = () => PAGE_LIST.filter(p => p !== 'apps' || D().switches.apps !== false);
async function readCloud(fresh) { try { const r = await call('cloud', { fresh }); const incoming = merge(r.data); if (S.cloud && incoming.rev < S.cloud.rev) return; S.cloud = incoming; draw(); offerUpdate(); } catch (e) { if (e.code !== 'E_OFFLINE') oops(e); } }
async function readOnline() { if (!D().switches.online) return; try { S.online = await call('online', { count: S.look.count }); if (['home', 'about'].includes(S.page)) draw(); } catch (e) { /* no internet: the number stays hidden */ } }
const newer = () => updateCandidate(D(), S.env && S.env.set, S.env && S.env.code);

// ---- small pieces ----
const btn = (label, act, o = {}) => `<button class="btn ${o.cls || ''}" data-do="${act}"${o.arg != null ? ` data-arg="${h(o.arg)}"` : ''}${o.off ? ' disabled' : ''}>${o.icon ? icon(o.icon) : ''}<span>${label}</span></button>`;
const hold = (label, act, o = {}) => `<button class="btn hold ${o.cls || 'main'}" data-hold="${act}"${o.arg != null ? ` data-arg="${h(o.arg)}"` : ''}${o.off ? ' disabled' : ''}><span>${label}</span></button>`;
const row = (ic, title, sub, act, o = {}) => `<${act ? 'button' : 'div'} class="row"${act ? ` data-do="${act}"` : ''}${o.arg != null ? ` data-arg="${h(o.arg)}"` : ''}${o.off ? ' disabled' : ''}><span class="orb">${icon(ic)}</span><span class="grow"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</span>${o.end || (act ? `<span class="go">${icon('next')}</span>` : '')}</${act ? 'button' : 'div'}>`;
const rows = x => `<div class="gl rows">${x}</div>`;
const note = (ic, title, body, extra = '', warn) => `<div class="note gl${warn ? ' warn' : ''}">${icon(ic)}<div class="grow">${title ? `<h3>${title}</h3>` : ''}<p>${body}</p>${extra}</div></div>`;
const seg = (key, items) => { const at = items.findIndex(i => i[0] === S[key]); return `<div class="seg gl" role="tablist" style="--n:${items.length};--at:${at}" data-seg="${key}"><i class="travel"></i>${items.map(i => `<button role="tab" aria-selected="${i[0] === S[key]}" data-do="tab" data-arg="${key}:${i[0]}">${i[1]}</button>`).join('')}</div>`; };
const toggle = (on, ic, title, sub, act, arg) => `<button class="switch" role="switch" aria-checked="${!!on}" data-do="${act}"${arg ? ` data-arg="${arg}"` : ''}>${ic ? `<span class="orb">${icon(ic)}</span>` : ''}<span class="grow"><b>${title}</b>${sub ? `<span>${sub}</span>` : ''}</span><i class="knob"></i></button>`;
const good = icon('ok').replace('"i"', '"i good"');
const act = (ic, title, sub, doit, o = {}) => `<button class="act gl" data-do="${doit}"${o.arg != null ? ` data-arg="${h(o.arg)}"` : ''}${o.off ? ' disabled' : ''}><span class="orb">${icon(ic)}</span><span><b>${title}</b><span>${sub}</span></span>${o.dot ? '<i class="dot"></i>' : ''}</button>`;
const arcs = (r1, r2, n = 18) => { const st = 2 * Math.PI / n, g = .056, P = (r, a) => `${(120 + r * Math.sin(a)).toFixed(2)} ${(120 - r * Math.cos(a)).toFixed(2)}`; return Array.from({ length: n }, (_, i) => { const a = i * st + g / 2, b = (i + 1) * st - g / 2; return `M${P(r2, a)}A${r2} ${r2} 0 0 1 ${P(r2, b)}L${P(r1, b)}A${r1} ${r1} 0 0 0 ${P(r1, a)}Z`; }); };
const RING = arcs(98, 117);

// ---- the dashboard's picture of the 18 partitions; home.js has three more ----
const PICTURE = {
  ring(saved, n) {
    const s = S.spot;
    return `<div class="dash ring"><svg viewBox="0 0 240 240"><defs><linearGradient id="ringfill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>${ALL18.map((x, i) => `<path class="s ${saved.has(x) ? 'full' : isMissing(x) ? 'none' : ''}${s === x ? ' sel' : ''}" style="--k:${i}" d="${RING[i]}" data-do="spot" data-arg="${x}"/>`).join('')}</svg>
      <div class="core">${s ? `<b class="word">${nm(s)}</b><span>${saved.has(s) ? t('of_saved') : isMissing(s) ? t('missing') : t('saved_none')}</span>` : `<b class="num"><span data-up="${n}" style="all:unset">${n}</span><small>/18</small></b><span>${t('of_saved')}</span>`}</div></div>`;
  },
  stack(saved) {
    const pile = (names, x, k0, label) => names.map((_, r) => { const i = names.length - 1 - r, y = 16 + i * 15, f = saved.has(names[i]) ? ' full' : ''; return `<g class="pl" style="--k:${k0 + r}"><path class="q${f}" d="M${x} ${y + 26}l62 26 62-26v7l-62 26-62-26z"/><path class="p${f}" d="M${x + 62} ${y}l62 26-62 26-62-26z"/></g>`; }).join('') + `<text x="${x + 62}" y="215" text-anchor="middle">${label}</text>`;
    return `<div class="dash stack"><svg viewBox="0 0 300 222"><defs><linearGradient id="platefill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>${pile(MAIN, 14, 0, t('main_group'))}${pile(NET, 162, 5, 'LUN 5')}</svg></div>`;
  },
  map(saved) { const lane = (title, names, k) => `<div class="lane"><span>${title}</span><div class="slabs">${names.map((x, i) => `<i class="slab ${saved.has(x) ? 'full' : ''}" style="--k:${k + i}"></i>`).join('')}</div></div>`; return `<div class="dash map">${lane(t('main_group'), MAIN, 0)}${lane(t('net_group'), NET, 9)}</div>`; }
};
const meter = (name, right, v) => `<div class="meter"><div><b>${name}</b><span class="num">${right}</span></div><div class="track"><i style="--v:${Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : 0}"></i></div></div>`;

// ---- pages ----
const PAGES = {
  backup() {
    const tabs = [['parts', t('bt_parts')], ['auto', t('bt_auto')]];
    if (!tabs.some(x => x[0] === S.backupTab)) S.backupTab = 'parts';
    return seg('backupTab', tabs) + { parts: PAGES.parts, auto: autoTab }[S.backupTab]() + (typeof premiumEntryRows === 'function' ? premiumEntryRows(['backupVault','storageAnalyzer']) : '');
  },
  apps() {
    if (D().switches.apps === false) return note('alert', '',t('apps_disabled'));
    const extras = typeof premiumEntryRows === 'function' ? premiumEntryRows(['backupVault','appManager','privacyDashboard']) : '';
    if (S.env.previewOnly && typeof appsDataPreview === 'function') return appsDataPreview() + extras;
    return appsTab() + extras;
  },
  parts() {
    const p = S.parts.here;
    const canLoad = D().switches.load; if (!canLoad && S.partMode === 'load') S.partMode = 'save';
    const modeTabs = [['save', t('lp_save')], canLoad && ['load', t('lp_load')], ['erase', t('er_t')]].filter(Boolean);
    let top = seg('partMode', modeTabs) + `<div class="head page"><h1>${t(S.partMode === 'load' ? 'ld_t' : S.partMode === 'erase' ? 'er_t' : 'pick_parts')}</h1></div>`;
    if (S.env.mode === 'shizuku_adb') top += needRoot();
    if (S.partMode === 'load') return top + loadPage();
    if (S.partMode === 'erase') return top + erasePage();
    const tile = (x, live) => { const on = live && S.sel.has(x.dev); return `<button class="tile" data-do="tile" data-arg="${h(x.dev || '')}" ${live && !x.missing ? `aria-pressed="${on}"` : 'disabled'}><b>${nm(x.name)}</b><span>${x.missing ? t('missing') : live ? bytes(x.size) : '&nbsp;'}</span>${live && !x.missing ? icon('check') : ''}</button>`; };
    const group = (title, key, names) => { const l = p ? p[key] : names.map(name => ({ name })), have = l.filter(x => x.dev), all = have.length && have.every(x => S.sel.has(x.dev)); return `<section class="gl pad group"><div class="head"><h2>${title}</h2>${p ? `<button class="link" data-do="all" data-arg="${key}">${all ? t('select_none') : t('select_all')}</button>` : ''}</div><div class="tiles">${l.map(x => tile(x, !!p)).join('')}</div></section>`; };
    top += (p ? presetsBar('save') : '') + group(t('main_group'), 'main', MAIN) + group(t('net_group'), 'net', NET);
    if (!S.name) S.name = nowName();
    const known = p ? listed(p).concat(p.other) : [], chosen = known.filter(x => S.sel.has(x.dev)), more = p ? p.other.filter(x => S.sel.has(x.dev)).length : 0, sz = chosen.reduce((a, x) => a + x.size, 0);
    top += `<section class="gl pad" style="margin-top:12px;padding-top:6px">${p ? row('add', more ? t('more_added', { n: more }) : t('add_more'), '', 'more') : ''}
      <label class="field" style="margin-top:12px"><span>${t('name')}</span><input type="text" id="bname" value="${h(S.name)}" maxlength="60" autocomplete="off" spellcheck="false"></label>
      ${toggle(S.zip, '', t('also_zip'), t('also_zip_s'), 'zipToggle')}
      ${!p ? btn(t('do_backup'), 'backup', { cls: 'main', icon: 'backup' }) : chosen.length ? btn(t('start_backup', { n: chosen.length, s: bytes(sz) }), 'backup', { cls: 'main', icon: 'backup' }) : btn(t('choose_some'), '', { off: true })}
      <p class="soft small" style="margin-top:10px">${t('goes_to')}</p></section>`;
    const hist = S.history || [];
    return top + `<h2 id="saved">${t('saved_backups')}</h2>${hist.length ? rows(hist.map((b, i) => row(b.kind === 'auto' ? 'auto' : b.kind === 'backup' ? 'save' : 'restore', h(b.name), [t('count_size', { n: b.parts.length, s: bytes(b.size) }), b.kind === 'auto' ? t('bt_auto') : b.kind === 'backup' ? '' : t('k_before'), b.mine === false ? t('other_owner') : '', b.failed && b.failed.length ? t('failed_n', { n: b.failed.length }) : ''].filter(Boolean).join('. '), 'openBackup', { arg: i })).join('')) : `<p class="soft" style="margin:0 4px">${t('no_backups')}</p>`}<div style="height:12px"></div>${rows(row('cloud', t('cl_get'), t('cl_get_s'), 'cloudGet') + row('wifi', t('lan_t'), t('lan_row_s'), 'lanOpen') + row('disk', t('cln_t'), t('cln_row_s'), 'cleanerOpen'))}`;
  },
  flash() {
    const s = D().switches, tabs = [['here', t('this_phone')], s.other && ['other', t('other_phone')], s.pc && ['pc', t('pc')]].filter(Boolean);
    if (!tabs.some(x => x[0] === S.flashTab)) S.flashTab = 'here';
    return (tabs.length > 1 ? seg('flashTab', tabs) : '') + (S.flashTab === 'here' ? flashHere() : S.flashTab === 'other' ? flashOther() : flashPc());
  },
  restart() {
    const s = D().switches; if (!s.other) S.restartTab = 'here';
    const other = S.restartTab === 'other', u = S.usb, on = other ? u && u.connected : true, fast = other && on && u.info.state === 'fastboot', edl = other && on && u.info.state === 'edl';
    const R = [['', 'restart', 'system'], ['recovery', 'recovery', 'recovery'], ['sideload', 'sideload', 'sideload'], ['bootloader', 'bootloader', 'bootloader'], ['fastboot', 'fastbootd', 'fastboot'], s.edl && ['edl', 'edl', 'edl'], ['off', 'power', 'off']].filter(Boolean);
    return (s.other ? seg('restartTab', [['here', t('this_phone')], ['other', t('other_phone')]]) : '') + (on ? '' : note('lock', '', t('r_need_usb'), btn(t('go_flash'), 'goOther', { cls: 'slim main' })))
      + rows(R.map(r => row(r[1], t('r_' + r[2]), t('r_' + r[2] + '_s'), 'askRestart', { arg: r[0], off: !on || (fast && ['sideload', 'edl', 'off'].includes(r[0])) || (edl && r[0] !== '') })).join(''))
      + `<h2>${t('g_tools')}</h2>${rows((other ? '' : row('verify', t('bc_t'), t('bc_row_s'), 'bootCheck')) + row('wipe', t('fr_t'), t('fr_s_short'), 'frOpen', { arg: other ? 'usb' : '', off: !on || edl }))}`;
  },
  about() {
    const d = D(), e = S.env, o = d.owner || DEFAULTS.owner, up = newer(), on = S.online;
    const ab = (en, ur) => S.lang === 'ur' ? ur : en;
    const validRecords = v => Array.isArray(v) ? v.filter(Boolean) : [];
    const linkRecords = shown(validRecords(d.links)).filter(l => isLink(l.url));
    const policies = shown(validRecords(d.policies)), isDemo = e.previewOnly === true;
    const appVersion = h(e.version || t('unknown')), code = Number.isInteger(e.code) && e.code >= 0 ? e.code : null;
    const avatar = typeof o.dp === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(o.dp) ? `<img src="${h(o.dp)}" alt="">` : `<span>${LOGO_MARK}</span>`;
    const section = (ic, title, sub = '') => `<div class="about-section-head"><span class="orb">${icon(ic)}</span><div class="grow"><h2>${title}</h2>${sub ? `<p>${sub}</p>` : ''}</div></div>`;
    const demoAdmin = `<section class="gl about-admin-entry"><span class="orb">${icon('admin')}</span><div class="grow"><b>${ab('Explore the Admin panel', 'Admin panel dekhein')}</b><p>${ab('Local demo only. No credentials, live publishing or public changes.', 'Sirf local demo. Token, password ya live publishing nahi hogi.')}</p>${btn(ab('Open Admin demo','Admin demo kholein'),'adminOpen',{cls:'main',icon:'admin'})}</div></section>`;
    const resources = [
      d.switches.library && isLink(d.places.library) && ['library',ab('ROM library','ROM library'),ab('Browse the owner’s ROM catalog','Owner ki ROM list dekhein'),'quick','library'],
      isLink(d.places.guide) && ['website',ab('Device guides','Device guides'),ab('Read the owner’s instructions and guides','Owner ki guides aur instructions parhein'),'siteOpen',d.places.guide],
      (d.switches.pc || d.switches.tools) && isLink(d.places.tools) && ['pc',ab('Platform tools','Platform tools'),ab('Get the published PC tools link','Publish hua PC tools link kholein'),'open',d.places.tools]
    ].filter(Boolean);
    const count = v => typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v).toLocaleString('en') : '—';
    const look = DESIGNS.find(x => x[0] === theme());
    return `<div class="about-page">
      <section class="gl about-app">
        <div class="about-app-top"><span>${ab('ABOUT THIS APP','APP KI MALUMAT')}</span><span class="about-version num">V${appVersion}</span></div>
        <div class="about-app-main"><div class="about-app-logo" aria-hidden="true">${LOGO}</div><div class="grow"><h1>V60 Toolkit</h1><p>${ab('Backup, diagnostics and recovery tools for the V60 community.','V60 community ke backup, diagnostics aur recovery tools.')}</p><div class="about-badges"><span>${t('version',{v:appVersion})}</span>${code !== null ? `<span>${ab('Build','Build')} ${code}</span>` : ''}${isDemo ? `<span class="about-badge-accent">${ab('Preview only','Sirf preview')}</span>` : ''}</div></div></div>
        <div class="about-app-bottom">${icon('verify')}<span>${ab('Independent toolkit · Check compatibility before flashing.','Independent toolkit · Flash se pehle compatibility check karein.')}</span></div>
      </section>
      ${isDemo ? demoAdmin : ''}
      ${typeof premiumEntryRows === 'function' ? premiumEntryRows(['updateCenter','personalizationStudio','communityHub']) : ''}
      ${section('owner',ab('Meet the owner','Owner se milein'),ab('The people and project behind V60 Toolkit','V60 Toolkit ke peeche owner aur project'))}
      <section class="gl person about-person"><div class="about-person-top"><div class="dp about-avatar">${avatar}</div><div class="grow"><h2>${h(o.name || t('unknown'))}</h2>${two(o.tagline) ? `<p class="about-tagline">${h(two(o.tagline))}</p>` : ''}</div></div>${two(o.bio) ? `<div class="para about-bio">${para(two(o.bio))}</div>` : ''}</section>
      ${d.switches.online && on ? `<div class="gl three num about-community-count">${[['on_now',on.now],['on_today',on.today],['on_all',on.all]].map(x=>`<div><b>${count(x[1])}</b><span>${t(x[0])}</span></div>`).join('')}</div>` : ''}
      ${section('update',t('up_section'),ab('Update channel and installed app version','Update channel aur installed app version'))}
      <section class="gl about-update"><div class="about-update-head"><div><span>${ab('Installed version','Installed version')}</span><b class="num">${appVersion}</b></div>${up ? `<span class="about-status ready">${ab('Update available','Update tayar hai')}</span>` : S.update === 'same' ? `<span class="about-status">${ab('Up to date','Latest version')}</span>` : ''}</div>
        ${up ? updateStrip(up) : ''}${rows((up ? '' : row('update',t('check_update'),S.update === 'busy' ? t('checking') : S.update === 'same' ? t('up_none') : t('version',{v:appVersion}),'checkUpdate')) + updateChannelRow() + row('look',t('look'),h(look ? designName(look[0]) : t('unknown')),'lookSheet') + row('permission',t('perms'),t('perms_s'),'perms'))}
      </section>
      ${linkRecords.length ? section('users',ab('Community & contact','Community aur rabta'),ab('Connect with the owner and other users','Owner aur dusre users se rabta karein')) + `<div class="links about-links">${linkRecords.map(l=>`<button class="gl about-link" data-do="open" data-arg="${h(l.url)}"><span class="orb">${icon(LINK_ICONS.includes(l.icon) ? l.icon : 'link')}</span><span class="about-link-title">${h(two(l.title) || l.url)}</span>${icon('next')}</button>`).join('')}</div>` : ''}
      ${resources.length ? section('library',ab('Resources & guides','Resources aur guides'),ab('Explore the published catalog, guides and tools','Publish hui ROM list, guides aur tools dekhein')) + rows(resources.map(([ic,title,sub,act,arg])=>row(ic,title,sub,act,{arg})).join('')) : ''}
      ${donateSection()}
      ${section('policy',t('policies'),ab('Read before using advanced tools','Advanced tools use karne se pehle parhein'))}
      <div class="gl about-policy-note">${icon('alert')}<p>${ab('Keep important backups private. Review the safety, privacy and disclaimer information before changing a phone.','Zaroori backups private rakhein. Phone par tabdeeli se pehle safety, privacy aur disclaimer parhein.')}</p></div>
      ${rows(policies.map(p=>row('policy',h(two(p.title)),'','openPolicy',{arg:d.policies.indexOf(p)})).join('') + row('licence',t('made_with'),'Shizuku-API, XZ for Java, Archivo, Lucide, Simple Icons','licences'))}
      ${!isDemo && Admin.known() ? section('admin',t('admin'),ab('Owner-only settings','Sirf owner ki settings')) + rows(row('admin',t('admin'),t('admin_s'),'adminOpen')) : ''}
      <div class="about-foot"><span class="about-foot-mark">${LOGO_MARK}</span><button class="ver" data-do="version">V60 Toolkit ${appVersion}</button><span>${ab('Independent project for the V60 community','V60 community ka independent project')}</span></div>
    </div>`;

  }
};
const noticeKey = () => { const n = D().notice; return n.text.en + '|' + n.text.ur + '|' + n.url; };
const updateStrip = u => `<div class="gl strip">${icon('download')}<div class="grow"><h3>${t('up_new_t', { v: h(u.version) })}</h3>${two(u.text) ? `<p class="soft">${h(two(u.text))}</p>` : ''}${btn(S.update === 'busy' ? t('up_download') : t('up_install'), 'install', { cls: 'slim main', off: S.update === 'busy' })}</div></div>`;
const permLine = () => { const e = S.env, l = [canRead() ? t('a_root') : e.mode === 'shizuku_adb' ? t('a_shizuku') : '', e.storage ? t('a_files') : '', e.notify ? t('a_notify') : ''].filter(Boolean); return l.length ? t('s_allowed') + ': ' + l.join(', ') : t('perms_s'); };
const needRoot = () => note('lock', t('need_root_t'), S.env.mode === 'shizuku_adb' ? t('need_root_sh') : t('need_root'), `<div class="btns">${btn(t('allow_root'), 'root', { cls: 'slim main' })}${D().switches.pc ? btn(t('pc_tool'), 'goPc', { cls: 'slim' }) : ''}</div>`);
const own = b => b.kind === 'backup' || b.kind === 'auto';
function savedNames() { const s = new Set(); for (const b of S.history || []) if (b.mine !== false && own(b)) for (const p of b.parts) s.add(p.name); return s; }
function isMissing(n) { const p = S.parts.here; return !!p && (Array.isArray(p.main) ? p.main : []).concat(Array.isArray(p.net) ? p.net : []).some(x => x && x.missing && x.name === n); }

function flashPc() {
  const c = [['c_side', 'adb reboot sideload'], ['c_send', 'adb sideload rom.zip'], ['c_fast', 'adb reboot bootloader'], ['c_boot', 'fastboot flash boot_' + ((S.parts.here && S.parts.here.slot || '_a').replace('_', '')) + ' boot.img']];
  return `<section class="gl pad"><h1>${t('pc_t')}</h1><p class="soft" style="margin-top:6px">${t('pc_s')}</p><ol><li>${t('pc_1')}</li><li>${t('pc_2')}</li><li>${t('pc_3')}</li></ol>
    <div class="btns">${btn(t('pc_save'), 'tool', { cls: 'main', icon: 'pc' })}${isLink(D().places.tools) ? btn(t('get_pt'), 'open', { arg: D().places.tools, icon: 'website' }) : ''}</div></section>
    <h2>${t('pc_cmds')}</h2>${rows(c.map(x => `<div class="cmd"><div class="grow"><span>${t(x[0])}</span><code>${x[1]}</code></div><button class="tool" data-do="copy" data-arg="${x[1]}" aria-label="${t('copy')}">${icon('copy')}</button></div>`).join(''))}`;
}

// ---- permissions, asked only when a task needs them ----
const PERM = {
  root: { ic: 'root', on: canRead, title: () => t('a_root'), why: () => S.env.mode === 'shizuku_adb' ? t('need_root_sh') : t('s_root_no'), act: 'root' },
  shell: { ic: 'shizuku', on: () => S.env.mode !== 'none', title: () => t('a_root') + ' / ' + t('a_shizuku'), why: () => t('r_need'), act: 'root' },
  files: { ic: 'files', on: () => S.env.storage, title: () => t('a_files'), why: () => t('s_files_no'), act: 'storage' },
  tell: { ic: 'notify', on: () => S.env.notify, title: () => t('a_notify'), why: () => t('nw_s'), act: 'notify' },
  notify: { ic: 'notify', on: () => S.env.notify || S.env.set.noNotify === '1', title: () => t('a_notify'), why: () => t('s_notify') + '. ' + t('s_optional'), act: 'notify', optional: true }
};
const permRow = (k, p) => row(p.ic, p.title(), p.on() ? t('s_allowed') : p.why(), '', { end: p.on() ? good : btn(t('allow'), p.act, { cls: 'slim main' }) });
const shizukuRow = () => { const e = S.env, m = !e.shizukuInstalled ? ['s_sh_none', ''] : !e.shizukuRunning ? ['s_sh_off', btn(t('open'), 'shizuku', { cls: 'slim' })] : e.mode === 'shizuku_root' ? ['s_sh_root', good] : e.mode === 'shizuku_adb' ? ['s_sh_adb', good] : e.mode === 'root' ? ['s_sh_none', ''] : ['s_sh_ask', btn(t('allow'), 'askShizuku', { cls: 'slim main' })]; return row('shizuku', t('a_shizuku'), t(m[0]), '', { end: m[1] || ' ' }); };
/** Runs next() once everything in list is allowed. Asks for what is missing first, and carries on by itself. */
function need(list, next) {
  if (list.every(k => PERM[k].on())) return next();
  waiting = { list, next };
  openSheet(() => t('perm_t'), () => `<p class="soft" style="margin-bottom:8px">${t('perm_s')}</p>${list.map(k => permRow(k, PERM[k])).join('')}${list.includes('shell') && !PERM.shell.on() ? shizukuRow() : ''}${list.includes('notify') && !PERM.notify.on() ? `<div class="btns">${btn(t('skip'), 'skipNotify')}</div>` : ''}`, { perm: true });
}
function goOn() { if (!waiting || !sheet || !sheet.perm) return; if (waiting.list.every(k => PERM[k].on())) { const n = waiting.next; waiting = null; setTimeout(() => { closeSheet(); n(); }, S.look.motion ? 420 : 0); } }
function permsSheet() { openSheet(() => t('perms'), () => `<p class="soft" style="margin-bottom:8px">${t('perms_s')}</p>${permRow('root', PERM.root)}${shizukuRow()}${permRow('files', PERM.files)}${row('notify', t('a_notify'), S.env.notify ? t('s_allowed') : t('s_notify'), '', { end: S.env.notify ? good : btn(t('allow'), 'notify', { cls: 'slim main' }) })}${row('usb', t('a_usb'), t('s_usb'), '', { end: ' ' })}${row('download', t('a_install'), t('s_install'), '', { end: ' ' })}`); }

// ---- sheets ----
function openSheet(title, body, o) { const wasPersonal = sheet && sheet.personalDraft; sheet = { title, body, ...o }; if (wasPersonal && !sheet.personalDraft && typeof personalizationApply === "function") mood(); drawSheet(true); }
function closeSheet() { if (sheet && sheet.adminPublish && Admin.publishing()) return; const wasPersonal = sheet && sheet.personalDraft; if (sheet && sheet.perm) waiting = null; sheet = null; $('sheet').hidden = true; $('sheet').innerHTML = ''; if (wasPersonal && typeof personalizationApply === "function") mood(); }
function drawSheet(fresh) {
  if (!sheet) return;
  const el = $('sheet'), old = el.querySelector('.sheet'), y = old && !fresh ? old.scrollTop : 0;
  const inner = `<header><h2>${sheet.title()}</h2><button class="tool" data-do="closeSheet" aria-label="${t('close')}">${icon('close')}</button></header>${sheet.body()}`;
  if (old && !fresh) { old.innerHTML = inner; old.scrollTop = y; } else { el.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" tabindex="-1">${inner}</div>`; el.hidden = false; el.firstChild.focus({ preventScroll: true }); }
  if (sheet.after) sheet.after();
}
function confirmSheet(title, text, button) { openSheet(() => title(), () => `<div class="premium-confirm"><span class="orb">${icon('alert')}</span><p>${text()}</p></div><div class="btns">${button()}</div>`); }

function lookSheet() {
  const L = S.look, sw = (k, ic, name) => toggle(L[k], ic, t('sw_' + name), t('sw_' + name + '_s'), 'lookToggle', k);
  openSheet(() => t('look'), () => `<p class="sub" style="margin-top:4px">${t('language')}</p><div class="chips">${[['en', 'English'], ['ur', 'Roman Urdu']].map(x => `<button class="chip" data-do="langTo" data-arg="${x[0]}" aria-pressed="${S.lang === x[0]}">${icon('language')}${x[1]}</button>`).join('')}</div><p class="sub">${t('md_t')}</p><div class="chips">${[['light', 'day'], ['dark', 'night'], ['auto', 'daynight']].map(x => `<button class="chip" data-do="mode" data-arg="${x[0]}" aria-pressed="${L.mode === x[0]}">${icon(x[1])}${t('md_' + x[0])}</button>`).join('')}</div><div style="margin-top:8px">${sw('warm', 'nightlight', 'warm')}</div><p class="sub" style="margin-top:10px">${t('designs')}</p><div class="designs">${DESIGNS.map(x => `<button class="demo" data-theme="${x[0]}" data-do="design" data-arg="${x[0]}" aria-pressed="${theme() === x[0]}"><i></i><span>${h(designName(x[0]))}</span>${icon('check')}</button>`).join('')}</div>
    <p class="sub">${t('dash')}</p><div class="chips">${DASHES.map(x => `<button class="chip" data-do="dash" data-arg="${x}" aria-pressed="${L.dash === x}">${icon(x)}${h(dashboardName(x))}</button>`).join('')}</div>
    <div style="margin-top:14px">${sw('motion', 'motion', 'motion')}${sw('glass', 'glass', 'glass')}${sw('drift', 'waves', 'drift')}${sw('touch', 'touch', 'touch')}${D().switches.online ? sw('count', 'users', 'count') : ''}${toggle(S.auto && S.auto.news, 'notice', t('nw_t'), t('nw_s'), 'newsToggle')}${row('widget', t('wd_t'), t('wd_s'), 'widget')}${typeof setupModeButton === 'function' ? setupModeButton() : ''}${typeof premiumEntryRows === 'function' ? premiumEntryRows(['personalizationStudio','smartProfiles']) : ''}</div>`);
}

function backupSheet(b) {
  const open = { restore: false, sel: new Set() };
  openSheet(() => h(b.name), () => {
    if (open.restore) return `<p class="soft">${t('restore_warn')}</p><div class="tiles" style="margin-top:16px">${b.parts.map(p => `<button class="tile" aria-pressed="${open.sel.has(p.name)}" data-do="rTile" data-arg="${h(p.name)}"><b>${nm(p.name)}</b><span>${bytes(p.size)}</span>${icon('check')}</button>`).join('')}</div>${[...open.sel].some(n => n.startsWith('abl')) ? note('alert', '', t('restore_abl'), '', true) : ''}<div class="btns">${btn(t('sure_next'), 'sure', { cls: 'main', arg: 'restore', icon: 'restore', off: !open.sel.size })}</div>`;
    return `<p class="soft">${when(b.time)}. ${t('count_size', { n: b.parts.length, s: bytes(b.size) })}</p><p class="small" style="margin:8px 0 14px">${b.parts.map(p => nm(p.name) + (p.blank ? ' (' + t('empty_part') + ')' : '')).join(', ')}</p>
      ${row('verify', t('verify'), t('verify_s'), 'verify')}${row('compare', t('cmp'), t('cmp_s'), 'compare')}${row('zip', t('make_zip'), b.zip ? t('zip_ready') : '', 'zip')}${row('cloud', t('cl_send'), t('cl_send_s'), 'cloudBackup')}${row('wifi', t('lan_exp'), t('lan_exp_s'), 'lanExportBackup')}${row('restore', t('restore'), b.mine === false ? '' : t('restore_s'), 'openRestore', { off: b.mine === false })}${row('trash', t('delete'), '', 'askDelete')}
      ${b.mine === false ? note('alert', '', t('restore_other')) : ''}<p class="soft small" style="margin-top:14px">${t('d_folder', { f: h(b.name) })}<br>${t('private')}</p>`;
  }, { backup: b, open });
}
function moreSheet() {
  const p = S.parts.here; let q = '';
  openSheet(() => t('more_title'), () => {
    const l = p.other.filter(x => x.name.toLowerCase().includes(q.toLowerCase()));
    return `<p class="soft small">${t('more_hint')}</p><label style="display:block;margin:12px 0"><input type="text" id="find" placeholder="${t('search')}" aria-label="${t('search')}" value="${h(q)}" autocomplete="off" spellcheck="false"></label><div class="tiles" id="found">${l.map(x => `<button class="tile" aria-pressed="${S.sel.has(x.dev)}" data-do="tile" data-arg="${h(x.dev)}"><b>${nm(x.name)}</b><span>${bytes(x.size)}</span>${icon('check')}</button>`).join('')}</div><div class="btns">${btn(t('done'), 'closeSheet', { cls: 'main' })}</div>`;
  }, { find: v => { q = v; } });
}
const textSheet = o => openSheet(() => h(two(o.title)), () => `<div class="para">${para(two(o.text))}</div>${isLink(o.url) ? `<div class="btns">${btn(t('read_more'), 'open', { cls: 'main', arg: o.url, icon: 'website' })}</div>` : ''}`);

const KIND_TO = { boot: ['boot', 'recovery', 'init_boot'], vendor_boot: ['vendor_boot'], dtbo: ['dtbo'], vbmeta: ['vbmeta', 'vbmeta_system'], fs: ['system', 'system_ext', 'vendor', 'product', 'odm'], sparse: ['system', 'system_ext', 'vendor', 'product', 'odm'] };
function fileSheet(f, target, parts) {
  const usb = target === 'usb', info = usb ? S.usb.info : null, fast = usb && info.state === 'fastboot', dev = usb ? info.device : S.env.device;
  if (usb && f.whole && info.state !== 'sideload' && D().switches.rom) return wholeRom(f).catch(oops);
  if (fast && ['fs', 'sparse'].includes(f.kind) && !info.fastbootd) return confirmSheet(() => t('need_fd_t'), () => t('need_fd') + ' ' + t('fd_wait'), () => btn(t('to_fd'), 'toFd', { cls: 'main', icon: 'fastbootd' }));
  const wrong = f.devices && dev && !fast && !f.devices.split(',').some(d => d.trim().toLowerCase() === dev.toLowerCase());
  const facts = () => `<dl class="facts" style="margin:4px 0 8px"><dt>${t('file')}</dt><dd>${h(f.name)}</dd><dt>${t('type')}</dt><dd>${TEXT.en['t_' + f.kind] ? t('t_' + f.kind) : t('slot_unknown')}</dd><dt>${t('size')}</dt><dd>${bytes(f.size)}</dd>${f.devices ? `<dt>${t('made_for')}</dt><dd>${h(f.devices)}</dd>` : ''}</dl>`;
  const wrongNote = () => wrong ? note('alert', '', t('wrong_for', { a: h(f.devices), b: h(dev) }), '', true) : '';
  if (f.kind === 'rom') {
    if (!usb) return openSheet(() => t('rom_here_t'), () => facts() + `<p>${t('rom_here')}</p><div class="btns">${btn(t('go_sideload'), 'askRestart', { cls: 'main', arg: 'sideload', icon: 'sideload' })}</div>`);
    if (info.state !== 'sideload') return toast(t('E_NOT_SIDELOAD'));
    return openSheet(() => t('o_rom'), () => facts() + wrongNote() + note('alert', '', t('rom_data')) + `<div class="btns">${btn(t('sure_next'), 'sure', { cls: 'main', arg: 'sideload', icon: 'sideload' })}</div>`, { file: f, target });
  }
  if (f.kind === 'module') return confirmSheet(() => t('module_t'), () => t('module'), () => btn(t('done'), 'closeSheet'));
  const names = !fast && ['fs', 'sparse'].includes(f.kind) ? null : KIND_TO[f.kind], kernel = f.kind === 'kernel_zip';
  if (!kernel && !names || fast && kernel) return confirmSheet(() => t('bad_file_t'), () => f.kind === 'sparse' ? t('sparse_file') : t('bad_file'), () => btn(t('done'), 'closeSheet'));
  const slot = (fast ? info.slot : parts && parts.slot) || '', other = slot === '_a' ? '_b' : slot === '_b' ? '_a' : '';
  const have = parts ? parts.flash.map(p => p.name) : null, bases = kernel ? [] : names.filter(n => !have || have.includes(n) || have.includes(n + slot));
  if (!kernel && !bases.length) return toast(t('E_NOT_FOUND', { d: names[0] }));
  const o = { base: bases.find(b => b !== 'boot' && f.name.toLowerCase().includes(b)) || bases[0], slots: 'active', how: fast ? 'flash' : 'both' };
  const slotted = b => !!slot && (!have || have.includes(b + slot));
  o.names = () => !slotted(o.base) ? [o.base] : o.slots === 'active' ? [o.base + slot] : o.slots === 'other' ? [o.base + other] : [o.base + slot, o.base + other];
  const chip = (on, label, act, arg) => `<button class="chip" aria-pressed="${on}" data-do="${act}" data-arg="${arg}">${label}</button>`;
  const way = (k, a, b) => `<button class="pick" role="radio" aria-checked="${o.how === k}" data-do="how" data-arg="${k}"><i></i><span class="grow"><b>${t(a)}</b><span>${t(b)}</span></span></button>`;
  openSheet(() => kernel ? t('f_kernel') : t('f_boot'), () => {
    const low = !usb && S.env.battery >= 0 && S.env.battery < 30 && !S.env.plugged && o.how !== 'backup';
    return facts() + wrongNote() + (slot && !kernel ? note('verify', t('bm_t'), t('bm_s', { s: slot.slice(1).toUpperCase(), b: o.base, fit: !have || have.includes(o.base) || have.includes(o.base + slot) ? t('bm_fit') : t('bm_no') })) : '') + (kernel ? '' : `<p class="sub">${t('flash_to')}</p><div class="chips">${bases.map(b => chip(o.base === b, b, 'base', b)).join('')}</div>${slotted(o.base) ? `<p class="sub">${t('which_slot')}</p><div class="chips">${chip(o.slots === 'active', t('slot_active', { s: slot.slice(1) }), 'slot', 'active')}${chip(o.slots === 'other', t('slot_other', { s: other.slice(1) }), 'slot', 'other')}${chip(o.slots === 'both', t('slot_both'), 'slot', 'both')}</div>` : ''}`)
      + (fast ? note('alert', '', t('o_boot_fast'), '', true) : `<p class="sub">${t('what_do')}</p><div role="radiogroup">${way('both', 'h_both', 'h_both_s')}${kernel ? '' : way('backup', 'h_backup', 'h_backup_s')}${way('flash', 'h_flash', 'h_flash_s')}</div>`)
      + (low ? note('battery', '', t('low_battery', { n: S.env.battery }), '', true) : '') + `<div class="btns">${o.how === 'backup' ? btn(t('start_save'), 'flashGo', { cls: 'main' }) : btn(t('sure_next'), 'sure', { cls: 'main', arg: 'flashGo', icon: 'flash', off: low || (wrong && kernel) })}</div>`;
  }, { file: f, target, o, kernel });
}

// ---- running work ----
const JOB = { auto: 'j_backup', backup: 'j_backup', verify: 'j_verify', zip: 'j_zip', restore: 'j_restore', flash: 'j_flash', kernel: 'j_kernel', sideload: 'j_sideload', apps: 'j_apps', appRestore: 'j_appRestore', cloudSend: 'j_cloudSend', cloudGet: 'j_cloudGet', dataRestore: 'j_dataRestore', inspect: 'j_inspect', vaultSeal:'j_vaultSeal',vaultVerify:'j_verify',vaultRestore:'j_vaultRestore' };
const newWork = (kind, args, tiles) => ({ kind, args, tiles: tiles || [], state: {}, phase: 'p_start', name: '', bytes: null, log: [], result: {}, end: null, lock: false, fresh: true, t0: Date.now(), marks: [] });
async function start(method, args, kind, tiles, failed = oops) {
  if (W) return;
  const a = document.activeElement; if (a && a.blur) a.blur();
  closeSheet(); $('toast').hidden = true;
  W = newWork(kind, args, tiles); mood(); drawWork(); beat();
  try { await call(method, { ...args, title: t(JOB[kind]) }); } catch (e) { W = null; $('work').hidden = true; mood(); failed(e); }
}
function onJob(d) {
  if (!W) return;
  const st = d.dev ? W.state[d.dev] || (W.state[d.dev] = {}) : null;
  if (d.e === 'bytes') { W.bytes = d; if (st && d.size) st.f = d.done / d.size; }
  else if (d.e === 'part_start') { W.phase = { verify: 'p_check', romFlash: 'p_send', extract: 'p_take' }[W.kind] || 'p_read'; W.name = d.name; W.at = [d.index + 1, d.count]; W.log.push(t(W.phase, { n: d.name })); }
  else if (d.e === 'part_check') { W.phase = 'p_check'; W.name = d.name; }
  else if (d.e === 'part_ok') { if (st) { st.good = true; st.f = 1; st.same = !!d.same; } if (d.blank) (W.blank = W.blank || []).push(d.name); }
  else if (d.e === 'part_fail') { if (st) st.fail = true; W.log.push(errText({ code: d.code, detail: d.detail || d.name })); }
  else if (d.e === 'phase') { W.phase = 'p_' + d.phase; W.name = d.name || ''; W.bytes = null; W.log.push(t(W.phase, { n: d.name || '' })); }
  else if (d.e === 'written') W.log.push(d.name + ': ' + t('done')); else if (d.e === 'line') W.log.push(d.text);
  else if (d.e === 'lock') { W.lock = d.on; if (W.kind === 'sideload' && d.on) W.phase = 'p_side'; }
  else if (d.e === 'result') Object.assign(W.result, d);
  if (d.e === 'bytes') { const now = Date.now(), m = W.marks, x = m[m.length - 1]; if (!x || now - x[0] > 900) { m.push([now, d.all]); if (m.length > 9) m.shift(); } paintWork(); } else drawWork();
}
function onDone(r) { if (!W) return; S.appFiles = null; if (/^apps?Restore$/.test(W.kind)) S.apps = null; if (W.kind === 'inspect' && r.ok) return inspected(W.result); if (W.term) termDone(r); W.end = r; W.fresh = true; drawWork(); tick(); $('work').scrollTop = 0; if (S.env.storage) call('history').then(x => { S.history = x; draw(); }).catch(oops); }
/** Looks once more at the apps when this app comes back to the front: one may have been installed or removed. */
async function newApps() { if (!S.apps || W || S.appsBusy || S.page !== 'apps') return; try { const key = l => l.map(a => a.pkg + a.code).sort().join(); if (key(await call('apps')) !== key(S.apps)) readApps(); } catch (e) { /* the list stays as it was */ } }
function closeWork() { const back = W && W.term; W = null; $('work').hidden = true; $('work').innerHTML = ''; S.name = ''; mood(); call('forget').catch(oops); draw(); if (back) terminal(); else if (['flash', 'restart'].includes(S.page)) readUsb(); }
const pct = () => W.bytes && W.bytes.total ? Math.min(1, W.bytes.all / W.bytes.total) : ['verify', 'appsRestore'].includes(W.kind) && W.at ? W.at[0] / W.at[1] : null;
/** Time, speed and what is left, from the last few seconds. */
function workStats() {
  const m = W.marks, a = m[0], z = m[m.length - 1], real = W.bytes && !['dataRestore', 'appsRestore', 'verify'].includes(W.kind), v = real && a && z[0] - a[0] > 1500 ? (z[1] - a[1]) / (z[0] - a[0]) * 1000 : 0;
  return [clock(Date.now() - W.t0), v > 0 ? bytes(v) + '/s' : '-', v > 0 && W.bytes.total > W.bytes.all ? clock((W.bytes.total - W.bytes.all) / v * 1000) : '-'];
}
/** Once a second while work runs, so that the time goes on even when nothing is reported. */
function beat() { clearInterval(beat.t); beat.t = setInterval(() => { if (!W || W.end) return clearInterval(beat.t); if ($('w0')) workStats().forEach((x, i) => { $('w' + i).textContent = x; }); }, 1000); }
function paintWork() {
  const bar = $('bar'), p = pct(); if (!bar) return drawWork();
  if (bar.classList.contains('wait') !== (p === null)) return drawWork();
  if (p !== null) { bar.firstChild.style.transform = `scaleX(${p})`; $('pc').textContent = Math.floor(p * 100) + '%'; if (W.bytes) $('mb').textContent = W.kind === 'dataRestore' ? W.bytes.all.toLocaleString('en') + ' / ' + W.bytes.total.toLocaleString('en') : W.kind === 'sideload' ? bytes(W.bytes.all) : bytes(W.bytes.all) + ' / ' + bytes(W.bytes.total); }
  const el = W.bytes && W.bytes.dev && document.querySelector(`#work [data-dev="${W.bytes.dev}"]`); if (el) el.style.setProperty('--f', W.state[W.bytes.dev].f || 0);
}
function drawWork() {
  const el = $('work'), open = el.querySelector('details') && el.querySelector('details').open, r = W.end, cls = W.fresh ? ' class="fresh"' : ''; W.fresh = false; el.hidden = false;
  const tiles = W.tiles.length ? `<div class="tiles">${W.tiles.map(x => { const s = W.state[x.dev] || {}; return `<div class="tile ${s.good ? 'good' : s.fail ? 'fail' : ''}" data-dev="${h(x.dev)}" style="--f:${s.f || 0}"><b>${nm(x.name)}</b><span>${s.same ? t('w_same') : x.sub || bytes(x.size)}</span>${s.good ? icon(s.same ? 'same' : 'check') : s.fail ? icon('close') : ''}</div>`; }).join('')}</div>` : '';
  const log = W.log.length ? `<details${open || W.kind === 'script' || (r && !r.ok) ? ' open' : ''}><summary>${t('log')}</summary><div class="log">${W.log.map(h).join('\n')}</div></details>` : '';
  if (!r) {
    const p = pct();
    el.innerHTML = `<div${cls}><h1>${t(JOB[W.kind])}</h1><p class="soft" style="margin-top:6px" aria-live="polite">${t(W.phase, { n: nm(W.name) })}</p><div class="bar${p === null ? ' wait' : ''}" id="bar"><i></i></div><div class="count num"><b id="pc"></b><span id="mb"></span></div><div class="gl three num stats">${workStats().map((x, i) => `<div><b id="w${i}">${x}</b><span>${t('w_' + i)}</span></div>`).join('')}</div>${tiles}${log}
      <div class="foot"><p class="soft small" style="margin-bottom:12px">${W.lock && W.kind !== 'sideload' ? t('cant_stop') : t('keep_open')}</p>${btn(t('stop'), 'stop', { icon: 'stop', off: W.lock })}</div></div>`;
    return paintWork();
  }
  const x = W.result, fail = x.failed || [], bad = x.bad || []; let title, body = [], ok = r.ok, more = '';
  if (!r.ok) { title = t(r.code === 'E_CANCELLED' ? 'stopped' : 'failed'); body.push(errText(r)); if (['E_APP_BLOCKED', 'E_APP_DECLINED'].includes(r.code)) more = blockedWays(); else if (r.code === 'E_MOUNTED') more = btn(t('d_to_fd'), 'toFastbootdHere', { cls: 'main', icon: 'fastbootd' }) + btn(t('d_to_rec'), 'toRecovery', { icon: 'recovery' }); else if (r.code !== 'E_CANCELLED') more = btn(t('ac_copy'), 'copyReport', { icon: 'copy' }); }
  else if (W.args.how === 'backup') { title = t('d_save'); body.push(t('d_folder', { f: h(x.folder) })); }
  else if (W.kind === 'backup') { title = fail.length ? t('d_backup_part', { n: fail.length }) : t('d_backup'); if (fail.length) { ok = false; body.push(t('d_backup_part_s', { l: h(fail.join(', ')) })); } body.push(t('d_folder', { f: h(x.folder) })); if (W.blank) body.push(t('empties', { l: h(W.blank.join(', ')) })); body.push(t('d_copy')); }
  else if (W.kind === 'verify') { ok = !bad.length; title = ok ? t('d_verify_ok') : t('failed'); if (!ok) body.push(t('d_verify_bad', { l: h(bad.join(', ')) })); }
  else if (JOB_END[W.kind]) { const e = JOB_END[W.kind](x, W.args); title = e[0]; body.push(...e[1]); ok = e[2] !== false; more = e[3] || ''; }
  else if (W.kind === 'zip') { title = t('d_zip'); body.push(t('d_folder', { f: h(x.zip) })); }
  else if (W.kind === 'sideload') { title = t('d_sideload'); body.push(t('d_sideload_s')); }
  else if (W.kind === 'restore') { title = t('d_restore'); body.push(t('d_old', { f: h(x.folder) })); }
  else { title = W.fast ? t('d_flash_fast') : t('d_flash'); if (x.folder) body.push(t('d_old', { f: h(x.folder) })); }
  el.innerHTML = `<div${cls}><span class="${ok ? 'ok' : 'bad'}">${icon(ok ? 'ok' : 'error').replace('"i"', '"i big"')}</span><h1>${title}</h1>${body.map(b => `<p class="soft" style="margin-top:8px">${b}</p>`).join('')}${tiles}${log}
    <div class="foot btns">${r.ok && x.reboot ? btn(t('d_reboot'), 'afterRestart', { cls: 'main', icon: 'restart' }) : ''}${more}${btn(t('done'), 'closeWork', { cls: r.ok && (x.reboot || more) || !r.ok && ['E_APP_BLOCKED', 'E_APP_DECLINED'].includes(r.code) ? '' : 'main' })}</div></div>`;
}

// ---- drawing ----
/** Puts the chosen look on the page. While work runs, nothing moves in the background. */
const isLight = d => LIGHT.includes(d);
const theme = () => { const L = S.look, light = L.mode === 'auto' ? !(S.env && S.env.night) : L.mode === 'light'; return light ? L.light : L.design; };
/** Puts one design where it belongs, by day or by night. */
function useDesign(d) {
  if (!DESIGNS.some(x => x[0] === d)) return;
  const L = S.look, light = isLight(d);
  if (light) L.light = d; else L.design = d;
  if (d === 'command') L.light = 'commandlight';
  if (d === 'commandlight') L.design = 'command';
  if (theme() !== d) L.mode = light ? 'light' : 'dark';
}
function mood() {
  const L = S.look; root.dataset.theme = theme(); root.dataset.warm = L.warm ? 'on' : 'off'; root.dataset.glass = L.glass ? 'on' : 'off'; root.dataset.motion = L.motion ? 'on' : 'off'; root.dataset.drift = L.drift && !W ? 'on' : 'off';
  if (typeof personalizationApply === "function") personalizationApply();
  let bg = getComputedStyle(root).getPropertyValue('--bg').trim(); if (L.warm) bg = '#' + [255, 154, 61].map((w, i) => Math.round(parseInt(bg.slice(1 + i * 2, 3 + i * 2), 16) * (.58 + .42 * w / 255)).toString(16).padStart(2, '0')).join('');
  Native.bars(bg, isLight(theme()));
}
// Serialize look writes so a quick personal change always wins over the rollout write.
let lookWriteChain = Promise.resolve();
function persistLook() {
  const value = JSON.stringify(S.look);
  if (S.env && S.env.set) S.env.set.look = value;
  lookWriteChain = lookWriteChain.then(() => call('set',{key:'look',value})).catch(oops);
}
function saveLook(byUser = true) { if (byUser) S.look.ownerDefaultsPending = false; persistLook(); mood(); }
// One-time migration to the owner's current defaults. A rollout applies
// its immutable snapshot once, not every time the app fetches public data.
const LOOK_GENERATION = 1;
function resetHomeTarget() { if (typeof resetWorkspaceTarget === 'function') resetWorkspaceTarget(); }
function assignOwnerLayout(fields) { Object.assign(S.look, lookFields(fields)); resetHomeTarget(); }
function rolloutFor(data) { const r = validLookRollout(data && data.look && data.look.rollout); return r && Number.isSafeInteger(data.rev) && r.rev <= data.rev ? r : null; }
function startLook() { assignOwnerLayout(normalizeOwnerLook(D().look)); }
function restoreLookSettings(settings) {
  const l = S.look;
  let saved = null;
  try { if (typeof settings.look === 'string') saved = JSON.parse(settings.look); } catch (_) {}
  const usable = saved && typeof saved === 'object' && !Array.isArray(saved);
  if (usable) {
    for (const k in l) if (typeof saved[k] === typeof l[k]) l[k] = saved[k];
    if (!Number.isSafeInteger(l.layoutGeneration) || l.layoutGeneration < 0) l.layoutGeneration = 0;
    if (!Number.isSafeInteger(l.ownerRolloutRev) || l.ownerRolloutRev < 0) l.ownerRolloutRev = 0;
    Object.assign(l, lookFields(l));
    if (LIGHT.includes(saved.design)) { l.light = saved.design; l.design = 'command'; if (!saved.mode) l.mode = 'light'; }
  }
  const owner = D(), r = rolloutFor(owner);
  if (!usable) {
    startLook();
    if (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion:reduce)').matches) l.motion = false;
    // New installations get current defaults, not a historical rollout snapshot.
    if (r) l.ownerRolloutRev = r.rev;
    l.ownerDefaultsPending = !(Number.isSafeInteger(owner.rev) && owner.rev > 0);
  } else if (l.layoutGeneration < LOOK_GENERATION) {
    const mode = l.mode;
    startLook();
    // Retain day/night preference unless an explicit rollout selected a mode.
    l.mode = mode;
  }
  if (usable && l.ownerDefaultsPending && Number.isSafeInteger(owner.rev) && owner.rev > 0) { startLook(); l.ownerDefaultsPending = false; if (r) l.ownerRolloutRev = Math.max(l.ownerRolloutRev,r.rev); }
  else if (usable && r && r.rev > l.ownerRolloutRev) { assignOwnerLayout(r); l.ownerRolloutRev = r.rev; l.ownerDefaultsPending = false; }
  l.layoutGeneration = LOOK_GENERATION;
  if (settings.uiDesign57 !== '1') { set('uiDesign57','1'); set('dash52','1'); }
  if (!usable || JSON.stringify(saved) !== JSON.stringify(l)) persistLook();
}
function applyPendingOwnerLook() {
  if (!S.env || S.look.layoutGeneration !== LOOK_GENERATION || W || sheet || S.preview || (typeof Admin !== 'undefined' && Admin.shown()) || document.hidden) return false;
  const r = rolloutFor(S.cloud);
  if (S.look.ownerDefaultsPending && S.cloud && Number.isSafeInteger(S.cloud.rev) && S.cloud.rev > 0) {
    startLook(); S.look.ownerDefaultsPending = false;
    if (r) S.look.ownerRolloutRev = Math.max(S.look.ownerRolloutRev,r.rev);
    saveLook(false); return true;
  }
  if (!r || r.rev <= S.look.ownerRolloutRev) return false;
  assignOwnerLayout(r); S.look.ownerRolloutRev = r.rev; S.look.ownerDefaultsPending = false; saveLook(false); return true;
}
// Page content stays fully visible. Async USB/history/online redraws must
// never restart a fade or reset the displayed backup/battery values.
function draw() {
  if (!S.env) return;
  applyPendingOwnerLook();
  if (!visiblePages().includes(S.page)) S.page = 'home';
  root.lang = S.lang === 'ur' ? 'ur-Latn' : 'en';
  const lit = isLight(theme());
  $('top').innerHTML = `<span class="logo">${LOGO}</span><b class="mark">V60 Toolkit</b><span class="grow"></span><button class="tool" data-do="lang" id="lang" aria-label="${t('language')}: ${t('switch_lang')}">${S.lang === 'en' ? 'EN' : 'UR'}</button><button class="tool" data-do="power" id="power" aria-label="${t('power')}">${icon('power')}</button><button class="tool" data-do="night" id="night" aria-label="${t(lit ? 'md_dark' : 'md_light')}">${icon(lit ? 'night' : 'day')}</button><button class="tool" data-do="lookSheet" id="look" aria-label="${t('look')}">${icon('theme')}</button>`;
  const f = document.activeElement, id = f && f.id, sel = id && f.selectionStart;
  // Keep where the segment's drop was, so it travels instead of jumping.
  const page = $('page'), oldAt = {}; page.querySelectorAll('[data-seg]').forEach(s => { oldAt[s.dataset.seg] = s.style.getPropertyValue('--at'); });
  page.innerHTML = (S.env.previewOnly ? note('alert', 'V60 Toolkit 5.7 PREVIEW', S.lang === 'ur' ? '5.6 ke saath test. Flash, backup writes aur publishing band hain.' : 'Side-by-side testing. Flashing, backup writes and publishing are disabled.', '', true) : '') + PAGES[S.page]();
  page.querySelectorAll('[data-seg]').forEach(s => { const to = s.style.getPropertyValue('--at'), from = oldAt[s.dataset.seg]; if (from !== undefined && from !== to) { s.style.setProperty('--at', from); s.offsetWidth; requestAnimationFrame(() => s.style.setProperty('--at', to)); } });
  if (S.preview) page.insertAdjacentHTML('beforeend', `<div class="gl peek"><span>${t('ad_previewing')}</span>${btn(t('ad_leave'), 'leavePreview', { cls: 'slim main' })}</div>`);
  if (id && $(id) && $(id) !== f && !sheet && !Admin.shown()) { $(id).focus({ preventScroll: true }); if (sel != null) try { $(id).setSelectionRange(sel, sel); } catch (e) { /* not a text field */ } }
  drawDock(); if (!(sheet && sheet.still)) drawSheet(); if (W) drawWork();
  if (typeof personalizationRenderOneHand === "function") personalizationRenderOneHand();
}
function drawDock() {
  const d = $('dock'), pages = visiblePages(), key = pages.join(':');
  if (!d.firstChild || d.dataset.pages !== key) { d.dataset.pages = key; d.classList.add('gl'); d.innerHTML = '<i class="travel"></i>' + pages.map(p => `<button data-do="go" data-arg="${p}">${icon(p)}<span></span></button>`).join(''); }
  const at = Math.max(0, pages.indexOf(S.page)); d.style.setProperty('--n', pages.length); d.style.setProperty('--at', at); $('sky').style.setProperty('--page', at - Math.floor(pages.length / 2));
  pages.forEach((p, i) => { const b = d.children[i + 1]; b.lastChild.textContent = t(p); p === S.page ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); });
}
function go(p) {
  const pages = visiblePages(), to = pages.indexOf(p);
  if (to < 0) { if (p === 'apps') toast(t('apps_disabled')); return; }
  S.page = p; S.spot = '';
  draw(); const b = $('dock').children[to + 1];
  if (b && S.look.motion) { b.classList.remove('hop'); b.offsetWidth; b.classList.add('hop'); }
  scrollTo(0, 0);
  if (p === 'flash' || p === 'restart') readUsb(); if (p === 'about' || p === 'home') readOnline();
  if (p === 'apps') newApps();
}

async function choose(target) {
  let f; try { f = await pick(); } catch (e) { return oops(e); }
  if (!f) return;
  try {
    let parts = null;
    if (target !== 'usb') parts = S.parts.here;
    else if (S.usb.info.state !== 'fastboot' && f.kind !== 'rom') { await call('usbRoot'); parts = await call('parts', { target }); }
    fileSheet(f, target === 'usb' ? 'usb' : '', parts);
  } catch (e) { oops(e); }
}
function askRestart(to, target) {
  const n = { '': 'system', recovery: 'recovery', sideload: 'sideload', bootloader: 'bootloader', fastboot: 'fastboot', edl: 'edl', off: 'off' }[to];
  const ask = () => confirmSheet(() => to === 'off' ? t('off_q') : t('restart_q', { x: t('r_' + n) }), () => t('r_' + n + '_s'), () => btn(to === 'off' ? t('go_off') : t('go'), 'restart', { cls: 'main', arg: target + ':' + to, icon: to === 'off' ? 'power' : 'restart' }));
  if (target === 'usb') ask(); else need(['shell'], ask);
}
async function doRestart(target, to) { closeSheet(); toast(t('restarting')); try { await call('reboot', { target, to }); } catch (e) { oops(e); } }

const DO = {
  go, closeSheet, closeWork, toastClose, tab(a) { const [k, v] = a.split(':'); if (k === 'backupTab' && v === 'apps') return go('apps'); S[k] = v; draw(); if (v === 'other') readUsb(); },
  lang() { S.lang = S.lang === 'en' ? 'ur' : 'en'; set('lang', S.lang); draw(); Admin.draw(); }, lookSheet,
  langTo(k) { if (S.lang !== k) DO.lang(); },
  design(k) { useDesign(k); saveLook(); draw(); }, mode(k) { S.look.mode = k; saveLook(); draw(); }, night() { DO.mode(isLight(theme()) ? 'dark' : 'light'); }, dash(k) { if (!DASHES.includes(k)) return; S.look.dash = k; resetHomeTarget(); saveLook(); draw(); }, lookToggle(k) { S.look[k] = !S.look[k]; saveLook(); draw(); if (k === 'count') readOnline(); },
  spot(n) { S.spot = S.spot === n ? '' : n; draw(); }, perms: permsSheet, hideNotice() { S.hidden = noticeKey(); set('notice', S.hidden); draw(); },
  quick(k) { if (k === 'apps') return go('apps'); if (k === 'library') return librarySheet(); if (k === 'check') return preflight(); if (k === 'net') return netSheet(); if (k === 'logs') return DO.logsHere(); if (k === 'term') { S.flashTab = 'other'; go('flash'); return terminal(); } S.flashTab = k === 'pc' ? 'pc' : 'other'; go('flash'); if (k === 'edl') readUsb().then(() => { if (modeOf(S.usb) !== 'edl' && S.usb.cable !== 'edl') edlGuide(); }); },
  openPost(i) { textSheet(D().posts[i]); }, openPolicy(i) { textSheet(D().policies[i]); }, licences() { textSheet({ title: t('made_with'), text: 'Shizuku-API (MIT)\nXZ for Java (public domain)\nArchivo (SIL Open Font License)\nLucide (ISC)\nSimple Icons (CC0)' }); },
  async root() { try { S.env = await call('askRoot'); set('root', '1'); S.parts.here = null; await refresh(); } catch (e) { oops(e); } },
  askShizuku() { call('askShizuku').catch(oops); }, shizuku() { Native.shizuku(); }, storage() { Native.storage(); }, notify() { Native.notifications(); }, skipNotify() { set('noNotify', '1'); draw(); goOn(); },
  tile(d) { S.sel.has(d) ? S.sel.delete(d) : S.sel.add(d); draw(); },
  all(k) { const l = S.parts.here[k].filter(x => x.dev), all = l.every(x => S.sel.has(x.dev)); l.forEach(x => all ? S.sel.delete(x.dev) : S.sel.add(x.dev)); draw(); },
  more: moreSheet, zipToggle() { S.zip = !S.zip; draw(); },
  backup() { need(['root', 'files', 'notify'], async () => { if (!S.parts.here) await readParts(); const p = S.parts.here; if (!p) return; const l = listed(p).concat(p.other).filter(x => S.sel.has(x.dev)); start('backup', { devs: l.map(x => x.dev), name: S.name, zip: S.zip }, 'backup', l); }); },
  openBackup(i) { backupSheet(S.history[i]); }, openRestore() { const s = sheet; need(['root'], () => { sheet = s; s.open.restore = true; drawSheet(true); }); }, rTile(n) { const s = sheet.open.sel; s.has(n) ? s.delete(n) : s.add(n); drawSheet(); },
  verify() { start('verify', { name: sheet.backup.name }, 'verify'); }, zip() { start('zip', { name: sheet.backup.name }, 'zip'); }, restore() { start('restore', { name: sheet.backup.name, parts: [...sheet.open.sel] }, 'restore'); },
  askDelete() { const b = sheet.backup; confirmSheet(() => t('delete'), () => t('delete_q', { n: h(b.name) }), () => hold(t('hold_delete'), 'delete', { cls: 'red', arg: b.name })); },
  async delete(name) { try { S.history = await call('delete', { name }); closeSheet(); draw(); } catch (e) { oops(e); } },
  pickHere() { need(['root'], () => choose('')); }, pickOther() { choose('usb'); }, pickRom() { choose('usb'); }, romHere() { fileless(); },
  base(b) { sheet.o.base = b; drawSheet(); }, slot(s) { sheet.o.slots = s; drawSheet(); }, how(k) { sheet.o.how = k; drawSheet(); },
  flashGo() { const { file, target, o, kernel } = sheet, how = o.how === 'both' ? 'backup_flash' : o.how, fast = target === 'usb' && S.usb.info.state === 'fastboot', parts = kernel ? [] : o.names(); need(how === 'flash' ? ['notify'] : ['files', 'notify'], () => { start(kernel ? 'kernel' : 'flash', { target, token: file.token, how, parts }, kernel ? 'kernel' : how === 'backup' ? 'backup' : 'flash'); if (W) W.fast = fast; }); },
  sideload() { start('sideload', { token: sheet.file.token, target: 'usb' }, 'sideload'); },
  askRestart(a) { askRestart(a || '', S.page === 'restart' && S.restartTab === 'other' ? 'usb' : ''); }, askRestartOther(a) { askRestart(a, 'usb'); }, restart(a) { const [x, y] = a.split(':'); doRestart(x, y); },
  restartOther() { S.restartTab = 'other'; go('restart'); }, goOther() { S.flashTab = 'other'; go('flash'); }, goPc() { S.flashTab = 'pc'; go('flash'); }, goOtherClose() { closeSheet(); DO.goOther(); }, goPcClose() { closeSheet(); DO.goPc(); }, afterRestart() { const usb = W.args.target === 'usb'; closeWork(); doRestart(usb ? 'usb' : '', ''); },
  async connect() { if (S.connecting) return; S.connecting = true; S.allow = false; draw(); try { S.usb = await call('usbConnect'); } catch (e) { oops(e); S.usb = await call('usb').catch(() => null); } S.connecting = false; draw(); },
  backupOther() { need(['files', 'notify'], async () => { try { await call('usbRoot'); const p = await call('parts', { target: 'usb' }), l = listed(p); start('backup', { target: 'usb', devs: l.map(x => x.dev), name: nowName().replace('V60_', 'V60-other_') }, 'backup', l); } catch (e) { oops(e); } }); },
  async stop() { if (await call('cancel').catch(() => false)) toast(t('stopped')); },
  tool() { need(['files'], async () => { try { toast(t('pc_saved', { f: h((await call('tool')).folder) })); } catch (e) { oops(e); } }); },
  copy(x) { Native.copy(x); toast(t('copied')); }, open(u) { if (isLink(u)) Native.open(u); },
  async checkUpdate() { S.update = 'busy'; draw(); try { const r = await call('cloud', { fresh: true }); S.cloud = merge(r.data); S.update = newer() ? '' : 'same'; } catch (e) { S.update = ''; oops(e); } draw(); },
  async install() { S.update = 'busy'; draw(); try { await call('install'); } catch (e) { oops(e); } S.update = ''; draw(); },
  version() { S.taps = (S.taps || 0) + 1; clearTimeout(S.tapTimer); S.tapTimer = setTimeout(() => { S.taps = 0; }, 2500); if (S.taps >= 5) { S.taps = 0; Admin.open(); } }, adminOpen() { Admin.open(); }, leavePreview() { S.preview = null; S.page = 'about'; draw(); Admin.reopen(); }
};
function fileless() { const s = D().switches; confirmSheet(() => t('rom_here_t'), () => t('rom_here'), () => btn(t('go_sideload'), 'askRestart', { cls: 'main', arg: 'sideload', icon: 'sideload' }) + (s.other ? btn(t('other_phone'), 'goOtherClose', { icon: 'cable' }) : '') + (s.pc ? btn(t('pc'), 'goPcClose', { icon: 'pc' }) : '')); }

// ---- touch ----
document.addEventListener('click', e => { const b = e.target.closest('[data-do]'); if (b) { if (!b.disabled && b.dataset.do) { if (b.tagName === 'BUTTON') tick(); DO[b.dataset.do](b.dataset.arg); } } else if (e.target === $('sheet')) closeSheet(); });
document.addEventListener('input', e => { const x = e.target; if (x.id === 'bname') S.name = x.value; if (x.id === 'find') { sheet.find(x.value); const at = x.selectionStart; drawSheet(); $('find').focus(); $('find').setSelectionRange(at, at); } if (x.dataset.in) TYPED[x.dataset.in](x.value, x); if (x.dataset.b) Admin.type(x); });
let holding;
const release = () => { if (holding) { clearTimeout(holding.timer); holding.b.classList.remove('on'); holding = null; } };
const press = b => { release(); b.classList.add('on'); holding = { b, timer: setTimeout(() => { const a = b.dataset.hold, arg = b.dataset.arg; release(); tick(); DO[a](arg); }, 1100) }; };
document.addEventListener('pointerdown', e => {
  const b = e.target.closest('[data-hold]'); if (b && !b.disabled) press(b);
  const g = e.target.closest('.btn,.act,.demo,.links button,.tile,.kit button,.app'); if (g && !g.disabled && S.look.motion) { const r = g.getBoundingClientRect(); g.style.setProperty('--x', e.clientX - r.left + 'px'); g.style.setProperty('--y', e.clientY - r.top + 'px'); if (!g.matches('.demo')) { g.classList.remove('glint'); g.offsetWidth; g.classList.add('glint'); setTimeout(() => g.classList.remove('glint'), 520); } }
});
['pointerup', 'pointercancel', 'blur'].forEach(n => addEventListener(n, release));
document.addEventListener('contextmenu', e => { if (e.target.closest('[data-hold]')) e.preventDefault(); });
document.addEventListener('keydown', e => { const b = e.target.closest && e.target.closest('[data-hold]'); if (b && !b.disabled && !e.repeat && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); press(b); } if (e.key === 'Escape' && sheet) closeSheet(); });
document.addEventListener('keyup', release);
