'use strict';
// Local app inventory, permission declaration review, explicit package export/uninstall, and bounded storage scan.
const paText = (en, ur) => S.lang === 'ur' ? ur : en;
const paFeature = k => typeof featureEnabled !== 'function' || featureEnabled(k);
const paPreview = () => !!(S.env && S.env.previewOnly);
const paMissing = () => paText('Unavailable', 'Dastiyab nahi');
const paArray = x => Array.isArray(x) ? x : [];
const paSize = v => Number.isFinite(v) && v >= 0 ? (v === 0 ? '0 B' : bytes(v)) : paMissing();
const paStatus = p => p.granted === true && !p.special ? paText('Granted', 'Granted') : p.granted === false && !p.special ? paText('Requested, not granted', 'Requested, granted nahi') : paText('Requested; grant status unavailable', 'Requested; grant status maloom nahi');
const paSampleNote = () => note('alert', h(paText('Preview — sample data', 'Preview — sample data')), h(paText('These are illustrative apps/files only. Actual inventory, export and uninstall are disabled in isolated Preview.', 'Yeh sirf sample apps/files hain. Isolated Preview mein asli inventory, export aur uninstall band hain.')), '', true);
const PA_CATEGORIES = [
  ['camera', 'Camera', 'Camera'], ['microphone', 'Microphone', 'Microphone'], ['location', 'Location', 'Location'],
  ['contacts', 'Contacts / accounts', 'Contacts / accounts'], ['calendar', 'Calendar', 'Calendar'],
  ['messages', 'SMS / messages', 'SMS / messages'], ['phone', 'Phone / calls', 'Phone / calls'],
  ['storage', 'Files / media', 'Files / media'], ['sensors', 'Body sensors / activity', 'Body sensors / activity'],
  ['nearby', 'Nearby devices', 'Nearby devices'], ['notifications', 'Notifications', 'Notifications'], ['special', 'Special access declarations', 'Special access declarations']
];
const paCategory = k => { const row = PA_CATEGORIES.find(x => x[0] === k); return row ? paText(row[1], row[2]) : paText('Other permissions', 'Doosri permissions'); };
const paDetails = (label, value) => '<dt>' + h(label) + '</dt><dd style="overflow-wrap:anywhere">' + h(value) + '</dd>';
const paAppManagerTile = () => act('apps', paText('App Manager Pro', 'App Manager Pro'), paText('APK size, permissions, export', 'APK size, permissions, export'), 'appManagerOpen');
const paPrivacyDashboardTile = () => act('permission', paText('Privacy Dashboard', 'Privacy Dashboard'), paText('Review sensitive permissions', 'Sensitive permissions dekhein'), 'privacyDashboardOpen');
const paStorageAnalyzerTile = () => act('disk', paText('Storage Analyzer', 'Storage Analyzer'), paText('Large files and duplicates', 'Bari files aur duplicates'), 'storageAnalyzerOpen');
function paSummary(apps, key) {
  const requested = new Set(), granted = new Set(), unknown = new Set();
  for (const app of paArray(apps)) {
    const selected = paArray(app.permissions).filter(p => p && p.category === key);
    if (!selected.length) continue;
    requested.add(app.pkg);
    if (selected.some(p => p.granted === true && !p.special)) granted.add(app.pkg);
    if (selected.some(p => p.granted !== true && p.granted !== false || p.special)) unknown.add(app.pkg);
  }
  return { requested: requested.size, granted: granted.size, unknown: unknown.size };
}
function paAppOpen(view) {
  const feature = view === 'privacy' ? 'privacyDashboard' : 'appManager';
  if (!paFeature(feature)) return featureOff();
  const o = { view, feature, data: null, busy: false, error: '', detail: null, confirm: '', msg: '', filter: 'all', sort: 'name', query: '', limit: 30 };
  const title = () => view === 'privacy' ? paText('Privacy Dashboard', 'Privacy Dashboard') : paText('App Manager Pro', 'App Manager Pro');
  const isSample = () => paPreview() || !!(o.data && o.data.sample);
  const actionAllowed = () => !isSample() && paFeature('appManager') && o.view === 'apps';
  const repaint = () => { if (sheet && sheet.premiumApps === o) drawSheet(); };
  const readQuery = () => { const input = document.getElementById('premium-app-search'); if (input) o.query = String(input.value || '').slice(0, 96).trim(); };
  const load = async () => {
    if (o.busy || !paFeature(feature)) return;
    o.busy = true; o.error = ''; o.detail = null; o.confirm = ''; o.msg = ''; repaint();
    try { o.data = await call('premiumAppsInventory'); if (!o.data || !Array.isArray(o.data.apps)) throw new Error(); }
    catch (_) { o.error = paText('Could not read package inventory. Try again.', 'Package list nahi parhi ja saki. Dobara try karein.'); }
    finally { o.busy = false; repaint(); }
  };
  const choose = pkg => {
    if (o.busy) return;
    readQuery();
    const a = paArray(o.data && o.data.apps).find(x => x.pkg === pkg);
    if (!a) return;
    o.detail = a; o.confirm = ''; o.msg = ''; repaint();
  };
  const back = () => { o.detail = null; o.confirm = ''; o.msg = ''; repaint(); };
  const ask = kind => {
    const app = o.detail;
    if (o.busy || !app || !actionAllowed() || (kind === 'export' ? !app.canExport : !app.canUninstall || app.system)) return;
    o.confirm = kind; o.msg = ''; repaint();
  };
  const perform = async () => {
    const a = o.detail, action = o.confirm;
    if (!a || o.busy || !actionAllowed() || !['export','uninstall'].includes(action) || (typeof W !== 'undefined' && W)) return;
    if (action === 'export' && !a.canExport || action === 'uninstall' && (!a.canUninstall || a.system)) return;
    o.confirm = ''; o.busy = true; o.msg = ''; repaint();
    try {
      if (action === 'uninstall') {
        await call('premiumAppsUninstall', { pkg: a.pkg });
        o.msg = paText('Android confirmation was requested. If you complete it in Android, refresh the app list afterwards. No removal is assumed here.', 'Android confirmation mangi gayi. Android mein complete karein to baad mein app list refresh karein. Removal assume nahi hui.');
      } else {
        const version = String(a.version || '').replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 32);
        const name = String(a.pkg).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 150) + (version ? '-' + version : '') + (a.split ? '-apks.zip' : '.apk');
        const target = await ask3('create', name);
        if (target && sheet && sheet.premiumApps === o && actionAllowed()) {
          // One-use token from the Android CREATE_DOCUMENT picker only.
          const next = () => {
            if (actionAllowed()) start('premiumAppsExport', { pkg: a.pkg, split: !!a.split, updated: Number(a.updated) || 0, token: target.token }, 'premiumAppsExport');
          };
          if (typeof need === 'function') need(['notify'], next); else next();
        }
      }
    } catch (_) { o.msg = paText('Action could not be started. No successful change is assumed. Refresh and try again.', 'Action shuru nahi ho saka. Koi successful change assume nahi hui. Refresh karke dobara try karein.'); }
    finally { o.busy = false; repaint(); }
  };
  const filtered = () => {
    let list = paArray(o.data && o.data.apps).filter(a => a && typeof a.pkg === 'string');
    if (view === 'privacy') {
      list = list.filter(a => paArray(a.permissions).some(p => p && p.category && (o.filter === 'all' || p.category === o.filter)));
    } else if (o.filter === 'user') list = list.filter(a => !a.system);
    else if (o.filter === 'system') list = list.filter(a => a.system);
    const q = o.query.toLowerCase();
    if (q) list = list.filter(a => String(a.label || '').toLowerCase().includes(q) || a.pkg.toLowerCase().includes(q));
    return list.sort((a, b) => o.sort === 'size' ? (Number(b.size) || -1) - (Number(a.size) || -1) : String(a.label || a.pkg).localeCompare(String(b.label || b.pkg)));
  };
  const listRows = () => {
    const list = filtered();
    if (!list.length) return '<p class="soft">' + h(paText('No matching apps.', 'Matching apps nahi.')) + '</p>';
    return '<div class="rows gl" style="margin-top:12px">' + list.slice(0, o.limit).map(a => {
      const p = paArray(a.permissions).filter(x => x && x.category), granted = p.filter(x => x.granted === true && !x.special).length;
      const desc = view === 'privacy' ? paText(granted + ' granted sensitive declarations', granted + ' granted sensitive declarations') : paSize(a.size) + ' APK · ' + (a.system ? paText('System', 'System') : paText('User', 'User')) + (a.split ? ' · Split' : '');
      return '<button class="row" data-do="premiumAppDetail" data-arg="' + h(a.pkg) + '"><span class="orb">' + icon('apps') + '</span><span class="grow" style="min-width:0;overflow-wrap:anywhere"><b>' + h(a.label || a.pkg) + '</b><span>' + h(a.pkg) + '</span><span>' + h(desc) + '</span></span><span class="go">' + icon('next') + '</span></button>';
    }).join('') + '</div><p class="soft small" style="margin-top:8px">' + h(paText('Showing', 'Dikha rahe hain') + ' ' + Math.min(o.limit, list.length) + ' / ' + list.length) + '</p>'
      + (o.limit < list.length ? '<div class="btns">' + btn(h(paText('Show more', 'Aur dikhaein')), 'premiumAppMore', { icon: 'down' }) + '</div>' : '');
  };
  const chips = pairs => '<div class="chips" style="margin:10px 0">' + pairs.map(([key, label]) => '<button class="chip" data-do="premiumAppFilter" data-arg="' + h(key) + '" aria-pressed="' + (o.filter === key) + '">' + h(label) + '</button>').join('') + '</div>';
  const summary = () => {
    if (!o.data) return '';
    const rows = PA_CATEGORIES.map(([key, en, ur]) => {
      const s = paSummary(o.data.apps, key);
      if (!s.requested) return '';
      return '<button class="row" data-do="premiumAppFilter" data-arg="' + key + '" aria-pressed="' + (o.filter === key) + '"><span class="orb">' + icon('permission') + '</span><span class="grow" style="min-width:0;overflow-wrap:anywhere"><b>' + h(paText(en,ur)) + '</b><span>' + h(paText('Apps requesting:', 'Apps requested:') + ' ' + s.requested + ' · ' + paText('Granted:', 'Granted:') + ' ' + s.granted + (s.unknown ? ' · ' + paText('Unknown/special:', 'Unknown/special:') + ' ' + s.unknown : '')) + '</span></span><span class="go">' + icon('next') + '</span></button>';
    }).join('');
    return '<h3 style="margin:14px 0 6px">' + h(paText('Sensitive permission categories', 'Sensitive permission categories')) + '</h3><p class="soft small">' + h(paText('Counts are apps listed in this inventory, not actual use. Requested, granted and unknown can overlap. Android special access may be controlled separately.', 'Counts is list mein apps ke hain, actual istemal nahi. Requested, granted aur unknown overlap kar sakte hain. Android special access alag control ho sakta hai.')) + '</p>' + (rows ? '<div class="rows gl" style="margin-top:10px">' + rows + '</div>' : '<p class="soft">' + h(paText('No supported sensitive declarations in this list.', 'Is list mein supported sensitive permissions nahi.')) + '</p>') + chips([['all',paText('All sensitive apps', 'Sab sensitive apps')]]) + (o.filter !== 'all' ? '<p class="soft small">' + h(paText('Filter: ', 'Filter: ') + paCategory(o.filter)) + '</p>' : '');
  };
  const detailView = a => {
    const perms = paArray(a.permissions);
    const sorted = perms.slice().sort((x, y) => (x.category ? 0 : 1) - (y.category ? 0 : 1) || String(x.name).localeCompare(String(y.name)));
    const actions = view === 'apps' ? '<h3 style="margin:12px 0 5px">' + h(paText('Package actions', 'Package actions')) + '</h3><p class="soft small">' + h(paText(a.split ? 'Split APK export is an archive of installed APK components, not a directly installable APK. No app data is included.' : 'Exports the installed APK only, without app settings or private data.', a.split ? 'Split APK export installed APK components ka archive hai, directly installable APK nahi. App data nahi hoga.' : 'Sirf installed APK export hota hai, app settings aur private data nahi.')) + '</p><div class="btns two">'
      + btn(h(a.split ? paText('Export APK ZIP', 'APK ZIP export') : paText('Export APK', 'APK export')), 'premiumAppAsk', { arg: 'export', icon: 'download', off: o.busy || !actionAllowed() || !a.canExport })
      + btn(h(paText('Uninstall…', 'Uninstall…')), 'premiumAppAsk', { arg: 'uninstall', icon: 'trash', off: o.busy || !actionAllowed() || !a.canUninstall || a.system })
      + '</div>' + (!a.canUninstall || a.system ? '<p class="soft small">' + h(paText('System/protected apps cannot be uninstalled here.', 'System/protected apps yahan uninstall nahi ho sakti.')) + '</p>' : '') : '';
    const confirmation = o.confirm ? note('alert', h(o.confirm === 'export' ? paText('Choose an export location?', 'Export ki jagah chunein?') : paText('Open Android uninstall confirmation?', 'Android uninstall confirmation kholein?')),
      h(o.confirm === 'export' ? paText('App: ', 'App: ') + (a.label || a.pkg) + '. ' + paText('Android will let you choose a new document; a cloud provider may receive the file if selected.', 'Android nayi document jagah chunne dega; cloud provider choose karein to file usay milegi.')
        : paText('App: ', 'App: ') + (a.label || a.pkg) + '. ' + paText('Only Android can confirm removal. This can delete the app and its data. No force or system-app removal.', 'Sirf Android removal confirm karega. Is se app aur us ka data delete ho sakta hai. Force ya system app removal nahi.')),
      '<div class="btns two">' + btn(h(paText('Cancel','Cancel')), 'premiumAppCancel') + btn(h(paText('Continue','Continue')), 'premiumAppConfirm', { cls:'main', icon:'next' }) + '</div>', true) : '';
    return '<div class="btns">' + btn(h(paText('Back to list', 'List par wapas')), 'premiumAppBack', { icon: 'undo' }) + '</div>'
      + '<section class="gl pad" style="margin:12px 0"><h3 style="overflow-wrap:anywhere">' + h(a.label || a.pkg) + '</h3><dl class="facts sure" style="margin-top:10px">'
      + paDetails(paText('Package', 'Package'), a.pkg) + paDetails(paText('Version', 'Version'), a.version || paMissing()) + paDetails(paText('Installed APK code size', 'Installed APK code size'), paSize(a.size))
      + paDetails(paText('Kind', 'Type'), a.system ? paText('System', 'System') : paText('User', 'User')) + paDetails(paText('Enabled','Enabled'), a.enabled ? paText('Yes','Haan') : paText('No','Nahi'))
      + paDetails(paText('Split components', 'Split components'), a.split ? paText('Yes','Haan') : paText('No','Nahi')) + '</dl><p class="soft small">' + h(paText('APK code size includes installed splits. Private app data and cache are not measured.', 'APK code size mein installed splits hain. Private app data aur cache measure nahi hue.')) + '</p></section>'
      + actions + confirmation + (o.msg ? note('alert', '', h(o.msg)) : '') + '<h3 style="margin:14px 0 6px">' + h(paText('Requested permissions', 'Requested permissions')) + '</h3>'
      + '<p class="soft small">' + h(paText('Package-manager declarations and grant flags only, not when a permission was used. Special-access state is not inferred.', 'Sirf package-manager declarations aur grant flags, permission kab use hui yeh nahi. Special access ka status assume nahi kiya.')) + '</p>'
      + (a.permissionsPartial ? note('alert','',h(paText('Only part of the permission list is shown.', 'Permission list ka sirf kuch hissa dikhaya gaya.')), '', true) : '')
      + (sorted.length ? '<section class="gl pad" style="margin:10px 0">' + sorted.map(p => '<div style="padding:9px 0;overflow-wrap:anywhere"><b>' + h(p.name) + '</b><p class="soft small">' + h(paCategory(p.category)) + ' · ' + h(paStatus(p)) + '</p></div>').join('<hr>') + '</section>' : '<p class="soft">' + h(paText('No requested permissions reported.', 'Requested permissions report nahi hui.')) + '</p>');
  };
  const render = () => {
    const top = (isSample() ? paSampleNote() : '') + (o.error ? note('alert','',h(o.error),'',true) : '') + (o.busy ? '<div class="busy" role="status">' + h(paText('Working…','Kaam ho raha hai…')) + '</div>' : '');
    if (o.detail) return top + detailView(o.detail) + '<div class="btns">' + btn(t('close'),'closeSheet') + '</div>';
    const info = o.data;
    return top + '<p class="soft">' + h(view === 'privacy' ? paText('Review sensitive permissions declared by apps. Android grant flags are not a record of real-time access or usage.', 'Apps ki sensitive permissions dekhein. Android grant flags actual access ya usage ka record nahi.') : paText('Local installed package inventory. Size is APK code only, including splits; no private data or cache is read.', 'Local installed app list. Size sirf APK code aur splits ka hai; private data ya cache nahi parha jata.')) + '</p>'
      + (info ? '<p class="soft small">' + h(paText('Visible packages:', 'Visible packages:') + ' ' + info.shown + ' / ' + info.totalVisible) + '</p>' + (info.partial || paArray(info.apps).some(a => a.permissionsPartial) ? note('alert','',h(paText('Inventory or permission list was bounded. Counts cover displayed declarations only, not every installed app.', 'Inventory ya permission list limited hai. Counts dikhayi gayi declarations ke hain.')), '', true) : '') : '')
      + (view === 'privacy' ? summary() : chips([['all',paText('All apps','Sab apps')],['user',paText('User apps','User apps')],['system',paText('System apps','System apps')]]))
      + '<label for="premium-app-search" style="display:block;margin:10px 0 4px">' + h(paText('Search app name or package','App naam ya package search')) + '</label><input id="premium-app-search" type="text" maxlength="96" autocomplete="off" spellcheck="false" value="' + h(o.query) + '"><div class="btns two">'
      + btn(h(paText('Search','Search')), 'premiumAppSearch', { icon:'search', off:o.busy }) + btn(h(o.sort === 'size' ? paText('Sort: name','Sort: name') : paText('Sort: APK size','Sort: APK size')), 'premiumAppSort', { icon:'down', off:o.busy }) + '</div>'
      + (info ? listRows() : '') + '<div class="btns two">' + btn(h(paText('Refresh','Refresh')), 'premiumAppRefresh', { icon:'update',off:o.busy }) + btn(t('close'),'closeSheet') + '</div>';
  };
  o.load = load; o.choose = choose; o.back = back; o.ask = ask; o.perform = perform;
  o.change = (kind, value) => { if (o.busy) return; readQuery(); if (kind === 'filter') o.filter = value; else if (kind === 'sort') o.sort = o.sort === 'size' ? 'name' : 'size'; else if (kind === 'more') o.limit += 30; if (kind !== 'more') o.limit = 30; repaint(); };
  openSheet(title, render, { premiumApps: o, still: true });
  load();
}

