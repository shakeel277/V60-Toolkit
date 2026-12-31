'use strict';
// The dashboard: three new pictures, what is saved, and what this app has done. Also bringing back several apps at once.
const lastOwn = () => (S.history || []).find(b => own(b) && b.mine !== false);
const clock = ms => { const s = Math.max(0, Math.round(ms / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${p2(Math.floor(s / 60) % 60)}:${p2(s % 60)}` : `${Math.floor(s / 60)}:${p2(s % 60)}`; };
/** "today, 20:42", "yesterday", "5 days ago": counted in calendar days, not in hours. */
const ago = ms => { const day = x => { const d = new Date(x); return Math.round(new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() / 864e5); }, n = day(Date.now()) - day(ms), d = new Date(ms); return n <= 0 ? t('ago_0', { t: `${p2(d.getHours())}:${p2(d.getMinutes())}` }) : n === 1 ? t('ago_1') : n < 45 ? t('ago_n', { n }) : when(ms).split(',')[0]; };
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const polar = (cx, cy, r, deg) => { const a = deg * Math.PI / 180; return `${(cx + r * Math.sin(a)).toFixed(2)} ${(cy - r * Math.cos(a)).toFixed(2)}`; };
const arc = (cx, cy, r, a, b) => `M${polar(cx, cy, r, a)}A${r} ${r} 0 ${b - a > 180 ? 1 : 0} 1 ${polar(cx, cy, r, b)}`;
const wedge = (cx, cy, r1, r2, a, b) => `M${polar(cx, cy, r2, a)}A${r2} ${r2} 0 0 1 ${polar(cx, cy, r2, b)}L${polar(cx, cy, r1, b)}A${r1} ${r1} 0 0 0 ${polar(cx, cy, r1, a)}Z`;
const spotState = (saved, s) => saved.has(s) ? t('of_saved') : isMissing(s) ? t('missing') : t('saved_none');
const lit = (saved, x) => saved.has(x) ? 'full' : isMissing(x) ? 'none' : '';

Object.assign(PICTURE, {
  /** The V60 with its Dual Screen case: every partition is a light on the left screen, the total stands on the right one. */
  duo(saved, n) {
    const s = S.spot, last = lastOwn();
    return `<div class="dash duo"><div class="pane left"><div class="screen"><div class="cells">${ALL18.map((x, i) => `<i class="cell ${lit(saved, x)}${s === x ? ' sel' : ''}" style="--k:${i}" data-do="spot" data-arg="${x}"></i>`).join('')}</div></div></div><i class="hinge"></i>
      <div class="pane right"><div class="screen"><i class="cam"></i><div class="say">${s ? `<b class="word">${nm(s)}</b><span>${spotState(saved, s)}</span>` : `<b class="num"><span data-up="${n}" style="all:unset">${n}</span><small>/18</small></b><span>${t('of_saved')}</span>`}</div><p>${last ? `<span>${t('hm_last')}</span><b>${ago(last.time)}</b>` : `<b>${t('hm_never')}</b>`}</p></div></div></div>`;
  },
  /** Instruments: the partitions on the big dial, storage and battery beside it. */
  cockpit(saved, n) {
    const e = S.env, s = S.spot, from = -120, step = 240 / 18, small = (x, v, label, name) => { const k = Math.max(.03, Math.min(1, v)); return `<path class="rail" d="${arc(x, 156, 28, -135, 135)}"/><path class="gauge" d="${arc(x, 156, 28, -135, -135 + 270 * k)}"/><text class="val" x="${x}" y="161" text-anchor="middle">${label}</text><text x="${x}" y="202" text-anchor="middle">${name}</text>`; };
    return `<div class="dash cockpit"><svg viewBox="0 0 340 208"><defs><linearGradient id="dialfill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient></defs>
      <path class="rim" d="${arc(170, 108, 100, -128, 128)}"/>${ALL18.map((x, i) => `<path class="s ${lit(saved, x)}${s === x ? ' sel' : ''}" style="--k:${i}" d="${wedge(170, 108, 75, 91, from + i * step + 1.4, from + (i + 1) * step - 1.4)}" data-do="spot" data-arg="${x}"/>`).join('')}
      <path class="rail thin" d="${arc(170, 108, 66, from, 120)}"/><g class="needle" style="--to:${from + 240 * n / 18}deg"><path d="M170 37l6.5 15h-13z"/></g>
      ${small(36, 1 - e.diskFree / e.diskSize, Math.round(100 - 100 * e.diskFree / e.diskSize) + '%', t('hm_disk'))}${e.battery >= 0 ? small(304, e.battery / 100, e.battery + '%', t('m_battery')) : ''}</svg>
      <div class="mid">${s ? `<b class="word">${nm(s)}</b><span>${spotState(saved, s)}</span>` : `<b class="num"><span data-up="${n}" style="all:unset">${n}</span><small>/18</small></b><span>${t('of_saved')}</span>`}</div></div>`;
  },
  /** A safe door. Every saved partition drives one bolt into the frame; an empty hole is a partition without a backup. */
  vault(saved, n) {
    const s = S.spot, a = i => i * 20;
    return `<div class="dash vault"><svg viewBox="0 0 260 260"><defs><linearGradient id="boltfill" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="var(--acc)"/><stop offset="1" stop-color="var(--acc2)"/></linearGradient><linearGradient id="steel" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="var(--st1)"/><stop offset=".5" stop-color="var(--st2)"/><stop offset="1" stop-color="var(--st3)"/></linearGradient></defs>
      <circle class="frame" cx="130" cy="130" r="112"/>${ALL18.map((x, i) => `<g style="--a:${a(i)}deg;--k:${i}" class="b ${lit(saved, x)}${s === x ? ' sel' : ''}" data-do="spot" data-arg="${x}"><rect class="hole" x="121" y="14" width="18" height="24" rx="4"/><rect class="bolt" x="122.5" y="17" width="15" height="40" rx="4"/></g>`).join('')}
      <circle class="door" cx="130" cy="130" r="80"/><circle class="line" cx="130" cy="130" r="71"/><g class="wheel">${[0, 60, 120, 180, 240, 300].map(x => `<g transform="rotate(${x} 130 130)"><path d="M130 88V70"/><circle cx="130" cy="67" r="7"/></g>`).join('')}</g><circle class="hub" cx="130" cy="130" r="45"/></svg>
      <div class="mid">${s ? `<b class="word">${nm(s)}</b><span>${spotState(saved, s)}</span>` : `<b class="num"><span data-up="${n}" style="all:unset">${n}</span></b><span>${t('hm_of')}</span>`}</div></div>`;
  }
});

// ---- what this app has done ----
const DID = { backup: 'backup', verify: 'verify', zip: 'zip', restore: 'restore', flash: 'flash', kernel: 'kernel', sideload: 'sideload', apps: 'apps', appRestore: 'app', appsRestore: 'many', dataRestore: 'restore', cloudSend: 'cloud', cloudGet: 'cloud', inspect: 'flashcheck', romFlash: 'rom', extract: 'extract', wipeData: 'wipe', eraseParts: 'wipe', factoryReset: 'trash', slotDiff: 'compare', fastbootd: 'fastbootd', fileGet: 'download', fileSend: 'send', logs: 'logs', load: 'load', script: 'script', auto: 'auto' };
const didName = a => t('ac_' + (DID[a.kind] ? a.kind : 'other'));
const didFail = a => a.ok ? '' : a.code === 'E_CANCELLED' ? t('ac_stopped') : errText(a);
/** What came out of it, in a few words. */
function didWhat(a) {
  const r = a.result || {}, f = (r.failed || []).length, l = [];
  if (r.label) l.push(h(r.label)); else if (r.folder) l.push(h(r.folder)); else if (r.file) l.push(h(r.file)); else if (r.zip && r.zip !== true) l.push(h(r.zip));
  if (['apps', 'appsRestore'].includes(a.kind)) l.push(t('ac_n', { n: r.saved || r.restored || 0 }));
  if (a.kind === 'auto' && a.parts) l.push(t('ac_parts', { n: a.parts }));
  if (r.same) l.push(t('ac_same', { n: r.same })); if (f) l.push(t('failed_n', { n: f }));
  return l.join(', ');
}
const didRow = (a, i) => `<button class="did${a.ok ? '' : ' no'}" data-do="didOpen" data-arg="${i}"><span class="orb">${icon(DID[a.kind] || 'history')}</span><span class="grow"><b>${didName(a)}</b><span>${[cap(ago(a.time)), didFail(a) || didWhat(a)].filter(Boolean).join('. ')}</span></span>${a.ok ? good : icon(a.code === 'E_CANCELLED' ? 'stop' : 'error').replace('"i"', `"i ${a.code === 'E_CANCELLED' ? 'end' : 'wrong'}"`)}</button>`;
const report = a => `V60 Toolkit ${S.env.version}, ${S.env.model} (${S.env.device}), Android ${S.env.android}, ${S.env.mode}\n${a.kind}, ${when(a.time)}, ${clock(a.took)}, ${a.ok ? 'ok' : a.code + ' ' + (a.detail || '')}\n${a.log || ''}`;
async function readDid() { try { S.did = await call('activity', {}); } catch (e) { S.did = []; } if (S.page === 'home' && !W) draw(); }
function didSheet(a) {
  openSheet(() => didName(a), () => `<p class="soft">${when(a.time)}, ${t('ac_took', { t: clock(a.took) })}</p>${a.ok ? note('ok', '', didWhat(a) || t('ac_done')) : note('alert', '', didFail(a), '', true)}
    <div class="btns">${btn(t('ac_copy'), 'copyDid', { icon: 'copy', cls: a.ok ? '' : 'main' })}</div><details><summary>${t('log')}</summary><div class="log">${h(a.log || '')}</div></details>`, { did: a });
}
function allDid() { openSheet(() => t('ac_t'), () => `<p class="soft" style="margin-bottom:8px">${t('ac_s')}</p>${(S.did || []).length ? `<div class="dids">${S.did.map(didRow).join('')}</div><div class="btns">${btn(t('ac_clear'), 'didClear', { cls: 'red' })}</div>` : `<p>${t('ac_none')}</p>`}`); }

// ---- the page ----
function bento() {
  const s = D().switches, f = (S.appFiles || []).filter(x => x.pkg[0] !== '@'), seen = new Set(), apps = f.filter(x => !seen.has(x.pkg) && seen.add(x.pkg)), a = autoSet(), used = S.auto && S.auto.used || 0, share = Math.min(1, used / Math.max(1, S.env.diskSize));
  return `<div class="bento">${s.apps ? `<section class="gl wide"><div class="pile">${apps.length ? apps.slice(0, 6).map((x, i) => `<img src="/saved/${encodeURIComponent(x.file)}" alt="" style="--k:${i}">`).join('') + (apps.length > 6 ? `<span class="more num">+${apps.length - 6}</span>` : '') : `<span class="orb">${icon('apps')}</span>`}</div>
      <h3>${apps.length ? t('hm_apps', { n: apps.length }) : t('hm_apps0')}</h3><p class="soft small">${f.length ? t('hm_last') + ': ' + ago(f[0].time) : t('hm_apps_s')}</p><div class="btns two">${btn(t('hm_save'), 'quick', { arg: 'apps', icon: 'backup', cls: 'slim' })}${btn(t('hm_back'), 'manyOpen', { icon: 'many', cls: 'slim', off: !(S.appFiles || []).length })}</div></section>` : ''}
    <button class="gl cardlet" data-do="autoTab"><span class="orb">${icon('auto')}</span><b>${t(a.on ? 'on' : 'off')}</b><span>${a.on ? t('hm_auto_on', { d: t('au_' + a.days).toLowerCase() }) : t('hm_auto')}</span></button>
    <button class="gl cardlet" data-do="savedTab"><span class="orb">${icon('disk')}</span><b class="num">${used ? bytes(used) : '0 MB'}</b><span>${t('hm_used')}</span><i class="track"><i style="--v:${Math.max(.02, share)}"></i></i></button></div>`;
}
PAGES.home = () => {
  const e = S.env, d = D(), saved = savedNames(), n = ALL18.length, a = ALL18.filter(x => saved.has(x)).length, up = newer(), no = d.notice, last = lastOwn(), mins = Math.floor(e.uptime / 60000), slot = S.parts.here && S.parts.here.slot, posts = d.switches.posts ? shown(d.posts) : [], did = S.did || [];
  if (e.storage && S.appFiles === null) later(readSaved);
  const tag = (ic, x, doit) => `<${doit ? 'button' : 'span'} class="tag"${doit ? ` data-do="${doit}"` : ''}>${icon(ic)}${x}</${doit ? 'button' : 'span'}>`;
  return (no.on && two(no.text) && S.hidden !== noticeKey() ? `<div class="gl strip${no.kind === 'warn' ? ' warn' : ''}">${icon(no.kind === 'warn' ? 'alert' : 'notice')}<div class="grow"><p>${h(two(no.text))}</p>${isLink(no.url) ? `<button class="link" data-do="open" data-arg="${h(no.url)}">${t('read_more')}</button>` : ''}<button class="link" data-do="hideNotice">${t('hide')}</button></div></div>` : '')
    + (up ? updateStrip(up) : '')
    + `<section class="gl hero h-${S.look.dash}">${d.switches.online && S.online && S.online.now > 0 ? `<span class="live num"><i></i>${t('online_now', { n: S.online.now })}</span>` : ''}<h1>${a === 0 ? t('saved_none') : a === n ? t('saved_all', { n }) : t('saved_some', { a, n })}</h1>
      ${PICTURE[S.look.dash](saved, a)}${S.look.dash === 'duo' ? '' : `<p class="soft small" style="margin:0 auto 14px">${last ? t('hero_last', { d: when(last.time) }) : t('hero_none')}</p>`}
      ${btn(a ? t('back_again') : t('do_backup'), 'go', { cls: 'main', icon: 'backup', arg: 'backup' })}
      <div class="tags">${tag(e.mode === 'shizuku_adb' ? 'shizuku' : 'root', e.mode === 'none' ? t('hm_noroot') : t(e.mode === 'shizuku_adb' ? 'a_shizuku' : 'a_root'), 'perms')}${slot ? tag('slot', t('hm_slot') + ' ' + h(slot.slice(1).toUpperCase())) : ''}${tag('phone', 'Android ' + h(e.android))}</div></section>`
    + (e.v60 ? '' : note('alert', '', t('not_v60'))) + osChangeReminder() + cloudReminder() + downloadsCard() + `<div style="height:12px"></div>` + bento()
    + `<h2>${t('tools')}</h2>${toolKit()}`
    + (did.length ? `<h2>${t('ac_t')}</h2><div class="gl dids pad">${did.slice(0, 3).map(didRow).join('')}${did.length > 3 ? `<button class="link" data-do="didAll">${t('ac_all', { n: did.length })}</button>` : ''}</div>` : '')
    + (posts.length ? `<h2>${t('news', { n: h(d.owner.name) })}</h2>${rows(posts.map(p => row(p.icon, h(two(p.title)), h(two(p.text)).slice(0, 120), 'openPost', { arg: d.posts.indexOf(p) })).join(''))}` : '')
    + `<h2>${t('this_phone')}</h2><div class="gl pad"><h3 style="margin-bottom:16px;font-size:18px">${h(e.model)}</h3>
      ${meter(t('m_disk'), t('m_free', { a: bytes(e.diskFree), b: bytes(e.diskSize) }), 1 - e.diskFree / e.diskSize)}${meter(t('m_ram'), t('m_free', { a: bytes(e.ramFree), b: bytes(e.ramSize) }), 1 - e.ramFree / e.ramSize)}${e.battery >= 0 ? meter(t('m_battery'), e.battery + '%' + (e.plugged ? ', ' + t('m_charging') : e.heat > 0 ? ', ' + t('m_heat', { n: Math.round(e.heat / 10) }) : ''), e.battery / 100) : ''}
      <hr><dl class="facts"><dt>${t('f_android')}</dt><dd>${h(e.android)}</dd><dt>${t('f_patch')}</dt><dd>${h(e.patch || t('unknown'))}</dd><dt>${t('f_slot')}</dt><dd>${slot ? h(slot.slice(1).toUpperCase()) : t('unknown')}</dd><dt>${t('f_kernelv')}</dt><dd>${h(String(e.kernel).split('-')[0] || t('unknown'))}</dd><dt>${t('f_uptime')}</dt><dd>${mins >= 1440 ? t('days', { d: Math.floor(mins / 1440), h: Math.floor(mins / 60) % 24 }) : t('hours', { h: Math.floor(mins / 60), m: mins % 60 })}</dd></dl></div>
    <div style="height:12px"></div>${rows(row('permission', t('perms'), permLine(), 'perms') + row('look', t('look'), t('designs') + ', ' + t('sw_motion').toLowerCase() + ', ' + t('dash').toLowerCase(), 'lookSheet'))}`;
};

// ---- several saved apps at once ----
function manySheet() {
  const seen = new Set(), l = (S.appFiles || []).filter(x => !seen.has(x.pkg) && seen.add(x.pkg)), o = { sel: new Set(l.map(x => x.file)), data: canLogin(), big: false };
  const tile = f => `<button class="app" data-do="manyTile" data-arg="${h(f.file)}" aria-pressed="${o.sel.has(f.file)}">${f.pkg[0] === '@' ? `<span class="orb">${icon(kindOf(f.pkg))}</span><b>${t('dt_' + kindOf(f.pkg))}</b>` : `<span class="pic"><img src="/saved/${encodeURIComponent(f.file)}" alt="" loading="lazy">${f.locked ? `<i>${icon('lock')}</i>` : ''}</span><b>${h(f.label)}</b>`}<span>${f.pkg[0] === '@' ? many(f.count) : bytes(f.size)}</span>${icon('check')}</button>`;
  openSheet(() => t('mr_t'), () => {
    const light = !canLogin(), big = l.some(x => x.big && o.sel.has(x.file)), all = l.every(x => o.sel.has(x.file));
    return `<p class="soft">${t('mr_s')}</p><div class="chips" style="margin:12px 0 0"><button class="chip" data-do="manyAll" aria-pressed="${all}">${t(all ? 'select_none' : 'select_all')}</button></div><div class="appgrid">${l.map(tile).join('')}</div>
      ${light ? note('key', '', t('mr_light')) : toggle(o.data, 'key', t('mr_data'), t('mr_data_s'), 'manyData')}${big ? toggle(o.big, 'big', t('ap_big'), t('ap_big_s'), 'manyBig') : ''}${o.data && !light ? note('alert', '', t('mr_warn'), '', true) : ''}
      <div class="btns">${hold(t(o.sel.size ? 'mr_hold' : 'mr_none', { n: o.sel.size }), 'manyGo', { off: !o.sel.size })}</div>`;
  }, { many: l, o });
}
/** Shown when Android would not let an app in: the ways that are left, for the person to choose. */
const blockedWays = () => btn(t('bl_screen'), 'againScreen', { cls: 'main', icon: 'app' }) + hold(t('bl_skip'), 'againSkip', { cls: 'plain' }) + `<p class="soft small">${t('bl_skip_s')}</p>`;
function again(way) {
  const { kind, args, result } = W, many = kind === 'appsRestore', a = { ...args, way }; delete a.title;
  if (many) a.files = result.blocked;
  const tiles = many ? W.tiles.filter(x => a.files.includes(x.dev)) : []; closeWork();
  startLocked(many ? 'appsRestore' : 'appRestore', a, kind, tiles);
}
Object.assign(JOB, { appsRestore: 'j_appsRestore' });
Object.assign(JOB_END, {
  appsRestore: x => { const f = x.failed || [], late = x.later || [], stuck = (x.blocked || []).length; return [t('mr_done', { n: x.restored || 0 }), [f.length ? t('mr_failed', { l: h(f.join(', ')) }) : '', stuck ? t('bl_some') : '', late.length ? t('mr_later', { l: h(late.join(', ')) }) : '', x.lights ? t('d_app_l') : '', x.keyed ? t('d_app_keys') : ''].filter(Boolean), !f.length, stuck ? blockedWays() : '']; }
});

Object.assign(DO, {
  didOpen(i) { didSheet(S.did[i]); }, didAll: allDid, async didClear() { S.did = await call('activity', { clear: true }).catch(() => []); closeSheet(); draw(); },
  copyDid() { DO.copy(report(sheet.did)); }, async copyReport() { try { const l = await call('activity', {}); if (l[0]) DO.copy(report(l[0])); } catch (e) { oops(e); } },
  autoTab() { S.backupTab = 'auto'; go('backup'); }, savedTab() { S.backupTab = 'parts'; go('backup'); const e = $('saved'); if (e) setTimeout(() => e.scrollIntoView(), 60); },
  manyOpen() { need(['shell', 'files'], manySheet); }, manyTile(f) { const s = sheet.o.sel; s.has(f) ? s.delete(f) : s.add(f); drawSheet(); }, manyAll() { const { many: l, o } = sheet, all = l.every(x => o.sel.has(x.file)); o.sel = new Set(all ? [] : l.map(x => x.file)); drawSheet(); },
  manyData() { sheet.o.data = !sheet.o.data; drawSheet(); }, manyBig() { sheet.o.big = !sheet.o.big; drawSheet(); },
  manyGo() { const { many: l, o } = sheet, f = l.filter(x => o.sel.has(x.file)); need(['shell', 'files', 'notify'], () => startLocked('appsRestore', { files: f.map(x => x.file), data: o.data && canLogin(), big: o.big }, 'appsRestore', f.map(x => ({ dev: x.file, name: x.pkg[0] === '@' ? t('dt_' + kindOf(x.pkg)) : x.label, size: x.size, sub: x.pkg[0] === '@' ? many(x.count) : '' })))); },
  againScreen() { again('screen'); }, againSkip() { again('unchecked'); }
});
