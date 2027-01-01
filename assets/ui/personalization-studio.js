'use strict';
// Local-only appearance and app-level profiles. No root, system tuning,
// privileged settings, downloads or destructive commands are used by this module.
const persWords = (en,ur) => S.lang==='ur'?ur:en;
const PERSONAL_KEY='personalizationStudio', PROFILE_KEY='smartProfiles';
const PERS_DEFAULTS={accent:'theme',cards:'theme',icons:'theme',amoled:false,oneHand:'off',swipe:true};
const PERS_OPTIONS={accent:['theme','blue','teal','violet','amber','rose'],cards:['theme','soft','compact','square'],icons:['theme','outline','badge','flat'],oneHand:['off','left','right']};
const PERS_ACCENT_LABELS={theme:['Theme accent','Theme ka accent'],blue:['Ocean blue','Ocean blue'],teal:['Mint teal','Mint teal'],violet:['Violet','Violet'],amber:['Amber','Amber'],rose:['Rose','Rose']};
const PERS_CARD_LABELS={theme:['Theme shape','Theme ki shape'],soft:['Soft rounded','Naram rounded'],compact:['Compact','Compact'],square:['Straight edges','Seedhay edges']};
const PERS_ICON_LABELS={theme:['Theme icons','Theme icons'],outline:['Outline','Outline'],badge:['Badge','Badge'],flat:['Flat','Flat']};
const PERS_HAND_LABELS={off:['Off','Band'],left:['Left thumb','Bayan haath'],right:['Right thumb','Dayan haath']};
function normalizePersonal(raw){
  const o=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}, p={...PERS_DEFAULTS};
  for(const key of Object.keys(PERS_OPTIONS))if(PERS_OPTIONS[key].includes(o[key]))p[key]=o[key];
  for(const key of ['amoled','swipe'])if(typeof o[key]==='boolean')p[key]=o[key];
  return p;
}
function personalizationPrefs(){
  let p;try{p=JSON.parse((S.env&&S.env.set&&S.env.set[PERSONAL_KEY])||'null');}catch(_){p=null;}
  return normalizePersonal(p);
}
const personalizationEnabled=()=>featureEnabled('personalizationStudio');
function personalizationCurrent(){
  if(!personalizationEnabled())return normalizePersonal(null);
  return normalizePersonal(sheet&&sheet.personalDraft&&!S.preview?sheet.personalDraft:personalizationPrefs());
}
/** Hook from mood() after the ordinary palette changes, before native status-bar color is read. */
function personalizationApply(){
  const p=personalizationCurrent(), light=isLight(theme());
  root.dataset.personalAccent=p.accent;root.dataset.personalCards=p.cards;root.dataset.personalIcons=p.icons;
  root.dataset.personalLight=light?'yes':'no';root.dataset.personalAmoled=p.amoled&&!light?'on':'off';
  root.dataset.oneHand=p.oneHand;root.dataset.oneHandSwipe=p.swipe?'on':'off';
}
function personalizationCanNavigate(){
  return !!(S.env&&personalizationEnabled()&&personalizationPrefs().oneHand!=='off'&&!sheet&&!W&&!Admin.shown()&&!S.preview);
}
/** Navigation only. No job entry point, command or confirmation handler is invoked. */
function personalizationStep(dir){
  if(!personalizationCanNavigate()||![-1,1].includes(dir))return false;
  const pages=visiblePages(),i=pages.indexOf(S.page),j=i+dir;
  if(i<0||j<0||j>=pages.length)return false;
  go(pages[j]);return true;
}
function personalizationSwipe(dx,dy,elapsed){
  if(!personalizationCanNavigate()||!personalizationPrefs().swipe||!Number.isFinite(dx)||!Number.isFinite(dy)||!Number.isFinite(elapsed)||elapsed<0||elapsed>900||Math.abs(dx)<56||Math.abs(dx)<Math.abs(dy)*1.7)return false;
  return personalizationStep(dx<0?1:-1);
}
/** Hook from draw(); the rail appears only when explicitly enabled and outside overlays. */
function personalizationRenderOneHand(){
  if(!document.body||typeof document.createElement!=='function')return;
  const p=personalizationCurrent();let el=$('one-hand-controls');
  if(!el&&p.oneHand==='off')return;
  if(!el){el=document.createElement('nav');el.id='one-hand-controls';el.className='one-hand-controls gl';el.setAttribute('aria-label',persWords('One-hand navigation','Aik haath navigation'));document.body.appendChild(el);}
  el.hidden=p.oneHand==='off';
  if(el.hidden)return;
  const pages=visiblePages(),i=pages.indexOf(S.page);
  const rail=(ic,label,action,arg,off)=>`<button data-do="${action}"${arg? ` data-arg="${arg}"`:''} ${off?'disabled':''} aria-label="${label}">${icon(ic)}<span>${label}</span></button>`;
  el.innerHTML=`<div class="one-hand-buttons">${rail('next',persWords('Previous','Pichla'),'oneHandStep','-1',i<=0)}${rail('home',t('home'),'oneHandHome','',S.page==='home')}${rail('look',t('look'),'oneHandLook')}${rail('next',persWords('Next','Agla'),'oneHandStep','1',i<0||i===pages.length-1)}</div>${p.swipe?`<div class="one-hand-gesture" role="note">${icon('motion')}<span>${persWords('Swipe left or right here to switch pages','Page badalne ke liye yahan swipe karein')}</span></div>`:''}`;
}
let personalGesture=null;
document.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.pointerType==='mouse'||!e.target.closest||!e.target.closest('.one-hand-gesture')||!personalizationCanNavigate()||!personalizationPrefs().swipe)return;
  personalGesture={id:e.pointerId,x:e.clientX,y:e.clientY,time:Date.now(),page:S.page};
},{passive:true});
document.addEventListener('pointerup',e=>{
  const q=personalGesture;personalGesture=null;
  if(!q||q.id!==e.pointerId||q.page!==S.page)return;
  personalizationSwipe(e.clientX-q.x,e.clientY-q.y,Date.now()-q.time);
},{passive:true});
document.addEventListener('pointercancel',()=>{personalGesture=null;},{passive:true});

