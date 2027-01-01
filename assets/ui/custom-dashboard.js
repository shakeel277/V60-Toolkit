'use strict';
// Dashboard preferences belong to this installation only; they never enter the
// public owner data. Shortcuts are allowlisted navigation, never direct writes.
const cdw = (en, ur) => S.lang === 'ur' ? ur : en;
const DASH_CUSTOM_KEY = 'dashboardCustom';
const DASH_WIDGETS = ['summary','tools','activity','news','details'];
const DASH_DEFAULT_PINS = ['backup','apps','flash','restart','deviceLab','romLab'];
const DASH_ACTIONS = {
  backup: { icon:'backup', label:()=>t('backup'), enabled:()=>true, go:()=>DO.commandLocal('backup') },
  apps: { icon:'apps', label:()=>cdw('Apps & data backup','Apps aur data backup'), enabled:d=>!!d.switches.apps, go:()=>DO.quick('apps') },
  flash: { icon:'flash', label:()=>t('flash'), enabled:()=>true, go:()=>DO.commandLocal('flash') },
  restart: { icon:'restart', label:()=>t('restart'), enabled:()=>true, go:()=>DO.commandLocal('restart') },
  deviceLab: { icon:'phone', label:()=>cdw('Device lab','Device lab'), enabled:d=>d.switches.deviceLab !== false && typeof DO.deviceLabOpen === 'function', go:()=>DO.deviceLabOpen() },
  hardwareLab: { icon:'touch', label:()=>cdw('Hardware lab','Hardware lab'), enabled:d=>d.switches.hardwareLab !== false && typeof DO.hardwareLabOpen === 'function', go:()=>DO.hardwareLabOpen() },
  romLab: { icon:'flashcheck', label:()=>cdw('ROM lab','ROM lab'), enabled:d=>d.switches.romLab !== false && typeof DO.romLabOpen === 'function', go:()=>DO.romLabOpen() },
  problemFinder: { icon:'command', label:()=>cdw('Problem finder','Masla dhoondein'), enabled:d=>d.switches.problemFinder !== false && typeof DO.problemFinderOpen === 'function', go:()=>DO.problemFinderOpen() },
  snapshotLab: { icon:'compare', label:()=>cdw('Before & after','Before aur after'), enabled:d=>d.switches.snapshotLab !== false && typeof DO.snapshotLabOpen === 'function', go:()=>DO.snapshotLabOpen() },
  smartDownloads: { icon:'download', label:()=>cdw('Smart downloads','Smart downloads'), enabled:d=>d.switches.smartDownloads !== false && typeof DO.smartDownloadsOpen === 'function', go:()=>DO.smartDownloadsOpen() },
  setupWizard: { icon:'guide', label:()=>cdw('Setup wizard','Setup wizard'), enabled:d=>d.switches.setupWizard !== false && typeof DO.setupWizardOpen === 'function', go:()=>DO.setupWizardOpen() },
  offlineGuides: { icon:'library', label:()=>cdw('Offline repair guides','Offline repair guides'), enabled:d=>d.switches.offlineGuides !== false && typeof DO.setupGuidesOpen === 'function', go:()=>DO.setupGuidesOpen() },
  discoveryMode: { icon:'settings', label:()=>cdw('Beginner / Expert','Beginner / Expert'), enabled:d=>d.switches.discoveryMode !== false && typeof DO.setupModeOpen === 'function', go:()=>DO.setupModeOpen() },
  smartRom: { icon:'rom', label:()=>cdw('Smart ROM Match','Smart ROM Match'), enabled:d=>d.switches.smartRom !== false && typeof DO.smartRomOpen === 'function', go:()=>DO.smartRomOpen() },
  library: { icon:'library', label:()=>t('q_library'), enabled:d=>!!d.switches.library && isLink(d.places.library), go:()=>DO.quick('library') },
  check: { icon:'verify', label:()=>t('q_check'), enabled:()=>true, go:()=>DO.quick('check') },
  network: { icon:'network', label:()=>t('q_net'), enabled:()=>true, go:()=>DO.quick('net') },
  terminal: { icon:'command', label:()=>t('q_term'), enabled:d=>!!d.switches.other && !!d.switches.tools, go:()=>DO.quick('term') },
  cable: { icon:'usb', label:()=>cdw('Cable phone','Cable wala phone'), enabled:d=>!!d.switches.other, go:()=>DO.goOther() },
  pc: { icon:'pc', label:()=>t('q_pc2'), enabled:d=>!!d.switches.pc, go:()=>DO.quick('pc') },
  auto: { icon:'auto', label:()=>t('hm_auto'), enabled:()=>true, go:()=>DO.autoTab() },
  permissions: { icon:'permission', label:()=>t('perms'), enabled:()=>true, go:()=>DO.perms() }
};
if(typeof PREMIUM_GROUPS!=='undefined') for(const x of PREMIUM_GROUPS.flatMap(g=>g[2])) DASH_ACTIONS[x[0]]={icon:x[1],label:()=>cdw(x[2],x[3]),enabled:d=>d.switches[x[0]]!==false&&typeof DO[x[6]]==='function',go:()=>DO.premiumToolGo(x[0])};
const dashActionIds = Object.keys(DASH_ACTIONS);
const dashWidgetInfo = id => ({
  summary: ['disk',cdw('Backup summary','Backup ki maloomat'),cdw('App backups, automatic backups and used space','App backup, automatic backup aur jagah')],
  tools: ['apps',cdw('All tools & labs','Saare tools aur labs'),cdw('Always available so no feature is lost','Hamesha nazar aayenge taake tools na khoyein')],
  activity: ['history',cdw('Recent work','Haal ka kaam'),cdw('Latest recorded operations','Aakhri save hue kaam')],
  news: ['notice',cdw('Community news','Community news'),cdw('Published posts; important notices stay above','Published posts; zaroori notices upar hi rahenge')],
  details: ['phone',cdw('Device details','Phone ki poori maloomat'),cdw('Android, kernel, uptime and storage facts','Android, kernel, uptime aur storage ki maloomat')]
}[id]);
const dashList = (value, allowed) => Array.isArray(value) ? [...new Set(value.filter(x => typeof x === 'string' && allowed.includes(x)))] : [];
function normalizeDashboard(raw) {
  const x = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const order = dashList(x.order,DASH_WIDGETS);
  return {
    v:1,
    favorites:Array.isArray(x.favorites) ? dashList(x.favorites,dashActionIds) : DASH_DEFAULT_PINS.slice(),
    order:order.concat(DASH_WIDGETS.filter(k=>!order.includes(k))),
    hidden:dashList(x.hidden,DASH_WIDGETS).filter(k=>k!=='tools')
  };
}
function dashboardPrefs() {
  let raw;
  try { raw = JSON.parse((S.env && S.env.set && S.env.set[DASH_CUSTOM_KEY]) || 'null'); } catch (_) { raw = null; }
  return normalizeDashboard(raw);
}
const dashboardCustomEnabled = () => featureEnabled('customDashboard');
const dashboardAllowed = id => Object.prototype.hasOwnProperty.call(DASH_ACTIONS,id) && DASH_ACTIONS[id].enabled(D());
function dashboardFavorites() {
  if(!dashboardCustomEnabled())return '';
  const favorites = dashboardPrefs().favorites.filter(dashboardAllowed);
  const button = !S.preview ? btn(cdw('Customize','Apni marzi'), 'dashboardCustomize', { icon:'look', cls:'slim' }) : '';
  return `<section class="gl dash-custom"><div class="dash-custom-head"><div class="grow"><p>${cdw('YOUR DASHBOARD','AAP KA DASHBOARD')}</p><h2>${cdw('Pinned tools','Pasandeeda tools')}</h2></div>${button}</div>
    ${favorites.length ? `<div class="dash-pin-grid">${favorites.map(id=>`<button class="dash-pin" data-do="dashboardGo" data-arg="${id}"><span class="orb">${icon(DASH_ACTIONS[id].icon)}</span><b>${DASH_ACTIONS[id].label()}</b>${icon('next')}</button>`).join('')}</div>`
      : `<p class="soft small dash-pins-empty">${cdw('Nothing pinned. All tools remain below.','Kuch pin nahi. Saare tools neeche milenge.')}</p>`}
    <p class="dash-custom-foot">${icon('verify')}${cdw('Shortcuts open the usual tool and safety screens.','Shortcuts apne tool aur safety screen kholte hain.')}</p>
  </section>`;
}
function dashboardSections(renderers) {
  const p = dashboardCustomEnabled() ? dashboardPrefs() : normalizeDashboard(null);
  return p.order.filter(k=>!p.hidden.includes(k) && typeof renderers[k] === 'function').map(k=>renderers[k]()).join('');
}
function dashboardMoveList(list,id,dir) {
  const i=list.indexOf(id), j=i+dir;
  if(i<0 || ![-1,1].includes(dir) || j<0 || j>=list.length)return false;
  [list[i],list[j]]=[list[j],list[i]];return true;
}
const dashboardEdit = () => dashboardCustomEnabled() && !S.preview && sheet && sheet.dashboardDraft;
function dashMoveButtons(kind,id,index,len) {
  const b=(dir,ic,caption,off)=>`<button class="dash-edit-icon" data-do="dashboardMove" data-arg="${kind}:${id}:${dir}" aria-label="${caption}" ${off?'disabled':''}>${icon(ic)}</button>`;
  return b(-1,'up',cdw('Move up','Upar karein'),index===0)+b(1,'down',cdw('Move down','Neeche karein'),index===len-1);
}
function dashboardEditorBody(p) {
  const pinned=p.favorites, rest=dashActionIds.filter(id=>!pinned.includes(id));
  const pinRow=(id,index)=>{const item=DASH_ACTIONS[id], allowed=dashboardAllowed(id);return `<div class="dash-edit-row"><span class="orb">${icon(item.icon)}</span><div class="grow"><b>${item.label()}</b>${!allowed?`<small>${cdw('Disabled by the owner','Owner ne band kiya hai')}</small>`:''}</div><div class="dash-edit-actions">${dashMoveButtons('pin',id,index,pinned.length)}<button class="dash-edit-icon" data-do="dashboardPin" data-arg="${id}" aria-label="${cdw('Unpin','Pin hata dein')}">${icon('close')}</button></div></div>`;};
  const available=rest.filter(dashboardAllowed);
  const widgetRow=(id,index)=>{const [ic,label,sub]=dashWidgetInfo(id), required=id==='tools', visible=!p.hidden.includes(id);return `<div class="dash-edit-row dash-widget"><span class="orb">${icon(ic)}</span><div class="grow"><b>${label}</b><small>${sub}</small></div><div class="dash-edit-actions">${dashMoveButtons('widget',id,index,p.order.length)}<button class="dash-edit-icon dash-edit-visibility" data-do="dashboardVisible" data-arg="${id}" role="switch" aria-checked="${visible}" aria-label="${required?cdw('Always visible','Hamesha nazar aayega'):visible?cdw('Hide section','Section chhupayein'):cdw('Show section','Section dikhayein')}" ${required?'disabled':''}>${icon(visible?'show':'unchecked')}</button></div></div>`;};
  return `<div class="dash-editor"><p class="small soft">${cdw('Make one home screen yours. Changes stay on this phone; they do not affect public settings.','Apna home screen apni marzi se banayein. Tabdeeli sirf is phone mein, public settings par asar nahi.')}</p>
    <div class="dash-editor-title"><h3>${cdw('Pinned shortcuts','Pasandeeda shortcuts')}</h3><span class="num">${pinned.length}</span></div>
    ${pinned.length ? `<div class="dash-edit-list">${pinned.map(pinRow).join('')}</div>` : `<p class="dash-edit-empty">${cdw('Pin a tool from the list below.','Neeche se tool pin karein.')}</p>`}
    <h3 class="dash-edit-heading">${cdw('Pin more tools','Mazeed tools pin karein')}</h3>
    ${available.length ? `<div class="dash-add-grid">${available.map(id=>`<button class="dash-add" data-do="dashboardPin" data-arg="${id}">${icon(DASH_ACTIONS[id].icon)}<span>${DASH_ACTIONS[id].label()}</span>${icon('add')}</button>`).join('')}</div>` : `<p class="dash-edit-empty">${cdw('All available tools are pinned.','Saare available tools pin hain.')}</p>`}
    <h3 class="dash-edit-heading">${cdw('Home sections','Home sections')}</h3>
    <p class="soft small">${cdw('Move or hide optional sections. All tools, update and warning notices, safety checks and navigation stay accessible.','Optional sections upar neeche ya hide karein. Saare tools, update aur warning notices, safety checks aur navigation available rehte hain.')}</p>
    <div class="dash-edit-list">${p.order.map(widgetRow).join('')}</div>
    <div class="btns dash-editor-save">${btn(cdw('Save dashboard','Dashboard save karein'),'dashboardSave',{cls:'main',icon:'save'})}${btn(cdw('Restore defaults','Default wapas karein'),'dashboardDefaults',{icon:'restart'})}</div>
  </div>`;
}
Object.assign(DO, {
  dashboardCustomize() {
    if(S.preview || !dashboardCustomEnabled())return;
    const draft=dashboardPrefs();
    openSheet(()=>cdw('Customize dashboard','Dashboard ki settings'),()=>dashboardEditorBody(draft),{dashboardDraft:draft});
  },
  dashboardGo(id) {
    if(!dashboardCustomEnabled() || !dashboardAllowed(id))return toast(cdw('This tool is not available.','Yeh tool available nahi.'));
    DASH_ACTIONS[id].go();
  },
  dashboardPin(id) {
    const p=dashboardEdit();if(!p || !dashActionIds.includes(id))return;
    const i=p.favorites.indexOf(id);
    if(i>=0)p.favorites.splice(i,1);else if(dashboardAllowed(id))p.favorites.push(id);
    drawSheet();
  },
  dashboardMove(arg) {
    const p=dashboardEdit();if(!p || typeof arg!=='string')return;
    const [kind,id,step,...extra]=arg.split(':');
    if(extra.length || !['-1','1'].includes(step))return;
    const list=kind==='pin'?p.favorites:kind==='widget'?p.order:null;
    if(list && dashboardMoveList(list,id,Number(step)))drawSheet();
  },
  dashboardVisible(id) {
    const p=dashboardEdit();if(!p || id==='tools' || !DASH_WIDGETS.includes(id))return;
    const i=p.hidden.indexOf(id);if(i>=0)p.hidden.splice(i,1);else p.hidden.push(id);
    drawSheet();
  },
  dashboardDefaults() {
    const p=dashboardEdit();if(!p)return;
    Object.assign(p,normalizeDashboard(null));drawSheet();
  },
  dashboardSave() {
    const p=dashboardEdit();if(!p)return;
    set(DASH_CUSTOM_KEY,JSON.stringify(normalizeDashboard(p)));closeSheet();draw();
  }
});
