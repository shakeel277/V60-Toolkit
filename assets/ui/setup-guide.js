'use strict';
// A local, non-destructive setup checklist, discovery preference and offline guidebook.
// The wizard never starts any repair, privileges, flashing, backup or publishing action.
const setupWords = (en, ur) => S.lang === 'ur' ? ur : en;
const setupEnabled = key => typeof featureEnabled !== 'function' || featureEnabled(key);
const setupBlocked = () => toast(setupWords('Disabled by the owner', 'Owner ne band kiya hai'));
const setupPreview = () => !!(S.env && S.env.previewOnly);
const setupSettings = () => S.env && S.env.set || {};
const setupMode = () => setupEnabled('discoveryMode') && setupSettings().discoveryMode === 'beginner' ? 'beginner' : 'expert';
const setupBeginner = () => setupMode() === 'beginner';
let setupExpanded = false, setupWizardIndex = 0;

function setupModeButton() {
  if (!setupEnabled('discoveryMode')) return '';
  return row('settings', setupWords('Beginner / Expert', 'Beginner / Expert'),
    setupBeginner() ? setupWords('Beginner · advanced tools in More', 'Beginner · advanced tools More mein') : setupWords('Expert · all enabled tools', 'Expert · tamam enabled tools'),
    'setupModeOpen');
}

function setupModeChoices() {
  return `<div class="chips" role="group" aria-label="${setupWords('Tool discovery mode', 'Tools ka mode')}">
    ${['beginner', 'expert'].map(m => `<button class="chip" aria-pressed="${setupMode() === m}" data-do="setupModePick" data-arg="${m}">${m === 'beginner' ? icon('guide') + 'Beginner' : icon('command') + 'Expert'}</button>`).join('')}</div>`
    + `<p class="soft small" style="margin:10px 0;">${setupWords('Beginner puts advanced tools under More. Expert shows all owner-enabled tools. Both retain the same device checks, permissions, warnings and confirmations.', 'Beginner advanced tools More mein rakhta hai. Expert sab owner-enabled tools dikhata hai. Dono mein wahi device checks, permissions, warnings aur confirmations rehti hain.')}</p>`;
}

function setupModeOpen() {
  if (!setupEnabled('discoveryMode')) return setupBlocked();
  openSheet(() => setupWords('Choose your tool mode', 'Tools ka mode chunein'), () =>
    setupModeChoices() + `<div class="btns">${btn(setupWords('Done', 'Ho gaya'), 'closeSheet', { cls: 'main' })}</div>`);
}

function setupModePick(mode) {
  if (!setupEnabled('discoveryMode')) return setupBlocked();
  if (!['beginner', 'expert'].includes(mode) || !S.env || !S.env.set) return;
  setupExpanded = false;
  set('discoveryMode', mode);
  draw();
}

// The calling page owns each real button and its existing feature gates; no mutation
// or permission handler is replaced. More merely expands discovery in-place.
function setupDiscovery(main = "", advanced = "") {
  if (!setupBeginner() || !advanced) return main + advanced;
  const button = `<button data-do="setupMoreTools" aria-expanded="${setupExpanded}"><span class="orb">${icon(setupExpanded ? 'up' : 'down')}</span><b>${setupExpanded ? setupWords('Less tools', 'Kam tools') : setupWords('More tools', 'Mazeed tools')}</b></button>`;
  return main + button + (setupExpanded ? advanced : '');
}

function setupGuideTiles() {
  const tile = (ic, name, handler) => `<button data-do="${handler}"><span class="orb">${icon(ic)}</span><b>${name}</b></button>`;
  return (setupEnabled('setupWizard') ? tile('guide', setupWords('Setup wizard', 'Setup wizard'), 'setupWizardOpen') : '')
    + (setupEnabled('offlineGuides') ? tile('library', setupWords('Offline guides', 'Offline guides'), 'setupGuidesOpen') : '');
}

