const fs=require('node:fs'), path=require('node:path'), vm=require('node:vm'), assert=require('node:assert/strict');
const UI=path.join(__dirname,'../../assets/ui'), read=f=>fs.readFileSync(path.join(UI,f),'utf8');
const js=read('app.js'), admin=read('admin.js'), css=read('style.css');
// Reproduce the actual six dock transitions from the recording, including callbacks
// that redraw after a completed USB/online/apps request. No content class/fade or
// timer should be introduced. Dock feedback can still use the existing 'hop'.
const body=js.slice(js.indexOf('function go(p) {'),js.indexOf('\nasync function choose(target)'));
const actions=[], pages=['home','backup','apps','flash','restart','about'];
const dock={children:[{},...pages.map(p=>({classList:{remove(n){actions.push('dock:remove:'+n);},add(n){actions.push('dock:add:'+n);}},offsetWidth:10}))]};
const ctx={S:{page:'home',look:{motion:true}},visiblePages:()=>pages,draw:()=>actions.push('draw'),$:id=>id==='dock'?dock:null,scrollTo:()=>actions.push('scroll'),readUsb:()=>actions.push('usb'),readOnline:()=>actions.push('online'),newApps:()=>actions.push('apps'),toast:()=>actions.push('toast'),t:x=>x,setTimeout:()=>{throw Error('page fade timer');},enter:()=>{throw Error('page entry animation');}};
vm.runInNewContext(body+'\n'+pages.slice(1).map(p=>'go('+JSON.stringify(p)+');draw();').join('\n')+'\ngo("home");draw();',ctx);
assert.equal(ctx.S.page,'home');assert(actions.includes('dock:add:hop'));assert.equal(actions.filter(x=>x==='draw').length,12);assert(actions.includes('usb')&&actions.includes('online')&&actions.includes('apps'));
ctx.S.look.motion=false;actions.length=0;vm.runInNewContext(body+'\ngo("backup");draw();',ctx);assert(!actions.some(x=>x.startsWith('dock:')));
assert(!/\.enter\b|@keyframes\s+arrive\b|toolkitSheetCard/.test(css),'no fade/stagger rules left that can restart upon redraw');
assert(!/\benter\s*\(|\bcountUp\s*\(/.test(js),'no page fades or animated reset of live numbers');
assert(!/classList\.add\(['"]enter['"]\)/.test(admin),'admin views use stable immediate paint');
assert(/\[data-motion=on\] \.dock \.hop/.test(css),'dock feedback retained');assert(/toolkitToastIn/.test(css),'toast animation retained');
console.log('No-blink navigation: all dock transitions, async redraw, motion-off, admin and retained tap/notification feedback passed.');
