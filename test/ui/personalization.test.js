// Mocked UI/action regression and static palette contrast checks.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui'),html=fs.readFileSync(path.join(ui,'index.html'),'utf8');
const scripts=[...html.matchAll(/<script src="([^"]+\.js)"/g)].map(m=>m[1]);
assert(scripts.includes('personalization-studio.js'),'Studio script must be registered');assert.match(html,/href="personalization-studio\.css"/);
const css=fs.readFileSync(path.join(ui,'personalization-studio.css'),'utf8'),base=fs.readFileSync(path.join(ui,'style.css'),'utf8');
function vars(s){return Object.fromEntries([...s.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})(?:;|\s|$)/gi)].map(m=>[m[1],m[2]]));}
function lum(s){const rgb=s.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];}
function contrast(a,b){const x=[lum(a),lum(b)].sort((l,r)=>l-r);return(x[1]+.05)/(x[0]+.05);}
const themes=['classy','frost','liquid','aurora','ember','rose','circuit','carbon','pearl','prism','mint','sky','obsidian','matrix','command','commandlight'];
const light=new Set(['pearl','prism','mint','sky','commandlight']);let min=Infinity,n=0;
for(const accent of ['blue','teal','violet','amber','rose'])for(const mode of ['yes','no']){
  const m=css.match(new RegExp('html\\[data-personal-accent='+accent+'\\]\\[data-personal-light='+mode+'\\]\\{([^}]+)\\}'));assert(m);
  const p=vars(m[1]);for(const a of ['acc','acc2']){const r=contrast(p.on,p[a]);assert(r>=4.5,`${accent} ${mode} text/button ${r}`);min=Math.min(min,r);n++;}
  for(const t of themes.filter(t=>light.has(t)===(mode==='yes'))){
    const rules=[...base.matchAll(new RegExp('\\[data-theme='+t+'\\]\\{([^}]+)\\}','g'))];const bg=Object.assign({},...rules.map(r=>vars(r[1])));
    for(const key of ['bg','solid']){const r=contrast(p.acc,bg[key]);assert(r>=4.5,`${accent} in ${t} on ${key}: ${r.toFixed(2)}`);min=Math.min(min,r);n++;}
  }
  const r=contrast(p.acc,p['accent-wash']);assert(r>=4.5);min=Math.min(min,r);n++;
}
assert.match(css,/\.one-hand-gesture\{[^}]+touch-action:pan-y/);
assert.match(css,/#sheet:not\(\[hidden\]\)~\.one-hand-controls/);
console.log(n+' accent text/button/theme contrast checks: '+min.toFixed(2)+':1 minimum');

const root={dataset:{}},ctx={console,MutationObserver:class{observe(){}},document:{documentElement:root,addEventListener(){},getElementById(){return null}},addEventListener(){},setTimeout(){return 0},clearTimeout(){},requestAnimationFrame(){},getComputedStyle(){return {getPropertyValue(){return '#000000'}}}};
ctx.window=ctx;vm.createContext(ctx);
for(const file of scripts)if(file!=='start.js')vm.runInContext(fs.readFileSync(path.join(ui,file),'utf8'),ctx,{filename:file});
const run=s=>vm.runInContext(s,ctx),val=s=>JSON.parse(JSON.stringify(run(s)));
let native=[];ctx.Native={call(id,m,a){native.push([m,JSON.parse(a)]);ctx.V60.reply(id,{ok:null});},bars(){},statusWidget(){native.push(['widget'])}};
run("S.env={version:'5.7',code:19,battery:82,diskFree:64e9,mode:'none',set:{}};S.cloud=merge(null);S.look.design='command';S.look.light='commandlight';S.look.mode='dark';S.page='home';openSheet=(title,body,o)=>{sheet={title,body,...o}};closeSheet=()=>{sheet=null;mood()};drawSheet=()=>{if(sheet)sheet.body()};draw=()=>{};go=p=>{S.page=p};toast=()=>{}");
const defaults=val('personalizationPrefs()');
run("DO.personalizationStudioOpen();DO.personalizationSet('accent:teal');DO.personalizationSet('cards:soft');DO.personalizationSet('icons:badge');DO.personalizationToggle('amoled');DO.personalizationSet('oneHand:left')");
assert.match(run('sheet.body()'),/Live style preview/);
assert.equal(root.dataset.personalAccent,'teal');assert.equal(root.dataset.personalCards,'soft');assert.equal(root.dataset.personalAmoled,'on');
assert.equal(run('S.env.set[PERSONAL_KEY]'),undefined,'live preview is not persisted');
run("S.look.mode='light';mood()");assert.equal(root.dataset.personalAmoled,'off','AMOLED never overrides Light mode');
run("S.look.mode='dark';closeSheet()");assert.deepEqual(val('personalizationPrefs()'),defaults);assert.equal(root.dataset.personalAccent,'theme');
run("DO.personalizationStudioOpen();DO.personalizationSet('accent:violet');DO.personalizationSet('oneHand:right');DO.personalizationSet('icons:flat');DO.personalizationSave()");
assert.equal(val('personalizationPrefs()').oneHand,'right');assert.equal(root.dataset.personalIcons,'flat');assert.equal(root.dataset.personalAccent,'violet');
assert.equal(run("personalizationSwipe(-80,5,150)"),true);assert.equal(run('S.page'),'backup');
assert.equal(run("personalizationSwipe(-80,100,150)"),false);assert.equal(run('S.page'),'backup');
run("S.cloud=merge({switches:{apps:false}})");assert.equal(run("personalizationSwipe(-80,5,150)"),true);assert.equal(run('S.page'),'flash');
run("sheet={asked:true}");assert.equal(run("personalizationSwipe(90,0,200)"),false);run("sheet=null;W={end:false}");assert.equal(run("personalizationSwipe(90,0,200)"),false);run("W=null;S.page='home';S.cloud=merge(null)");
run("S.env.previewOnly=true;DO.personalizationStudioOpen()");assert.match(run('sheet.body()'),/Preview does not register real Quick Settings tiles/);assert.doesNotMatch(run('sheet.body()'),/data-do="personalizationWidget"/);run('DO.personalizationWidget();closeSheet()');assert.equal(native.filter(x=>x[0]==='widget').length,0);
run("S.env.previewOnly=false;DO.personalizationWidget()");assert.equal(native.filter(x=>x[0]==='widget').length,1);
run("DO.smartProfilesOpen();DO.smartProfileSelect('battery')");assert.match(run('sheet.body()'),/do not change CPU\/GPU/);
assert.equal(run('S.look.mode'),'dark');run('DO.smartProfileApply()');assert.equal(run('S.look.motion'),false);assert.equal(run('S.look.glass'),false);assert.equal(val('personalizationPrefs()').amoled,true);
run("DO.smartProfilesOpen();DO.smartProfileSelect('custom');DO.smartProfileMode('light');DO.smartProfileToggle('motion');DO.smartProfileApply()");
assert.equal(run('S.look.mode'),'light');assert.equal(root.dataset.personalAmoled,'off');assert.equal(val('profilePrefs()').last,'custom');
run("S.cloud=merge({switches:{personalizationStudio:false,smartProfiles:false}});mood();DO.personalizationStudioOpen();DO.smartProfilesOpen();DO.personalizationWidget()");
assert.equal(run('sheet'),null);assert.equal(root.dataset.personalAccent,'theme');assert.equal(root.dataset.oneHand,'off');assert.equal(native.filter(x=>x[0]==='widget').length,1);
assert.equal(run("personalizationSwipe(-80,0,100)"),false);
assert(native.every(x=>['set','widget'].includes(x[0])), 'no native operation except local preferences and explicitly requested widget');
run("S.cloud=merge(null);S.lang='ur';DO.personalizationStudioOpen()");assert.match(run('sheet.body()'),/Apne phone mein settings/);
run("DO.personalizationReset();DO.personalizationSave()");assert.deepEqual(val('personalizationPrefs()'),defaults);
assert.deepEqual(val("normalizePersonal({accent:'bad',cards:'x',icons:'<script>',oneHand:'other',amoled:'yes',swipe:4})"),defaults);
console.log('Personalization: live previews, cancellation/save/reset, dark-only AMOLED, safe swipe navigation, owner flags, preview widget guard, local-only profiles, Urdu — PASS');
