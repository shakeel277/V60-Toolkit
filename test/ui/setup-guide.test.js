const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const ui = path.resolve(__dirname, '../../assets/ui');
const ctx = {
  console, MutationObserver: class { observe() {} },
  document: { documentElement: { dataset: {} }, addEventListener() {}, getElementById() { return null; } },
  addEventListener() {}, setTimeout() { return 0; }, clearTimeout() {}, requestAnimationFrame() {}
};
ctx.window = ctx;
vm.createContext(ctx);
const scripts = [...fs.readFileSync(path.join(ui, 'index.html'), 'utf8').matchAll(/<script src="([^"]+\.js)"/g)].map(a => a[1]);
for (const script of scripts) {
  if (script !== 'start.js') vm.runInContext(fs.readFileSync(path.join(ui, script), 'utf8'), ctx, { filename: script });
}
if (!scripts.includes('setup-guide.js')) vm.runInContext(fs.readFileSync(path.join(ui, 'setup-guide.js'), 'utf8'), ctx, { filename: 'setup-guide.js' });
const run = s => vm.runInContext(s, ctx);
run(`
globalThis.current=null; globalThis.calls=[]; globalThis.routes=[]; globalThis.copied=''; globalThis.toasts=[];
globalThis.Native={copy(s){copied=s},call(...args){calls.push(['native',...args])}};
openSheet=(title,body,o)=>{sheet={title,body,...o};drawSheet()};
drawSheet=()=>{if(sheet) current={title:sheet.title(),html:sheet.body()}};
closeSheet=()=>{sheet=null;current=null};
draw=()=>drawSheet();toast=x=>toasts.push(x);
go=p=>routes.push(['page',p]);
DO.quick=k=>routes.push(['quick',k]); DO.perms=()=>routes.push(['permissions']);
S.env={model:'LM-V600AM <unsafe>',android:'13',v60:true,mode:'none',storage:true,notify:false,set:{}};
S.history=[{mine:true,kind:'backup',parts:[{name:'boot_a'},{name:'modem_a'}]},
  {mine:true,kind:'auto',parts:[{name:'boot_a'}]}, {mine:null,kind:'backup',parts:[{name:'ignored'}]},
  {mine:false,kind:'backup',parts:[{name:'other_phone'}]}];
S.cloud=merge(null); S.lang='en';
`);
assert.equal(run('setupMode()'), 'expert');
assert.equal(run("setupDiscovery('basic','advanced')"), 'basicadvanced');
assert.match(run('setupGuideTiles()'), /setupWizardOpen/);
assert.match(run('setupGuideTiles()'), /setupGuidesOpen/);
assert.match(run('setupModeButton()'), /Expert/);
run('DO.setupWizardOpen()');
assert.match(ctx.current.html, /Step 1 \/ 4/);
assert.match(ctx.current.html, /LM-V600AM &lt;unsafe&gt;/);
assert.doesNotMatch(ctx.current.html, /<unsafe>/);
assert.match(ctx.current.html, /Beginner/);
run("DO.setupModePick('beginner')");
assert.equal(run('setupBeginner()'), true);
assert.match(run("setupDiscovery('basic','advanced')"), /More tools/);
assert.doesNotMatch(run("setupDiscovery('basic','advanced')"), /advanced/);
run('DO.setupMoreTools()');
assert.match(run("setupDiscovery('basic','advanced')"), /advanced/);
assert.match(run("setupDiscovery('basic','advanced')"), /Less tools/);
run('DO.setupMoreTools()');
assert.doesNotMatch(run("setupDiscovery('basic','advanced')"), /advanced/);
assert.match(run('setupModeButton()'), /Beginner/);
run("DO.setupModePick('expert')");
assert.equal(run('setupMode()'),'expert');
assert.equal(run("setupDiscovery('basic','advanced')"),'basicadvanced');
run("DO.setupModePick('bad-mode')");
assert.equal(run('setupMode()'),'expert');
// Wizard navigation only routes to normal pages, never invokes backup or repair actions.
run('DO.setupWizardRoute("permissions")');
assert.equal(ctx.routes.length,0);
run('DO.setupWizardNext()');
assert.match(ctx.current.html, /Step 2 \/ 4/);
assert.match(ctx.current.html, /Not granted/);
run('DO.setupWizardRoute("permissions")');
assert.deepEqual(JSON.parse(JSON.stringify(ctx.routes)), [['permissions']]);
run('DO.setupWizardOpen();DO.setupWizardNext()');
assert.match(ctx.current.html, /Step 3 \/ 4/);
assert.match(ctx.current.html, /2 partition records with known ownership/);
assert.match(ctx.current.html, /unknown ownership/);
assert.match(ctx.current.html, /do not prove/);
run('DO.setupWizardRoute("partition")');
assert.deepEqual(JSON.parse(JSON.stringify(ctx.routes.at(-1))), ['page','backup']);
assert.equal(run('S.partMode'), 'save');
run('DO.setupWizardOpen();DO.setupWizardRoute("apps")');
assert.deepEqual(JSON.parse(JSON.stringify(ctx.routes.at(-1))), ['quick','apps']);
run('DO.setupWizardOpen();DO.setupWizardNext()');
assert.match(ctx.current.html, /Step 4 \/ 4/);
assert.match(ctx.current.html, /not a certification/i);
run('DO.setupWizardFinish()');
assert.equal(run('setupSettings().setupReviewed'), '1');
assert.equal(run('setupWizardIndex'), 0);
// Preview must disable both the rendered route controls and direct handler calls.
run('S.env.previewOnly=true;DO.setupWizardOpen();DO.setupWizardNext()');
assert.match(ctx.current.html, /backup writes, restores, flashing and publishing are disabled/);
assert.match(ctx.current.html, /data-do="setupWizardRoute"[^>]*disabled/);
const routesBefore = ctx.routes.length;
run('DO.setupWizardRoute("permissions");DO.setupWizardNext();DO.setupWizardRoute("partition");DO.setupWizardRoute("apps")');
assert.equal(ctx.routes.length, routesBefore);
assert.match(ctx.current.html, /Not checked/);
assert.doesNotMatch(ctx.current.html, /2 partition records/);
assert.match(ctx.current.html, /data-do="setupWizardRoute"[^>]*disabled/);
// Offline guide pages are pure local text, bilingual and contain no destructive action buttons.
run('DO.setupGuidesOpen()');
assert.match(ctx.current.html, /Available without internet/);
for (const id of ['before','boot','wifi','power','storage','update','usb','display']) {
  run(`DO.setupGuideTopic('${id}')`);
  assert.match(ctx.current.html, /Copy steps/);
  assert.match(ctx.current.html, /Back to guides/);
  assert.doesNotMatch(ctx.current.html, /data-do="(?:root|askShizuku|backup|restore|flashGo|erase|factoryReset|restart|command|install)"/);
  run(`DO.setupGuideCopy('${id}')`);
  assert.match(ctx.copied, /1\./);
  assert.match(ctx.copied, /3\./);
}
run("S.lang='ur';DO.setupGuidesOpen();DO.setupGuideTopic('boot')");
assert.match(ctx.current.html, /Bar bar forced restart/);
assert.match(ctx.current.html, /Wapas guides/);
run("setupWizardIndex=0;DO.setupWizardOpen()");
assert.match(ctx.current.html, /Qadam 1 \/ 4/);
// Owner toggles must hide discovery entry points and prevent direct calls.
run("D().switches.setupWizard=false;D().switches.offlineGuides=false;D().switches.discoveryMode=false");
assert.equal(run('setupGuideTiles()'),'');
assert.equal(run('setupGuideRows()'),'');
assert.equal(run('setupModeButton()'),'');
assert.equal(run('setupMode()'),'expert');
const prev = ctx.current;
run('DO.setupWizardOpen();DO.setupGuidesOpen();DO.setupModeOpen()');
assert.equal(ctx.current,prev);
// Only explicit local preference writes are allowed; no new native write/repair methods are invoked.
assert(ctx.calls.length > 0);
for (const c of ctx.calls) {
  assert.equal(c[0],'native');
  assert.equal(c[2],'set');
  const a = JSON.parse(c[3]);
  assert(['setupReviewed','discoveryMode'].includes(a.key));
}
console.log('Setup wizard readiness, optional permission/backup routes, preview blocks, local Beginner/Expert discovery, offline bilingual guidebook, owner switches and no device operations: PASS');