const personalDraft=()=>personalizationEnabled()&&!S.preview&&sheet&&sheet.personalDraft;
function persChoice(p,key,labels){
  return `<div class="pers-choices">${PERS_OPTIONS[key].map(value=>`<button class="chip pers-option${key==='accent'?' pers-accent':''}" data-do="personalizationSet" data-arg="${key}:${value}" aria-pressed="${p[key]===value}">${key==='accent'?`<i class="pers-swatch" data-color="${value}" aria-hidden="true"></i>`:''}<span>${persWords(...labels[value])}</span></button>`).join('')}</div>`;
}
function personalizationBody(p){
  const light=isLight(theme()), e=S.env, level=Number.isFinite(e.battery)&&e.battery>=0&&e.battery<=100?e.battery+'%':'—', free=Number.isFinite(e.diskFree)&&e.diskFree>=0?bytes(e.diskFree):'—';
  const demo=e.previewOnly===true, canPin=!demo&&typeof Native!=='undefined'&&typeof Native.statusWidget==='function';
  return `<div class="pers-studio"><p class="soft small">${persWords('Live preview below and across the app. Save to keep your choices on this phone; closing without saving restores the previous look.','Neeche aur poori app mein live preview. Apne phone mein settings rakhne ke liye Save karein; save ke baghair band karne par purana look wapas aayega.')}</p>
    <section class="gl pers-preview"><div class="pers-preview-top"><span class="orb">${icon('theme')}</span><div class="grow"><h3>${persWords('Live style preview','Live style preview')}</h3><p>${persWords('A sample card, icon and accent','Card, icon aur accent ka sample')}</p></div><span class="tag">${persWords('Preview','Preview')}</span></div><div class="pers-metrics"><div><span>${t('m_battery')}</span><b class="num">${level}</b></div><div><span>${persWords('Free storage','Khali storage')}</span><b class="num">${free}</b></div></div><div class="pers-sample-btn">${icon('verify')}${persWords('Sample action','Sample action')}</div></section>
    <h3 class="pers-heading">${persWords('Accent color','Accent color')}</h3>${persChoice(p,'accent',PERS_ACCENT_LABELS)}
    <h3 class="pers-heading">${persWords('Card style','Card style')}</h3>${persChoice(p,'cards',PERS_CARD_LABELS)}
    <h3 class="pers-heading">${persWords('Icon style','Icon style')}</h3>${persChoice(p,'icons',PERS_ICON_LABELS)}
    <h3 class="pers-heading">${persWords('AMOLED & one-hand mode','AMOLED aur one-hand mode')}</h3>
    <section class="gl pad pers-panel">${toggle(p.amoled,'night',persWords('AMOLED black surfaces','AMOLED black surfaces'),persWords('Pure-black background in Dark mode only; Light mode stays readable.','Sirf Dark mode mein kala background; Light mode readable rahega.'),'personalizationToggle','amoled')}
    ${p.amoled&&light?`<p class="soft small">${persWords('Switch the app to Dark mode to see AMOLED.','AMOLED dekhne ke liye app ko Dark mode karein.')}</p>`:''}
    <p class="sub">${persWords('Thumb-side controls','Haath ki taraf controls')}</p>${persChoice(p,'oneHand',PERS_HAND_LABELS)}
    ${toggle(p.swipe,'motion',persWords('Swipe navigation','Swipe navigation'),persWords('Only on the dedicated thumb rail. No operations or destructive actions can be started by swiping.','Sirf dedicated thumb rail par. Swipe se koi operation ya destructive action shuru nahi hoga.'),'personalizationToggle','swipe')}</section>
    <h3 class="pers-heading">${persWords('Android widgets & tiles','Android widgets aur tiles')}</h3>
    <section class="gl pad pers-panel"><h3>${persWords('Device status widget','Phone status widget')}</h3><p class="soft small">${persWords('Shows battery, free internal storage and the last recorded backup. Android may refresh widgets on its own schedule. Tap opens Toolkit.','Battery, khali internal storage aur aakhri backup record dikhata hai. Android apne waqt par widget refresh karta hai. Tap se Toolkit khulta hai.')}</p>
    ${canPin?btn(persWords('Request home-screen widget','Home-screen widget add karein'),'personalizationWidget',{icon:'widget',cls:'main'}):`<p class="soft small">${demo?persWords('Preview does not add real Android widgets.','Preview asli Android widget add nahi karta.'):persWords('From your home screen, open Widgets and choose V60 Device Status.','Home screen se Widgets khol kar V60 Device Status chunein.')}</p>`}
    <hr><h3>${persWords('Quick Settings tiles','Quick Settings tiles')}</h3><p class="soft small">${demo?persWords('Preview does not register real Quick Settings tiles. In the full release, add them from Android Quick Settings → Edit.','Preview asli Quick Settings tiles register nahi karta. Full release mein Android Quick Settings → Edit se add karein.'):persWords('Open Android Quick Settings, tap Edit, then drag V60 Device Status and V60 Backup Status into your panel. The tiles read device status when shown; tapping only opens the app.','Android Quick Settings kholein, Edit dabayein aur V60 Device Status aur V60 Backup Status panel mein drag karein. Tile status read karti hai; tap sirf app kholta hai.')}</p></section>
    <div class="btns">${btn(persWords('Save personalization','Personalization save karein'),'personalizationSave',{cls:'main',icon:'save'})}${btn(persWords('Restore defaults','Default wapas karein'),'personalizationReset',{icon:'restart'})}</div>
  </div>`;
}

