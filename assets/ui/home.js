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

// ---- optional 5.7 workspace and design presets ----
// Register these after app/data/icon scripts load; the existing presets remain available.
DESIGNS.push(['obsidian', 'AMOLED Blue'], ['matrix', 'Dot Matrix'], ['command', 'Command Center · Dark'], ['commandlight', 'Command Center · Light']);
LIGHT.push('commandlight');
DASHES.push('workspace', 'commanddeck');
// Put recommended Command Center presets first without removing any choices.
DESIGNS.unshift(DESIGNS.splice(DESIGNS.findIndex(x=>x[0]==='command'),1)[0]);
DESIGNS.splice(1,0,DESIGNS.splice(DESIGNS.findIndex(x=>x[0]==='commandlight'),1)[0]);
DASHES.unshift(DASHES.splice(DASHES.indexOf('commanddeck'),1)[0]);
ICONS.workspace = ICONS.duo;
ICONS.commanddeck = ICONS.cockpit;
Object.assign(TEXT.en, {
  d_workspace: 'Device Workspace', ws_target: 'Choose device', ws_mine: 'This phone', ws_cable: 'Cable phone',
  ws_status: 'Device workspace', ws_backup_records: 'Backup coverage', ws_backup_help: 'Based on recorded backups, not a new integrity check.',
  ws_backup_check: 'Open latest backup', ws_backup_unknown: 'Backup records unavailable', ws_backup_owner: 'Latest record has unconfirmed device ownership.',
  ws_ready: 'Cable connection', ws_refresh: 'Refresh cable status', ws_reading: 'Reading USB state…', ws_unavailable: 'USB status unavailable',
  ws_tools: 'Open cable tools', ws_cable_s: 'Tools operate on the selected cable phone. The usual confirmation and safety checks still apply.',
  ws_cable_only: 'This view is read-only. To back up or manage your own phone, switch back to This phone.',
  ws_disk_free: 'Free storage', ws_access: 'Device access', ws_more: 'This phone tools', ws_no_access: 'No root / Shizuku',
  ws_batt_unknown: 'Battery level unavailable'
});
Object.assign(TEXT.ur, {
  d_workspace: 'Device Workspace', ws_target: 'Phone chunein', ws_mine: 'Mera phone', ws_cable: 'Cable wala phone',
  ws_status: 'Device workspace', ws_backup_records: 'Backup ki coverage', ws_backup_help: 'Yeh save backup record hai, naya integrity check nahi.',
  ws_backup_check: 'Aakhri backup kholein', ws_backup_unknown: 'Backup record nahi mila', ws_backup_owner: 'Aakhri record kis phone ka hai, tasdeeq nahi hui.',
  ws_ready: 'Cable connection', ws_refresh: 'Cable status dobara dekhein', ws_reading: 'USB status dekha ja raha hai…', ws_unavailable: 'USB status nahi mila',
  ws_tools: 'Cable tools kholein', ws_cable_s: 'Tools cable wale phone ke liye hain. Pehle ki tarah safety check aur confirmation zaroor honge.',
  ws_cable_only: 'Is screen par sirf status dekhein. Apne phone ka backup ya management karne ke liye Mera phone chunein.',
  ws_disk_free: 'Khali storage', ws_access: 'Phone ki ijazat', ws_more: 'Mere phone ke tools', ws_no_access: 'Root / Shizuku nahi',
  ws_batt_unknown: 'Battery level nahi mila'
});
let workspaceTarget = 'here', workspaceReading = false;
function resetWorkspaceTarget() { workspaceTarget = 'here'; commandReadAttempted = false; }
const workspaceIsCable = () => S.look.dash === 'workspace' && D().switches.other && homeCardEnabled('homeCableStatus') && workspaceTarget === 'cable';
function workspaceSwitch() {
  if (!D().switches.other || !homeCardEnabled('homeCableStatus')) { workspaceTarget = 'here'; return ''; }
  return `<div class="gl workspace-tabs" role="group" aria-label="${t('ws_target')}">${[['here', 'phone', 'ws_mine'], ['cable', 'usb', 'ws_cable']].map(([k, ic, label]) => `<button class="workspace-tab" data-do="workspaceTarget" data-arg="${k}" aria-pressed="${workspaceTarget === k}">${icon(ic)}<span>${t(label)}</span></button>`).join('')}</div>`;
}
const workspaceProgress = x => `<span class="workspace-track" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, x))}%"></i></span>`;
function workspaceOwn(savedCount, total, last) {
  const records = S.env.storage && Array.isArray(S.history);
  const lastDate = last && Number.isFinite(last.time) && last.time > 0 ? when(last.time) : '';
  const backup = homeCardEnabled('homeBackupCoverage') ? `<article class="gl workspace-primary"><div class="workspace-primary-head"><div><p class="workspace-label">${t('ws_backup_records')}</p><b class="workspace-total num">${records ? `${savedCount}<small>/${total}</small>` : '—'}</b></div><span class="orb">${icon('backup')}</span></div>
      ${records ? workspaceProgress(100 * savedCount / Math.max(1,total)) : ''}
      <p class="soft small">${records ? lastDate ? t('hm_last')+': '+h(lastDate) : t('hm_never') : t('ws_backup_unknown')}</p>
      <p class="soft small">${t('ws_backup_help')}${last && last.mine !== true ? ' '+t('ws_backup_owner') : ''}</p>
      <div class="btns">${btn(savedCount ? t('back_again') : t('do_backup'),'commandLocal',{cls:'main',icon:'backup',arg:'backup'})}${records && last ? btn(t('ws_backup_check'),'openBackup',{icon:'verify',arg:S.history.indexOf(last)}) : ''}</div></article>` : '';
  return homeOverview('workspace') + backup;
}
function workspaceCable() {
  const u = S.usb, e = S.env, hasHost = e.usbHost && (!u || u.host !== false), info = u && u.connected && u.info;
  const m = info ? modeOf(u) : '', titleKey = { none: 'mode_none', nodebug: 'u_nodebug_t', adb: 'u_adb_t', fastboot: 'u_fast_t', edl: 'u_edl_t' };
  const bodyKey = { none: 'u_none', nodebug: 'u_nodebug', adb: 'u_adb', fastboot: 'u_fast', edl: 'u_edl' };
  const state = u && u.cable;
  const title = !hasHost ? t('u_nohost') : workspaceReading ? t('ws_reading') : !u ? t('ws_unavailable') : info ? h(info.model || info.device || t('other_phone')) : t(titleKey[state] || 'unknown');
  const status = !hasHost || workspaceReading || !u ? '' : info ? m && TEXT[S.lang]['st_' + m] ? t('st_' + m) : t('unknown') : t(bodyKey[state] || 'unknown');
  const stateLabel = info && !workspaceReading ? status : '';
  return `<section class="workspace-head"><div><p class="workspace-kicker">${t('ws_status')} · ${t('ws_cable')}</p><h1>${h(homeText('title',dashboardName('workspace')))}</h1><p class="soft small">${t('ws_ready')}</p>${homeText('subtitle') ? '<p class="cc-owner-note">'+h(homeText('subtitle'))+'</p>' : ''}</div><span class="orb workspace-head-orb">${icon('usb')}</span></section>
    <section class="gl workspace-primary workspace-cable"><div class="workspace-wire">${cablePicture(!!stateLabel)}</div><h2>${title}</h2>
    ${status && !stateLabel ? `<p class="soft">${status}</p>` : ''}${stateLabel ? `<div class="tags start"><span class="tag">${icon(MODE_ICON[m] || 'phone')}${stateLabel}</span>${info.slot ? `<span class="tag">${icon('slot')}${t('slot_n', { s: h(slotName(info.slot)) })}</span>` : ''}${['yes','no'].includes(info.unlocked) ? `<span class="tag">${icon(info.unlocked === 'yes' ? 'unlocked' : 'lock')}${t(info.unlocked === 'yes' ? 'unlocked' : 'locked')}</span>` : ''}</div>` : ''}
    <div class="btns">${btn(t('ws_refresh'), 'workspaceRefresh', { icon: 'update', off: !hasHost || workspaceReading })}${btn(t('ws_tools'), 'goOther', { cls: 'main', icon: 'usb', off: !hasHost || workspaceReading })}</div>
    <p class="soft small">${t('ws_cable_s')}</p></section>
    ${note('verify', '', t('ws_cable_only'))}`;
}
async function workspaceRefresh() {
  if (workspaceReading || !D().switches.other || !homeCardEnabled('homeCableStatus') || !S.env || !S.env.usbHost) { if (S.env && S.page === 'home' && workspaceIsCable()) draw(); return; }
  workspaceReading = true;
  if (S.page === 'home' && workspaceIsCable()) draw();
  try { S.usb = await call('usb'); if (!S.usb.connected) S.parts.usb = null; }
  catch (_) { S.usb = null; S.parts.usb = null; }
  finally { workspaceReading = false; if (S.page === 'home' && workspaceIsCable()) draw(); }
}
Object.assign(DO, {
  workspaceTarget(to) { workspaceTarget = to === 'cable' && D().switches.other && homeCardEnabled('homeCableStatus') ? 'cable' : 'here'; if (workspaceTarget === 'cable') workspaceRefresh(); else draw(); },
  workspaceRefresh
});

