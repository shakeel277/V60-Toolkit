// Focused owner-draft and publication lifecycle test, no network or browser needed.
'use strict';
const assert = require('assert'), vm = require('vm'), fs = require('fs'), path = require('path');
const source = file => fs.readFileSync(path.join(__dirname, '../../assets/ui', file), 'utf8');
const calls = [], errors = [], notices = [];
const button = { disabled: true, title: { textContent: '' }, querySelector() { return this.title; } };
let html = '';
const panel = {
  hidden: true, scrollTop: 0, firstChild: null,
  get innerHTML() { return html; },
  set innerHTML(value) {
    html = value;
    const tag = value.match(/<button[^>]*data-do="adPublish"[^>]*>/);
    if (tag) button.disabled = tag[0].includes(' disabled');
  },
  querySelector(sel) { return sel === '[data-do=adPublish]' && html.includes('data-do="adPublish"') ? button : null; }
};
let stored = null, current, pendingPublish, openedSheet, rejectRelease = false;
const clone = o => JSON.parse(JSON.stringify(o));
const st = { exists: true, open: true, repo: 'dark/repo', home: 'dark/repo', finger: false, fingerCan: false };
const ctx = vm.createContext({
  S: { page: 'about', lang: 'en', look: { motion: false }, env: { code: 17, version: '5.7', set: { admin: '1' } }, online: null },
  DO: {}, $: () => panel, window: { draw() {} }, setTimeout, clearTimeout,
  t: k => k, h: x => String(x == null ? '' : x), two: x => x.en || x.ur, bytes: x => String(x), when: x => String(x),
  icon: () => '', LOGO_MARK: '', isLink: u => /^https:\/\//.test(u), updateWords: en => en,
  btn: (title, act, opts = {}) => `<button data-do="${act}"${opts.arg !== undefined ? ' data-arg="' + opts.arg + '"' : ''}${opts.off ? ' disabled' : ''}><span>${title}</span></button>`,
  act: (_ic,title,sub,act,o={}) => `<button data-do="${act}" data-arg="${o.arg}">${title} ${sub}</button>`, rows: x => x, row: (_ic,title,sub,act,o={}) => `<button data-do="${act}" data-arg="${o.arg}">${title} ${sub}</button>`, note: (_ic,_title,body) => String(body), toggle: (on, _ic, title, sub, act, arg) => `<button role="switch" aria-checked="${!!on}" data-do="${act}" data-arg="${arg}">${title} ${sub}</button>`,
  readOnline() {}, drawSheet() {}, closeSheet() { openedSheet = null; }, mood() {}, go(p) { ctx.S.page = p; },
  confirmSheet(title, body, buttons) { openedSheet = { title, body, buttons }; },
  openSheet(title, body, opts) { openedSheet = { title, body, opts }; },
  toast: x => notices.push(x), oops: e => errors.push(e),
  merge: x => ({ ...clone(vm.runInContext('DEFAULTS', ctx)), ...clone(x || {}), rev: (x || {}).rev || 0, time: (x || {}).time || 0 }),
  call: async (m, a = {}) => {
    calls.push([m, clone(a)]);
    if (m === 'adminState') return st;
    if (m === 'adminLoad') return { data: current };
    if (m === 'draft') { if (Object.hasOwn(a, 'text')) { stored = a.text; return null; } return stored; }
    if (m === 'adminLock') return st;
    if (m === 'publish') return new Promise(resolve => { pendingPublish = () => {
      current = { ...a.data, rev: (current.rev || 0) + 1, time: Date.now() }; resolve({ data: current, live: !ctx.S.env.previewOnly, local: !!ctx.S.env.previewOnly });
    }; });
    if (m === 'adminDemoReset') { current = {rev:0,time:0}; stored=null; return null; }
    if (m === 'apkInfo') return { code: 18, version: '5.8', size: 2000 };
    if (m === 'adminReleaseCheck') {
      if (rejectRelease) throw {code:'E_OTHER_KEY',detail:'Signing certificate mismatch'};
      return {ready:true, track:a.apkTrack, revision:current.rev || 0, code:a.code, version:a.version,size:a.size,packageName:'dev.lgv60.toolkit',sha256:'a'.repeat(64),signerSha256:['b'.repeat(64)],stableCode:current.update ? current.update.code : 0,stableVersion:current.update ? current.update.version : '',betaCode:0,betaVersion:'',promotion:'none',baseline:'stable',originalSignerVerified:true,baselineSha256:'c'.repeat(64)};
    }
    throw new Error('unexpected mock call: ' + m);
  },
  pick: async () => ({ token: 'new' })
});
vm.runInContext(source('data.js'), ctx);
current = { rev: 7, time: 1000, update: { code: 15, version: '5.6', size: 2000, file: 'released.apk', sha256: 'a'.repeat(64), text: {} } };
vm.runInContext(source('admin.js'), ctx);
const run = code => vm.runInContext(code, ctx);
const editName = v => { ctx.value = v; run("Admin.type({dataset:{b:'owner.name'},value})"); };
const settle = () => new Promise(resolve => setTimeout(resolve, 25));
const closeCurrentSheet = () => { openedSheet=null; };
(async () => {
  await run('Admin.open()'); run("DO.adView('owner')");
  assert(button.disabled, 'no changes -> Publish disabled');
  const initial = html;
  editName('Immediate draft');
  assert(!button.disabled, 'typing immediately enables Publish');
  assert(button.title.textContent.endsWith('(1)'), 'dirty count updates without navigation');
  assert.equal(html, initial, 'input not re-rendered or focus lost');
  run('DO.adBack()'); run('DO.adBack()'); assert(panel.hidden);
  await run('Admin.open()'); run("DO.adView('owner')");
  assert(html.includes('value="Immediate draft"'), 'immediate Back preserves draft before debounce');
  editName('Lock draft'); await run('DO.adLock()');
  const lockAt = calls.findLastIndex(c => c[0] === 'adminLock'), draftAt = calls.findLastIndex(c => c[0] === 'draft');
  assert(draftAt < lockAt && JSON.parse(calls[draftAt][1].text).data.owner.name === 'Lock draft', 'Lock persists draft first');
  await run('Admin.open()'); run("DO.adView('owner')");
  assert(html.includes('value="Lock draft"'));
  run("DO.adView('update')"); await run("DO.adApk('betaUpdate')");
  await run('DO.adLock()'); assert.equal(JSON.parse(stored).data.betaUpdate, null, 'an APK token is not stored across sessions');
  assert.equal(JSON.parse(stored).data.owner.name, 'Lock draft', 'other edited fields remain');
  await run('Admin.open()'); run("DO.adView('owner')");
  editName('Publish once'); run('DO.adPublish()');
  assert(openedSheet.opts.adminPublish, 'modal marked as publication');
  const first = run('DO.adGo()');
  await settle();
  assert(run('Admin.publishing()'), 'publish operation marked busy');
  await run('DO.adGo()'); assert.equal(calls.filter(c => c[0] === 'publish').length, 1, 'double tap cannot publish twice');
  assert(run('Admin.back()'), 'Back consumed while publishing'); assert(!panel.hidden);
  assert(pendingPublish); pendingPublish(); await first; await settle();
  assert(!run('Admin.publishing()')); assert.equal(stored, null, 'success clears saved draft after prior writes');
  assert(button.disabled, 'publish button resets after successful publication');
  assert.equal(current.owner.name, 'Publish once');
  assert.equal(errors.length, 0, errors.map(String).join(', '));
  console.log('Admin typing, immediate Back/Lock draft persistence, stage exclusion, double publish, and cleanup passed.');

  // Release preflight is read-only, failures block even directly invoking the confirmation action.
  run("DO.adView('update')"); rejectRelease=true;
  await run("DO.adApk('betaUpdate')");
  assert(html.includes('Release Manager') && html.includes('Signing certificate mismatch'));
  const beforePublish=calls.filter(c=>c[0]==='publish').length;
  run('DO.adPublish()');
  await run('DO.adGo()');
  assert.equal(calls.filter(c=>c[0]==='publish').length,beforePublish,'failed signing preflight prevents publish');
  closeCurrentSheet();
  rejectRelease=false; await run('DO.adReleaseCheck()');
  assert(html.includes('dev.lgv60.toolkit') && html.includes('a'.repeat(64)) && html.includes('b'.repeat(64)), 'verified package, hash and signer are shown');
  assert.equal(calls.filter(c=>c[0]==='publish').length,beforePublish,'rechecking release never uploads');
  run('DO.adPublish()');
  const releaseSave=run('DO.adGo()'); await settle(); pendingPublish(); await releaseSave; await settle();
  const sentRelease=calls.filter(c=>c[0]==='publish').at(-1)[1];
  assert.equal(sentRelease.releasePin.sha256,'a'.repeat(64)); assert.equal(sentRelease.releasePin.track,'beta');
  assert.equal(sentRelease.releasePin.version,'5.8'); assert.equal(sentRelease.releasePin.code,18);
  assert.equal(sentRelease.apk,'new');
  console.log('Release Manager read-only failure gating, verified metadata, and pinned manual publish passed.');

  // Local demo is an independent owner/editor sandbox, never a repository operation.
  run('DO.adBack()'); run('DO.adBack()');
  ctx.S.env = {code:18,version:'5.7',previewOnly:true,set:{}};
  ctx.S.look = {design:'classy',light:'pearl',mode:'dark',dash:'duo',motion:false};
  current = {rev:1,time:1000}; stored = null;
  await run('Admin.open()');
  assert(run('Admin.known()'), 'Demo admin directly available without credentials');
  assert(html.includes('LOCAL DEMO') && html.includes('Owner control center') && html.includes('Save on this phone'));
  assert(!html.includes('data-arg="security"') && !html.includes('data-do="adLock"'));
  const initialCalls = calls.length;
  run("DO.adView('security')");
  await run('DO.adCheck()'); await run('DO.adFinish()'); await run('DO.adUnlock()'); await run('DO.adMine()'); await run("DO.adApk('update')");
  run('DO.adForgot()'); run('DO.adNewToken()');
  assert.equal(calls.length, initialCalls, 'Demo cannot invoke real credential, APK or lock actions');
  run("DO.adView('update')");
  assert(!html.includes('data-do="adApk"') && !html.includes('data-do="adMine"') && html.includes('disabled in this local demo'));
  assert(html.includes('Release Manager') && html.includes('Unknown') && html.includes('No APK will be uploaded'));
  const demoChecks=calls.filter(c=>c[0]==='adminReleaseCheck').length; await run('DO.adReleaseCheck()');
  assert.equal(calls.filter(c=>c[0]==='adminReleaseCheck').length,demoChecks,'demo cannot claim public signer verification');
  const initialLinks = vm.runInContext('DEFAULTS.links.length',ctx);
  run("DO.adView('links')");
  assert.equal((html.match(/data-do="adMove"/g)||[]).length, initialLinks * 2, 'each item exposes both move buttons');
  assert.equal((html.match(/data-do="adAsk"/g)||[]).length, initialLinks, 'each item exposes delete');
  assert.equal((html.match(/role="switch"/g)||[]).length, initialLinks, 'each item exposes on/off without expanding');
  run("DO.adMove('links:0:-1'); DO.adMove('links:999:-1'); DO.adMove('links:1:3'); DO.adDrop('links:0')");
  assert(button.disabled, 'invalid moves and unconfirmed deletion do not dirty the draft');
  run("DO.adMove('links:0:1'); DO.adFlip('links.0.on'); DO.adAdd('links')");
  assert(html.includes('data-b="links.0.url"'), 'new item opens editor');
  ctx.value='New local link';run("Admin.type({dataset:{b:'links.0.title.en'},value})");
  ctx.value='https://example.org/local';run("Admin.type({dataset:{b:'links.0.url'},value})");
  run("DO.adAsk('links:2')");
  assert(openedSheet && openedSheet.buttons().includes('adDrop'));
  run("DO.adDrop('links:1')");
  assert.equal((html.match(/data-item-index=/g)||[]).length, initialLinks+1, 'wrong confirmation target ignored');
  run("DO.adDrop('links:2')");
  assert.equal((html.match(/data-item-index=/g)||[]).length, initialLinks, 'confirmed item removed exactly once');
  for(const key of ['posts','policies','donate']) {
    ctx.key=key;run("DO.adView(key); DO.adAdd(key)");
    assert(html.includes('data-b="'+key+'.0.title.en"'));ctx.value='Local '+key;run("Admin.type({dataset:{b:key+'.0.title.en'},value})");
    run("DO.adFlip(key+'.0.on')");
  }
  run("DO.adView('places')");
  ctx.value='https://example.org/custom';run("Admin.type({dataset:{b:'places.guide'},value})");
  run("DO.adPlaceToggle('guide')");
  assert(html.includes('data-b="placeStash.guide"') && html.includes('https://example.org/custom'), 'off destination retains custom address');
  run("DO.adPlaceToggle('guide')");
  assert(html.includes('data-b="places.guide"') && html.includes('https://example.org/custom'), 'on restores custom address');
  run("DO.adPlaceDelete('guide')");
  assert(html.includes('https://example.org/custom'), 'unconfirmed place deletion ignored');
  run("DO.adPlaceAsk('guide'); DO.adPlaceDelete('guide')");
  assert(!html.includes('https://example.org/custom'), 'confirmed place deletion removes custom address');
  run("DO.adView('switches')");
  for (const key of ['deviceLab','hardwareLab','romLab','problemFinder','betaChannel']) {
    assert(html.includes('data-arg="switches.'+key+'"'), 'owner can toggle '+key);
    ctx.key=key;run("DO.adFlip('switches.'+key)");
  }
  run("DO.adView('look'); DO.adSet('look.design=classy'); DO.adSet('look.light=pearl'); DO.adSet('look.mode=light'); DO.adSet('look.dash=duo'); DO.adPreview()");
  assert.equal(ctx.S.look.mode,'light', 'draft look applies to local preview'); assert(ctx.S.preview);
  ctx.S.preview=null; run('Admin.reopen()');
  assert.equal(ctx.S.look.mode,'dark', 'personal appearance restored after preview ends');
  run("DO.adView('look')");
  assert(html.includes('Apply design once to all users'));
  assert(html.includes('Rename all themes') && html.includes('Rename all dashboards'));
  assert(html.includes('data-b="look.appearance.title.en"') && html.includes('data-b="look.appearance.themeNames.classy"') && html.includes('data-b="look.appearance.dashboardNames.duo"'));
  ctx.value='Dark Dashboard';run("Admin.type({dataset:{b:'look.appearance.title.en'},value})");
  ctx.value='My Glass';run("Admin.type({dataset:{b:'look.appearance.themeNames.classy'},value})");
  ctx.value='Dual View';run("Admin.type({dataset:{b:'look.appearance.dashboardNames.duo'},value})");
  run("DO.adView('switches')");assert(html.includes('data-arg="switches.homeTemperature"') && html.includes('data-arg="switches.homeQuickActions"'));
  run("DO.adFlip('switches.homeTemperature'); DO.adView('look')");

  const pubCount=calls.filter(c=>c[0]==='publish').length;
  run("DO.adRolloutStage()"); assert(!html.includes('Queued for next publish.'),'unconfirmed rollout ignored');
  run("DO.adRolloutAsk()"); assert(openedSheet.buttons().includes('adRolloutStage'));
  run("DO.adRolloutStage()"); assert(html.includes('Queued for next publish.'));
  run("DO.adRolloutCancel()"); assert(!html.includes('Queued for next publish.'));
  run("DO.adRolloutAsk(); DO.adRolloutStage(); DO.adSet('look.dash=map')");
  assert.equal(calls.filter(c=>c[0]==='publish').length,pubCount,'staging a rollout makes no external change');
  run('DO.adPublish()'); assert(openedSheet.body().includes('Nothing will be sent to users'));
  const localSave=run('DO.adGo()'); await settle(); pendingPublish(); await localSave; await settle();
  const last = calls.filter(c=>c[0]==='publish').at(-1)[1];
  assert.equal(last.apk,''); assert.equal(last.apkTrack,'stable'); assert.equal(last.data.update,null); assert.equal(last.data.betaUpdate,null);
  assert.equal(last.data.links[0].title.en,'New local link');
  assert.equal(last.data.links[1].on,false);
  assert.equal(last.data.posts[0].on,false); assert.equal(last.data.policies[0].on,false); assert.equal(last.data.donate[0].on,false);
  assert.equal(last.data.places.guide,''); assert.equal(last.data.placeStash.guide,undefined);
  for(const key of ['deviceLab','hardwareLab','romLab','problemFinder','betaChannel']) assert.equal(last.data.switches[key],false);
  assert.equal(last.data.look.mode,'light'); assert.equal(ctx.S.cloud.look.mode,'light'); assert.equal(ctx.S.look.mode,'light'); assert.deepEqual(last.data.look.rollout,{rev:2,design:'classy',light:'pearl',mode:'light',dash:'map'}); assert.equal(last.data.look.appearance.title.en,'Dark Dashboard'); assert.equal(last.data.look.appearance.themeNames.classy,'My Glass'); assert.equal(last.data.look.appearance.dashboardNames.duo,'Dual View'); assert.equal(last.data.switches.homeTemperature,false);
  assert(openedSheet.body().includes('Nothing was published.'));
  assert.equal(errors.length,0,errors.map(e=>String(e)));
  console.log('Demo grouping, independent list CRUD/on-off and ordering, retained disabled link, confirmed delete, all feature switches, reversible appearance preview and local-only save passed.');
})().catch(e => { console.error(e); process.exit(1); });