function setupGuideRows() {
  return (setupEnabled('setupWizard') ? row('guide', setupWords('Setup wizard', 'Setup wizard'), setupWords('Check device, access and backup readiness', 'Device, access aur backup readiness'), 'setupWizardOpen') : '')
    + (setupEnabled('offlineGuides') ? row('library', setupWords('Offline repair guides', 'Offline repair guides'), setupWords('Safe steps that work without internet', 'Internet ke baghair mehfooz steps'), 'setupGuidesOpen') : '');
}

function setupReadiness() {
  const e = S.env || {};
  const mode = ({root: 'Root', shizuku_root: 'Shizuku (root)', shizuku_adb: 'Shizuku (ADB)', none: setupWords('Not granted', 'Ijazat nahi')})[e.mode] || setupWords('Unknown', 'Maloom nahi');
  const available = n => typeof n !== 'boolean' ? setupWords('Unknown', 'Maloom nahi') : n ? setupWords('Available', 'Maujood') : setupWords('Not granted', 'Ijazat nahi');
  const names = new Set();
  let unknown = 0;
  const historyKnown = !!e.storage && Array.isArray(S.history) && !setupPreview();
  if (historyKnown) for (const b of S.history) {
    if (!b || !['backup', 'auto'].includes(b.kind)) continue;
    if (b.mine !== true) { if (b.mine == null) unknown++; continue; }
    for (const p of Array.isArray(b.parts) ? b.parts : []) if (p && typeof p.name === 'string') names.add(p.name);
  }
  return {model: e.model || setupWords('Unknown', 'Maloom nahi'), version: e.android || setupWords('Unknown', 'Maloom nahi'),
    detected: e.v60 === true ? setupWords('V60 detected; verify exact variant', 'V60 mila; exact variant check karein') :
      e.v60 === false ? setupWords('Not recognized as V60; variant unverified', 'V60 detect nahi hua; variant verify nahi') : setupWords('Device compatibility unknown', 'Device compatibility maloom nahi'),
    mode, storage: available(e.storage), notify: available(e.notify), historyKnown, backupParts: names.size, unknown };
}

const setupWizardTitles = () => [
  setupWords('Your device & tool mode', 'Aap ka device aur tool mode'),
  setupWords('Access and permissions', 'Access aur permissions'),
  setupWords('Prepare backups', 'Backups ki tayyari'),
  setupWords('Review and finish', 'Review aur khatam')
];

function setupPreviewNote() {
  return setupPreview() ? note('alert', setupWords('Side-by-side preview', 'Side-by-side preview'),
    setupWords('Root requests, backup writes, restores, flashing and publishing are disabled. You can still explore local guides and read-only tools.',
      'Root requests, backup writes, restore, flash aur publishing band hain. Local guides aur read-only tools dekh sakte hain.'), '', true) : '';
}