// ---- Command Center: the compact local-phone dashboard ----
Object.assign(TEXT.en, {
  d_commanddeck: 'Command Center', cc_title: 'Command Center', cc_overview: 'Device overview', cc_protect: 'Backup coverage',
  cc_protect_sub: 'Recorded copies, not a live integrity test.', cc_latest: 'Latest backup', cc_open: 'Open backup',
  cc_no_records: 'No backup records available', cc_device_details: 'Detailed device information', cc_actions: 'Quick actions',
  cc_local: 'This phone', cc_cable: 'Cable phone', cc_usb_read: 'Refresh status', cc_usb_unknown: 'Cable status not yet read',
  cc_usb_tools: 'Open cable tools', cc_usb_reading: 'Reading cable status', cc_access: 'Access',
  cc_access_none: 'No root / Shizuku', cc_bat: 'Battery', cc_ram: 'RAM free', cc_disk: 'Storage free',
  cc_temp: 'Battery temperature', cc_unconfirmed: 'Ownership of the latest record is unconfirmed.',
  cc_partition_tip: 'The markers show recorded partition copies. Use Backup to check a file.',
  cc_total_of: 'of {b}', cc_readonly: 'Read-only status · actions open the usual safety screens'
});
Object.assign(TEXT.ur, {
  d_commanddeck: 'Command Center', cc_title: 'Command Center', cc_overview: 'Phone ki maloomat', cc_protect: 'Backup coverage',
  cc_protect_sub: 'Save copies ka record, live integrity test nahi.', cc_latest: 'Aakhri backup', cc_open: 'Backup kholein',
  cc_no_records: 'Backup record nahi mila', cc_device_details: 'Phone ki poori maloomat', cc_actions: 'Jaldi tools',
  cc_local: 'Mera phone', cc_cable: 'Cable wala phone', cc_usb_read: 'Status dobara dekhein', cc_usb_unknown: 'Cable status abhi nahi dekha',
  cc_usb_tools: 'Cable tools kholein', cc_usb_reading: 'Cable status dekh rahe hain', cc_access: 'Ijazat',
  cc_access_none: 'Root / Shizuku nahi', cc_bat: 'Battery', cc_ram: 'Khali RAM', cc_disk: 'Khali storage',
  cc_temp: 'Battery temperature', cc_unconfirmed: 'Aakhri backup kis phone ka hai, tasdeeq nahi hui.',
  cc_partition_tip: 'Nishan save copies ka record hain. File check karne ke liye Backup kholein.',
  cc_total_of: '{b} mein se', cc_readonly: 'Sirf status · actions apni safety screen kholte hain'
});
const validCapacity = (free, total) => Number.isFinite(free) && free >= 0 && Number.isFinite(total) && total > 0 && free <= total;
const validBattery = level => Number.isFinite(level) && level >= 0 && level <= 100;
let commandReading = false, commandReadAttempted = false;
function commandLive() {
  if (!(S.page === 'home' && S.look.dash === 'commanddeck')) return;
  if (D().switches.other && homeCardEnabled('homeCableStatus') && S.env.usbHost && !S.usb && !commandReadAttempted) { commandReadAttempted = true; later(commandRefresh); }
}
async function commandRefresh() {
  if (commandReading || !D().switches.other || !S.env.usbHost) return;
  commandReading = true;
  if (S.page === 'home' && S.look.dash === 'commanddeck') draw();
  try { S.usb = await call('usb'); if (!S.usb.connected) S.parts.usb = null; }
  catch (_) { S.usb = null; S.parts.usb = null; }
  finally { commandReading = false; if (S.page === 'home' && S.look.dash === 'commanddeck') draw(); }
}
function commandCable() {
  if (!D().switches.other || !homeCardEnabled('homeCableStatus')) return '';
  const u = S.usb, host = !!S.env.usbHost && (!u || u.host !== false), info = u && u.connected && u.info;
  const m = info ? modeOf(u) : '', types = {none:'mode_none',nodebug:'u_nodebug_t',adb:'u_adb_t',fastboot:'u_fast_t',edl:'u_edl_t'};
  const title = !host ? t('u_nohost') : commandReading ? t('cc_usb_reading') : !u ? t('cc_usb_unknown') : info ? h(info.model || info.device || t('other_phone')) : t(types[u.cable] || 'unknown');
  const status = host && !commandReading && info && TEXT[S.lang]['st_' + m] ? t('st_' + m) : '';
  return `<section class="gl cc-cable"><div class="cc-cable-main"><span class="orb">${icon('usb')}</span><div class="grow"><p class="cc-label">${t('cc_cable')}</p><b>${title}</b>${status ? `<small>${status}</small>` : ''}</div></div><div class="cc-cable-actions">${btn(t('cc_usb_read'), 'commandRefresh', { icon:'update', off:!host || commandReading })}${btn(t('cc_usb_tools'), 'goOther', { icon:'usb', off:!host || commandReading })}</div></section>`;
}
// The overview card is shared across all visual palettes and local dashboards.
// Compact readings are children of this single card, not a separate full-size grid.
function compactHomeStats(e) {
  if (!homeCardEnabled('homeStats')) return '';
  const battery=validBattery(e.battery), disk=validCapacity(e.diskFree,e.diskSize), ram=validCapacity(e.ramFree,e.ramSize);
  const heat=Number.isFinite(e.heat)&&e.heat>0?Math.round(e.heat/10)+'°C':'';
  const metric=(key,ic,label,value,sub,percent=null)=>homeCardEnabled(key)?`<article class="cc-mini-stat" data-home-metric="${key}"><div class="cc-mini-label">${icon(ic)}<span>${t(label)}</span></div><b class="num cc-mini-value">${value}</b>${sub?'<small>'+sub+'</small>':''}${percent!==null?workspaceProgress(percent):''}</article>`:'';
  const stats=[
    metric('homeBattery','battery','cc_bat',battery?e.battery+'%':'—',battery?(e.plugged?t('m_charging'):''):t('ws_batt_unknown'),battery?e.battery:null),
    metric('homeStorage','disk','cc_disk',disk?bytes(e.diskFree):'—',disk?t('cc_total_of',{b:bytes(e.diskSize)}):'',disk?100*e.diskFree/e.diskSize:null),
    metric('homeRam','memory','cc_ram',ram?bytes(e.ramFree):'—',ram?t('cc_total_of',{b:bytes(e.ramSize)}):'',ram?100*e.ramFree/e.ramSize:null),
    metric('homeTemperature','heat','cc_temp',heat||'—','')
  ].filter(Boolean);
  return stats.length?`<div class="cc-mini-grid" role="group" aria-label="${t('cc_overview')}">${stats.join('')}</div>`:'';
}
function homeOverview(dash) {
  const e=S.env,slot=S.parts.here&&S.parts.here.slot,access=e.mode==='root'?t('a_root'):['shizuku_root','shizuku_adb'].includes(e.mode)?t('a_shizuku'):t('cc_access_none');
  const title=homeText('title',dashboardName(dash)), subtitle=homeText('subtitle'), badge=homeText('badge');
  return `<header class="gl cc-overview" data-home-card="overview"><div class="cc-banner"><span>${t('cc_overview')} · ${t('cc_local')}</span><span class="num">V${h(e.version||'—')}</span></div>
    <div class="cc-title"><div class="grow"><h1>${h(title)}</h1>${badge?'<span class="cc-owner-badge">'+h(badge)+'</span>':''}<b>${h(e.model||t('unknown'))}</b><p>Android ${h(e.android||t('unknown'))}${slot?' · '+t('slot_n',{s:h(slotName(slot))}):''}</p>${subtitle?'<p class="cc-owner-note">'+h(subtitle)+'</p>':''}</div><span class="orb cc-phone">${icon('phone')}</span></div>
    <div class="cc-overview-bottom"><button class="cc-inline" data-do="perms">${icon('permission')}<span>${t('cc_access')}: <b>${access}</b></span>${icon('next')}</button>${D().switches.online&&S.online&&S.online.now>0?`<span class="cc-inline"><i class="cc-online"></i>${t('online_now',{n:S.online.now})}</span>`:''}</div>
    ${compactHomeStats(e)}</header>`;
}
function homeQuickActions() {
  if (!homeCardEnabled('homeQuickActions')) return '';
  if (typeof dashboardFavorites==='function'&&dashboardCustomEnabled()) return dashboardFavorites();
  const nav=(ic,k,arg)=>`<button class="gl cc-nav" data-do="commandLocal" data-arg="${arg}"><span class="orb">${icon(ic)}</span><b>${t(k)}</b>${icon('next')}</button>`;
  return `<section data-home-card="quick"><div class="cc-section-title"><h2>${t('cc_actions')}</h2><span>${t('cc_local')}</span></div><div class="cc-nav-grid">${nav('backup','backup','backup')}${nav('flash','flash','flash')}${nav('restart','restart','restart')}</div><p class="cc-safety">${icon('verify')}${t('cc_readonly')}</p></section>`;
}
function commandDeck(saved,a,n,last) {
  const records=S.env.storage&&Array.isArray(S.history),lastDate=last&&Number.isFinite(last.time)&&last.time>0?when(last.time):'';
  commandLive();
  const cover = homeCardEnabled('homeBackupCoverage') ? `<section class="gl cc-protect" data-home-card="coverage"><div class="cc-protect-head"><div><p class="cc-label">${t('cc_protect')}</p><div class="cc-cover"><b class="num">${records?a:'—'}</b><span>${records?'/'+n:''}</span></div></div><span class="orb">${icon('backup')}</span></div>
      <div class="cc-segments" aria-hidden="true">${ALL18.map(x=>`<i class="${records&&saved.has(x)?'saved':''}"></i>`).join('')}</div>
      <p class="soft small">${records?lastDate?t('cc_latest')+': '+h(lastDate):t('hm_never'):t('cc_no_records')}</p>
      <p class="soft small">${t('cc_protect_sub')}${last&&last.mine!==true?' '+t('cc_unconfirmed'):''}</p>
      <div class="cc-protect-actions${records&&last?' two':''}">${btn(records&&a?t('back_again'):t('do_backup'),'commandLocal',{cls:'main',arg:'backup',icon:'backup'})}${records&&last?btn(t('cc_open'),'openBackup',{icon:'verify',arg:S.history.indexOf(last)}):''}</div></section>`:'';
  return `<section class="cc-deck">${homeOverview('commanddeck')}${cover}${homeQuickActions()}${commandCable()}</section>`;
}
Object.assign(DO, {
  commandLocal(page) {
    if (!['backup','flash','restart'].includes(page)) return;
    if (page === 'backup') { S.backupTab = 'parts'; S.partMode = 'save'; }
    if (page === 'flash') S.flashTab = 'here';
    if (page === 'restart') S.restartTab = 'here';
    go(page);
  },
  commandRefresh
});

