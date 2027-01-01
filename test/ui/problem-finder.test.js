const vm=require('node:vm'), fs=require('node:fs'), path=require('node:path'), assert=require('node:assert/strict');
const ui=path.resolve(__dirname,'../../assets/ui');
const ctx={console, MutationObserver:class{observe(){}},document:{documentElement:{dataset:{}},addEventListener(){},getElementById(){return null;}},addEventListener(){},setTimeout(){return 0},clearTimeout(){}, requestAnimationFrame(){}};
ctx.window=ctx;
vm.createContext(ctx);
for(const [,script] of fs.readFileSync(path.join(ui,'index.html'),'utf8').matchAll(/<script src="([^"]+\.js)"/g)) {
  if(script!=='start.js') vm.runInContext(fs.readFileSync(path.join(ui,script),'utf8'),ctx,{filename:script});
}
const run=s=>vm.runInContext(s,ctx);
run(`globalThis.current=null; globalThis.copied=''; globalThis.calls=[]; globalThis.Native={copy(s){copied=s},call(...args){calls.push(args)}}; openSheet=(title,body)=>{current={title:title(),html:body()}}; toast=()=>{}; DO.problemFinderOpen();`);
assert.match(ctx.current.html,/Mobile data/); assert.match(ctx.current.html,/Bootloop/); assert.match(ctx.current.html,/Fingerprint/);
for(const g of ['network','finger','boot','battery','screen','audio']){
  run(`DO.problemGuide('${g}')`);
  assert.match(ctx.current.html,/Back to symptoms/);
  assert.match(ctx.current.html,/Copy steps/);
  assert.doesNotMatch(ctx.current.html,/data-do="(?:flash|reboot|erase|factoryReset)"/);
  run(`DO.problemCopy('${g}')`);
  assert.match(ctx.copied,/1\./); assert.match(ctx.copied,/3\./);
}
run("S.lang='ur'; DO.problemFinderOpen()");
assert.match(ctx.current.title,/Masla/);
run("DO.problemGuide('boot')");
assert.match(ctx.current.html,/Wapas/);
assert.equal(ctx.calls.length,0);
console.log('Problem Finder routes, bilingual guide, no native repair calls: PASS');