function setupWizardBody() {
  const r = setupReadiness(), titles = setupWizardTitles(), i = setupWizardIndex, preview = setupPreview();
  const info = (ic, name, value) => row(ic, name, h(value), '', { end: ' ' });
  let body = `<p class="soft small" role="status">${setupWords('Step', 'Qadam')} ${i + 1} / ${titles.length} · ${titles[i]}</p>`
    + `<div class="track" role="progressbar" aria-valuemin="0" aria-valuemax="${titles.length}" aria-valuenow="${i + 1}" style="margin:12px 0 16px"><i style="--v:${(i+1)/titles.length}"></i></div>`
    + setupPreviewNote();
  if (i === 0) {
    body += note('guide', setupWords('Start safely', 'Mehfooz shuru karein'),
      setupWords('This checklist helps you review readiness. It does not change system settings, request root, flash or start any backup.', 'Yeh checklist aap ki tayyari check karti hai. System settings, root, flash ya automatic backup start nahi karti.'))
      + rows(info('phone', setupWords('Device', 'Device'), r.model) + info('app', 'Android', r.version) + info('flashcheck', setupWords('Identification', 'Pehchan'), r.detected))
      + (setupEnabled('discoveryMode') ? '<h3 style="margin:14px 0 8px">' + setupWords('Choose tool discovery', 'Tools ka mode chunein') + '</h3>' + setupModeChoices() : '');
  } else if (i === 1) {
    body += note('permission', setupWords('Only grant what you need', 'Sirf zaroori ijazat dein'),
      setupWords('Read-only labs and guides do not need root. Some existing backup or partition tools need permissions; grant them deliberately from the existing permission screen. Root is not required for this checklist.', 'Read-only labs aur guides ko root nahi chahiye. Kuch backup ya partition tools ko permissions chahiye; maujooda permission screen se khud allow karein. Is checklist ko root nahi chahiye.'))
      + rows(info('root', setupWords('Current access', 'Maujooda access'), r.mode) + info('files', setupWords('Storage access', 'Storage access'), r.storage) + info('notify', setupWords('Notifications (optional)', 'Notifications (optional)'), r.notify))
      + `<div class="btns">${btn(setupWords('Open permission page', 'Permission page kholein'), 'setupWizardRoute', { arg: 'permissions', icon: 'permission', off: preview })}</div>`
      + `<p class="soft small">${setupWords('After reviewing permissions, reopen Setup wizard to continue this step.', 'Permission check karne ke baad Setup wizard dobara khol kar yeh qadam continue karein.')}</p>`;
  } else if (i === 2) {
    const backup = !r.historyKnown ? setupWords('Not checked', 'Check nahi hua') : setupWords(r.backupParts + ' partition records with known ownership', r.backupParts + ' maloom ownership ke partition records');
    body += note('backup', setupWords('Make a plan before modifying a phone', 'Phone badalne se pehle plan banayein'),
      setupWords('Keep backups in a private location and a separate safe copy. Counted entries do not prove that a backup is complete, current, valid or restorable. Use the existing Verify option when appropriate.', 'Backups private rakhein aur aik alag safe copy banayein. Count se backup complete, current, valid ya restore honay ki tasdeeq nahi hoti. Zaroorat par maujooda Verify option use karein.'))
      + rows(info('backup', setupWords('Recorded partition backups', 'Recorded partition backups'), backup))
      + (r.historyKnown && r.unknown ? `<p class="soft small">${setupWords('Some records have unknown ownership and are not counted.', 'Kuch records ki ownership maloom nahi; unhein count nahi kiya.')}</p>` : '')
      + `<div class="btns">${btn(setupWords('Open partition backup', 'Partition backup kholein'), 'setupWizardRoute', { arg:'partition', icon:'backup', off:preview })}`
      + (setupEnabled('apps') ? btn(setupWords('Open Apps & Data Backup', 'Apps aur data backup kholein'), 'setupWizardRoute', { arg:'apps', icon:'apps', off:preview }) : '') + '</div>'
      + `<p class="soft small">${setupWords('These buttons only open the normal pages. They do not create a backup; you choose and confirm any operation separately.', 'Yeh buttons sirf normal pages kholtay hain. Backup nahi banatay; operation aap alag choose aur confirm karein.')}</p>`;
  } else {
    body += note('check', setupWords('Checklist reviewed, not a certification', 'Checklist review hui, certification nahi'),
      setupWords('You can finish even if optional permissions or backups are missing. This does not mean the device is ready to flash. Confirm the exact device, ROM compatibility and backups before any operation that changes the phone.',
        'Optional permissions ya backup missing hon to bhi checklist finish kar sakte hain. Is ka matlab device flash-ready nahi. Phone badalne se pehle exact device, ROM compatibility aur backups confirm karein.'))
      + rows(info('phone', setupWords('Device identity', 'Device ki pehchan'), r.detected) + info('permission', setupWords('Access', 'Access'), r.mode) + info('files', setupWords('Storage', 'Storage'), r.storage))
      + (setupEnabled('offlineGuides') ? `<div class="btns">${btn(setupWords('Read offline repair guides', 'Offline repair guides parhein'), 'setupGuidesOpen', {icon:'library'})}</div>` : '');
  }
  return body + `<div class="btns two">${btn(setupWords('Back', 'Wapas'), 'setupWizardBack', { off:i === 0 })}
    ${btn(i === titles.length - 1 ? setupWords('Finish checklist', 'Checklist khatam') : setupWords('Next', 'Agla'), i === titles.length - 1 ? 'setupWizardFinish' : 'setupWizardNext', {cls:'main'})}</div>`;
}