function storageAnalyzerOpen() {
  if (!paFeature('storageAnalyzer')) return featureOff();
  const o = { scope: 'downloads', data:null, busy:false, err:'' };
  const scopeName = s => s === 'backups' ? 'V60-Backup' : paText('Downloads folder','Downloads folder');
  const repaint = () => { if (sheet && sheet.premiumStorage === o) drawSheet(); };
  o.scan = async scope => {
    if (o.busy || !paFeature('storageAnalyzer') || !['downloads','backups'].includes(scope)) return;
    o.scope = scope; o.busy = true; o.err = ''; o.data = null; repaint();
    try { o.data = await call('premiumAppsStorage', { scope }); if (!o.data || typeof o.data !== 'object') throw new Error(); }
    catch (_) { o.err = paText('Could not read this folder. Check file access or try again.', 'Yeh folder nahi parha ja saka. File access check karein ya dobara try karein.'); }
    finally { o.busy = false; repaint(); }
  };
  const fileRows = (items, old) => paArray(items).length ? '<section class="gl pad" style="margin:8px 0">' + paArray(items).map(a => '<div style="padding:8px 0;overflow-wrap:anywhere"><b>' + h(a.path) + '</b><p class="soft small">' + h(old && a.kind === 'folder' ? paText('Backup folder','Backup folder') : paSize(a.size)) + (a.time > 0 ? ' · ' + h(when(a.time)) : '') + '</p></div>').join('<hr>') + '</section>' : '<p class="soft small">' + h(paText('None found in scanned entries.', 'Scanned entries mein kuch nahi mila.')) + '</p>';
  const groupRows = groups => paArray(groups).length ? '<section class="gl pad" style="margin:8px 0">' + paArray(groups).map(g => '<div style="padding:8px 0;overflow-wrap:anywhere"><b>' + h(paSize(g.size) + ' · ' + g.count + ' ' + paText('files', 'files')) + '</b><ul style="margin:4px 0 0;padding-left:20px">' + paArray(g.paths).map(p => '<li style="overflow-wrap:anywhere">' + h(p) + '</li>').join('') + '</ul>' + (g.count > paArray(g.paths).length ? '<p class="soft small">' + h(paText('Additional paths omitted.', 'Doosre paths nahi dikhaye gaye.')) + '</p>' : '') + '</div>').join('<hr>') + '</section>' : '<p class="soft small">' + h(paText('None found in scanned entries.', 'Scanned entries mein kuch nahi mila.')) + '</p>';
  const countTitle = (title,n,items) => '<h3 style="margin-top:14px">' + h(title) + ' · ' + h(String(n || 0)) + '</h3>' + (n > paArray(items).length ? '<p class="soft small">' + h(paText('Showing first', 'Pehle dikha rahe hain') + ' ' + paArray(items).length) + '</p>' : '');
  const result = () => {
    const d = o.data;
    if (!d) return '';
    if (!d.accessible) return note('alert',h(paText('Folder unavailable','Folder dastiyab nahi')),h(paText('The folder does not exist or cannot be read. Nothing was changed.', 'Folder nahi hai ya parha nahi ja sakta. Kuch change nahi hua.')), '', true);
    return '<section class="gl pad" style="margin:12px 0"><h3>' + h(scopeName(d.scope)) + '</h3><dl class="facts sure">' + paDetails(paText('Readable files scanned','Readable files scanned'),d.scanned) + paDetails(paText('Total bytes in scanned files','Scanned files ka total size'),paSize(d.bytes)) + paDetails(paText('Hash budget used','Hash budget istemal'),paSize(d.hashBytes)) + '</dl></section>'
      + (d.partial ? note('alert','',h(paText('Partial scan: some paths were excluded, inaccessible or outside time/entry limits. Results are not exhaustive.', 'Partial scan: kuch paths exclude, inaccessible ya time/entry limit se bahar thay. Results mukammal nahi.')), '', true) : '')
      + countTitle(paText('Large files (100 MiB+)', 'Bari files (100 MiB+)'),d.largeCount,d.large) + fileRows(d.large,false)
      + countTitle(paText('Confirmed identical content (SHA-256)', 'Confirmed same content (SHA-256)'),d.duplicateCount,d.duplicates) + groupRows(d.duplicates)
      + (d.hashPartial ? note('alert','',h(paText('Some same-size files could not be fully hashed within limits. Treat those as unverified candidates, not duplicates.', 'Kuch same-size files limit mein poora hash nahi ho sake. Unhein unverified candidates samjhein, confirmed duplicates nahi.')), '', true) : '')
      + countTitle(paText('Same-size candidates — unverified', 'Same-size candidates — unverified'),d.candidateCount,d.candidates) + groupRows(d.candidates)
      + (d.scope === 'backups' ? countTitle(paText('Backup items older than 30 days', '30 din se purane backup items'),d.oldCount,d.oldBackups) + '<p class="soft small">' + h(paText('Age uses file or backup marker modification date only. Old does not mean unused or safe to remove; backups were not restored or integrity-checked.', 'Age file ya backup marker ki modification date se hai. Purana matlab unused ya delete karna safe nahi; backup restore ya verify nahi kiya gaya.')) + '</p>' + fileRows(d.oldBackups,true) : '');
  };
  const render = () => (paPreview() || o.data && o.data.sample ? paSampleNote() : '')
    + '<p class="soft">' + h(paText('Choose one folder to scan. Reads visible files only; no automatic scan, deletion, moving or uploading. Hidden files and symlinks are excluded.', 'Scan ke liye ek folder chunein. Sirf visible files parhi jati hain; automatic scan, delete, move ya upload nahi. Hidden files aur symlinks exclude hain.')) + '</p>'
    + '<p class="soft small" style="margin:8px 0">' + h(paText('Scan is limited to 5,000 entries, 10 folder levels and about 12 seconds. Duplicate hashing is capped at 256 MiB total, 128 MiB per file and 100 files.', 'Scan 5,000 entries, 10 folder levels aur taqreeban 12 seconds tak limited hai. Duplicate hashing total 256 MiB, har file 128 MiB aur 100 files tak hai.')) + '</p>'
    + '<div class="btns two">' + btn(h(paText('Scan Downloads','Downloads scan')), 'premiumStorageScan', { arg:'downloads', icon:'download', cls:o.scope==='downloads'?'main':'', off:o.busy }) + btn(h(paText('Scan V60-Backup','V60-Backup scan')), 'premiumStorageScan', { arg:'backups', icon:'backup', cls:o.scope==='backups'?'main':'', off:o.busy }) + '</div>'
    + (o.err ? note('alert','',h(o.err),'',true) : '') + (o.busy ? '<div class="busy" role="status">' + h(paText('Scanning selected folder…','Selected folder scan ho raha hai…')) + '</div>' : '') + result() + '<div class="btns">' + btn(t('close'),'closeSheet') + '</div>';
  openSheet(() => paText('Storage Analyzer','Storage Analyzer'), render, { premiumStorage:o, still:true });
}