// ---- the page ----
function bento() {
  const s = D().switches, f = (S.appFiles || []).filter(x => x.pkg[0] !== '@'), seen = new Set(), apps = f.filter(x => !seen.has(x.pkg) && seen.add(x.pkg)), a = autoSet(), used = S.auto && Number.isFinite(S.auto.used) && S.auto.used >= 0 ? S.auto.used : 0, share = Number.isFinite(S.env.diskSize) && S.env.diskSize > 0 ? Math.min(1, used / S.env.diskSize) : 0;
  return `<div class="bento">${s.apps ? `<section class="gl wide"><div class="pile">${apps.length ? apps.slice(0, 6).map((x, i) => `<img src="/saved/${encodeURIComponent(x.file)}" alt="" style="--k:${i}">`).join('') + (apps.length > 6 ? `<span class="more num">+${apps.length - 6}</span>` : '') : `<span class="orb">${icon('apps')}</span>`}</div>
      <h3>${apps.length ? t('hm_apps', { n: apps.length }) : t('hm_apps0')}</h3><p class="soft small">${f.length ? t('hm_last') + ': ' + ago(f[0].time) : t('hm_apps_s')}</p><div class="btns two">${btn(t('hm_save'), 'quick', { arg: 'apps', icon: 'backup', cls: 'slim' })}${btn(t('hm_back'), 'manyOpen', { icon: 'many', cls: 'slim', off: !(S.appFiles || []).length })}</div></section>` : ''}
    <button class="gl cardlet" data-do="autoTab"><span class="orb">${icon('auto')}</span><b>${t(a.on ? 'on' : 'off')}</b><span>${a.on ? t('hm_auto_on', { d: t('au_' + a.days).toLowerCase() }) : t('hm_auto')}</span></button>
    <button class="gl cardlet" data-do="savedTab"><span class="orb">${icon('disk')}</span><b class="num">${used ? bytes(used) : '0 MB'}</b><span>${t('hm_used')}</span><i class="track"><i style="--v:${Math.max(.02, share)}"></i></i></button></div>`;
}
PAGES.home = () => {
  const e = S.env, d = D(), saved = savedNames(), n = ALL18.length, a = ALL18.filter(x => saved.has(x)).length, up = newer(), no = d.notice, last = lastOwn(), mins = Number.isFinite(e.uptime) && e.uptime >= 0 ? Math.floor(e.uptime / 60000) : null, slot = S.parts.here && S.parts.here.slot, posts = d.switches.posts ? shown(d.posts) : [], did = S.did || [];
  if (e.storage && S.appFiles === null) later(readSaved);
  const tag = (ic, x, doit) => `<${doit ? 'button' : 'span'} class="tag"${doit ? ` data-do="${doit}"` : ''}>${icon(ic)}${x}</${doit ? 'button' : 'span'}>`;
  const sections = {
    summary: () => homeCardEnabled('homeSummary') ? '<div class="dash-section-space"></div>' + bento() : '',
    tools: () => `<h2>${t(['workspace','commanddeck'].includes(S.look.dash) ? 'ws_more' : 'tools')}</h2>${toolKit()}`,
    activity: () => homeCardEnabled('homeActivity') && did.length ? `<h2>${t('ac_t')}</h2><div class="gl dids pad">${did.slice(0,3).map(didRow).join('')}${did.length > 3 ? `<button class="link" data-do="didAll">${t('ac_all',{n:did.length})}</button>` : ''}</div>` : '',
    news: () => homeCardEnabled('homeCommunityNews') && posts.length ? `<h2>${t('news',{n:h(d.owner.name)})}</h2>${rows(posts.map(p=>row(p.icon,h(two(p.title)),h(two(p.text)).slice(0,120),'openPost',{arg:d.posts.indexOf(p)})).join(''))}` : '',
    details: () => !homeCardEnabled('homeDeviceDetails') ? '' : (S.look.dash === 'commanddeck' ? `<details class="gl cc-details"><summary>${t('cc_device_details')}</summary><div class="pad">` : `<h2>${t('this_phone')}</h2><div class="gl pad">`) + `<h3 style="margin-bottom:16px;font-size:18px">${h(e.model)}</h3>
      ${validCapacity(e.diskFree,e.diskSize) ? meter(t('m_disk'), t('m_free', { a: bytes(e.diskFree), b: bytes(e.diskSize) }), 1 - e.diskFree / e.diskSize) : `<p class="soft small">${t('m_disk')}: ${t('unknown')}</p>`}${validCapacity(e.ramFree,e.ramSize) ? meter(t('m_ram'), t('m_free', { a: bytes(e.ramFree), b: bytes(e.ramSize) }), 1 - e.ramFree / e.ramSize) : `<p class="soft small">${t('m_ram')}: ${t('unknown')}</p>`}${validBattery(e.battery) ? meter(t('m_battery'), e.battery + '%' + (e.plugged ? ', ' + t('m_charging') : e.heat > 0 ? ', ' + t('m_heat', { n: Math.round(e.heat / 10) }) : ''), e.battery / 100) : ''}
      <hr><dl class="facts"><dt>${t('f_android')}</dt><dd>${h(e.android)}</dd><dt>${t('f_patch')}</dt><dd>${h(e.patch || t('unknown'))}</dd><dt>${t('f_slot')}</dt><dd>${slot ? h(slot.slice(1).toUpperCase()) : t('unknown')}</dd><dt>${t('f_kernelv')}</dt><dd>${h(String(e.kernel).split('-')[0] || t('unknown'))}</dd><dt>${t('f_uptime')}</dt><dd>${mins === null ? t('unknown') : mins >= 1440 ? t('days', { d: Math.floor(mins / 1440), h: Math.floor(mins / 60) % 24 }) : t('hours', { h: Math.floor(mins / 60), m: mins % 60 })}</dd></dl></div>${S.look.dash === 'commanddeck' ? '</details>' : ''}`
  };
  return (no.on && two(no.text) && S.hidden !== noticeKey() ? `<div class="gl strip${no.kind === 'warn' ? ' warn' : ''}">${icon(no.kind === 'warn' ? 'alert' : 'notice')}<div class="grow"><p>${h(two(no.text))}</p>${isLink(no.url) ? `<button class="link" data-do="open" data-arg="${h(no.url)}">${t('read_more')}</button>` : ''}<button class="link" data-do="hideNotice">${t('hide')}</button></div></div>` : '')
    + (up ? updateStrip(up) : '')
    + (homeCardEnabled('homeSmartAlertCard') && typeof premiumDeviceAlertCard === 'function' && S.look.dash !== 'commanddeck' && !workspaceIsCable() ? premiumDeviceAlertCard() : '')
    + (S.look.dash === 'commanddeck' ? commandDeck(saved, a, n, last) : S.look.dash === 'workspace' ? workspaceSwitch() + (workspaceIsCable() ? workspaceCable() : workspaceOwn(a, n, last)) : homeOverview(S.look.dash) + (homeCardEnabled('homeBackupCoverage') ? `<section class="gl hero h-${S.look.dash}">${d.switches.online && S.online && S.online.now > 0 ? `<span class="live num"><i></i>${t('online_now', { n: S.online.now })}</span>` : ''}<h1>${a === 0 ? t('saved_none') : a === n ? t('saved_all', { n }) : t('saved_some', { a, n })}</h1>
      ${PICTURE[S.look.dash](saved, a)}${S.look.dash === 'duo' ? '' : `<p class="soft small" style="margin:0 auto 14px">${last ? t('hero_last', { d: when(last.time) }) : t('hero_none')}</p>`}
      ${btn(a ? t('back_again') : t('do_backup'), 'go', { cls: 'main', icon: 'backup', arg: 'backup' })}
      <div class="tags">${tag(e.mode === 'shizuku_adb' ? 'shizuku' : 'root', e.mode === 'none' ? t('hm_noroot') : t(e.mode === 'shizuku_adb' ? 'a_shizuku' : 'a_root'), 'perms')}${slot ? tag('slot', t('hm_slot') + ' ' + h(slot.slice(1).toUpperCase())) : ''}${tag('phone', 'Android ' + h(e.android))}</div></section>` : ''))
    + (homeCardEnabled('homeSmartAlertCard') && S.look.dash === 'commanddeck' && typeof premiumDeviceAlertCard === 'function' ? premiumDeviceAlertCard() : '')
    + (!workspaceIsCable() && S.look.dash !== 'commanddeck' ? homeQuickActions() : '')
    + (workspaceIsCable() ? '' : (e.v60 ? '' : note('alert', '', t('not_v60'))) + osChangeReminder() + cloudReminder() + downloadsCard()
      + (typeof dashboardSections === 'function' ? dashboardSections(sections) : Object.values(sections).map(f=>f()).join(''))
      + `<div style="height:12px"></div>${rows(row('permission', t('perms'), permLine(), 'perms') + row('look', t('look'), t('designs') + ', ' + t('sw_motion').toLowerCase() + ', ' + t('dash').toLowerCase(), 'lookSheet'))}`);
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