const PROFILE_KEYS=['daily','gaming','battery','custom'];
const PROFILE_DEFAULT_CUSTOM={motion:true,glass:true,drift:false,touch:true,mode:'auto',amoled:false};
const PROFILE_FIXED={
  daily:{motion:true,glass:true,drift:true,touch:true,mode:'auto',amoled:false},
  gaming:{motion:false,glass:false,drift:false,touch:false,mode:'dark',amoled:false},
  battery:{motion:false,glass:false,drift:false,touch:false,mode:'dark',amoled:true}
};
function normalizeSmartProfiles(raw){
  const x=raw&&typeof raw==='object'&&!Array.isArray(raw)?raw:{}, c=x.custom&&typeof x.custom==='object'&&!Array.isArray(x.custom)?x.custom:{}, custom={...PROFILE_DEFAULT_CUSTOM};
  for(const k of ['motion','glass','drift','touch','amoled'])if(typeof c[k]==='boolean')custom[k]=c[k];
  if(['dark','light','auto'].includes(c.mode))custom.mode=c.mode;
  return {last:PROFILE_KEYS.includes(x.last)?x.last:'',custom};
}
function profilePrefs(){let raw;try{raw=JSON.parse((S.env&&S.env.set&&S.env.set[PROFILE_KEY])||'null');}catch(_){raw=null;}return normalizeSmartProfiles(raw);}
const profilesEnabled=()=>featureEnabled('smartProfiles');
const profileDraft=()=>profilesEnabled()&&!S.preview&&sheet&&sheet.smartProfileDraft;
const profileLabel=id=>persWords(...({daily:['Daily','Daily'],gaming:['Gaming','Gaming'],battery:['Battery Saver','Battery Saver'],custom:['Custom','Custom']}[id]||['','']));
const profileDesc=id=>persWords(...({
  daily:['Automatic Light/Dark, animated toolkit interface.','Automatic Light/Dark aur Toolkit animations.'],
  gaming:['Dark, reduced app motion and no app touch feedback. Does not tune games.','Dark, kam app motion aur touch feedback band. Games tune nahi karta.'],
  battery:['Dark, AMOLED when enabled, with app motion and glass disabled.','Dark, AMOLED agar enabled ho, app motion aur glass band.'],
  custom:['Choose the local settings yourself.','Local settings khud chunein.']
}[id]));
function profileBody(d){
  const p=d.custom, labels={motion:['Animations','Animations'],glass:['Glass effects','Glass effects'],drift:['Background movement','Background movement'],touch:['Touch feedback','Touch feedback'],amoled:['AMOLED background (Dark only)','AMOLED background (sirf Dark)']}, ic={motion:'motion',glass:'glass',drift:'waves',touch:'touch',amoled:'night'};
  return `<div class="pers-profiles"><p class="soft small">${persWords('These profiles change V60 Toolkit appearance and feedback only. They do not change CPU/GPU, system battery saver, refresh rate, game performance, or any other app.','Yeh profiles sirf V60 Toolkit ka look aur feedback badalte hain. CPU/GPU, system battery saver, refresh rate, game performance ya doosri app nahi badalte.')}</p>
    ${d.last?`<p class="pers-last">${persWords('Last applied','Aakhri apply')}: <b>${profileLabel(d.last)}</b> · ${persWords('you can still change settings manually','settings manually bhi badal sakte hain')}</p>`:''}
    <div class="pers-profile-grid">${PROFILE_KEYS.map(id=>`<button class="gl pers-profile-card" data-do="smartProfileSelect" data-arg="${id}" aria-pressed="${d.selected===id}"><span class="orb">${icon(({daily:'day',gaming:'command',battery:'battery',custom:'look'})[id])}</span><div class="grow"><b>${profileLabel(id)}</b><span>${profileDesc(id)}</span></div>${d.selected===id?icon('check'):''}</button>`).join('')}</div>
    ${d.selected==='custom'?`<h3 class="pers-heading">${persWords('Custom profile','Custom profile')}</h3><section class="gl pad pers-panel">${['motion','glass','drift','touch',...(personalizationEnabled()?['amoled']:[])].map(k=>toggle(p[k],ic[k],persWords(...labels[k]),'','smartProfileToggle',k)).join('')}<p class="sub">${persWords('App color mode','App color mode')}</p><div class="chips">${['dark','light','auto'].map(x=>`<button class="chip" data-do="smartProfileMode" data-arg="${x}" aria-pressed="${p.mode===x}">${t('md_'+x)}</button>`).join('')}</div></section>`:''}
    <div class="btns">${btn(persWords('Apply selected profile','Selected profile apply karein'),'smartProfileApply',{cls:'main',icon:'check'})}</div>
  </div>`;
}
Object.assign(DO,{
  personalizationStudioOpen(){
    if(!personalizationEnabled()||S.preview)return;
    const p=personalizationPrefs();
    openSheet(()=>persWords('Personalization Studio','Personalization Studio'),()=>personalizationBody(p),{personalDraft:p});mood();
  },
  personalizationSet(arg){
    const p=personalDraft();if(!p||typeof arg!=='string')return;const [key,value,...extra]=arg.split(':');
    if(extra.length||!Object.prototype.hasOwnProperty.call(PERS_OPTIONS,key)||!PERS_OPTIONS[key].includes(value))return;
    p[key]=value;mood();drawSheet();
  },
  personalizationToggle(key){const p=personalDraft();if(!p||!['amoled','swipe'].includes(key))return;p[key]=!p[key];mood();drawSheet();},
  personalizationReset(){const p=personalDraft();if(!p)return;Object.assign(p,PERS_DEFAULTS);mood();drawSheet();},
  personalizationSave(){const p=personalDraft();if(!p)return;set(PERSONAL_KEY,JSON.stringify(normalizePersonal(p)));closeSheet();mood();draw();},
  personalizationWidget(){
    if(!personalizationEnabled()||S.preview||S.env.previewOnly||(typeof Native==='undefined'||typeof Native.statusWidget!=='function'))return;
    Native.statusWidget();
  },
  oneHandStep(arg){if(['-1','1'].includes(arg))personalizationStep(Number(arg));},
  oneHandHome(){if(personalizationCanNavigate()&&S.page!=='home')go('home');},
  oneHandLook(){if(personalizationCanNavigate())lookSheet();},
  smartProfilesOpen(){
    if(!profilesEnabled()||S.preview)return;const d=profilePrefs();d.selected=d.last||'daily';
    openSheet(()=>persWords('Smart Profiles','Smart Profiles'),()=>profileBody(d),{smartProfileDraft:d});
  },
  smartProfileSelect(id){const d=profileDraft();if(d&&PROFILE_KEYS.includes(id)){d.selected=id;drawSheet();}},
  smartProfileToggle(k){const d=profileDraft();if(d&&d.selected==='custom'&&['motion','glass','drift','touch','amoled'].includes(k)&&(k!=='amoled'||personalizationEnabled())){d.custom[k]=!d.custom[k];drawSheet();}},
  smartProfileMode(mode){const d=profileDraft();if(d&&d.selected==='custom'&&['dark','light','auto'].includes(mode)){d.custom.mode=mode;drawSheet();}},
  smartProfileApply(){
    const d=profileDraft();if(!d||!PROFILE_KEYS.includes(d.selected))return;
    const p=d.selected==='custom'?normalizeSmartProfiles(d).custom:PROFILE_FIXED[d.selected];
    for(const k of ['motion','glass','drift','touch','mode'])S.look[k]=p[k];
    if(typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion:reduce)').matches)S.look.motion=false;
    set('look',JSON.stringify(S.look));
    if(personalizationEnabled()){const q=personalizationPrefs();q.amoled=p.amoled;set(PERSONAL_KEY,JSON.stringify(q));}
    set(PROFILE_KEY,JSON.stringify(normalizeSmartProfiles({last:d.selected,custom:d.custom})));
    closeSheet();mood();draw();toast(persWords('Applied to Toolkit only','Sirf Toolkit par apply hua'),'success');
  }
});
