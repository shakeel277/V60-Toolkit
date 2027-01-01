const vm=require('node:vm'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui'), writes=[];
const c={console,MutationObserver:class{observe(){}},document:{documentElement:{dataset:{}},getElementById(){return null},addEventListener(){},hidden:false},addEventListener(){},setTimeout(){return 0},clearTimeout(){},requestAnimationFrame(){},matchMedia(){return {matches:false}},getComputedStyle(){return {getPropertyValue(){return '#09131e'}}}}; c.window=c;vm.createContext(c);
for(const [,f] of fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g))if(f!=='start.js')vm.runInContext(fs.readFileSync(path.join(ui,f),'utf8'),c,{filename:f});
const run=s=>vm.runInContext(s,c);
c.Native={call(id,m,a){if(m==='set')writes.push(JSON.parse(a));c.V60.reply(id,{ok:null})},bars(){}};
run("globalThis.base={...S.look};globalThis.reset=(settings,cloud)=>{S.look={...base};S.env={night:false,set:settings};S.cloud=merge(cloud);W=null;sheet=null;S.preview=null;restoreLookSettings(settings)};mood=()=>{};draw=()=>{};");
const look=()=>JSON.parse(run('JSON.stringify(S.look)'));
const owner=(rev,design,light,dash,mode='dark',rollout=null)=>({rev,look:{format:2,design,light,dash,mode,rollout}});
function reset(settings,data){c.settings=settings;c.cloud=data;run('reset(settings,cloud)');}
function incoming(data){c.cloud=data;return run('S.cloud=merge(cloud);applyPendingOwnerLook()');}
(async()=>{
 reset({look:JSON.stringify({design:'classy',light:'pearl',dash:'workspace',mode:'dark',motion:false})},{rev:3,look:{design:'classy',dash:'duo'}});
 assert.deepEqual([look().design,look().light,look().dash,look().motion,look().layoutGeneration],['command','commandlight','commanddeck',false,1]);
 run("DO.dash('workspace')"); // actual local change stays chosen, no remote writes except look preference
 const saved=JSON.stringify(look());reset({look:saved,uiDesign57:'1'},{rev:3,look:{design:'classy',dash:'duo'}});
 assert.equal(look().dash,'workspace','personal choice survives reopening');
 const r={rev:4,design:'ember',light:'mint',dash:'commanddeck',mode:'light'};
 assert.equal(incoming(owner(4,'ember','mint','commanddeck','light',r)),true);
 assert.deepEqual([look().design,look().light,look().dash,look().ownerRolloutRev],['ember','mint','commanddeck',4]);
 run("S.look.dash='map';S.look.design='carbon';saveLook()");
 assert.equal(incoming(owner(5,'classy','pearl','ring','dark',r)),false,'unchanged rollout never forces defaults again');
 assert.equal(look().dash,'map');
 const personal=JSON.stringify(look());reset({look:personal,uiDesign57:'1'},owner(5,'classy','pearl','ring','dark',r));assert.equal(look().dash,'map');
 const r2={rev:6,design:'command',light:'commandlight',dash:'workspace',mode:'auto'};
 run("sheet={still:true};");assert.equal(incoming(owner(6,'command','commandlight','workspace','auto',r2)),false);
 assert.equal(look().dash,'map');run('sheet=null');assert.equal(run('applyPendingOwnerLook()'),true);assert.equal(look().ownerRolloutRev,6);
 assert.equal(incoming(owner(5,'ember','mint','map','dark',r)),false,'older revision ignored');
 assert.equal(incoming(owner(7,'command','commandlight','commanddeck','dark',{...r2,rev:99})),false,'unpublished rollout invalid');
 assert.equal(incoming(owner(7,'command','commandlight','commanddeck','dark',{...r2,rev:7,dash:'<invalid>'})),false,'invalid snapshot ignored');
 reset({},owner(7,'classy','pearl','duo','dark',r2));assert.equal(look().dash,'duo','new user starts current explicit defaults, not historic rollout');assert.equal(look().ownerRolloutRev,6);
 reset({},null);assert.equal(look().ownerDefaultsPending,true);assert.equal(incoming(owner(8,'frost','sky','vault','dark')),true);assert.equal(look().dash,'vault','offline first launch picks up owner defaults once');
 reset({},null);run("S.look.dash='ring';saveLook()");assert.equal(incoming(owner(8,'frost','sky','vault','dark')),false,'manual choice wins over delayed initial defaults');
 assert.equal(look().dash,'ring');assert.equal(run('DASHES[0]'),'commanddeck');assert.equal(run('DESIGNS[0][0]'),'command');
 await run('lookWriteChain');assert(writes.length>0);
 console.log('Owner appearance: command migration, explicit Classy, offline defaults, one-time rollout snapshots, deferred safe apply, personal choice retention and ordered writes passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
