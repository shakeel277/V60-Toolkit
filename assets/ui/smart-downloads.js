'use strict';
// Explicit, app-private direct HTTPS downloads. This is not the app updater or a ROM flasher.
const sdWord = (en, ur) => S.lang === 'ur' ? ur : en;
const sdSize = n => !Number.isFinite(n) || n < 0 ? sdWord('Unknown','Maloom nahi') : n === 0 ? '0 B' : n < 1024 ? n + ' B' : bytes(n);
const sdStatus = k => ({
  running: sdWord('Downloading','Download ho raha hai'), hashing: sdWord('Checking SHA-256','SHA-256 check ho raha hai'),
  paused: sdWord('Paused','Ruka hua'), pausing: sdWord('Pausing','Rok raha hai'), cancelling: sdWord('Cancelling','Cancel ho raha hai'),
  cancelled: sdWord('Cancelled','Cancel ho gaya'), verified: sdWord('Hash matched','Hash match ho gaya'),
  unverified: sdWord('Complete · unverified','Complete · verify nahi hua'), mismatch: sdWord('HASH MISMATCH','HASH MATCH NAHI'),
  error: sdWord('Error · retry possible','Error · dobara azmayein')
})[k] || sdWord('Unknown','Maloom nahi');
const sdError = k => ({
  'bad-url': sdWord('Use a public direct HTTPS URL, no password, query string or fragment. Private addresses are blocked.','Public direct HTTPS link dein, password, query ya fragment nahi. Private addresses blocked hain.'),
  'bad-name': sdWord('Use a filename with letters, numbers, spaces, dots, hyphens or underscores; no paths or repeated dots.','Safe file name dein; path ya double dots nahi.'),
  'bad-hash': sdWord('Expected SHA-256 must be empty or exactly 64 hexadecimal characters.','SHA-256 khali rakhein ya 64 hexadecimal characters dein.'),
  busy: sdWord('One download at a time. Pause the active download to start another.','Ek waqt mein ek download. Dusre ke liye active download rok dein.'),
  limit: sdWord('Download history is full; delete old entries.','Download history bhar gayi; purani entries delete karein.'),
  space: sdWord('Not enough private storage. A safety reserve is kept free.','Private storage kam hai; safety reserve khali rakha jata hai.'),
  size: sdWord('Response size is invalid or exceeds the 32 GB limit.','Response size ghalat hai ya 32 GB limit se zyada.'),
  mismatch: sdWord('Downloaded bytes do not match the expected hash. Do not use this file.','Downloaded file ka hash match nahi hua. Is file ko use na karein.'),
  incomplete: sdWord('Server ended the download before the expected length. Resume may restart.','Server ne download jaldi band kiya. Resume dobara shuru kar sakta hai.'),
  interrupted: sdWord('App process stopped. Resume explicitly; the server may require restarting.','App process band hua. Resume karein; server restart karwa sakta hai.'),
  http: sdWord('Server refused the direct file request or returned an unsupported response.','Server ne direct file request reject ki ya unsupported response diya.'),
  encoding: sdWord('Server returned an unsupported transfer encoding.','Server ki transfer encoding unsupported hai.'),
  missing: sdWord('File or entry is missing.','File ya entry nahi mili.'),
  storage: sdWord('Private storage could not be read or written.','Private storage read/write nahi ho saki.'),
  network: sdWord('HTTPS connection failed or timed out. Resume explicitly.','HTTPS connection fail ya timeout. Resume karein.'),
  'not-file': sdWord('The server returned a webpage, not a direct file.','Server ne file ke bajaye webpage diya.')
})[k] || sdWord('Request could not be completed.','Request complete nahi ho saki.');
function smartDownloadsTile() {
  return act('download', sdWord('Smart Download Manager','Smart Download Manager'), sdWord('Direct HTTPS · resume · storage · SHA-256','Direct HTTPS · resume · storage · SHA-256'), 'smartDownloadsOpen');
}
function smartDownloadsOpen() {
  if (typeof featureEnabled === 'function' && !featureEnabled('smartDownloads')) return featureOff();
  const o = { exportAsk: null, data: null, busy: false, form: { url: '', name: '', sha256: '' }, error: '', confirm: null, timer: null };
  const alive = () => sheet && sheet.smartDownloads === o;
  const activeStates = ['running', 'hashing', 'pausing', 'cancelling'];
  const stateHtml = e => {
    const active = activeStates.includes(e.status), complete = ['verified', 'unverified'].includes(e.status), pending = ['running', 'hashing'].includes(e.status), canResume = ['paused', 'error'].includes(e.status);
    const progress = e.total > 0 ? '<progress style="width:100%;height:9px" max="100" value="' + Math.max(0, Math.min(100, (e.bytes / e.total) * 100)) + '"></progress>' : (active ? '<progress style="width:100%;height:9px"></progress>' : '');
    const buttons = [];
    if (pending) buttons.push(btn(sdWord('Pause','Rokein'), 'sdAction', { arg: e.id + ':pause', cls: 'slim' }));
    if (canResume) buttons.push(btn(sdWord('Resume / retry','Resume / retry'), 'sdAction', { arg: e.id + ':resume', cls: 'slim main', off: o.data.busy }));
    if (active || canResume || e.status === 'mismatch') buttons.push(btn(sdWord('Cancel & remove partial','Cancel aur partial delete'), 'sdAsk', { arg: e.id + ':cancel', cls: 'slim', off: e.status === 'cancelling' }));
    if (!active) buttons.push(btn(sdWord('Delete','Delete'), 'sdAsk', { arg: e.id + ':delete', cls: 'slim red' }));
    if (complete && !(S.env && S.env.previewOnly)) buttons.push(btn(sdWord('Export copy','Copy export karein'), 'sdExportAsk', { arg: e.id, icon: 'send', cls: 'slim' }));
    if (complete && e.hash) buttons.push(btn(sdWord('Copy SHA-256','SHA-256 copy'), 'copy', { arg: e.hash, icon: 'copy', cls: 'slim' }));
    return '<section class="gl pad" style="margin:10px 0"><h3 style="overflow-wrap:anywhere">' + h(e.name) + '</h3><p class="soft" style="margin:5px 0">' + h(sdStatus(e.status)) + ' · ' + h(sdSize(e.bytes)) + (e.total >= 0 ? ' / ' + h(sdSize(e.total)) : '') + '</p>' + progress
      + (e.error ? '<p class="soft small" style="margin:6px 0">' + h(sdError(e.error)) + '</p>' : '')
      + (e.expected ? '<p class="soft small" style="margin-top:8px;overflow-wrap:anywhere">Expected SHA-256: <code>' + h(e.expected) + '</code></p>' : '')
      + (e.hash ? '<p class="soft small" style="margin-top:8px;overflow-wrap:anywhere">Actual SHA-256: <code>' + h(e.hash) + '</code></p>' : '')
      + (complete ? '<p class="soft small" style="margin-top:8px">' + h(sdWord('Stored privately in this app. Hash match does not prove ROM compatibility.','Fayl app-private storage mein hai. Hash match se ROM compatibility sabit nahi hoti.')) + '</p>' : '')
      + (o.exportAsk === e.id ? '<p style="margin-top:12px">' + h(sdWord(e.status === 'unverified' ? 'No trusted hash was provided. Exporting this unverified file does not establish safety. Choose a new document; cloud destinations can upload the file. If interrupted, check the destination for an incomplete file.' : 'Choose a new document. Cloud destinations can upload the file. If interrupted, check the destination for an incomplete file.', e.status === 'unverified' ? 'Trusted hash nahi diya. Export se file safe sabit nahi hoti. Nayi document choose karein; cloud file upload kar sakta hai. Cancel hone par destination mein incomplete file check karein.' : 'Nayi document choose karein; cloud file upload kar sakta hai. Cancel hone par destination mein incomplete file check karein.')) + '</p><div class="btns">' + btn(sdWord('Choose destination','Destination choose karein'), 'sdExport', { arg: e.id, cls: 'slim main' }) + btn(sdWord('Back','Wapas'), 'sdExportCancel', { cls: 'slim' }) + '</div>' : o.confirm && o.confirm.startsWith(e.id + ':') ? '<p style="margin-top:12px">' + h(sdWord('This removes local file data. Are you sure?','Local file data remove ho ga. Yaqeen hai?')) + '</p><div class="btns">' + btn(sdWord('Yes, remove','Haan, remove'), 'sdConfirm', { cls: 'slim red' }) + btn(sdWord('Keep file','File rakhein'), 'sdCancelAsk', { cls: 'slim' }) + '</div>' : '<div class="btns">' + buttons.join('') + '</div>')
      + '</section>';
  };
  const listHtml = () => o.data ? '<p class="soft small">' + h(sdWord('Private free space: ','Private free space: ') + sdSize(o.data.available)) + '</p>' + (o.data.items.length ? o.data.items.map(stateHtml).join('') : '<p class="soft" style="margin:10px 0">' + sdWord('No downloads yet.','Abhi download nahi.') + '</p>') : '<p class="soft">' + h(sdWord('Reading downloads…','Downloads read ho rahe hain…')) + '</p>';
  const input = (label, id, value, holder, max) => '<label style="display:block;margin:10px 0"><span class="soft small">' + h(label) + '</span><input type="text" id="' + id + '" value="' + h(value) + '" placeholder="' + h(holder) + '" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="' + max + '"></label>';
  const refresh = () => {
    if (!alive()) return;
    const el = document.getElementById('sdList'), err = document.getElementById('sdError'), start = document.getElementById('sdStart');
    if (el) el.innerHTML = listHtml();
    if (err) err.textContent = o.error;
    if (start) start.disabled = o.busy || !!(o.data && o.data.busy);
  };
  const apply = r => {
    if (r && r.error) o.error = sdError(r.error);
    else if (r && Array.isArray(r.items)) { o.data = r; o.error = ''; }
    else o.error = sdError('storage');
  };
  o.poll = async () => {
    if (!alive()) return;
    if (!o.busy) {
      try { const r = await call('smartDownloadList'); if (alive() && !o.busy) { if (r && !r.error && Array.isArray(r.items)) o.data = r; else o.error = sdError(r && r.error); refresh(); } }
      catch (e) { if (alive()) { o.error = sdError('storage'); refresh(); } }
    }
    if (alive()) o.timer = setTimeout(o.poll, 1200);
  };
  o.exec = async (method, args) => {
    if (!alive() || o.busy) return;
    o.busy = true; refresh();
    try { const r = await call(method, args); if (alive()) apply(r); }
    catch (e) { if (alive()) o.error = sdError('storage'); }
    finally { o.busy = false; refresh(); }
  };
  o.refresh = refresh;
  openSheet(() => sdWord('Smart Download Manager','Smart Download Manager'), () =>
    note('lock', '', sdWord('Files stay inside this app. Enter a direct public HTTPS file link, not a landing page or password/token URL. No automatic flashing, opening or publishing. A hash from a trusted source is recommended.','Files app ke andar rehti hain. Direct public HTTPS file link dein, landing page ya password/token wala link nahi. Auto flash, open ya publish nahi hoga. Trusted source ka hash behtar hai.'))
    + '<p class="soft small" style="margin:10px 0">' + h(sdWord('Pause/resume works with a validated server range and matching strong ETag; otherwise it restarts safely. Android can suspend the app; reopen and resume when needed.','Pause/resume valid server range aur matching strong ETag se hota hai; warna safely dobara shuru hota hai. Android app rok sakta hai; zaroorat par khol kar resume karein.')) + '</p>'
    + '<section class="gl pad" style="margin:12px 0">'
    + input(sdWord('Direct HTTPS link','Direct HTTPS link'), 'sdUrl', o.form.url, 'https://example.org/rom.zip', 4096)
    + input(sdWord('Save as filename','File ka naam'), 'sdName', o.form.name, 'rom.zip', 120)
    + input(sdWord('Expected SHA-256 (optional)','Expected SHA-256 (optional)'), 'sdSha', o.form.sha256, '64 hex characters', 64)
    + '<p id="sdError" class="soft small" role="alert" style="margin:8px 0;color:var(--warn)"></p>'
    + '<div class="btns"><button id="sdStart" class="btn main" data-do="sdStart">' + icon('download') + '<span>' + sdWord('Start download','Download shuru karein') + '</span></button></div></section>'
    + '<div id="sdList">' + listHtml() + '</div>', { smartDownloads: o });
  o.poll();
}
Object.assign(DO, {
  smartDownloadsOpen,
  async sdStart() {
    const o = sheet && sheet.smartDownloads;
    if (!o || o.busy || o.data && o.data.busy) return;
    o.form = { url: document.getElementById('sdUrl').value.trim(), name: document.getElementById('sdName').value.trim(), sha256: document.getElementById('sdSha').value.trim() };
    await o.exec('smartDownloadStart', o.form);
    if (sheet && sheet.smartDownloads === o && !o.error) {
      o.form = { url: '', name: '', sha256: '' };
      ['sdUrl', 'sdName', 'sdSha'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
    }
  },
  async sdAction(arg) {
    const o = sheet && sheet.smartDownloads;
    if (!o || !arg || o.busy) return;
    const [id, action] = arg.split(':');
    await o.exec('smartDownloadAction', { id, action });
  },
  sdAsk(arg) {
    const o = sheet && sheet.smartDownloads;
    if (!o || !arg || o.busy) return;
    o.confirm = arg; o.exportAsk = null; o.refresh();
  },
  sdExportAsk(id) {
    const o = sheet && sheet.smartDownloads;
    if (!o || o.busy || S.env && S.env.previewOnly) return;
    o.exportAsk = id; o.confirm = null; o.refresh();
  },
  sdExportCancel() { const o = sheet && sheet.smartDownloads; if (o) { o.exportAsk = null; o.refresh(); } },
  async sdExport(id) {
    const o = sheet && sheet.smartDownloads;
    if (!o || o.busy || o.exportAsk !== id || S.env && S.env.previewOnly || W) return;
    const item = o.data && o.data.items.find(x => x.id === id);
    if (!item || !['verified','unverified'].includes(item.status)) return;
    o.exportAsk = null;
    try {
      const u = await ask3('create', item.name);
      if (u && sheet && sheet.smartDownloads === o) need(['notify'], () => start('smartDownloadExport', { id, token: u.token }, 'smartDownloadExport'));
    } catch (e) { if (sheet && sheet.smartDownloads === o) { o.error = sdError('storage'); o.refresh(); } }
  },
  sdCancelAsk() { const o = sheet && sheet.smartDownloads; if (o) { o.confirm = null; o.refresh(); } },
  async sdConfirm() {
    const o = sheet && sheet.smartDownloads;
    if (!o || !o.confirm || o.busy) return;
    const arg = o.confirm; o.confirm = null;
    await DO.sdAction(arg);
  }
});

JOB.smartDownloadExport = 'j_smartDownloadExport';
TEXT.en.j_smartDownloadExport = 'Exporting download';
TEXT.ur.j_smartDownloadExport = 'Download export ho raha hai';
JOB_END.smartDownloadExport = x => [sdWord('Download exported','Download export ho gaya'), [x.verified ? sdWord('Local copy integrity checked. ROM compatibility is still not verified.','Local copy integrity check ho gayi. ROM compatibility abhi verify nahi.') : sdWord('Exported without a trusted expected hash. Verify independently before use.','Trusted expected hash ke baghair export hua. Istemal se pehle khud verify karein.')]];
TEXT.en.p_sdExport = 'Copying {n} to selected document';
TEXT.ur.p_sdExport = '{n} selected document mein copy ho rahi hai';
