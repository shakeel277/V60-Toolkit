// Tests the redesigned dashboard with real app modules and existing mocked bridge,
// plus static WCAG contrast assertions for both Command Center palettes.
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const ui = path.resolve(__dirname, '../../assets/ui'), css = fs.readFileSync(path.join(ui,'style.css'),'utf8');
function palette(name) {
  const list = [...css.matchAll(new RegExp('\\[data-theme=' + name + '\\]\\{([^}]+)\\}', 'g'))];
  assert(list.length, 'missing palette ' + name);
  return Object.fromEntries([...list.at(-1)[1].matchAll(/--([\w-]+):\s*(#[\da-f]{6})(?:;|\s|$)/gi)].map(m => [m[1],m[2]]));
}
function luminance(hex) {
  const rgb = hex.slice(1).match(/../g).map(v => parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
}
function ratio(a,b) { const l=[luminance(a),luminance(b)].sort((x,y)=>x-y);return (l[1]+.05)/(l[0]+.05); }
for (const name of ['command','commandlight']) {
  const p = palette(name);
  const surfaces = ['bg','solid','panel','raised','t1','t2','accent-wash'];
  const text = ['text','soft','acc','ok','bad'];
  let min = Infinity;
  for (const f of text) for(const b of surfaces) {
    const r=ratio(p[f],p[b]);min=Math.min(min,r);assert(r>=4.5, `${name} ${f}/${b} ${r.toFixed(2)} < 4.5`);
  }
  for (const b of ['acc','acc2']) { const r=ratio(p.on,p[b]);min=Math.min(min,r);assert(r>=4.5,`${name} on/${b} ${r.toFixed(2)} < 4.5`); }
  for (const b of ['solid','panel','raised']) assert(ratio(p.line,p[b])>=3,`${name} line/${b} contrast < 3`);
  console.log(name+' palette role text contrast minimum '+min.toFixed(2)+':1 (45+ role pairs tested)');
}
const context = { console, MutationObserver: class {observe(){}}, document:{documentElement:{dataset:{}},addEventListener(){},getElementById(){return null}},addEventListener(){}, setTimeout,clearTimeout,requestAnimationFrame(){} };
context.window = context;context.MOCK={};
vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname,'mock.js'),'utf8'),context);
for (const [,file] of fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)) {
  if(file!=='start.js')vm.runInContext(fs.readFileSync(path.join(ui,file),'utf8'),context,{filename:file});
}
const run = script => vm.runInContext(script,context);
(async()=>{
  await run(`(async()=>{S.env=await call('env'); S.parts.here=await call('parts'); S.history=await call('history');S.auto=await call('auto');S.did=await call('activity');S.appFiles=await call('appFiles');S.usb=await call('usb');S.sel=new Set(listed(S.parts.here).map(p=>p.dev));S.cloud=merge(null);S.look.dash='commanddeck';S.look.design='command';S.look.light='commandlight';S.look.mode='dark';})()`);
  assert.equal(run('theme()'),'command');assert.equal(run("isLight('commandlight')"),true);
  run("useDesign('commandlight')");assert.equal(run('theme()'),'commandlight');run("useDesign('command')");assert.equal(run('theme()'),'command');
  let markup=run('PAGES.home()');
  assert.match(markup,/Command Center/);assert.match(markup,/LM-V600/);assert.match(markup,/cc-cover/);assert.match(markup,/82%/);assert.match(markup,/31°C/);
  assert.equal((markup.match(/class="saved"/g)||[]).length,18);
  assert.match(markup,/not a live integrity test/);assert.match(markup,/cc-device|cc-details/);assert.match(markup,/Open cable tools/);
  // Check all existing destinations with real page renderers and real mock values.
  for (const lang of ['en','ur']) {
    run(`S.lang='${lang}'`);
    for (const page of ['home','backup','flash','restart','about']) {
      const rendered=run(`S.page='${page}';PAGES[S.page]()`);
      assert.equal(typeof rendered,'string');assert(rendered.length>100,page+' render too short');
      assert.doesNotMatch(rendered,/\bNaN(?:%| GB| MB)/,lang+' '+page);
    }
  }
  run("S.lang='en'; S.page='home'; go=p=>{S.page=p};S.flashTab='other'; S.restartTab='other'; S.backupTab='apps'; S.partMode='load'");
  run("DO.commandLocal('flash')");assert.equal(run('S.flashTab'),'here');assert.equal(run('S.page'),'flash');
  run("DO.commandLocal('restart')");assert.equal(run('S.restartTab'),'here');assert.equal(run('S.page'),'restart');
  run("DO.commandLocal('backup')");assert.equal(run('S.backupTab'),'parts');assert.equal(run('S.partMode'),'save');
  assert.equal(run("calls.filter(x=>['flash','reboot','restore','backup','usbConnect'].includes(x[0])).length"),0);
  run("S.page='home'; S.env.storage=false;S.env.battery=-1;S.env.diskSize=0;S.env.ramSize=0;S.env.uptime=null;S.history=null;S.lang='ur'");
  markup=run('PAGES.home()');assert.match(markup,/Backup record nahi mila/);assert.match(markup,/Command Center/);assert.doesNotMatch(markup,/NaN/);
  run("S.cloud=merge({switches:{other:false}})");assert.doesNotMatch(run('PAGES.home()'),/cc-cable/);
  assert.equal(run('DESIGNS.length'),16);assert.equal(run('DASHES.length'),8);
  console.log('Command Center: actual home/backup/flash/restart/about render, bilingual, light/dark registry, safe navigation, unknown values — PASS');
})().catch(e=>{console.error(e);process.exitCode=1});