Object.assign(DO, {
  appManagerOpen() { paAppOpen('apps'); },
  privacyDashboardOpen() { paAppOpen('privacy'); },
  storageAnalyzerOpen,
  premiumAppDetail(pkg) { if (sheet && sheet.premiumApps) sheet.premiumApps.choose(pkg); },
  premiumAppBack() { if (sheet && sheet.premiumApps) sheet.premiumApps.back(); },
  premiumAppAsk(kind) { if (sheet && sheet.premiumApps && ['export','uninstall'].includes(kind)) sheet.premiumApps.ask(kind); },
  premiumAppCancel() { if (sheet && sheet.premiumApps && !sheet.premiumApps.busy) { sheet.premiumApps.confirm = ''; drawSheet(); } },
  premiumAppConfirm() { if (sheet && sheet.premiumApps) sheet.premiumApps.perform(); },
  premiumAppFilter(key) { if (sheet && sheet.premiumApps) sheet.premiumApps.change('filter', key); },
  premiumAppSort() { if (sheet && sheet.premiumApps) sheet.premiumApps.change('sort'); },
  premiumAppSearch() { if (sheet && sheet.premiumApps) sheet.premiumApps.change('search'); },
  premiumAppMore() { if (sheet && sheet.premiumApps) sheet.premiumApps.change('more'); },
  premiumAppRefresh() { if (sheet && sheet.premiumApps) sheet.premiumApps.load(); },
  premiumStorageScan(scope) {
    const s = sheet, o = s && s.premiumStorage;
    if (!o || !['downloads','backups'].includes(scope) || !paFeature('storageAnalyzer')) return;
    if (!paPreview() && S.env && !S.env.storage && typeof need === 'function') need(['files'], () => { sheet = s; drawSheet(true); o.scan(scope); });
    else o.scan(scope);
  }
});
if (typeof JOB !== 'undefined' && typeof TEXT !== 'undefined' && typeof JOB_END !== 'undefined') {
  JOB.premiumAppsExport = 'j_premiumAppsExport';
  TEXT.en.j_premiumAppsExport = 'Exporting installed APK';
  TEXT.ur.j_premiumAppsExport = 'Installed APK export ho rahi hai';
  TEXT.en.p_premiumAppsExport = 'Copying to selected document';
  TEXT.ur.p_premiumAppsExport = 'Selected document mein copy ho rahi hai';
  JOB_END.premiumAppsExport = x => [paText('APK export complete', 'APK export mukammal'), [x.split ? paText('Archive contains base and split APKs. It is not directly installable.', 'Archive mein base aur split APKs hain. Direct install nahi hota.') : paText('Installed APK code exported. No app data included.', 'Installed APK code export hui. App data shamil nahi.')]];
}
