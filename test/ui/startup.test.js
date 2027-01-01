const vm = require('node:vm'), fs = require('node:fs'), assert = require('node:assert/strict'), path=require('node:path');
const dir=path.join(__dirname,'../../assets/ui'), src=fs.readFileSync(path.join(dir,'start.js'),'utf8'), css=fs.readFileSync(path.join(dir,'style.css'),'utf8'), html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
async function run(opts={}){
 const log=[], state={look:{motion:opts.motion!==false},env:null}, cover={remove(){log.push('cover:remove');}};
 const ctx={window:{},S:state,TEXT:{en:{}},document:{hidden:false},$:(id)=>id==='splash'?cover:null,W:null,
  draw(){log.push('draw');},call:async(m)=>{log.push('call:'+m);if(m==='env'){if(opts.error)throw Error('env failed');return {set:{lang:'en',root:opts.root?'1':'0'},mode:'root'};}if(m==='cloud')return {data:{}};if(m==='job')return opts.job||null;return null;},
  merge:d=>d,restoreLookSettings(){log.push('look');},mood(){log.push('mood');},
  newWork(k){log.push('work:'+k);return {kind:k};},onJob(x){log.push('job:'+x.e);},onDone(){log.push('done');},drawWork(){log.push('drawWork');},beat(){log.push('beat');},
  offerUpdate(){log.push('offer');},refresh:async()=>{log.push('refresh');},readUsb(){log.push('usb');},readOnline(){log.push('online');},readCloud(){log.push('cloud:fresh');},setInterval(f,ms){log.push('interval:'+ms);},setTimeout(){throw Error('forced startup timeout');},enter(){throw Error('initial page animation');},oops(e){log.push('error:'+e.message);}};
 await vm.runInNewContext(src,ctx);
 return log;
}
(async()=>{
 for(const motion of [true,false]){const l=await run({motion});assert(l.indexOf('draw')<l.indexOf('cover:remove'));assert(l.indexOf('cover:remove')<l.indexOf('offer'));assert(l.includes('refresh'));assert(!l.some(x=>x.startsWith('error:')));}
 const j=await run({job:{kind:'backup',events:[{e:'part_start'}],bytes:{e:'bytes'}}});assert(j.indexOf('job:bytes')<j.indexOf('cover:remove'));assert(j.indexOf('drawWork')<j.indexOf('draw'));assert(j.includes('beat'));
 const done=await run({job:{kind:'backup',events:[],end:{ok:true}}});assert(done.indexOf('done')<done.indexOf('cover:remove'));
 const fail=await run({error:true});assert(fail.includes('cover:remove'));assert(fail.includes('error:env failed'));
 assert(html.includes('data-motion="off" data-drift="off"'));assert(!/\.splash[^\n]*animation|\.splash\.bye/.test(css));assert(!src.includes('LOGO_MARK'));console.log('Startup: immediate first paint, no logo delay/fade, motion off initially, active job restored before reveal; errors do not trap blank screen.');
})().catch(e=>{console.error(e);process.exit(1);});