function setupWizardOpen() {
  if (!setupEnabled('setupWizard')) return setupBlocked();
  openSheet(() => setupWords('Setup wizard', 'Setup wizard'), setupWizardBody, {setupWizard:true});
}

function setupWizardMove(delta) {
  if (!setupEnabled('setupWizard') || !sheet || !sheet.setupWizard) return;
  setupWizardIndex = Math.min(setupWizardTitles().length - 1, Math.max(0, setupWizardIndex + delta));
  drawSheet(true);
}

function setupWizardFinish() {
  if (!setupEnabled('setupWizard') || !sheet || !sheet.setupWizard || setupWizardIndex !== setupWizardTitles().length - 1) return;
  if (S.env && S.env.set) set('setupReviewed', '1');
  setupWizardIndex = 0; closeSheet();
  toast(setupWords('Checklist reviewed. No device operation started.', 'Checklist review hui. Koi device operation start nahi hua.'));
}

function setupWizardRoute(target) {
  if (!setupEnabled('setupWizard') || !sheet || !sheet.setupWizard) return;
  if (setupPreview()) return toast(setupWords('Unavailable in side-by-side preview', 'Side-by-side preview mein band hai'));
  if (!['permissions','partition','apps'].includes(target)) return;
  if (target === 'apps' && !setupEnabled('apps')) return setupBlocked();
  if (setupWizardIndex !== (target === 'permissions' ? 1 : 2)) return;
  closeSheet();
  if (target === 'permissions') return DO.perms();
  if (target === 'apps') return DO.quick('apps');
  S.backupTab = 'parts'; S.partMode = 'save'; return go('backup');
}

