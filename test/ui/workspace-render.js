// Render-level regression checks for the actual UI scripts without a browser binary.
const vm = require('node:vm'), fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const ui = path.resolve(__dirname, '../../assets/ui');
const context = { console, MutationObserver: class { observe() {} }, document: { documentElement: { dataset: {} }, addEventListener() {}, getElementById() { return null; } }, addEventListener() {}, setTimeout() { return 0; }, clearTimeout() {}, requestAnimationFrame() {} };
context.window = context; vm.createContext(context);
for (const [, script] of fs.readFileSync(path.join(ui, 'index.html'), 'utf8').matchAll(/<script src="([^"]+\.js)"/g)) {
  if (script !== 'start.js') vm.runInContext(fs.readFileSync(path.join(ui, script), 'utf8'), context, { filename: script });
}
const run = script => vm.runInContext(script, context);
run(`
S.env={model:'LM-V600',device:'timelm',android:'16',patch:'2026-11-05',kernel:'4.19',code:16,battery:82,mode:'root',usbHost:true,storage:true,v60:true,diskFree:50e9,diskSize:100e9,ramFree:4e9,ramSize:8e9,uptime:2000,set:{}};
S.history=[{kind:'backup',mine:true,time:Date.now()-1000,parts:ALL18.map(name=>({name}))}];
S.appFiles=[]; S.auto={used:0}; S.parts.here={slot:'_b'}; S.look.dash='workspace';
`);
const render = () => run('PAGES.home()');
(async () => {
  let result = render(); assert.match(result, /18<small>\/18<\/small>/); assert.match(result, /82%/); assert.match(result, /not a new integrity check/); assert.match(result, /openBackup/); assert.match(result, /data-do="commandLocal" data-arg="backup"/);
  // The real workspace target handler reads status, but does not connect or start a job.
  const calls = [];
  context.Native = { call(id, method) { calls.push(method); context.V60.reply(id, { ok: { cable: 'none', connected: false, host: true } }); } };
  run("draw = () => { PAGES.home(); }; DO.workspaceTarget('cable')");
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(calls, ['usb']);
  result = render(); assert.match(result, /No phone on the cable/); assert.doesNotMatch(result, /cc-mini-grid|data-do="backup"/);
  run("S.usb={cable:'fastboot',connected:true,host:true,info:{state:'fastboot',slot:'_a',unlocked:'yes',model:'M<&'}}");
  result = render(); assert.match(result, /M&lt;&amp;/); assert.match(result, /Bootloader unlocked/); assert.match(result, /Slot A/); assert.match(result, /data-do="goOther"/);
  run("S.lang='ur'; DO.workspaceTarget('here'); S.env.storage=false; S.env.battery=-1; S.history=null");
  result = render(); assert.match(result, /Mera phone/); assert.match(result, /Backup record nahi mila/); assert.match(result, /Battery level nahi mila/); assert.doesNotMatch(result, /18<small>/);
  run("S.env.usbHost=false; DO.workspaceTarget('cable')");
  assert.equal(calls.length,1,'no attempt to read USB when host unsupported');
  run("S.env.usbHost=true; resetWorkspaceTarget()"); assert.match(render(),/cc-mini-grid/);
  run("S.cloud=merge({switches:{other:false}}); workspaceTarget='cable'");
  result = render(); assert.doesNotMatch(result, /workspace-tabs|workspace-cable/); assert.match(result, /cc-mini-grid/);
  assert.equal(run('DASHES.length'), 8); assert.equal(run('DESIGNS.length'), 16);
  console.log('Workspace render: real script order, passive target selection, unknowns, localization, feature switch — PASS');
})().catch(e => { console.error(e); process.exitCode = 1; });
