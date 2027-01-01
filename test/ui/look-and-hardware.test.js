// Render-level regression coverage using the app's actual script order.
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const ui = path.resolve(__dirname, '../../assets/ui'), events = {};
const context = {
  console, MutationObserver: class { observe() {} },
  document: {
    documentElement: { dataset: {} }, getElementById() { return null; },
    addEventListener(k, f) { (events[k] ||= []).push(f); },
  },
  addEventListener() {}, setTimeout() { return 0; }, clearTimeout() {}, requestAnimationFrame() {},
  matchMedia() { return {matches:false}; },
  getComputedStyle() { return {getPropertyValue() {return '#eaf0fb';}}; },
};
context.window=context;
vm.createContext(context);
for (const [,file] of fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)) {
  if(file!=='start.js') vm.runInContext(fs.readFileSync(path.join(ui,file),'utf8'),context,{filename:file});
}
const run=s=>vm.runInContext(s,context);
const bars=[];
context.Native={
 call(id,m,a){ let result = m==='hardwareLab' ? {displayAvailable:true,displays:[]} : null; context.V60.reply(id,{ok:result}); },
 bars(color,light){bars.push({color,light});}
};
run(`globalThis.baseLook={...S.look}; globalThis.setCase=(settings,published)=>{S.look={...baseLook};S.env={night:false,set:settings};S.cloud=merge(published||null);restoreLookSettings(settings);};`);
const state=()=>JSON.parse(run('JSON.stringify(S.look)'));
run("setCase({},null)");
assert.deepEqual([state().design,state().light,state().dash],['command','commandlight','commanddeck']);
run("setCase({}, {look:{design:'classy',dash:'duo'}})");
assert.equal(state().dash,'commanddeck');
run("setCase({}, {look:{design:'mint',dash:'map'}})");
assert.equal(run('theme()'),'mint'); assert.equal(state().mode,'light'); assert.equal(state().dash,'map');
run("setCase({}, {look:{design:'ember',light:'mint',dash:'workspace',mode:'auto'}})");
assert.equal(state().mode,'auto'); assert.equal(run('theme()'),'mint'); assert.equal(state().dash,'workspace');
run("setCase({dash52:'1',look:JSON.stringify({design:'classy',light:'pearl',dash:'duo',mode:'light'})})");
assert.deepEqual([state().design,state().light,state().dash,state().mode],['command','commandlight','commanddeck','light']);
run('mood()'); assert.equal(bars.at(-1).light,true); assert.equal(run('theme()'),'commandlight');
run("setCase({dash52:'1',look:JSON.stringify({design:'ember',light:'mint',dash:'map',mode:'auto',layoutGeneration:1})})");
assert.deepEqual([state().design,state().light,state().dash,state().mode],['ember','mint','map','auto']);
assert.equal(run('theme()'),'mint'); run('S.env.night=true;mood()'); assert.equal(run('theme()'),'ember'); assert.equal(bars.at(-1).light,false);
run("useDesign('commandlight');mood()");
assert.equal(state().design,'command'); assert.equal(state().light,'commandlight'); assert.equal(bars.at(-1).light,true);
assert.equal(run("bytes(0)"),'0 B'); assert.equal(run("bytes(undefined)"),'—'); assert.match(run("meter('x','y',NaN)"),/--v:0/);
run("setCase({uiDesign57:'1',look:'bad json'})");
assert.equal(state().design,'command'); assert.equal(state().dash,'commanddeck');
run(`globalThis.rendered=''; openSheet=(title,body,o)=>{sheet={title,body,...o};drawSheet()}; drawSheet=()=>{if(sheet)rendered=sheet.body()}; DO.hardwareDualOpen();`);
const wait=()=>new Promise(resolve=>setImmediate(resolve));
(async()=>{
  await wait();
  assert.match(context.rendered,/data-hardware-check="1" aria-label/);
  for(const fn of events.change) fn({target:{dataset:{hardwareCheck:'1'},checked:true}});
  run('drawSheet()'); assert.match(context.rendered,/data-hardware-check="1" checked/);
  run("DO.hardwareRefresh('dual')"); await wait(); assert.match(context.rendered,/data-hardware-check="1" checked/);
  for(const fn of events.change) fn({target:{dataset:{hardwareCheck:'1'},checked:false}});
  run('drawSheet()'); assert.doesNotMatch(context.rendered,/data-hardware-check="1" checked/);
  console.log('Look defaults, existing theme migration, light/dark/auto native palette, missing values and checklist state passed.');
})().catch(e=>{console.error(e);process.exitCode=1});