// Bundled guidebook, no downloads, telemetry, repair calls or shell/firmware commands.
const SETUP_OFFLINE_GUIDES = [
  {id:'before',ic:'verify',title:['Before any repair','Repair se pehle'],steps:[
    ['Write down the exact model, Android version and what changed just before the issue. Keep error text or a screenshot, with private information removed.','Exact model, Android version aur maslay se pehle jo tabdeeli hui note karein. Error ya screenshot private maloomat hata kar rakhein.'],
    ['Keep a private copy of important data and existing backups somewhere safe. Do not assume an old backup is valid merely because its file exists.','Zaroori data aur backups ki private copy safe jagah rakhein. Sirf file honay se backup valid na samjhein.'],
    ['Do not flash, erase, unlock or reset a phone just because a troubleshooting step did not work. Obtain exact-variant advice first.','Sirf troubleshooting fail honay par flash, erase, unlock ya reset na karein. Pehle exact variant ki madad lein.']]},
  {id:'boot',ic:'restart',title:['Bootloop or startup issue','Bootloop ya startup masla'],steps:[
    ['Stop repeated forced restarts. If the phone is hot, disconnect the charger and let it cool on a safe surface.','Bar bar forced restart rok dein. Phone garam ho to charger hata kar safe jagah thanda honay dein.'],
    ['Record whether the manufacturer logo, boot animation, recovery screen or no screen appears. Note the most recent update or repair.','Manufacturer logo, boot animation, recovery screen ya blank screen note karein. Aakhri update ya repair yaad karein.'],
    ['If the phone starts normally, copy important data. If it cannot start, preserve backups and get variant-specific support; avoid an unverified reset or flash.','Phone start ho jaye to zaroori data copy karein. Start na ho to backups mehfooz rakhein aur exact variant ki support lein; unverified reset ya flash na karein.']]},
  {id:'wifi',ic:'network',title:['Wi-Fi and mobile connection','Wi-Fi aur mobile connection'],steps:[
    ['Check if the fault is in one application, one network, or every connection. Verify airplane mode and SIM status in Android settings.','Check karein masla aik app, aik network ya tamam connections mein hai. Android settings mein airplane mode aur SIM status dekhein.'],
    ['Try another known reliable Wi-Fi network or SIM if available. Record the carrier and whether calls, SMS and mobile data behave differently.','Agar available ho known working Wi-Fi ya SIM test karein. Carrier aur calls, SMS aur mobile data ka farq note karein.'],
    ['A missing signal does not prove a damaged modem. Do not write to modem or identity partitions; seek support with exact model and build.','Signal nahi honay se modem damaged hona confirm nahi. Modem ya identity partitions par write na karein; exact model aur build ke sath support lein.']],lab:'deviceLabOpen',feature:'deviceLab'},
  {id:'power',ic:'battery',title:['Battery, heating and charging','Battery, heat aur charging'],steps:[
    ['Try a reliable compatible charger and cable while the phone is cool. If the battery is swollen, damaged or unusually hot, stop charging and seek service.','Phone thanda ho to reliable compatible charger aur cable use karein. Battery phooli, damaged ya bohat garam ho to charging band kar ke service lein.'],
    ['Close intensive apps and watch whether ordinary use still causes excessive heat. Charging-current readings vary with workload and charge level.','Heavy apps band kar ke dekhein normal use mein bhi zyada heat hoti hai ya nahi. Charging current workload aur charge level se badalta hai.'],
    ['Inspect available readings in Device Lab if enabled. Unknown capacity, a single reading or battery percentage alone is not a hardware diagnosis.','Device Lab enabled ho to available readings dekhein. Unknown capacity, aik reading ya battery percentage akelay hardware diagnosis nahi hain.']],lab:'deviceLabOpen',feature:'deviceLab'},
  {id:'storage',ic:'disk',title:['Storage and backup problems','Storage aur backup ke maslay'],steps:[
    ['Check free space in Android settings, and confirm the selected destination is available. Backups may contain private app or device data.','Android settings mein free space check karein aur selected destination available hona confirm karein. Backups mein private app ya device data ho sakta hai.'],
    ['Preserve existing backups and avoid deleting files to make room unless you know what they are and have another usable copy.','Maujooda backups mehfooz rakhein. Jagah bananay ke liye files tabhi delete karein jab samajh ho aur doosri usable copy ho.'],
    ['If a backup fails, keep the error text and review the ordinary storage permission and backup options. Use Verify before relying on a backup.','Backup fail ho to error note karein aur normal storage permission aur backup options review karein. Backup par bharosa karne se pehle Verify use karein.']]},
  {id:'update',ic:'download',title:['Toolkit update or install failure','Toolkit update ya install failure'],steps:[
    ['Note the installed version and the downloaded version. An ordinary update needs the matching application identity and signing certificate.','Installed aur downloaded version note karein. Normal update ko matching package identity aur signing certificate chahiye.'],
    ['Use an owner-provided update and verify its authenticity. A separately signed preview is not an in-place update for the production app.','Owner ki di hui update use karein aur authenticity verify karein. Alag signature wali preview production app ki in-place update nahi.'],
    ['Do not uninstall the installed app merely to make an incompatible APK install; uninstalling can remove its private data. Keep your backups and ask for a compatible update.','Incompatible APK install karne ke liye installed app uninstall na karein; private data mit sakta hai. Backups rakhein aur compatible update maangein.']]},
  {id:'usb',ic:'cable',title:['USB or cable connection','USB ya cable connection'],steps:[
    ['Use a known working data cable and inspect both connectors. Stop if a connector is loose or damaged; never force it.','Known working data cable use karein aur dono connectors dekhein. Loose ya damaged connector ko force na karein.'],
    ['Unlock the target phone if possible, verify its intended USB mode, and review any Android permission prompt carefully. Do not assume a charging-only cable supports data.','Mumkin ho to target phone unlock karein, intended USB mode dekhein aur Android permission prompt dhyan se parhein. Charging-only cable data support zaroori nahi.'],
    ['Check the exact connected-device status without starting any write. If recognition is unreliable, fix the connection before proceeding with device operations.','Koi write start kiye baghair exact connected-device status check karein. Recognition unreliable ho to device operation se pehle connection theek karein.']]},
  {id:'display',ic:'phone',title:['Screen, touch and audio','Screen, touch aur audio'],steps:[
    ['Clean the screen with suitable care and try another ordinary application. Check whether an issue affects the main display, second display or both.','Screen munasib tareeqay se saaf karein aur doosri normal app test karein. Dekhein masla main display, second display ya dono mein hai.'],
    ['Use short, low-brightness visual checks and a touch grid when available. For audio, try known working headphones at low volume; detection does not prove the internal DAC is active.','Chhoti, low-brightness visual checks aur touch grid use karein. Audio ke liye low volume par working headphones test karein; detection se internal DAC active confirm nahi.'],
    ['Stop testing if the phone or accessories show physical damage or unusual heat; seek repair service rather than forcing connectors or opening hardware.','Phone ya accessory damaged ya unusually garam ho to test rok dein. Connector force ya hardware kholne ke bajaye repair service lein.']],lab:'hardwareLabOpen',feature:'hardwareLab'}
];

function setupGuidesOpen() {
  if (!setupEnabled('offlineGuides')) return setupBlocked();
  openSheet(() => setupWords('Offline repair guides', 'Offline repair guides'), () =>
    note('guide', setupWords('Available without internet', 'Internet ke baghair available'),
      setupWords('These bundled first checks are advice only, not an automatic diagnosis or repair. No internet, root or destructive tool is needed to read them.','Yeh bundled basic checks mashwaray hain, automatic diagnosis ya repair nahi. Parhne ke liye internet, root ya destructive tool nahi chahiye.'))
      + rows(SETUP_OFFLINE_GUIDES.map(g => row(g.ic, setupWords(...g.title), '', 'setupGuideTopic', { arg:g.id })).join('')), { setupGuides:true });
}

function setupGuideTopic(id) {
  if (!setupEnabled('offlineGuides')) return setupBlocked();
  const g = SETUP_OFFLINE_GUIDES.find(x => x.id === id);
  if (!g) return;
  openSheet(() => setupWords(...g.title), () => '<div class="gl pad">' + g.steps.map((s,i) =>
    `<p style="margin-bottom:12px"><b>${i + 1}.</b> ${h(setupWords(...s))}</p>`).join('') + '</div>'
    + (g.lab && setupEnabled(g.feature) && typeof DO[g.lab] === 'function' ? `<div class="btns">${btn(setupWords('Open related read-only lab', 'Related read-only lab kholein'), 'setupGuideLab', { arg:id, icon:'chip' })}</div>` : '')
    + `<div class="btns two">${btn(setupWords('Copy steps', 'Steps copy karein'), 'setupGuideCopy', { arg:id,icon:'copy' })}${btn(setupWords('Back to guides', 'Wapas guides'), 'setupGuidesOpen', { cls:'main' })}</div>`, {setupGuideId:id});
}
Object.assign(DO, {
  setupWizardOpen, setupWizardBack() { setupWizardMove(-1); }, setupWizardNext() { setupWizardMove(1); }, setupWizardFinish, setupWizardRoute,
  setupModeOpen, setupModePick, setupMoreTools() { if (!setupBeginner()) return; setupExpanded = !setupExpanded; draw(); },
  setupGuidesOpen, setupGuideTopic,
  setupGuideCopy(id) {
    if (!setupEnabled('offlineGuides')) return setupBlocked();
    const g = SETUP_OFFLINE_GUIDES.find(x => x.id === id);
    if (!g || !sheet || sheet.setupGuideId !== id) return;
    Native.copy([setupWords(...g.title), ...g.steps.map((s,i) => (i + 1) + '. ' + setupWords(...s))].join('\n'));
    toast(setupWords('Copied', 'Copy ho gaya'));
  },
  setupGuideLab(id) {
    if (!setupEnabled('offlineGuides')) return setupBlocked();
    const g = SETUP_OFFLINE_GUIDES.find(x => x.id === id);
    if (!g || !sheet || sheet.setupGuideId !== id || !g.lab || !setupEnabled(g.feature) || typeof DO[g.lab] !== 'function') return;
    // Only fixed known, read-only lab menus are in the guidebook.
    return DO[g.lab]();
  }
});
